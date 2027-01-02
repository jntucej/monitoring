// src/app/admin/external-mcp/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ExternalMcpManagement, type McpClient } from "@/components/mcp/ExternalMcpManagement";
import { McpToolVisibility, type McpTool } from "@/components/mcp/McpToolVisibility";
import { getAuthHeaders } from "@/lib/utils";

interface RoleContext {
  activeRoles: string[];
  assignments: string[];
  authorizedDepartments: string[];
}

const KNOWN_SCOPES = ["profile:read", "faculty:read", "academic:read", "student:academic:read"];

interface UserOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface KillSwitchState {
  disabled: boolean;
  reason?: string;
  disabledAt?: string;
  disabledBy?: string;
}

export default function ExternalMcpAdminPage() {
  const [clients, setClients] = useState<McpClient[]>([]);
  const [tools, setTools] = useState<McpTool[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [roleContext, setRoleContext] = useState<RoleContext>({
    activeRoles: [],
    assignments: [],
    authorizedDepartments: [],
  });
  const [killSwitchActive, setKillSwitchActive] = useState(false);
  const [killSwitchInfo, setKillSwitchInfo] = useState<KillSwitchState>({ disabled: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [grantClient, setGrantClient] = useState<McpClient | null>(null);
  const [grantAll, setGrantAll] = useState(true);
  const [grantSelected, setGrantSelected] = useState<string[]>([]);
  const [form, setForm] = useState({
    name: "",
    ownerId: "",
    redirectUris: "https://example.com/callback",
    scopes: ["student:academic:read"],
    toolGrantsAll: true,
    toolGrants: [] as string[],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = getAuthHeaders();
      const [clientsRes, toolsRes, contextRes, killRes, usersRes] = await Promise.all([
        fetch("/api/admin/external-mcp/clients", { headers }),
        fetch("/api/admin/external-mcp/tools", { headers }),
        fetch("/api/admin/external-mcp/context", { headers }),
        fetch("/api/admin/external-mcp/kill-switch", { headers }),
        fetch("/api/admin/users?limit=200", { headers }),
      ]);
      if (!clientsRes.ok || !toolsRes.ok || !contextRes.ok || !killRes.ok || !usersRes.ok) {
        throw new Error("Failed to load external MCP data");
      }
      const clientsJson = await clientsRes.json();
      const toolsJson = await toolsRes.json();
      const contextJson = await contextRes.json();
      const killJson = await killRes.json();
      const usersJson = await usersRes.json();

      setClients(clientsJson.data?.clients ?? clientsJson.clients ?? []);
      setTools(toolsJson.data?.tools ?? toolsJson.tools ?? []);
      const rawContext = contextJson.data ?? contextJson;
      setRoleContext({
        activeRoles: rawContext?.activeRoles ?? [],
        assignments: rawContext?.assignments ?? [],
        authorizedDepartments: rawContext?.authorizedDepartments ?? [],
      });
      const ks = killJson.data?.killSwitch ?? killJson.killSwitch ?? { disabled: false };
      setKillSwitchActive(Boolean(ks.disabled));
      setKillSwitchInfo(ks);
      setUsers((usersJson.users ?? []).map((u: any) => ({
        id: String(u.id),
        name: String(u.name ?? u.email ?? u.id),
        email: String(u.email ?? ""),
        role: String(u.role ?? ""),
      })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load external MCP data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runMutation = useCallback(
    async (fn: () => Promise<void>) => {
      try {
        await fn();
        await loadAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Mutation failed");
      }
    },
    [loadAll],
  );

  const createClient = useCallback(async () => {
    const headers = getAuthHeaders();
    const res = await fetch("/api/admin/external-mcp/clients", {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: form.name.trim(),
        ownerId: form.ownerId,
        redirectUris: form.redirectUris.split(",").map((s) => s.trim()).filter(Boolean),
        scopes: form.scopes,
        toolGrants: form.toolGrantsAll ? null : form.toolGrants,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message ?? json.message ?? "Registration failed");
    setCreatedSecret(json.data?.clientSecret ?? json.clientSecret ?? null);
    setForm((f) => ({ ...f, name: "" }));
    await loadAll();
  }, [form, loadAll]);

  const toggleKillSwitch = useCallback(async () => {
    const reason = window.prompt(
      killSwitchActive ? "Reason for disengaging kill switch:" : "Reason for engaging kill switch:",
      "admin action",
    );
    if (!reason) return;
    const headers = getAuthHeaders();
    const res = await fetch("/api/admin/external-mcp/kill-switch", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: killSwitchActive ? "disengage" : "engage",
        reason,
      }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      throw new Error(json.error?.message ?? json.message ?? "Kill switch update failed");
    }
    await loadAll();
  }, [killSwitchActive, loadAll]);

  const patchClient = useCallback(
    async (clientId: string, payload: Record<string, unknown>) => {
      const headers = getAuthHeaders();
      const res = await fetch("/api/admin/external-mcp/clients", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ clientId, ...payload }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error?.message ?? json.message ?? "Client update failed");
      }
    },
    [],
  );

  const openGrants = useCallback((client: McpClient) => {
    setGrantClient(client);
    if (client.toolGrants === null || client.toolGrants === undefined) {
      setGrantAll(true);
      setGrantSelected([]);
    } else {
      setGrantAll(false);
      setGrantSelected([...client.toolGrants]);
    }
  }, []);

  const saveGrants = useCallback(async () => {
    if (!grantClient) return;
    await runMutation(async () => {
      await patchClient(grantClient.clientId, {
        action: "update_grants",
        toolGrants: grantAll ? null : grantSelected,
      });
    });
    setGrantClient(null);
  }, [grantClient, grantAll, grantSelected, patchClient, runMutation]);

  if (loading) {
    return (
      <AuthGuard allowedRoles={["admin", "sysadmin"]}>
        <div className="mx-auto max-w-6xl px-4 py-6">Loading external MCP management…</div>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
        <h1 className="text-2xl font-bold">External MCP Management</h1>
        <p className="text-muted-foreground">
          Manage external MCP client connections, view available read-only tools,
          and monitor access. External MCP is strictly read-only — no write operations.
        </p>

        {error ? (
          <div className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : null}

        {createdSecret ? (
          <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <strong>Client secret (shown once):</strong> <code>{createdSecret}</code>
          </div>
        ) : null}

        <ExternalMcpManagement
          clients={clients}
          onRevoke={(id) =>
            runMutation(async () => {
              await patchClient(id, { action: "revoke", reason: "admin revocation" });
            })
          }
          onSuspend={(id) =>
            runMutation(async () => {
              await patchClient(id, { action: "suspend", reason: "admin suspension" });
            })
          }
          onKillSwitch={toggleKillSwitch}
          killSwitchActive={killSwitchActive}
        />

        {grantClient ? (
          <div className="rounded border p-4 space-y-3">
            <h3 className="font-semibold">Tool grants for {grantClient.name}</h3>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={grantAll}
                onChange={(e) => setGrantAll(e.target.checked)}
              />
              All tools allowed by scope (null grant)
            </label>
            {!grantAll ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {tools.map((tool) => (
                  <label key={tool.name} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={grantSelected.includes(tool.name)}
                      onChange={(e) =>
                        setGrantSelected((prev) =>
                          e.target.checked
                            ? [...prev, tool.name]
                            : prev.filter((name) => name !== tool.name),
                        )
                      }
                    />
                    <code>{tool.name}</code>
                  </label>
                ))}
              </div>
            ) : null}
            <div className="flex gap-2">
              <button className="rounded bg-blue-600 px-3 py-1 text-white" onClick={saveGrants}>
                Save grants
              </button>
              <button className="rounded border px-3 py-1" onClick={() => setGrantClient(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        <div className="rounded border p-4 space-y-3">
          <h2 className="text-lg font-semibold">Register new external client</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              className="rounded border px-3 py-2"
              placeholder="Client name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
            <select
              className="rounded border px-3 py-2"
              value={form.ownerId}
              onChange={(e) => setForm((f) => ({ ...f, ownerId: e.target.value }))}
            >
              <option value="">Select owner…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
            <input
              className="rounded border px-3 py-2 sm:col-span-2"
              placeholder="Redirect URIs (comma-separated)"
              value={form.redirectUris}
              onChange={(e) => setForm((f) => ({ ...f, redirectUris: e.target.value }))}
            />
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Scopes</p>
            <div className="flex flex-wrap gap-3">
              {KNOWN_SCOPES.map((scope) => (
                <label key={scope} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.scopes.includes(scope)}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        scopes: e.target.checked
                          ? [...f.scopes, scope]
                          : f.scopes.filter((s) => s !== scope),
                      }))
                    }
                  />
                  <code>{scope}</code>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.toolGrantsAll}
                onChange={(e) => setForm((f) => ({ ...f, toolGrantsAll: e.target.checked }))}
              />
              All tools allowed by scope
            </label>
            {!form.toolGrantsAll ? (
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {tools.map((tool) => (
                  <label key={tool.name} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.toolGrants.includes(tool.name)}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          toolGrants: e.target.checked
                            ? [...f.toolGrants, tool.name]
                            : f.toolGrants.filter((name) => name !== tool.name),
                        }))
                      }
                    />
                    <code>{tool.name}</code>
                  </label>
                ))}
              </div>
            ) : null}
          </div>
          <button
            className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={!form.name.trim() || !form.ownerId || form.scopes.length === 0}
            onClick={() => runMutation(createClient)}
          >
            Register client
          </button>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Client tool grants</h2>
          <p className="text-sm text-muted-foreground">
            Each client can be restricted to an explicit tool allowlist. Null means all tools allowed by its scopes.
          </p>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="px-2 py-1 text-left">Client</th>
                  <th className="px-2 py-1 text-left">Tool grants</th>
                  <th className="px-2 py-1 text-left">Action</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.clientId} className="border-b">
                    <td className="px-2 py-1">{client.name}</td>
                    <td className="px-2 py-1">
                      {client.toolGrants === null || client.toolGrants === undefined
                        ? "All (scope-allowed)"
                        : `${client.toolGrants.length} explicit`}
                    </td>
                    <td className="px-2 py-1">
                      <button className="rounded border px-2 py-1" onClick={() => openGrants(client)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <McpToolVisibility tools={tools} roleContext={roleContext} />

        {killSwitchInfo.disabled ? (
          <div className="text-xs text-muted-foreground">
            Kill switch disabled at {killSwitchInfo.disabledAt} by {killSwitchInfo.disabledBy}: {killSwitchInfo.reason}
          </div>
        ) : null}
      </div>
    </AuthGuard>
  );
}