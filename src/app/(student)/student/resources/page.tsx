"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { Button, Spinner, Chip } from "@heroui/react";
import { UploadDialog } from "@/components/resource-library/UploadDialog";
import { ResourceTree } from "@/components/resource-library/ResourceTree";
import { ResourceCard, ResourceRow } from "@/components/resource-library/ResourceCard";
import { ResourceToolbar } from "@/components/resource-library/ResourceToolbar";
import { GlobalSearch } from "@/components/resource-library/GlobalSearch";

import { useAuthStore } from "@/stores/authStore";

interface Space { id: string; class_id: string; subject_code: string; subject_label?: string; department_id?: string; year?: number; section?: string; }
interface SpacesResp { success: boolean; data: Space[]; }
interface Item { id: string; title: string; original_name: string; category: string; uploaded_by: string; uploaded_at: string; size_bytes: number; content_type: string; unit_id: string | null; topic_id: string | null; description: string | null; }
interface ItemsResp { success: boolean; data: { resources: Item[]; total: number }; }
interface Unit { id: string; space_id: string; name: string; }
interface Topic { id: string; space_id: string; unit_id: string | null; name: string; }
interface CurriculumResp { success: boolean; data: { units: Unit[]; topics: Topic[] }; }

interface EffectivePerms { view: boolean; upload: boolean; edit_metadata: boolean; move: boolean; delete: boolean; manage_structure: boolean; }

export default function ResourceLibraryPage() {
  const authUserId = useAuthStore((s) => s.user?.id) ?? "";
  const { data, loading, error, refresh } = useApiResource<SpacesResp>("/api/resources/spaces", { ttlMs: 30_000 });
  const spaces = data?.data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [curriculum, setCurriculum] = useState<CurriculumResp | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid");
  const [selectedNode, setSelectedNode] = useState<{ id: string; type: string; unitId?: string | null; topicId?: string | null } | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [perms, setPerms] = useState<EffectivePerms | null>(null);
  const [permsLoading, setPermsLoading] = useState(false);
  const [sort, setSort] = useState("newest");

  const itemsUrl = selected ? `/api/resources/items?spaceId=${selected}${search ? `&search=${encodeURIComponent(search)}` : ""}${category ? `&category=${encodeURIComponent(category)}` : ""}${selectedNode?.unitId ? `&unitId=${selectedNode.unitId}` : ""}${selectedNode?.topicId ? `&topicId=${selectedNode.topicId}` : ""}` : null;
  const { data: itemsData, loading: itemsLoading, refresh: refreshItems } = useApiResource<ItemsResp>(itemsUrl ?? "", { ttlMs: 15_000, enabled: !!itemsUrl });

  const loadCurriculum = useCallback(async (spaceId: string) => {
    try {
      const res = await fetch(`/api/resources/curriculum?spaceId=${spaceId}`, { credentials: "include" });
      if (res.ok) setCurriculum(await res.json());
    } catch { /* ignore */ }
  }, []);

  const onSelectSpace = (id: string) => {
    setSelected(id);
    setCurriculum(null);
    setSelectedNode(null);
    setPerms(null);
    void loadCurriculum(id);
  };

  // Fetch effective permissions for the selected subject so the UI can gate
  // upload/edit/delete actions. Server-side authorization is still authoritative;
  // this only controls what is rendered. Failure falls back to read-only.
  useEffect(() => {
    if (!selected) { setPerms(null); return; }
    let cancelled = false;
    setPermsLoading(true);
    fetch(`/api/resources/permissions?spaceId=${selected}&userId=${authUserId}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json) return;
        const eff = json?.effective;
        setPerms(eff ?? null);
      })
      .catch(() => { if (!cancelled) setPerms(null); })
      .finally(() => { if (!cancelled) setPermsLoading(false); });
    return () => { cancelled = true; };
  }, [selected, authUserId]);

  const handleUploaded = () => {
    invalidateApiCache(["/api/resources/items"]);
    void refreshItems(true);
  };

  const units = curriculum?.data?.units ?? [];
  const topics = curriculum?.data?.topics ?? [];

  const treeNodes = selected ? [{
    id: selected,
    type: "space" as const,
    label: spaces.find((s) => s.id === selected)?.subject_label ?? "Subject",
    count: itemsData?.data?.total ?? 0,
    children: units.map((u) => ({
      id: u.id,
      type: "unit" as const,
      label: u.name,
      count: itemsData?.data?.resources?.filter((r) => r.unit_id === u.id).length ?? 0,
      children: topics.filter((t) => t.unit_id === u.id).map((t) => ({
        id: t.id,
        type: "topic" as const,
        label: t.name,
        count: itemsData?.data?.resources?.filter((r) => r.topic_id === t.id).length ?? 0,
        unitId: u.id,
        topicId: t.id,
      })),
      unitId: u.id,
      topicId: null,
    })),
    spaceId: selected,
    unitId: null,
    topicId: null,
  }] : [];

  const resources = itemsData?.data?.resources ?? [];
  const filtered = resources.filter((r) => {
    if (!search) return true;
    return r.title.toLowerCase().includes(search.toLowerCase()) || r.original_name.toLowerCase().includes(search.toLowerCase());
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "name") return a.title.localeCompare(b.title);
    if (sort === "size") return b.size_bytes - a.size_bytes;
    if (sort === "oldest") return new Date(a.uploaded_at).getTime() - new Date(b.uploaded_at).getTime();
    return new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime();
  });

  const categories = [...new Set(resources.map((r) => r.category))];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Academic Resource Library</h1>
          <p className="text-sm text-text-muted">Your subjects and shared resources</p>
        </div>
        <GlobalSearch onResultSelect={(r) => { setSelected(r.id.split(":")[0] ?? selected); }} />
      </div>

      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <nav aria-label="Subjects" className="space-y-2">
          {loading && <Spinner />}
          {error && <p className="text-sm text-danger">{error}</p>}
          {spaces.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelectSpace(s.id)}
              className={`w-full text-left rounded-lg px-3 py-2 text-sm transition-colors ${
                selected === s.id ? "bg-action-primary/10 text-action-primary font-medium" : "hover:bg-bg-elevated text-text-primary"
              }`}
            >
              <span className="font-mono text-xs text-text-muted">{s.subject_code}</span>
              <br />
              <span className="font-medium">{s.subject_label ?? "Subject"}</span>
              <br />
              <span className="text-xs text-text-muted">
                {s.year ? `Y${s.year}` : ""} {s.section ? `· ${s.section}` : ""}
              </span>
            </button>
          ))}
        </nav>

        <main className="space-y-3">
          {selected ? (
            <>
              <ResourceToolbar
                viewMode={viewMode}
                onViewChange={setViewMode}
                search={search}
                onSearchChange={setSearch}
                categories={categories}
                activeCategory={category}
                onCategoryChange={setCategory}
                sort={sort}
                onSortChange={setSort}
                onUpload={() => setShowUpload(true)}
                count={resources.length}
                canUpload={perms?.upload ?? false}
              />

              <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
                <ResourceTree
                  nodes={treeNodes}
                  selectedId={selectedNode?.id ?? null}
                  onSelect={(node) => {
                    if (node.type === "unit") setSelectedNode({ id: node.id, type: "unit", unitId: node.unitId ?? null, topicId: null });
                    else if (node.type === "topic") setSelectedNode({ id: node.id, type: "topic", unitId: node.unitId ?? null, topicId: node.topicId ?? null });
                    else setSelectedNode(null);
                  }}
                  className="border border-border rounded-lg p-2 bg-bg-surface"
                />

                <div className="space-y-3">
                  {itemsLoading && !resources.length ? <Spinner /> : null}
                  {!resources.length && !itemsLoading ? (
                    <div className="text-center py-8 text-text-muted">
                      <p className="text-sm">No resources found. Upload one to get started.</p>
                    </div>
                  ) : (
                    viewMode === "grid" ? (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {sorted.map((r) => (
                          <ResourceCard
                            key={r.id}
                            resource={r}
                            canEdit={perms?.edit_metadata ?? false}
                            canDelete={perms?.delete ?? false}
                            onEdit={() => { void r; }}
                            onDelete={() => { void r; }}
                            onDownload={() => window.open(`/api/resources/items/${r.id}/download`, "_blank")}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {sorted.map((r) => (
                          <ResourceRow
                            key={r.id}
                            resource={r}
                            canEdit={perms?.edit_metadata ?? false}
                            canDelete={perms?.delete ?? false}
                            onEdit={() => { void r; }}
                            onDelete={() => { void r; }}
                            onDownload={() => window.open(`/api/resources/items/${r.id}/download`, "_blank")}
                          />
                        ))}
                      </div>
                    )
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-12 text-text-muted">
              <p className="text-sm">Select a subject to browse resources.</p>
            </div>
          )}
        </main>
      </div>

      {selected && (
        <UploadDialog
          isOpen={showUpload}
          onClose={() => setShowUpload(false)}
          spaceId={selected}
          units={units}
          topics={topics}
          onUploaded={handleUploaded}
        />
      )}
    </div>
  );
}
