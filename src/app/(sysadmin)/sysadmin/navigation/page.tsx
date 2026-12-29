"use client";


import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Layout, Plus, Trash2, Edit3, CheckCircle2, ShieldAlert, Layers } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface NavItem {
  id?: string;
  roleCode: string;
  groupLabel: string;
  href: string;
  label: string;
  icon: string;
  badge?: string | null;
  order: number;
}

export default function NavigationEditorPage() {
const api = useApi();

  const [navItems, setNavItems] = useState<NavItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState("sysadmin");
  const [editingItem, setEditingItem] = useState<Partial<NavItem> | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [navToDelete, setNavToDelete] = useState<string | null>(null);

  const fetchNav = async (role: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/config/navigation?role=${role}`, { headers: api.getHeaders() });
      const json = await res.json();
      if (json.success) {
        const flat: NavItem[] = json.raw || [];
        setNavItems(flat);
      }
    } catch {
      setStatusMsg({ type: "error", text: "Failed to load navigation configuration" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNav(selectedRole);
  }, [selectedRole]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem?.href || !editingItem?.label) return;

    try {
      const res = await fetch("/api/config/navigation", {
        method: "POST",
        headers: { ...api.getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ ...editingItem, roleCode: selectedRole }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg({ type: "success", text: `Saved navigation item '${editingItem.label}'` });
        setEditingItem(null);
        fetchNav(selectedRole);
      } else {
        setStatusMsg({ type: "error", text: json.error?.message || "Failed to save navigation item" });
      }
    } catch {
      setStatusMsg({ type: "error", text: "Network error saving navigation item" });
    }
  };

  const handleDelete = (id: string) => setNavToDelete(id);

  const confirmDeleteNav = async () => {
    if (!navToDelete) return;
    try {
      const res = await fetch(`/api/config/navigation?id=${navToDelete}`, {
        method: "DELETE",
        headers: api.getHeaders(),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg({ type: "success", text: "Deleted navigation item" });
        fetchNav(selectedRole);
      } else {
        setStatusMsg({ type: "error", text: json.error?.message || "Failed to delete" });
      }
    } catch {
      setStatusMsg({ type: "error", text: "Network error deleting nav item" });
    } finally {
      setNavToDelete(null);
    }
  };

  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="System Admin"
        purpose="Manage and monitor navigation for campus operations."
        why="Broken links here appear in the user's sidebar — fix them before the next release."
        contextLabel="Navigation"
        statusSummary="Review current navigation state and take action below."
        primaryAction={{ label: "SysAdmin Overview", href: "/sysadmin" }}
        secondaryAction={{ label: "System Health", href: "/sysadmin/health" }}
      />
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <p className="text-2xl font-bold text-text-primary flex items-center gap-2">
              <Layout className="w-5 h-5 text-action-primary" />
              Dynamic Sidebar Navigation Editor
            </p>
            <p className="text-sm text-text-muted">
              Customize sidebar links, labels, group headers, and icons dynamically per role
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingItem({
                roleCode: selectedRole,
                groupLabel: "Menu",
                href: "/",
                label: "",
                icon: "FileText",
                order: navItems.length + 1,
              })
            }
            className="surface-card px-4 py-2 min-h-11 bg-action-primary hover:bg-blue-600 text-text-primary font-semibold text-xs flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4" /> Add Nav Item
          </button>
        </div>

        {statusMsg && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-center gap-2 ${
              statusMsg.type === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-action-success"
                : "bg-rose-500/10 border-rose-500/30 text-action-danger"
            }`}
          >
            {statusMsg.type === "success" ? <CheckCircle2 className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
            {statusMsg.text}
          </div>
        )}

        {/* Role tabs */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {["sysadmin", "admin", "principal", "operator", "faculty", "student", "parent"].map((role) => (
            <button
              type="button"
              key={role}
              onClick={() => setSelectedRole(role)}
              className={`px-4 py-2 min-h-11 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
                selectedRole === role
                  ? "bg-action-primary text-text-primary shadow-lg shadow-blue-500/20"
                  : "bg-bg-surface border border-border text-text-muted hover:text-text-primary"
              }`}
            >
              {role}
            </button>
          ))}
        </div>

        <div className="rounded-xl border border-border bg-bg-surface overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-text-muted text-sm animate-pulse">
              Loading navigation manifest for {selectedRole}…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm min-w175">
                <thead className="bg-bg-elevated border-b border-border text-text-muted uppercase text-xs">
                  <tr>
                    <th className="p-4">Order</th>
                    <th className="p-4">Group Header</th>
                    <th className="p-4">Link Label</th>
                    <th className="p-4">Target Href</th>
                    <th className="p-4">Icon</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {navItems.map((item) => (
                    <tr key={item.id} className="hover:bg-bg-elevated/50 transition">
                      <td className="p-4 font-mono text-xs text-text-muted">{item.order}</td>
                      <td className="p-4 font-medium text-text-muted">{item.groupLabel}</td>
                      <td className="p-4 font-semibold text-text-primary flex items-center gap-2">
                        <Layers className="w-4 h-4 text-action-primary" />
                        {item.label}
                      </td>
                      <td className="p-4 font-mono text-xs text-action-primary">{item.href}</td>
                      <td className="p-4 font-mono text-xs text-text-muted">{item.icon}</td>
                      <td className="p-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setEditingItem(item)}
                          className="surface-card p-1.5 bg-bg-elevated hover:text-action-primary transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => item.id && handleDelete(item.id)}
                          className="surface-card p-1.5 bg-rose-500/10 text-action-danger hover:bg-rose-500/20 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {editingItem && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="surface-card bg-bg-surface max-w-md w-full p-6 space-y-4">
              <h3 className="text-lg font-bold text-text-primary">
                {editingItem.id ? "Edit Nav Item" : "New Nav Item"} ({selectedRole})
              </h3>

              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Group Label
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.groupLabel || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, groupLabel: e.target.value })}
                    placeholder="e.g. Monitoring"
                    className="surface-card w-full px-3 py-2 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Link Label
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.label || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, label: e.target.value })}
                    placeholder="e.g. Live Gates"
                    className="surface-card w-full px-3 py-2 bg-bg-elevated text-sm text-text-primary focus:outline-none focus:"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Target Href
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.href || ""}
                    onChange={(e) => setEditingItem({ ...editingItem, href: e.target.value })}
                    placeholder="e.g. /sysadmin/gates"
                    className="surface-card w-full px-3 py-2 bg-bg-elevated text-sm font-mono text-text-primary focus:outline-none focus:"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Lucide Icon Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editingItem.icon || ""}
                      onChange={(e) => setEditingItem({ ...editingItem, icon: e.target.value })}
                      placeholder="e.g. DoorOpen"
                      className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm font-mono text-text-primary focus:outline-none focus:"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      required
                      value={editingItem.order ?? 1}
                      onChange={(e) => setEditingItem({ ...editingItem, order: Number(e.target.value) })}
                      className="surface-card w-full min-h-11 px-3 py-2 bg-bg-elevated text-sm font-mono text-text-primary focus:outline-none focus:"
                    />
                  </div>
                </div>

                <div className="surface-card flex justify-end gap-2 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="surface-card px-4 py-2 min-h-11 bg-bg-elevated text-text-muted text-xs font-semibold hover:bg-bg-elevated transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="surface-card px-4 py-2 min-h-11 bg-action-primary text-text-primary text-xs font-semibold hover:bg-blue-600 transition"
                  >
                    Save Item
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmDialog
          open={!!navToDelete}
          onClose={() => setNavToDelete(null)}
          title="Delete navigation item?"
          body="Delete this navigation item? This is audited."
          confirmText="Delete"
          variant="destructive"
          onConfirm={confirmDeleteNav}
        />
      </div>
    </AuthGuard>
  );
}
