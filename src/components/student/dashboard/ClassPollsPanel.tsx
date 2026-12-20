"use client";

/**
 * ClassPollsPanel — poll capability for the CR/ICR coordinator page.
 *
 * The CR creates polls (anonymous or normal) that land in the class room;
 * students vote from the same panel when they open their class coordinator
 * page (or we can mount this on the student side later). One component,
 * two audiences:
 *   - coordinator (isCoord): "New poll" composer + manage (close)
 *   - student member: vote on open polls
 *
 * Overview (read from /api/class-polls?groupId=…):
 *   - Anonymous poll → option counts + percentages only ("how many members
 *     voted"), no voter identity.
 *   - Normal poll    → who-voted-what breakdown (voter list), plus counts
 *     + percentages. Voters who kept their individual ballot anonymous
 *     (per-vote flag) are excluded from the "who" list but still count in
 *     the totals.
 *
 * No new page: mounted inside the existing /student/coordinator page.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import {
  Check,
  ChevronDown,
  Clock,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  Timer,
  Trash2,
  Users,
  X,
} from "lucide-react";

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
}
interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  totalVotes: number;
  anonymous: boolean;
  status: string;
  closesAt: string | null;
  createdBy: string;
  createdRole: string | null;
  createdAt: string;
  myVote: number | null;
  voters: VoterRow[] | null;
}

export function ClassPollsPanel(props: {
  groupId: string;
  isCoord: boolean;
}) {
  const { groupId, isCoord } = props;
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Composer state (CR only)
  const [composing, setComposing] = useState(false);
  const [question, setQuestion] = useState("");
  const [opt1, setOpt1] = useState("");
  const [opt2, setOpt2] = useState("");
  const [extraOpts, setExtraOpts] = useState<string[]>([]);
  const [anonPoll, setAnonPoll] = useState(false);
  const [closeAt, setCloseAt] = useState("");
  const [posting, setPosting] = useState(false);
  const [postMsg, setPostMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Per-poll expanded state
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!groupId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(
        `/api/class-polls?groupId=${encodeURIComponent(groupId)}&includeVotes=1`,
        { headers: getAuthHeaders(), cache: "no-store" },
      );
      const d = await res.json();
      if (d.success) setPolls(d.data?.polls ?? []);
      else setLoadError(d?.error?.message ?? "Could not load polls.");
    } catch {
      setLoadError("Network error loading polls.");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createPoll() {
    if (!question.trim() || !opt1.trim() || !opt2.trim() || posting) return;
    const options = [opt1, opt2, ...extraOpts]
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (options.length < 2) return;
    setPosting(true);
    setPostMsg(null);
    try {
      const res = await fetch("/api/class-polls", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(),
          options,
          anonymous: anonPoll,
          groupId,
          closesAt: closeAt ? new Date(closeAt).toISOString() : null,
        }),
      });
      const d = await res.json();
      if (d.success) {
        setPostMsg({ ok: true, text: "Poll posted to the class room." });
        setQuestion(""); setOpt1(""); setOpt2(""); setExtraOpts([]);
        setAnonPoll(false); setCloseAt(""); setComposing(false);
        void load();
      } else {
        setPostMsg({ ok: false, text: d?.error?.message ?? "Could not post the poll." });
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
    if (!confirm(`Close poll "${poll.question}"? Students can no longer vote.`)) return;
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

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-3 text-xs text-text-muted">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading class polls…
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Composer (CR only) */}
      {isCoord && (
        <div className="rounded-xl border border-border bg-bg-base p-3 space-y-3">
          <button
            type="button"
            onClick={() => setComposing((v) => !v)}
            className="flex w-full items-center justify-between text-sm font-semibold text-text-primary"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-action-primary" /> New poll
            </span>
            <ChevronDown className={`h-4 w-4 transition ${composing ? "rotate-180" : ""}`} />
          </button>

          {composing && (
            <div className="space-y-2.5">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={200}
                placeholder="Ask your class something… (min 4 chars)"
                className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <input value={opt1} onChange={(e) => setOpt1(e.target.value)} maxLength={80}
                  placeholder="Option 1"
                  className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary" />
                <input value={opt2} onChange={(e) => setOpt2(e.target.value)} maxLength={80}
                  placeholder="Option 2"
                  className="w-full rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary" />
              </div>
              {/* Extra options (up to 8 more) */}
              {extraOpts.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <input value={o}
                    onChange={(e) => setExtraOpts(extraOpts.map((x, j) => (j === i ? e.target.value : x)))}
                    maxLength={80}
                    placeholder={`Option ${i + 3}`}
                    className="flex-1 rounded-lg border border-border bg-bg-base p-2 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary" />
                  <button type="button" onClick={() => setExtraOpts(extraOpts.filter((_, j) => j !== i))}
                    className="rounded-lg p-2 text-text-muted hover:text-action-danger" aria-label="Remove option">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {extraOpts.length < 8 && (
                <button type="button"
                  onClick={() => setExtraOpts([...extraOpts, ""])}
                  className="text-[11px] font-medium text-action-primary hover:underline">
                  + Add option
                </button>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-[11px] text-text-muted">
                  <input type="checkbox" checked={anonPoll} onChange={(e) => setAnonPoll(e.target.checked)}
                    className="rounded border-border" />
                  <EyeOff className="h-3 w-3" /> Anonymous poll (hide who voted what)
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-text-muted">
                  <Timer className="h-3 w-3" />
                  <input type="datetime-local" value={closeAt}
                    onChange={(e) => setCloseAt(e.target.value)}
                    className="rounded border border-border bg-bg-base p-1 text-[11px] text-text-primary" />
                </label>
              </div>

              <button
                type="button"
                onClick={() => void createPoll()}
                disabled={posting || !question.trim() || !opt1.trim() || !opt2.trim()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-action-primary py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Post poll to class
              </button>
              {postMsg && (
                <p className={`text-[11px] font-medium ${postMsg.ok ? "text-emerald-600" : "text-rose-600"}`}>
                  {postMsg.text}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {loadError && (
        <div className="flex items-center gap-1.5 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">
          <X className="h-3.5 w-3.5" /> {loadError}
        </div>
      )}

      {/* Poll list */}
      {polls.length === 0 && !loadError ? (
        <p className="text-xs italic text-text-muted">No polls yet.{isCoord ? " Post the first one above." : ""}</p>
      ) : (
        <div className="space-y-2.5">
          {polls.map((poll) => {
            const open = openId === poll.id;
            const isOpen = poll.status === "open";
            const isMine = isCoord;
            return (
              <div key={poll.id} className="rounded-xl border border-border bg-bg-base p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {poll.anonymous && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-600">
                          <EyeOff className="h-2.5 w-2.5" /> Anonymous
                        </span>
                      )}
                      {isOpen ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                          <Clock className="h-2.5 w-2.5" /> Open
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-500/10 px-2 py-0.5 text-[10px] font-semibold text-text-muted">
                          <Lock className="h-2.5 w-2.5" /> Closed
                        </span>
                      )}
                      {poll.closesAt && isOpen && (
                        <span className="text-[10px] text-text-muted">closes {new Date(poll.closesAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-text-primary">{poll.question}</p>
                    <p className="text-[10px] text-text-muted">
                      by {poll.createdBy}{poll.createdRole ? ` · ${poll.createdRole}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {isMine && isOpen && (
                      <button type="button" onClick={() => closePoll(poll)}
                        title="Close poll"
                        className="rounded-lg p-1.5 text-text-muted hover:bg-bg-base hover:text-action-danger">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button type="button" onClick={() => setOpenId(open ? null : poll.id)}
                      className="rounded-lg p-1.5 text-text-muted hover:bg-bg-base" aria-label="Toggle details">
                      <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                </div>

                {/* Tally: counts + percentages (always shown — "how many members voted") */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-text-muted">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" /> {poll.totalVotes} vote{poll.totalVotes === 1 ? "" : "s"}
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
                          <span className={`text-text-primary ${isVoted ? "font-semibold text-emerald-600" : ""}`}>
                            {o.label} {isVoted && "✓"}
                          </span>
                          <span className="text-[11px] text-text-muted">{o.pct}% ({o.count})</span>
                        </div>
                        {/* Bar */}
                        <div className="h-1.5 overflow-hidden rounded-full bg-border">
                          <div
                            className={`h-full rounded-full ${isVoted ? "bg-emerald-500" : "bg-action-primary"}`}
                            style={{ width: `${o.pct}%` }}
                          />
                        </div>
                        {/* Vote buttons (open polls only) */}
                        {isOpen && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => vote(poll, o.index, false)}
                              className="rounded-md px-2 py-0.5 text-[10px] font-medium text-action-primary hover:bg-bg-base"
                            >
                              Vote
                            </button>
                            <button
                              type="button"
                              onClick={() => vote(poll, o.index, true)}
                              className="rounded-md px-2 py-0.5 text-[10px] font-medium text-violet-500 hover:bg-bg-base"
                              title="Keep this ballot anonymous"
                            >
                              Vote anonymously
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Per-voter breakdown (normal polls only; hidden on anonymous) */}
                {open && !poll.anonymous && poll.voters && poll.voters.length > 0 && (
                  <div className="rounded-lg bg-bg-base p-2.5">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                      Who voted what
                    </p>
                    <ul className="max-h-40 space-y-1 overflow-y-auto">
                      {poll.voters.map((v, i) => (
                        <li key={i} className="flex items-center justify-between text-[11px]">
                          <span className="truncate text-text-primary">
                            {v.name}
                            {v.roll && <span className="ml-1 text-text-muted">({v.roll})</span>}
                          </span>
                          <span className="shrink-0 rounded bg-bg-base px-1.5 py-0.5 text-[10px] text-text-muted">
                            {v.optionLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {open && !poll.anonymous && (!poll.voters || poll.voters.length === 0) && (
                  <div className="rounded-lg bg-bg-base p-2.5 text-[11px] italic text-text-muted">
                    No votes recorded yet.
                  </div>
                )}
                {open && poll.anonymous && (
                  <div className="rounded-lg bg-violet-500/5 p-2.5 text-[11px] text-violet-700">
                    Anonymous poll — individual votes are hidden. Counts above reflect the full tally.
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
