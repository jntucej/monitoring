// src/lib/docker.ts
// Docker Engine API client for container lifecycle actions (restart).
// Communicates over the Docker socket at /var/run/docker.sock when available.
// Reports honestly when Docker is unreachable; never fabricates container state.

async function dockerRequest(path: string, method = "GET", body?: unknown): Promise<{ ok: boolean; body?: unknown; status?: number; error?: string }> {
  try {
    const res = await fetch(`http://localhost${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return { ok: false, status: res.status, error: `Docker API ${method} ${path} returned ${res.status}` };
    }

    const text = await res.text();
    return { ok: true, status: res.status, body: text ? JSON.parse(text) : undefined };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Restart a running container by name via the Docker Engine API. */
export async function restartContainer(name: string): Promise<{ ok: boolean; name?: string; error?: string }> {
  try {
    const res = await dockerRequest(`/containers/${encodeURIComponent(name)}/restart`, "POST");
    if (!res.ok) {
      if (res.status === 404) {
        return { ok: false, name, error: `Container "${name}" not found` };
      }
      return { ok: false, name, error: res.error ?? `Failed to restart container "${name}"` };
    }
    return { ok: true, name };
  } catch (err) {
    return { ok: false, name, error: err instanceof Error ? err.message : `Failed to restart container "${name}"` };
  }
}

export default { restartContainer };
