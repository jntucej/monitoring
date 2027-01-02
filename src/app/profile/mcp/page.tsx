"use client";

import { useEffect, useState, useCallback } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/authStore";
import { Loader2, Copy, RefreshCw, Trash2, Plus, ShieldCheck } from "lucide-react";

function authHeaders(): Record<string, string> {
  const state = useAuthStore.getState();
  const token = state.token;
  if (token) return { Authorization: `Bearer ${token}` };
  try {
    const raw = localStorage.getItem("cejos-auth") || localStorage.getItem("auth-store");
    const t = raw ? JSON.parse(raw)?.state?.token : null;
    if (t) return { Authorization: `Bearer ${t}` };
  } catch {}
  return {};
}

interface Client {
  clientId: string;
  name: string;
  ownerId: string;
  scopes: string[];
  toolGrants: string[] | null;
  status: string;
  createdAt: string;
  expiresAt: string | null;
  lastActivityAt: string | null;
}

interface Tool {
  name: string;
  title: string;
  description: string;
  risk: string;
  domain: string;
}

export default function MyMcpPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [availableScopes, setAvailableScopes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [config, setConfig] = useState<any>(null);
  const [usage, setUsage] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("My AI Agent");
  const [newRedirect, setNewRedirect] = useState("http://localhost:3000/callback");
  const [newGrants, setNewGrants] = useState("");
  const [grantsText, setGrantsText] = useState("");
  const [rotating, setRotating] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [clientsRes, toolsRes] = await Promise.all([
        fetch("/api/profile/mcp/clients", { headers: authHeaders() }),
        fetch("/api/profile/mcp/tools", { headers: authHeaders() }),
      ]);
      const clientsJson = await clientsRes.json();
      const toolsJson = await toolsRes.json();
      if (!clientsRes.ok) throw new Error(clientsJson?.error?.message ?? "Failed to load clients");
      if (!toolsRes.ok) throw new Error(toolsJson?.error?.message ?? "Failed to load tools");
      setClients(clientsJson.clients ?? []);
      setAvailableScopes(clientsJson.availableScopes ?? []);
      setTools(toolsJson.tools ?? []);
      if (!selected && (clientsJson.clients ?? []).length) setSelected(clientsJson.clients[0].clientId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selected) return;
    (async () => {
      try {
        const [cfgRes, usageRes] = await Promise.all([
          fetch(`/api/profile/mcp/config?clientId=${selected}`, { headers: authHeaders() }),
          fetch(`/api/profile/mcp/usage?clientId=${selected}`, { headers: authHeaders() }),
        ]);
        const cfgJson = await cfgRes.json();
        const usageJson = await usageRes.json();
        if (cfgRes.ok) setConfig(cfgJson);
        if (usageRes.ok) setUsage(usageJson.records ?? []);
      } catch {}
    })();
  }, [selected, clients]);

  async function createClient() {
    setCreating(true);
    setError(null);
    try {
      const grants = newGrants.trim()
        ? newGrants.split(",").map((s) => s.trim()).filter(Boolean)
        : null;
      const res = await fetch("/api/profile/mcp/clients", {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          redirectUris: [newRedirect],
          scopes: availableScopes,
          toolGrants: grants,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to create client");
      setSecret(json.secret);
      await load();
      if (json.client?.clientId) setSelected(json.client.clientId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function revoke(clientId: string) {
    await fetch(`/api/profile/mcp/clients/${clientId}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await load();
  }

  async function rotate(clientId: string) {
    setRotating(true);
    try {
      const res = await fetch(`/api/profile/mcp/clients/${clientId}`, {
        method: "PATCH",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_secret" }),
      });
      const json = await res.json();
      if (res.ok && json.secret) setSecret(json.secret);
      await load();
    } finally {
      setRotating(false);
    }
  }

  async function updateGrants(clientId: string, grants: string[] | null) {
    await fetch(`/api/profile/mcp/clients/${clientId}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_grants", toolGrants: grants }),
    });
    await load();
  }

  function copy(text: string) {
    navigator.clipboard?.writeText(text);
  }

  return (
    <AuthGuard>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">My AI & MCP Connections</h1>
          <p className="text-sm text-muted-foreground">
            Connect your own AI agent to CEJOS using credentials provided here. CEJOS manages identity, authorization, and available tools.
          </p>
        </div>

        {error && <div className="text-sm text-red-500">{error}</div>}

        {secret && (
          <div className="rounded border p-4 bg-yellow-50">
            <div className="font-medium">Client secret (shown once)</div>
            <div className="flex gap-2 mt-2">
              <code className="text-xs break-all">{secret}</code>
              <Button size="sm" onClick={() => copy(secret)}><Copy className="h-3 w-3" /></Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div className="rounded border p-4 space-y-3">
              <div className="font-medium">Create connection</div>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Client name" />
              <Input value={newRedirect} onChange={(e) => setNewRedirect(e.target.value)} placeholder="Redirect URI" />
              <Input value={newGrants} onChange={(e) => setNewGrants(e.target.value)} placeholder="Tool grants (comma-separated, blank = all)" />
              <Button onClick={createClient} disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create
              </Button>
            </div>

            <div className="rounded border p-4">
              <div className="font-medium mb-2">Available tools</div>
              <div className="space-y-1 max-h-64 overflow-auto">
                {tools.map((tool) => (
                  <div key={tool.name} className="text-xs">
                    <div className="font-mono">{tool.name}</div>
                    <div className="text-muted-foreground">{tool.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="rounded border p-4">
              <div className="font-medium mb-2">My clients</div>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : clients.length === 0 ? (
                <div className="text-sm text-muted-foreground">No clients yet.</div>
              ) : (
                <div className="space-y-2">
                  {clients.map((client) => (
                    <button
                      key={client.clientId}
                      onClick={() => setSelected(client.clientId)}
                      className={`w-full text-left rounded border p-3 ${selected === client.clientId ? "border-primary" : ""}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{client.name}</span>
                        <Badge>{client.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">{client.clientId}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selected && config && (
              <div className="rounded border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-medium">Connection config</div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => rotate(selected)} disabled={rotating}>
                      <RefreshCw className="h-3 w-3" /> Rotate secret
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => revoke(selected)}>
                      <Trash2 className="h-3 w-3" /> Revoke
                    </Button>
                  </div>
                </div>
                <div className="text-sm">
                  <div>Server URL: <code>{config.serverUrl}</code></div>
                  <div>Transport: {config.transport}</div>
                  <div>Auth: {config.authType}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => copy(JSON.stringify(config.config, null, 2))}>
                    <Copy className="h-3 w-3" /> Copy JSON
                  </Button>
                  <Button size="sm" onClick={() => copy(Object.entries(config.env).map(([k, v]) => `${k}=${v}`).join("\n"))}>
                    <Copy className="h-3 w-3" /> Copy env
                  </Button>
                </div>
                <pre className="text-xs bg-muted p-3 rounded overflow-auto">{JSON.stringify(config.config, null, 2)}</pre>

                <div className="pt-2">
                  <div className="font-medium mb-1">Tool grants</div>
                  <div className="text-xs text-muted-foreground mb-2">
                    Current: {config ? (clients.find((c) => c.clientId === selected)?.toolGrants?.join(", ") || "all scope-allowed tools") : ""}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => updateGrants(selected, null)}>
                      <ShieldCheck className="h-3 w-3" /> Allow all
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => updateGrants(selected, [])}>
                      Deny all
                    </Button>
                  </div>
                  <div className="flex gap-2 mt-2">
                    <Input
                      value={grantsText}
                      onChange={(e) => setGrantsText(e.target.value)}
                      placeholder="Explicit tool grants (comma-separated, blank = all)"
                      className="h-8 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const grants = grantsText.trim()
                          ? grantsText.split(",").map((s) => s.trim()).filter(Boolean)
                          : null;
                        updateGrants(selected, grants);
                        setGrantsText("");
                      }}
                    >
                      Apply grants
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {selected && usage.length > 0 && (
              <div className="rounded border p-4">
                <div className="font-medium mb-2">Recent usage</div>
                <div className="space-y-1 max-h-64 overflow-auto text-xs">
                  {usage.map((record, i) => (
                    <div key={i} className="border-b py-1">
                      <span className="font-mono">{record.eventType}</span> {record.tool ? `— ${record.tool}` : ""} {record.authorization}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}