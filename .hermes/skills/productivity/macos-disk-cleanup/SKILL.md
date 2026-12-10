---
name: macos-disk-cleanup
description: Use when clearing macOS disk space, caches, or dev tooling.
version: 1.0.0
author: Hermes
license: MIT
metadata:
  hermes:
    tags: [macos, disk, storage, cleanup, dev-tools]
    related_skills: [computer-use]
---

# macOS Disk Cleanup

Free disk space on this Mac by clearing caches, build artifacts, and unused dev tooling. The user (Akash) runs dev stacks: Node/Next, Rust, Gradle, uv, pip, Playwright, Homebrew. Recurring go-ahead pattern: they ask, you scan, they say "clear those", you clear the safe ones, report.

## When to Use

- User says "clear storage", "free up space", "remove caches", "check storage", or similar.
- User wants a breakdown of what's eating disk on their Mac.
- User names a dev tool (Docker, Gradle, Homebrew) and wants it cleaned up or removed.
- Disk is near full and the user wants a targeted reclaim without breaking their dev environment.

## Standing rules (apply every run)

- **Confirm before destructive actions.** Never delete project data (node_modules of a repo you didn't build, Docker VM disks, source trees) without explicit user sign-off in that turn. Caches that rebuild on demand are safe to clear without asking; VM images, installed tools, and anything a running project depends on are not. Say what you kept and why, and ask which of the "big-but-maybe-used" items to remove.
- **Recheck `df -h` and `du -sh` after every clear batch** — report reclaimed bytes, not just "done".
- **Use `rm -rf` with a path list, one shell command per logical group** — the terminal's smart approval auto-approves recursive deletes, but grouping keeps each approval auditable and a mistake blast-radius small.
- **System-managed dirs are off-limits**: `~/Library/Caches/com.apple.*`, `~/.Trash`, `/private/var/folders`, `/System/Volumes/VM` — macOS reclaims these itself; deleting them is futile or breaks apps. `Operation not permitted` on sandboxed caches is the expected boundary, not an error to fight.
- **Report format the user wants: a table of {item, size, action} plus total free-space delta.** No narration of the steps.

## Procedure

### 1. Scan — find the real hogs, in one pass

```sh
df -h / | tail -1                                  # free space, % used
diskutil apfs list | grep -E "Capacity In Use|Capacity Not Allocated"   # real usage, not just `df`
du -sh ~/Library/Caches ~/.npm ~/.cache ~/.gradle ~/.rustup ~/.cargo ~/.npm-global /opt/homebrew 2>/dev/null
du -sh ~/Library/Caches/* 2>/dev/null | sort -rh | head -20   # breakdown of Caches
find /Users/<u> -maxdepth 3 -name node_modules -type d -exec du -sh {} \; 2>/dev/null | sort -rh | head
```

Add the dev-tool-specific suspects only when their caches actually exist (`du` a name that doesn't exist just errors — that's fine, keep going):
`~/Library/Containers/com.docker.docker`, `~/Library/Developer/Xcode/DerivedData`, `~/Library/Caches/{pip,ms-playwright,node-gyp,*ShipIt,com.apple.python,typescript}`.

### 2. Verify each candidate before clearing

For every item you plan to delete, confirm it's actually reclaimable and not a running dependency:

- **Docker VM**: `du -sh ~/Library/Containers/com.docker.docker/Data/vms/0/data/Docker.{raw,qcow2}` — and check the daemon: `pgrep -fl docker`. A 35G `Docker.raw` with the daemon not running is the classic half-used case: deleting the VM data is safe only if the user confirms; the VM will regenerate on next Docker Desktop launch, so the user must also uninstall Docker to keep it from growing back.
- **Gradle**: `du -sh ~/.gradle/caches/* | sort -rh` — per-version subdirs (e.g. `9.1.0`) and `build-cache-1` are pure caches; `caches/modules-2` holds downloaded dependency jars (re-download cost, user may want to keep); `wrapper/` is the downloaded Gradle distributions (safe).
- **node_modules**: always a running project unless the user says otherwise — list it, don't clear it.
- **`~/.npm/_npx`**: npx invocation cache, safe; `~/.npm/_cacache`: registry cache, safe; `~/.npm-global/lib/node_modules` is **not** a cache — those are installed global CLIs (`vercel`, `pnpm`, `n8n`, …).
- **Homebrew**: `brew list --formula` first. Uninstall the tool the user no longer uses, then `brew cleanup --prune=all`; never `rm -rf /opt/homebrew`.

### 3. Clear, in safe-first batches

```sh
# caches (all safe, rebuild on demand)
npm cache clean --force           # wipes ~/.npm/_cacache
rm -rf ~/.npm/_npx               # npx cache
rm -rf ~/Library/Caches/Homebrew ~/Library/Caches/pip ~/Library/Caches/typescript ~/Library/Caches/com.apple.python
rm -rf ~/.cache/uv ~/.cache/puppeteer
brew cleanup --prune=all
# project build output
rm -rf <repo>/.next <repo>/dist <repo>/target   # only repos the user named or that are clearly stale
```

### 4. Verify and report

```sh
df -h / | tail -1
du -sh <each dir you touched>
```

Table: item / size / action. Total delta. Keep list of what you deliberately left and why. Ask explicitly about each "big-but-maybe-used" item (Docker, a project's node_modules, toolchains) before touching.

## Pitfalls (costly ones, each with WHY)

- **APFS free ≠ your data.** `df -h /` shows only the system volume (sealed, ~13-14G). The bulk of user data lives on the Data volume; the APFS container is shared (thin-provisioned). Reclaim the real picture with `diskutil apfs list` (container Capacity In Use By Volumes) and `du -sh /System/Volumes/Data`. Clearing 1G from Data can look like zero change in `df` free space. Don't claim success based on `df` alone when Data grew larger than the container's pre-allocation.
- **Docker Desktop uninstall is two-stage.** User-space: `rm -rf ~/Library/Containers/com.docker.docker ~/Library/Group\ Containers/group.com.docker ~/.docker /Applications/Docker.app` plus `brew uninstall docker docker-credential-helper` (if installed via brew). The `com.docker.containermanagerd.metadata.plist` at the container root is root-owned — `Operation not permitted` is normal, ignore it, it's 4K. Root-owned leftovers that survive without sudo: `/Library/PrivilegedHelperTools/com.docker.vmnetd` (the helper daemon, PID survives) and its two `/Library/LaunchDaemons/com.docker.{vmnetd,socket}.plist`. Hand the user the exact sudo commands:
  `sudo launchctl bootout system /Library/LaunchDaemons/com.docker.vmnetd.plist && sudo launchctl bootout system /Library/LaunchDaemons/com.docker.socket.plist && sudo rm /Library/LaunchDaemons/com.docker.*.plist /Library/PrivilegedHelperTools/com.docker.vmnetd`
  Do NOT `launchctl remove com.docker.helper` as the fix for the vmnetd daemon — they're separate daemons; vmnetd is system-level and needs bootout + file removal. Killing the process alone will not stop it; it re-spawns from the plist.
- **`~/.hermes/cache` is the live session scratch dir.** Clearing it mid-session is fine (it regenerates on next write) but say so in the report — don't present it as "freed" without noting the session's own temp got wiped.
- **Smart approval gates recursive deletes but not always in time.** `rm -rf` with 6+ top-level paths in one command is auto-approved as a batch; that's OK, but if a single `Operation not permitted` appears mid-batch, the rest still completed — re-check the dir before claiming it's gone.
- **`com.apple.*` cache subdirs return `Operation not permitted` on `du` even for the user.** That's TCC sandbox, not a bug. Stop there; the system reclaims them. Don't loop `sudo` on them.
- **Docker raw file size vs. used.** `Docker.raw` reports a 460G size (its capacity ceiling) but `du -sh` shows actual on-disk (was 35G here). Trust `du`, not `ls -lh` size, when deciding if it's worth removing.
- **Gradle modules-2 is not free to drop if you're mid-project.** Clearing `caches/modules-2` forces a full re-download of every dependency on next build. Default: keep it unless the user explicitly says drop everything; then `rm -rf ~/.gradle` wholesale is faster than picking subdirs.
