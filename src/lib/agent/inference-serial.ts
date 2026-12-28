// src/lib/agent/inference-serial.ts
// Phase H §5: ONE SHARED LLM, SEQUENTIAL INFERENCE (global concurrency = 1).
//
// A tiny process-wide semaphore guaranteeing that AT MOST ONE model inference
// runs at a time across all users/requests. No new service, queue, or
// database — just a promise chain (the smallest existing mechanism).
//
// Guarantees:
//   - No concurrent inference for different users.
//   - No per-user / per-role model instances.
//   - Bounded waiting with a deadline (cancel + propagate, never hang).
//   - Error propagation from the running task to the waiter that triggered it.
//
// Cross-replica note (C1-class): this serializes within one process. A
// multi-replica deployment needs a shared coordinator — a tracked follow-up.
// The single shared model itself (one Ollama endpoint) is the global
// constraint; this enforces the application side of it.

export interface RunOptions {
  /** Wait this long to acquire the slot before giving up. */
  timeoutMs?: number;
  /** Abort signal for cancellation. */
  signal?: AbortSignal;
}

export interface InferenceGate {
  /**
   * Run `task` with global serialization. Returns the task's result.
   * Throws if the deadline is exceeded or the signal aborts.
   */
  run<T>(task: () => Promise<T>, opts?: RunOptions): Promise<T>;
  /** Number of waiters currently queued (for observability/tests). */
  queued(): number;
  /** Whether a task is currently running. */
  active(): boolean;
  /** Test-only: reset the chain. */
  reset(): void;
}

export function createInferenceGate(): InferenceGate {
  let chain: Promise<unknown> = Promise.resolve();
  let running = false;
  let waiting = 0;

  const gate: InferenceGate = {
    run(task, opts = {}) {
      const timeoutMs = opts.timeoutMs ?? 30_000;
      const signal = opts.signal;

      // Cancellation BEFORE enqueuing: an already-aborted request must not
      // occupy the shared chain (no zombie execution) and must not touch the
      // wait counter (F4 repair).
      if (signal?.aborted) {
        return Promise.reject(new Error("aborted before inference"));
      }

      waiting++;
      let settled = false;
      const settle = () => {
        if (!settled) {
          settled = true;
          waiting--;
        }
      };
      const previous = chain;

      // The chain slot: when the task's turn arrives, check cancellation one
      // more time before actually running (an abort while waiting must not
      // turn into a zombie execution on the shared model).
      const attempt = previous
        .catch(() => {
          // A prior failure must not poison the chain.
        })
        .then(async () => {
          if (signal?.aborted) {
            settle();
            throw new Error("aborted while waiting for inference");
          }
          running = true;
          try {
            return await task();
          } finally {
            running = false;
            settle();
          }
        });

      // Re-bind the chain to the serialized attempt (settled exactly once).
      chain = attempt.catch(() => undefined);

      // Deadline + abort for the CALLER only: the chain keeps running to
      // completion (bounded by the model itself); we stop waiting.
      const timeout = new Promise<never>((_, reject) => {
        const t = setTimeout(() => reject(new Error("inference wait deadline exceeded")), timeoutMs);
        signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            reject(new Error("aborted while waiting for inference"));
          },
          { once: true },
        );
      });

      // Race the serialized attempt against the deadline/abort.
      return Promise.race([attempt, timeout]);
    },

    queued() {
      return waiting;
    },
    active() {
      return running;
    },
    reset() {
      chain = Promise.resolve();
      running = false;
      waiting = 0;
    },
  };
  return gate;
}

/** The single shared, process-wide inference gate (concurrency = 1). */
export const inferenceGate = createInferenceGate();
