"use client";
import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Button, Card, Chip, Spinner, Input } from "@heroui/react";

interface Space { id: string; class_id: string; subject_code: string; subject_label?: string; department_id?: string; year?: number; section?: string; }
interface SpacesResp { success: boolean; data: Space[]; }
interface Item { id: string; title: string; original_name: string; category: string; uploaded_by: string; uploaded_at: string; size_bytes: number; content_type: string; unit_id: string | null; topic_id: string | null; }

export default function ResourceLibraryPage() {
  const { data, loading, error } = useApiResource<SpacesResp>("/api/resources/spaces", { ttlMs: 30_000 });
  const spaces = data?.data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const itemsUrl = selected ? `/api/resources/items?spaceId=${selected}&search=${encodeURIComponent(search)}` : null;
  const { data: itemsData, loading: itemsLoading } = useApiResource<{ success: boolean; data: { resources: Item[]; total: number } }>(itemsUrl ?? "", { ttlMs: 15_000, enabled: !!itemsUrl });

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">Academic Resource Library</h1>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <nav aria-label="Subjects" className="space-y-2">
          {loading && <Spinner />}
          {error && <p className="text-sm text-danger">{error}</p>}
          {spaces.map((s) => (
            <Button key={s.id} variant={selected === s.id ? "solid" : "flat"} size="sm" className="w-full justify-start" onPress={() => setSelected(s.id)}>
              {s.subject_code} {s.subject_label ? `— ${s.subject_label}` : ""}
            </Button>
          ))}
        </nav>
        <main className="space-y-3">
          {selected && (
            <>
              <Input placeholder="Search resources..." value={search} onValueChange={setSearch} />
              {itemsLoading && <Spinner />}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(itemsData?.data?.resources ?? []).map((r) => (
                  <Card key={r.id}>
                  <Card.Content className="space-y-1">
                      <p className="font-semibold text-sm">{r.title}</p>
                      <Chip size="sm" variant="flat">{r.category}</Chip>
                      <p className="text-xs text-default-500">{new Date(r.uploaded_at).toLocaleDateString()}</p>
                      <a href={`/api/resources/items/${r.id}/download`} className="text-xs text-primary">Download</a>
                    </Card.Content>
                  </Card>
                ))}
              </div>
            </>
          )}
          {!selected && <p className="text-sm text-default-500">Select a subject to browse resources.</p>}
        </main>
      </div>
    </div>
  );
}
