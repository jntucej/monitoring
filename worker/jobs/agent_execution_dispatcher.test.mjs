// worker/jobs/agent_execution_dispatcher.test.mjs
//
// Unit tests for the agent execution dispatcher (Phase 1 execution slice).
// Run with: node --test worker/jobs/agent_execution_dispatcher.test.mjs
//
// Uses a mock pg pool — no database, no services. Locks the dispatcher
// contract:
//   - claims QUEUED executions with FOR UPDATE SKIP LOCKED,
//   - drives queued → starting → running → completed,
//   - honours cancellation intent (desired_state='cancelling') before work,
//   - fails an execution whose tool-call budget is exhausted,
//   - recovers stuck executions past the window,
//   - returns processed=false on an empty queue.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { claimAndRun, recoverStuck } from "./agent_execution_dispatcher.js";

/**
 * Minimal mock pool. `handlers` maps a SQL substring → result. Each call is
 * recorded so tests can assert the dispatcher issued the right statements.
 */
function mockPool(handlers) {
  const calls = [];
  const eventTypes = [];
  const respond = (sql) => {
    for (const [key, value] of Object.entries(handlers)) {
      if (sql.includes(key)) {
        return typeof value === "function" ? value(sql) : value;
      }
    }
    return { rows: [], rowCount: 0 };
  };
  const client = {
    query: async (sql, params) => {
      calls.push(sql);
      // Capture event_type (the 3rd bind param of the event INSERT) so tests
      // can assert event kinds even though event_type is a bound parameter.
      if (/INSERT INTO public\.agent_execution_events/.test(sql) && Array.isArray(params)) {
        eventTypes.push(params[2]);
      }
      return respond(sql);
    },
    release: () => {},
  };
  return {
    calls,
    eventTypes,
    query: async (sql, params) => {
      calls.push(sql);
      if (/INSERT INTO public\.agent_execution_events/.test(sql) && Array.isArray(params)) {
        eventTypes.push(params[2]);
      }
      return respond(sql);
    },
    connect: async () => client,
  };
}

const CONFIG = { stuckRecoveryMinutes: 10, maxRuntimeMs: 0 };

const QUEUED_ROW = {
  id: "exec-1",
  agent_key: "orchestrator",
  agent_category: "role",
  initiated_by_user_id: "u-1",
  initiated_by_role: "sysadmin",
  budget_tool_calls: null,
  budget_runtime_ms: null,
  tool_calls_used: 0,
  single_use: false,
  parent_execution_id: null,
};

describe("agent execution dispatcher — claim + drive", () => {
  it("claims a queued execution and drives it to completed", async () => {
    const pool = mockPool({
      // The claim UPDATE ... RETURNING returns the queued row.
      "RETURNING id, agent_key": { rows: [QUEUED_ROW], rowCount: 1 },
      // desired_state re-check: not cancelling.
      "SELECT desired_state FROM public.agent_executions": { rows: [{ desired_state: "queued" }], rowCount: 1 },
      // seq MAX query.
      "COALESCE(MAX(seq), 0)": { rows: [{ next: "1" }], rowCount: 1 },
      // The final completion UPDATE.
      "SET observed_state = 'completed'": { rows: [], rowCount: 1 },
    });

    const did = await claimAndRun(pool, CONFIG);
    assert.equal(did, true);

    const all = pool.calls.join("\n");
    assert.match(all, /FOR UPDATE SKIP LOCKED/, "must claim with SKIP LOCKED");
    assert.match(all, /observed_state = 'starting'/, "must transition to starting");
    assert.match(all, /observed_state = 'running'/, "must transition to running");
    assert.match(all, /observed_state = 'completed'/, "must complete");
    assert.ok(
      pool.eventTypes.includes("state_change"),
      "must record state_change events",
    );
  });

  it("returns false on an empty queue", async () => {
    const pool = mockPool({
      "RETURNING id, agent_key": { rows: [], rowCount: 0 },
    });
    const did = await claimAndRun(pool, CONFIG);
    assert.equal(did, false);
  });

  it("honours cancellation intent before doing work", async () => {
    const pool = mockPool({
      "RETURNING id, agent_key": { rows: [QUEUED_ROW], rowCount: 1 },
      "SELECT desired_state FROM public.agent_executions": { rows: [{ desired_state: "cancelling" }], rowCount: 1 },
      "COALESCE(MAX(seq), 0)": { rows: [{ next: "1" }], rowCount: 1 },
      "SET observed_state = 'cancelled'": { rows: [], rowCount: 1 },
    });

    const did = await claimAndRun(pool, CONFIG);
    assert.equal(did, true);

    const all = pool.calls.join("\n");
    assert.match(all, /observed_state = 'cancelled'/, "must cancel, not complete");
    assert.doesNotMatch(all, /observed_state = 'completed'/, "must not complete a cancelled execution");
    assert.doesNotMatch(all, /observed_state = 'running'/, "must not start work on a cancelled execution");
  });

  it("fails an execution whose tool-call budget is exhausted", async () => {
    const pool = mockPool({
      "RETURNING id, agent_key": { rows: [{ ...QUEUED_ROW, budget_tool_calls: 2, tool_calls_used: 2 }], rowCount: 1 },
      "SELECT desired_state FROM public.agent_executions": { rows: [{ desired_state: "queued" }], rowCount: 1 },
      "COALESCE(MAX(seq), 0)": { rows: [{ next: "1" }], rowCount: 1 },
      "SET observed_state = 'failed'": { rows: [], rowCount: 1 },
    });

    const did = await claimAndRun(pool, CONFIG);
    assert.equal(did, true);

    const all = pool.calls.join("\n");
    assert.match(all, /BUDGET_EXHAUSTED/, "must record budget exhaustion");
    assert.match(all, /observed_state = 'failed'/, "must fail the execution");
    assert.doesNotMatch(all, /observed_state = 'completed'/, "must not complete an exhausted execution");
  });

  it("consumes a single-use execution on completion", async () => {
    const pool = mockPool({
      "RETURNING id, agent_key": { rows: [{ ...QUEUED_ROW, single_use: true }], rowCount: 1 },
      "SELECT desired_state FROM public.agent_executions": { rows: [{ desired_state: "queued" }], rowCount: 1 },
      "COALESCE(MAX(seq), 0)": { rows: [{ next: "1" }], rowCount: 1 },
      "SET observed_state = 'completed'": { rows: [], rowCount: 1 },
    });

    await claimAndRun(pool, CONFIG);
    const all = pool.calls.join("\n");
    // The completion UPDATE must set consumed_at for single_use rows.
    assert.match(all, /consumed_at/, "single-use completion must stamp consumed_at");
  });
});

describe("agent execution dispatcher — stuck recovery", () => {
  it("recovers executions stuck past the window", async () => {
    const pool = mockPool({
      "SET observed_state = 'failed'": { rows: [{ id: "stuck-1" }, { id: "stuck-2" }], rowCount: 2 },
    });
    const recovered = await recoverStuck(pool, CONFIG);
    assert.equal(recovered, 2);
    const sql = pool.calls[0];
    assert.match(sql, /starting', 'running'/, "must target active non-terminal states");
    assert.match(sql, /STUCK_RECOVERY/, "must tag the recovery");
  });

  it("recovers nothing when no execution is stuck", async () => {
    const pool = mockPool({
      "SET observed_state = 'failed'": { rows: [], rowCount: 0 },
    });
    const recovered = await recoverStuck(pool, CONFIG);
    assert.equal(recovered, 0);
  });
});