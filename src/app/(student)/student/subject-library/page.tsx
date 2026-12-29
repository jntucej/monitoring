"use client";

import { useState, useEffect } from "react";
import { Spinner } from "@heroui/react";
import { List, Grid, Search } from "lucide-react";
import { ResourceToolbar } from "@/components/resource-library/ResourceToolbar";
import { GlobalSearch } from "@/components/resource-library/GlobalSearch";
import { ResourceTree } from "@/components/resource-library/ResourceTree";
import { ResourceCard } from "@/components/resource-library/ResourceCard";

interface ResourceItem {
  id: string;
  title: string;
  original_name: string;
  category: string;
  size_bytes: number;
  content_type: string;
  uploaded_at: string;
  uploaded_by?: string;
  unit_id?: string | null;
  topic_id?: string | null;
}

/** ResourceRowData requires non-nullable unit_id/topic_id; the API may omit them. */
function toRowData(r: ResourceItem): import("@/components/resource-library/ResourceCard").ResourceRowData {
  return { ...r, unit_id: r.unit_id ?? null, topic_id: r.topic_id ?? null };
}

type TreeNode = {
  id: string;
  type: "space" | "unit" | "topic";
  label: string;
  count?: number;
  children?: TreeNode[];
  unitId?: string | null;
  topicId?: string | null;
}

interface ResourcePageState {
  search: string;
  category: string | null;
  viewMode: "list" | "grid";
  loading: boolean;
  error: string | null;
  resources: ResourceItem[];
  total: number;
}

const SubjectLibraryPage = () => {
  const [state, setState] = useState<ResourcePageState>({
    search: "",
    category: null,
    viewMode: "grid",
    loading: false,
    error: null,
    resources: [],
    total: 0,
  });

  const [treeData, setTreeData] = useState<TreeNode[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    const loadSpaces = async () => {
      try {
        const res = await fetch("/api/resources/spaces");
        if (res.ok) {
          const json = await res.json();
          const spaces = json.data?.spaces ?? [];
          const tree: TreeNode[] = spaces.map((space: any) => ({
            id: space.id,
            type: "space" as const,
            label: space.subject_label || space.subject_code,
            count: 0,
          }));
          setTreeData(tree);
        }
      } catch (err) {
        setState((prev) => ({ ...prev, error: "Failed to load subjects" }));
      }
    };
    loadSpaces();
  }, []);

  useEffect(() => {
    if (selectedSubjectId) {
      const fetchResources = async () => {
        try {
          setState((prev) => ({ ...prev, loading: true, error: null }));
          const res = await fetch(`/api/resources/items?spaceId=${selectedSubjectId}&pageSize=100`);
          if (res.ok) {
            const json = await res.json();
            setResources(json.data?.resources ?? []);
            setCategories(json.data?.categories ?? []);
          }
        } catch (err) {
          setState((prev) => ({ ...prev, error: "Failed to load resources" }));
        } finally {
          setState((prev) => ({ ...prev, loading: false }));
        }
      };
      fetchResources();
    } else {
      setResources([]);
      setCategories([]);
    }
  }, [selectedSubjectId]);

  const handleViewChange = (mode: "list" | "grid") => {
    setState((prev) => ({ ...prev, viewMode: mode }));
  };

  const handleDownload = (resourceId: string) => {
    window.open(`/api/resources/items/${resourceId}/download`, "_blank");
  };

  const handleUpload = () => {
    alert("Upload dialog would open");
  };

  const handleSelectSpace = (id: string) => {
    setSelectedSubjectId(id);
  };

  const categoriesWithAll = ["all", ...categories];

  return (
    <div className="min-h-screen px-4 py-6">
      <div className="flex flex-col md:flex-row gap-4">
        {/* Left sidebar with tree */}
        <div className="w-full md:w-1/3 bg-bg-surface rounded-lg p-4 shadow-sm border border-border">
          <ResourceTree
            nodes={treeData}
            selectedId={selectedSubjectId}
            onSelect={(node) => {
              if (node.type === "space") {
                setSelectedSubjectId(node.id);
              } else if (node.type === "unit") {
                // Filter resources by unit - will wire later
              } else if (node.type === "topic") {
                // Filter resources by topic - will wire later
              }
            }}
            className="border border-border rounded-lg p-2"
          />
        </div>

        {/* Main content */}
        <div className="w-full md:w-2/3 flex-1 p-4">
          <ResourceToolbar
            viewMode={state.viewMode}
            onViewChange={handleViewChange}
            search={state.search}
            onSearchChange={(q: string) => setState((prev) => ({ ...prev, search: q }))}
            categories={categoriesWithAll}
            activeCategory={state.category}
            onCategoryChange={(category: string | null) => setState((prev) => ({ ...prev, category: category }))}
            sort="newest"
            onSortChange={() => {}}
            count={resources.length}
            canUpload={true}
            onUpload={handleUpload}
          />

          {state.loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-2">
              <Spinner />
              <p className="text-sm text-text-muted">Loading resources...</p>
            </div>
          )}

          {state.error && (
            <div className="flex flex-col items-center justify-center py-16 gap-2">
              <div className="p-4 rounded-lg bg-action-danger/10 border border-action-danger/20 text-action-danger">
                <span className="text-sm">{state.error}</span>
              </div>
            </div>
          )}

          {!state.loading && !state.error && (
            <>
              {!resources.length && state.search ? (
                <div className="text-center py-12">
                  <p className="text-sm text-text-muted">
                    No resources found for "{state.search}"
                  </p>
                </div>
              ) : null}
              {resources.length > 0 ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {resources.map((resource) => (
                    <ResourceCard
                      key={resource.id}
                      resource={toRowData(resource)}
                      onDownload={() => handleDownload(resource.id)}
                      onEdit={() => alert("Edit would open")}
                      onDelete={() => alert("Delete would execute")}
                      canEdit={false}
                      canDelete={true}
                    />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SubjectLibraryPage;
