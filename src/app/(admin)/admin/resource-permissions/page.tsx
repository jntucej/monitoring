"use client";
import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, Chip, Input, Spinner, Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@heroui/react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";

interface Space { id: string; class_id: string; subject_code: string; subject_label?: string; }
interface UserRow { id: string; name: string; email?: string; role: string; department_id?: string; }
interface OverrideRow { scope_type: string; scope_id: string; user_id: string | null; can_view: boolean; can_upload: boolean; can_edit: boolean; can_move: boolean; can_delete: boolean; can_manage_structure: boolean; }
interface SpacesResp { success: boolean; data: Space[]; }
interface UsersResp { success: boolean; data: UserRow[]; }
interface OverridesResp { success: boolean; data: OverrideRow[]; }

const PERMS: { key: keyof Omit<OverrideRow, "scope_type" | "scope_id" | "user_id">; label: string }[] = [
  { key: "can_view", label: "View" },
  { key: "can_upload", label: "Upload" },
  { key: "can_edit", label: "Edit metadata" },
  { key: "can_move", label: "Move" },
  { key: "can_delete", label: "Delete" },
  { key: "can_manage_structure", label: "Manage structure" },
];

export default function AdminPermissionMatrixPage() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [spaceId, setSpaceId] = useState("");
  const [userId, setUserId] = useState("");
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSpaces = async () => {
    const res = await fetch("/api/resources/spaces", { credentials: "include" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) setSpaces(json.data ?? []);
  };
  const loadUsers = async () => {
    const res = await fetch("/api/users", { credentials: "include" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) setUsers(json.data ?? []);
  };

  const loadOverrides = async () => {
    if (!spaceId || !userId) { setOverrides([]); return; }
    setLoading(true);
    const res = await fetch(`/api/resources/permissions?spaceId=${spaceId}&userId=${userId}`, { credentials: "include" });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) setOverrides(json.data ?? []);
    setLoading(false);
  };

  const saveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spaceId || !userId) return;
    setSaving(true); setError(null);
    const body: Record<string, boolean> = {};
    for (const p of PERMS) body[p.key] = p.key === "can_view"; // default checked from UI below
    const res = await fetch("/api/resources/permissions", {
      method: "POST",
      credentials: "include",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ spaceId, userId, permissions: body }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) { setError(json?.message ?? "Save failed"); setSaving(false); return; }
    await loadOverrides();
    setSaving(false);
  };

  const selectedSpace = spaces.find((s) => s.id === spaceId);
  const selectedUser = users.find((u) => u.id === userId);

  useEffect(() => { void loadSpaces(); void loadUsers(); }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-6">
      <PageHeader title="Permission Matrix" subtitle="Configure view/upload/edit/move/delete/manage-structure overrides per subject (space) and user." />

      {loading && <Spinner />}

      <Card>
        <CardHeader className="pb-0"><h2 className="text-base font-semibold">Configure Override</h2></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-4 md:grid-cols-6">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-text-muted">Subject (space)</label>
            <Select
              options={[
                { value: "", label: "Select subject" },
                ...spaces.map((s) => ({ value: s.id, label: `${s.subject_code} — ${s.subject_label ?? ""}` })),
              ]}
              value={spaceId}
              onChange={setSpaceId}
              placeholder="Select subject"
              aria-label="Subject (space)"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] uppercase tracking-wider text-text-muted">User</label>
            <Select
              options={[
                { value: "", label: "Select user" },
                ...users.map((u) => ({ value: u.id, label: `${u.name} (${u.role})` })),
              ]}
              value={userId}
              onChange={setUserId}
              placeholder="Select user"
              aria-label="User"
            />
          </div>
          {selectedSpace && !!selectedUser && (
            <div className="col-span-full flex items-end gap-2">
              <Button variant="primary" onPress={loadOverrides} loading={loading} isDisabled={!spaceId || !userId}>Load permissions</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedSpace && selectedUser && overrides.length > 0 && (
        <Card>
          <CardHeader className="pb-0"><h2 className="text-base font-semibold">{selectedUser.name} — {selectedSpace.subject_code}</h2></CardHeader>
          <CardContent>
            <form onSubmit={saveOverride} className="space-y-3">
              <Table aria-label="Permissions">
                <TableHeader>
                  <TableColumn>Permission</TableColumn>
                  <TableColumn>Allow</TableColumn>
                </TableHeader>
                <TableBody>
                  {PERMS.map((p) => (
                    <TableRow key={p.key}>
                      <TableCell>{p.label}</TableCell>
                      <TableCell>
                        <input
                          type="checkbox"
                          checked={overrides.some((o) => o.scope_type === "user" && o.user_id === userId && o[p.key]) || false}
                          onChange={(e) => {
                            setOverrides((prev) => {
                              const existing = prev.find((o) => o.scope_type === "user" && o.user_id === userId);
                              const base: OverrideRow = existing ?? {
                                scope_type: "user",
                                scope_id: spaceId,
                                user_id: userId,
                                can_view: false,
                                can_upload: false,
                                can_edit: false,
                                can_move: false,
                                can_delete: false,
                                can_manage_structure: false,
                              };
                              const next: OverrideRow = { ...base, [p.key]: e.target.checked };
                              return existing
                                ? prev.map((o) => (o.scope_type === "user" && o.user_id === userId ? next : o))
                                : [...prev, next];
                            });
                          }}
                          className="accent-[var(--action-primary)] size-3.5"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-xs text-text-muted">Changes apply to this user for this subject only. Institution defaults and class/subject policies still apply unless explicitly overridden.</p>
              <div className="flex gap-2">
                <Button variant="primary" type="submit" loading={saving}>Save overrides</Button>
                <Button variant="secondary" type="button" isDisabled={saving} onPress={() => setOverrides([])}>Reset</Button>
              </div>
              {error && <p className="text-xs text-action-danger">{error}</p>}
            </form>
          </CardContent>
        </Card>
      )}

      <DrillDownNav links={[
        { href: "/admin/resources", label: "Resource Spaces" },
        { href: "/admin/curriculum", label: "Curriculum" },
        { href: "/admin/permission-policies", label: "Permission Policies" },
      ]} />
    </div>
  );
}
