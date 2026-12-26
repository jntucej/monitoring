"use client";
import { useApiResource } from "@/hooks/useApiResource";
import { Button, Card, CardContent, CardHeader, Chip, Spinner, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell } from "@heroui/react";

interface Space {
  id: string;
  class_id: string;
  subject_code: string;
  subject_label?: string;
  department_id?: string;
  year?: number;
  section?: string;
  is_active: boolean;
}
interface SpacesResp { success: boolean; data: Space[]; }

export default function AdminResourcesPage() {
  const { data, loading, error } = useApiResource<SpacesResp>("/api/resources/spaces", { ttlMs: 30_000 });
  const spaces = data?.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <h1 className="text-xl font-bold">Academic Resource Library — Administration</h1>
      <p className="text-sm text-default-500">
        Institution-wide view of every class–subject resource space, derived from course registration.
      </p>

      {loading && <Spinner />}
      {error && <p className="text-sm text-danger">{error}</p>}

      <Card>
        <CardHeader className="pb-0">
          <h2 className="text-base font-semibold">Resource Spaces ({spaces.length})</h2>
        </CardHeader>
        <CardContent>
          <Table aria-label="Resource spaces">
            <TableHeader>
              <TableColumn>Class</TableColumn>
              <TableColumn>Subject</TableColumn>
              <TableColumn>Department</TableColumn>
              <TableColumn>Year / Section</TableColumn>
              <TableColumn>Status</TableColumn>
            </TableHeader>
            <TableBody>
              {spaces.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.class_id.slice(0, 8)}</TableCell>
                  <TableCell>
                    {s.subject_code}
                    {s.subject_label ? ` — ${s.subject_label}` : ""}
                  </TableCell>
                  <TableCell>{s.department_id ?? "—"}</TableCell>
                  <TableCell>
                    {s.year ?? "—"} / {s.section ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Chip size="sm" color={s.is_active ? "success" : "danger"} variant="soft">
                      {s.is_active ? "Active" : "Inactive"}
                    </Chip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0">
          <h2 className="text-base font-semibold">Synchronization</h2>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-default-500">
            Resource spaces are provisioned from course registration (classes → faculty assignments → subjects).
            This sync is idempotent: re-running it never duplicates spaces or destroys resources.
          </p>
          <Button
            variant="primary"
            onPress={() => fetch("/api/resources/spaces", { method: "POST" }).then(() => window.location.reload())}
          >
            Sync Resource Spaces
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
