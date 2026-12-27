/**
 * Minimal JSON-over-HTTP helper for adapters. Injected `fetchImpl` keeps the
 * adapters unit-testable in the node environment without a live server.
 *
 * Never throws on HTTP error: returns a discriminated result so adapters can
 * map server-provided error codes/messages faithfully (and never fabricate).
 */
export interface JsonResult {
  ok: boolean;
  status: number;
  /** Parsed JSON body, or null when the body was not JSON. */
  body: any;
  /** Server error code/message when present, for faithful surfacing. */
  errorCode?: string;
  errorMessage?: string;
}

export interface JsonClient {
  post(path: string, body: unknown): Promise<JsonResult>;
}

export function createJsonClient(opts: {
  fetchImpl?: typeof fetch;
  getHeaders?: () => Record<string, string>;
  baseUrl?: string;
} = {}): JsonClient {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const getHeaders = opts.getHeaders ?? (() => ({}));

  return {
    async post(path: string, body: unknown): Promise<JsonResult> {
      let res: Response;
      try {
        res = await fetchImpl(`${opts.baseUrl ?? ""}${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getHeaders() },
          body: JSON.stringify(body),
        });
      } catch (e) {
        return {
          ok: false,
          status: 0,
          body: null,
          errorCode: "NETWORK_ERROR",
          errorMessage: e instanceof Error ? e.message : "Network error",
        };
      }
      const text = await res.text().catch(() => "");
        let parsed: any = null;
        if (text) {
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = null;
          }
        }
        return {
          ok: res.ok,
          status: res.status,
          body: parsed,
          errorCode: typeof parsed?.error === "string" ? parsed.error : undefined,
          errorMessage: typeof parsed?.message === "string" ? parsed.message : undefined,
        };
    },
  };
}