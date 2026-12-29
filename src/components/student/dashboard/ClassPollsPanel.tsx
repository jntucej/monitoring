"use client";

/**
 * ClassPollsPanel — poll capability for the CR/ICR coordinator page,
 * built on HeroUI primitives (Select, Switch, Badge, Spinner, Tooltip,
 * Input) for a polished, advanced surface. No new page: mounted inside the
 * existing /student/coordinator page.
 *
 * Poll types (the CR picks one when creating):
 *   - class_period_interest : "is the class interested in X time-slot?"
 *   - event_interest        : "does the class want to organise/attend Y?"
 *   - general               : anything else
 *
 * Two anonymity layers:
 *   - ANONYMOUS POLL (set by the CR): students only ever see counts +
 *     percentages ("how many members voted"). Internally, staff
 *     (faculty/HOD/admin/…) see the full who-voted-what breakdown with
 *     each ballot's anonymous flag — "anonymous from outside, we know
 *     internally."
 *   - PER-VOTE ANONYMOUS BALLOT (opted per vote, even on a normal poll):
 *     the ballot still counts toward the totals, but the voter is
 *     excluded from the student-visible who-list; staff still see it,
 *     marked "an".
 *
 * Records: CSV export lane (GET /api/class-polls/[id]/csv) — header block
 * + option tally + one row per voter (name, roll, option, anon flag,
 * timestamp) for the CR to share with the faculty writer.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Chip as HeroChip,
  Input as HeroInput,
  Select as HeroSelect,
  Spinner,
  Switch as HeroSwitch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@heroui/react";
import { getAuthHeaders, cn } from "@/lib/utils";
import {
  Check,
  ChevronDown,
  Clock,
  Download,
  Eye,
  EyeOff,
  ListFilter,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Select as UiSelect, type SelectOption } from "@/components/ui/select";

const POLL_TYPES = [
  { value: "class_period_interest", label: "Class period interest" },
  { value: "event_interest", label: "Event interest" },
  { value: "general", label: "General" },
];

const POLL_TYPE_LABEL: Record<string, string> = {
  class_period_interest: "Class period interest",
  event_interest: "Event interest",
  general: "General",
};

interface PollOption {
  label: string;
  index: number;
  count: number;
  pct: number;
}
interface VoterRow {
  name: string;
  optionLabel: string;
  roll: string | null;
  anonymousBallot: boolean;
}
interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  totalVotes: number;
  anonymous: boolean;
  type: string;
  status: string;
  closesAt: string | null;
  createdBy: string;
  createdRole: string | null;
  createdAt: string;
  myVote: number | null;
  voters: VoterRow[] | null;
  staffView: boolean;
  csv: string;
}

export function ClassPollsPanel(props: {
  groupId: string;
  isCoord: boolean;
  /** When true the composer gains a target-class picker + multi-class fan-out
   *  (POST /api/class-polls/batch) for faculty/admin. */
  allowMultiClass?: boolean;
}) {
  const { groupId, isCoord, allowMultiClass } = props;
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isStaffView, setIsStaffView] = useState(false);

  // Composer
  const [composing, setComposing] = useState(false);
  const [question, setQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [extraOpts, setExtraOpts] = useState<string[]>([]);
  const [anonPoll, setAnonPoll] = useState(false);
  const [pollType, setPollType] = useState<string>("class_period_interest");
  const [closeAt, setCloseAt] = useState("");
  const [posting, setPosting] = useState(false);
  const [postMsg, setPostMsg] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  // Multi-class target picker (staff/faculty fan-out).
  const [targetClasses, setTargetClasses] = useState<
    { id: string; name: string; department: string; hasCR: boolean }[]
  >([]);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  // Load target classes for the multi-class picker (staff/faculty only).
  useEffect(() => {
    if (!allowMultiClass) return;
    let cancelled = false;
    fetch("/api/class-polls?classes=1", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((b) => {
        if (cancelled) return;
        setTargetClasses(
          (b?.data?.classes ?? []).map(
            (c: {
              id: string;
              name: string;
              department: string;
              year: number;
              section: string;
              hasCR: boolean;
            }) => ({
              id: c.id,
              name: c.name,
              department: c.department,
              hasCR: c.hasCR,
            }),
          ),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [allowMultiClass]);

  const load = useCallback(async () => {
    if (!groupId) {
      // Staff lane (no own class scope): show polls across selected target
      // classes so they "see what's happening" after posting.
      if (allowMultiClass) {
        const ids = selectedClassIds;
        if (ids.length === 0) {
          setPolls([]);
          setLoading(false);
          return;
        }
        setLoading(true);
        setLoadError(null);
        try {
          const results = await Promise.all(
            ids.map((classId) =>
              fetch(
                `/api/class-polls?groupId=${encodeURIComponent(classId)}&includeVotes=1`,
                {
                  headers: getAuthHeaders(),
                  cache: "no-store",
                },
              ).then((r) => r.json()),
            ),
          );
          const all: Poll[] = [];
          for (const d of results) {
            if (d?.success) {
              for (const p of (d.data?.polls ?? []) as Poll[]) {
                all.push({ ...p, staffView: true });
              }
            }
          }
          all.sort((a, b) =>
            (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
          );
          setPolls(all.slice(0, 50));
        } catch {
          setLoadError("Network error loading polls.");
        } finally {
          setLoading(false);
        }
        return;
      }
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(
        `/api/class-polls?groupId=${encodeURIComponent(groupId)}&includeVotes=1`,
        { headers: getAuthHeaders(), cache: "no-store" },
      );
      const d = await res.json();
      if (d.success) {
        setPolls(d.data?.polls ?? []);
        setIsStaffView(Boolean(d.data?.isStaffView));
      } else setLoadError(d?.error?.message ?? "Could not load polls.");
    } catch {
      setLoadError("Network error loading polls.");
    } finally {
      setLoading(false);
    }
  }, [groupId, allowMultiClass, selectedClassIds]);

  useEffect(() => {
    void load();
  }, [load]);

  const optionCount = useMemo(
    () => 2 + extraOpts.filter((o) => o.trim()).length,
    [extraOpts],
  );

  async function createPoll() {
    const options = [opt1, opt2, ...extraOpts]
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (!question.trim() || options.length < 2 || posting) return;
    setPosting(true);
    setPostMsg(null);
    try {
      // Multi-class fan-out (staff/faculty): post to every selected class.
      if (allowMultiClass && selectedClassIds.length > 1) {
        const res = await fetch("/api/class-polls/batch", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            question: question.trim(),
            options,
            anonymous: anonPoll,
            type: pollType,
            classIds: selectedClassIds,
            closesAt: closeAt ? new Date(closeAt).toISOString() : null,
          }),
        });
        const d = await res.json();
        if (d.success) {
          const skipped = (d.data?.results ?? []).filter(
            (r: { posted: boolean }) => !r.posted,
          ).length;
          setPostMsg({
            ok: true,
            text: `Posted to ${d.data?.posted ?? 0} of ${d.data?.total ?? 0} classes${skipped ? ` (${skipped} had no class room yet)` : ""}.`,
          });
          setQuestion("");
          setOpt1("");
          setOpt2("");
          setExtraOpts([]);
          setAnonPoll(false);
          setCloseAt("");
          setSelectedClassIds([]);
          setComposing(false);
          void load();
        } else {
          setPostMsg({
            ok: false,
            text: d?.error?.message ?? "Could not post the poll.",
          });
        }
        setPosting(false);
        return;
      }
      const res = await fetch("/api/class-polls", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          options,
          anonymous: anonPoll,
          type: pollType,
          groupId:
            allowMultiClass && selectedClassIds.length === 1
              ? undefined
              : groupId,
          classIds:
            allowMultiClass && selectedClassIds.length === 1
              ? selectedClassIds
              : undefined,
          closesAt: closeAt ? new Date(closeAt).toISOString() : null,
        }),
      });
      const d = await res.json();
      if (d.success) {
        setPostMsg({ ok: true, text: "Poll posted to the class room." });
        setQuestion("");
        setOpt1("");
        setOpt2("");
        setExtraOpts([]);
        setAnonPoll(false);
        setCloseAt("");
        setComposing(false);
        void load();
      } else {
        setPostMsg({
          ok: false,
          text: d?.error?.message ?? "Could not post the poll.",
        });
      }
    } catch {
      setPostMsg({ ok: false, text: "Network error." });
    } finally {
      setPosting(false);
    }
  }

  async function vote(poll: Poll, optionIdx: number, voterAnon: boolean) {
    try {
      await fetch(`/api/class-polls/${poll.id}/vote`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ optionIdx, anonymous: voterAnon }),
      });
      void load();
    } catch {
      /* silent */
    }
  }

  async function closePoll(poll: Poll) {
    if (!confirm(`Close poll "${poll.question}"? Students can no longer vote.`))
      return;
    try {
      await fetch(`/api/class-polls/${poll.id}/close`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: "{}",
      });
      void load();
    } catch {
      /* silent */
    }
  }

  function exportCsv(poll: Poll) {
    // The CSV lane is authenticated; open in a new tab with credentials.
    window.open(poll.csv, "_blank");
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-6 text-xs text-text-muted">
        <Spinner size="sm" /> Loading class polls…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Composer (CR only) */}
      {isCoord && (
        <div className="surface-card space-y-3 p-4">
          <button
            type="button"
            onClick={() => setComposing((v) => !v)}
            className="flex w-full items-center justify-between text-sm font-semibold text-text-primary"
          >
            <span className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Plus className="h-3.5 w-3.5" />
              </span>
              New poll
            </span>
            <ChevronDown
              className={`h-4 w-4 text-text-muted transition ${composing ? "rotate-180" : ""}`}
            />
          </button>

          {composing && (
            <div className="space-y-3">
              <HeroInput
                placeholder="What should the class decide?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={200}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <HeroInput
                  placeholder="Option 1 (e.g. Monday 9–10)"
                  value={opt1}
                  onChange={(e) => setOpt1(e.target.value)}
                  maxLength={80}
                />
                <HeroInput
                  placeholder="Option 2 (e.g. Monday 2–3)"
                  value={opt2}
                  onChange={(e) => setOpt2(e.target.value)}
                  maxLength={80}
                />
              </div>

              {extraOpts.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="flex-1">
                    <HeroInput
                      placeholder={`Option ${i + 3}`}
                      value={o}
                      onChange={(e) =>
                        setExtraOpts(
                          extraOpts.map((x, j) =>
                            j === i ? e.target.value : x,
                          ),
                        )
                      }
                      maxLength={80}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExtraOpts(extraOpts.filter((_, j) => j !== i))
                    }
                    className="mt-1.5 rounded-lg p-1.5 text-text-muted hover:bg-bg-base hover:text-action-danger"
                    aria-label="Remove option"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {extraOpts.length < 8 && (
                <button
                  type="button"
                  onClick={() => setExtraOpts([...extraOpts, ""])}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  + Add option
                </button>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1 block text-xs font-medium text-text-secondary">
                    Poll type
                  </span>
                  <UiSelect
                    options={POLL_TYPES as SelectOption[]}
                    value={pollType}
                    onChange={(v) => setPollType(v || "general")}
                    aria-label="Poll type"
                  />
                </div>
                <div>
                  <span className="mb-1 block text-xs font-medium text-text-secondary">
                    Optional close time
                  </span>
                  <HeroInput
                    type="datetime-local"
                    value={closeAt}
                    onChange={(e) => setCloseAt(e.target.value)}
                    aria-label="Close time"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-bg-base p-3">
                <div className="flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-violet-500" />
                  <div>
                    <p className="text-xs font-semibold text-text-primary">
                      Anonymous poll
                    </p>
                    <p className="text-[10px] text-text-muted">
                      Students see only counts + percentages. Staff see the full
                      record internally.
                    </p>
                  </div>
                </div>
                <HeroSwitch isSelected={anonPoll} onChange={setAnonPoll}>
                  <HeroSwitch.Control />
                  <HeroSwitch.Thumb />
                </HeroSwitch>
              </div>

              {/* Target-class picker (staff/faculty multi-class fan-out) */}
              {allowMultiClass && targetClasses.length > 0 && (
                <div className="rounded-lg bg-bg-base p-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setClassPickerOpen((v) => !v)}
                      className="flex items-center gap-2 text-xs font-semibold text-text-primary"
                    >
                      <Users className="h-3.5 w-3.5 text-accent" />
                      Target classes ({selectedClassIds.length})
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-text-muted transition ${classPickerOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    {selectedClassIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedClassIds([])}
                        className="text-[10px] font-medium text-text-muted hover:text-action-danger"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[10px] text-text-muted">
                    Select one or more classes to post this poll to. Each
                    class's CR is notified when you post.
                  </p>
                  {classPickerOpen && (
                    <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                      {targetClasses.map((c) => {
                        const checked = selectedClassIds.includes(c.id);
                        return (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedClassIds((ids) =>
                                  checked
                                    ? ids.filter((x) => x !== c.id)
                                    : [...ids, c.id],
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                checked
                                  ? "bg-accent/10 text-accent"
                                  : "text-text-primary hover:bg-bg-raised"
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                <span
                                  className={`h-2 w-2 rounded-full ${checked ? "bg-accent" : "bg-border"}`}
                                />
                                {c.name}
                                {c.department && (
                                  <span className="text-[10px] text-text-muted">
                                    ({c.department})
                                  </span>
                                )}
                              </span>
                              {c.hasCR && (
                                <span className="rounded bg-emerald-500/10 px-1 text-[9px] font-semibold text-emerald-600">
                                  CR active
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => void createPoll()}
                disabled={
                  posting ||
                  !question.trim() ||
                  optionCount < 2 ||
                  (allowMultiClass && selectedClassIds.length === 0)
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent py-2.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                {posting ? (
                  <Spinner size="sm" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {allowMultiClass
                  ? selectedClassIds.length > 0
                    ? selectedClassIds.length > 1
                      ? `Post to ${selectedClassIds.length} classes`
                      : "Post to selected class"
                    : "Pick a target class to post"
                  : "Post poll to class"}
              </button>
              {postMsg && (
                <p
                  className={`text-[11px] font-medium ${postMsg.ok ? "text-emerald-600" : "text-rose-600"}`}
                >
                  {postMsg.text}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {loadError && (
        <div className="flex items-center gap-1.5 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
          <X className="h-3.5 w-3.5" /> {loadError}
        </div>
      )}

      {/* Poll list */}
      {polls.length === 0 && !loadError ? (
        <p className="text-xs italic text-text-muted">
          No polls yet.{isCoord ? " Post the first one above." : ""}
        </p>
      ) : (
        <div className="space-y-3">
          {polls.map((poll) => {
            const open = openId === poll.id;
            const isOpen = poll.status === "open";
            const typeLabel =
              POLL_TYPE_LABEL[poll.type ?? "general"] ?? poll.type;
            // Student-visible who-list: normal polls always; anonymous polls
            // only in a staff view (where ballots are flagged "an").
            const showVoters =
              poll.voters &&
              poll.voters.length > 0 &&
              (!poll.anonymous || isStaffView || poll.staffView);
            return (
              <div key={poll.id} className="surface-card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <HeroChip variant="soft" color="accent" size="sm">
                        <ListFilter className="mr-1 h-3 w-3" />
                        {typeLabel}
                      </HeroChip>
                      {poll.anonymous && (
                        <HeroChip variant="soft" color="default" size="sm">
                          <EyeOff className="mr-1 h-3 w-3" /> Anonymous
                        </HeroChip>
                      )}
                      {isOpen ? (
                        <HeroChip variant="primary" color="success" size="sm">
                          <Clock className="mr-1 h-3 w-3" /> Open
                        </HeroChip>
                      ) : (
                        <HeroChip variant="secondary" color="default" size="sm">
                          Closed
                        </HeroChip>
                      )}
                      {poll.closesAt && isOpen && (
                        <span className="text-[10px] text-text-muted">
                          closes{" "}
                          {new Date(poll.closesAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-text-primary">
                      {poll.question}
                    </p>
                    <p className="text-[10px] text-text-muted">
                      by {poll.createdBy}
                      {poll.createdRole ? ` · ${poll.createdRole}` : ""} ·{" "}
                      {new Date(poll.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {/* CSV export (CR + staff) */}
                    {(isCoord || isStaffView) && (
                      <Tooltip>
                        <TooltipTrigger>
                          <button
                            type="button"
                            onClick={() => exportCsv(poll)}
                            className="rounded-lg p-1.5 text-text-muted hover:bg-bg-base hover:text-accent"
                            aria-label="Export CSV record"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>
                          CSV record (for the faculty writer)
                        </TooltipContent>
                      </Tooltip>
                    )}
                    {isCoord && isOpen && (
                      <Tooltip>
                        <TooltipTrigger>
                          <button
                            type="button"
                            onClick={() => closePoll(poll)}
                            className="rounded-lg p-1.5 text-text-muted hover:bg-bg-base hover:text-action-danger"
                            aria-label="Close poll"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Close poll</TooltipContent>
                      </Tooltip>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenId(open ? null : poll.id)}
                      className="rounded-lg p-1.5 text-text-muted hover:bg-bg-base"
                      aria-label="Toggle details"
                    >
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 transition",
                          open && "rotate-180",
                        )}
                      />
                    </button>
                  </div>
                </div>

                {/* Tally: counts + percentages — always visible */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-text-muted">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" /> {poll.totalVotes} vote
                      {poll.totalVotes === 1 ? "" : "s"}
                    </span>
                    {poll.myVote !== null && (
                      <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-600">
                        <Check className="h-3 w-3" /> You voted
                      </span>
                    )}
                  </div>
                  {poll.options.map((o) => {
                    const isVoted = poll.myVote === o.index;
                    return (
                      <div key={o.index} className="space-y-0.5">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={cn(
                              "text-text-primary",
                              isVoted && "font-semibold text-emerald-600",
                            )}
                          >
                            {o.label} {isVoted && "✓"}
                          </span>
                          <span className="text-[11px] tabular-nums text-text-muted">
                            {o.pct}% · {o.count}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-border">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              isVoted ? "bg-emerald-500" : "bg-accent",
                            )}
                            style={{ width: `${o.pct}%` }}
                          />
                        </div>
                        {isOpen && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => vote(poll, o.index, false)}
                              className="rounded-md px-2 py-0.5 text-[10px] font-medium text-accent hover:bg-bg-base"
                            >
                              Vote
                            </button>
                            <Tooltip>
                              <TooltipTrigger>
                                <button
                                  type="button"
                                  onClick={() => vote(poll, o.index, true)}
                                  className="rounded-md px-2 py-0.5 text-[10px] font-medium text-violet-500 hover:bg-bg-base"
                                >
                                  Vote anonymously
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>
                                Your ballot counts toward the totals but you
                                stay off the who-list.
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Per-voter breakdown */}
                {open && showVoters && (
                  <div className="rounded-lg bg-bg-base p-2.5">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                      {poll.anonymous && (isStaffView || poll.staffView) ? (
                        <>
                          <Eye className="h-3 w-3 text-amber-500" /> Who voted
                          what{" "}
                          <HeroChip variant="soft" color="warning" size="sm">
                            staff internal
                          </HeroChip>
                        </>
                      ) : (
                        "Who voted what"
                      )}
                    </p>
                    <ul className="max-h-44 space-y-1 overflow-y-auto">
                      {poll.voters!.map((v, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="flex items-center gap-1 truncate text-text-primary">
                            {v.name}
                            {v.roll && (
                              <span className="text-text-muted">
                                ({v.roll})
                              </span>
                            )}
                            {v.anonymousBallot && (
                              <span className="rounded bg-violet-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-violet-600">
                                anon
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 rounded bg-bg-base px-1.5 py-0.5 text-[10px] text-text-muted">
                            {v.optionLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {open &&
                  !poll.anonymous &&
                  (!poll.voters || poll.voters.length === 0) && (
                    <div className="rounded-lg bg-bg-base p-2.5 text-[11px] italic text-text-muted">
                      No votes recorded yet.
                    </div>
                  )}
                {open && poll.anonymous && !(isStaffView || poll.staffView) && (
                  <div className="rounded-lg bg-violet-500/5 p-2.5 text-[11px] text-violet-700">
                    Anonymous poll — individual ballots are hidden from
                    students. Counts above are the full tally. Staff can open
                    the internal record.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
