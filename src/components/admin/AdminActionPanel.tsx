
"use client";
import React, { useState } from "react";
import { Spinner } from "@/components/shared/LoadingStates";

const actions = [
  { id: 'refreshCache', label: 'Refresh Cache' },
  { id: 'runMigrationReplay', label: 'Run Migration Replay' },
  { id: 'generateReport', label: 'Generate Report' },
];

export default function AdminActionPanel() {
  const [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const handle = async (actionId: string) => {
    setLoading(true);
    setStatus('');
    try {
      const res = await fetch(`/api/admin/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: actionId }),
        credentials: 'include',
      });
      const data = await res.json();
      setStatus(data.message || 'Done');
    } catch (e) {
      setStatus('Error: ' + (e as any).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="p-4 border rounded mb-4 bg-white">
      <h3 className="text-lg font-medium mb-2">Admin Actions</h3>
      {actions.map(a => (
        <button key={a.id}
                className="mr-2 mb-2 px-3 py-1 bg-blue-600 text-white rounded disabled:opacity-50"
                onClick={() => handle(a.id)}
                disabled={loading}>
          {a.label}
        </button>
      ))}
      {loading && <Spinner />}
      {status && <div className="mt-2 text-sm">{status}</div>}
    </div>
  );
}
export {AdminActionPanel};
