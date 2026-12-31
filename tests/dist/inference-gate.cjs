"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/lib/agent/inference-serial.ts
var inference_serial_exports = {};
__export(inference_serial_exports, {
  createInferenceGate: () => createInferenceGate,
  inferenceGate: () => inferenceGate
});
module.exports = __toCommonJS(inference_serial_exports);
function createInferenceGate() {
  let chain = Promise.resolve();
  let running = false;
  let waiting = 0;
  const gate = {
    run(task, opts = {}) {
      const timeoutMs = opts.timeoutMs ?? 3e4;
      const signal = opts.signal;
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
      const attempt = previous.catch(() => {
      }).then(async () => {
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
      chain = attempt.catch(() => void 0);
      const timeout = new Promise((_, reject) => {
        const t = setTimeout(() => reject(new Error("inference wait deadline exceeded")), timeoutMs);
        signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            reject(new Error("aborted while waiting for inference"));
          },
          { once: true }
        );
      });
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
    }
  };
  return gate;
}
var inferenceGate = createInferenceGate();
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createInferenceGate,
  inferenceGate
});
