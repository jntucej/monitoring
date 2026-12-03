
"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import DataFetcher from "@/components/common/DataFetcher";

/** High-context admin overview payload (from GET /api/admin/overview). */
export interface AdminOverviewPayload {
  total_students?: number;
  active_alerts?: number;
  critical_alerts?: number;
  data_health?: { [key: string]: number };
  [key: string]: any;
}

export default function AdminSidebar() {
  const [items, setItems] = useState<Array<{id:string; label:string; path:string}>>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch('/api/admin/navigation', { credentials: "include" })
      .then(r => r.ok ? r.json() : r.text().then(t=>{throw new Error(t)}))
      .then(data => {
        // /api/admin/navigation returns { success, data: [...] } — unwrap the array.
        // Be defensive: if the shape is unexpected, fall back to [] so .map never throws.
        const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
        setItems(list); setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);
  if (loading) return <div className="p-2">Loading menu…</div>;
  return (
    <nav className="p-2 w-64 bg-gray-100 h-full overflow-y-auto">
      <ul>
        {items.map(i => (
          <li key={i.id} className="mb-1">
            <Link href={i.path} className="block px-2 py-1 rounded hover:bg-gray-200">{i.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
