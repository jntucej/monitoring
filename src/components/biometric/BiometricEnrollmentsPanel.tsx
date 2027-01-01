"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  BiometricCredentialType,
  BiometricEnrollment,
  BiometricGate,
} from "@/lib/biometric/contracts/types";
import { biometricApi, formatWhen, statusTone } from "./api";

interface CanonicalUser {
  id: string;
  name: string;
  unique_id: string;
  role: string;
  status: string;
}

const CREDENTIAL_TYPES: BiometricCredentialType[] = ["FINGERPRINT", "FACE", "PALM", "IRIS"];

export function BiometricEnrollmentsPanel() {
  const [enrollments, setEnrollments] = useState<BiometricEnrollment[]>([]);
  const [gates, setGates] = useState<BiometricGate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<CanonicalUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<CanonicalUser | null>(null);
  const [credentialType, setCredentialType] = useState<BiometricCredentialType>("FINGERPRINT");
  const [credentialReference, setCredentialReference] = useState("");
  const [gateId, setGateId] = useState("");

  const load = useCallback(async () => {
    try {
      const [enrollmentData, gateData] = await Promise.all([
        biometricApi<{ enrollments: BiometricEnrollment[] }>("/api/biometric/enrollments"),
        biometricApi<{ gates: BiometricGate[] }>("/api/biometric/gates"),
      ]);
      setEnrollments(enrollmentData.enrollments);
      setGates(gateData.gates);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load enrollments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function searchUsers(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setError(null);
    try {
      const data = await biometricApi<{ users: CanonicalUser[] }>(
        `/api/biometric/users?q=${encodeURIComponent(query.trim())}`,
      );
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "User lookup failed");
    }
  }

  async function createEnrollment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUser || !credentialReference.trim()) return;
    setBusy("create");
    setError(null);
    try {
      await biometricApi<{ enrollment: BiometricEnrollment }>("/api/biometric/enrollments", {
        method: "POST",
        body: JSON.stringify({
          user_id: selectedUser.id,
          gate_id: gateId || null,
          credential_type: credentialType,
          credential_reference: credentialReference.trim(),
        }),
      });
      setCredentialReference("");
      setSelectedUser(null);
      setUsers([]);
      setQuery("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create enrollment");
    } finally {
      setBusy(null);
    }
  }

  async function revoke(enrollment: BiometricEnrollment) {
    const reason = typeof window !== "undefined"
      ? window.prompt("Reason for revoking this enrollment (optional)") ?? ""
      : "";
    setBusy(`revoke:${enrollment.id}`);
    setError(null);
    try {
      await biometricApi<{ enrollment: BiometricEnrollment }>("/api/biometric/enrollments/revoke", {
        method: "POST",
        body: JSON.stringify({
          enrollment_id: enrollment.id,
          reason: reason.trim() || undefined,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke enrollment");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Enrollments</h2>
          <p className="text-xs text-text-muted">
            Explicit admin/sysadmin permission required. Only an opaque credential reference is submitted;
            its hash is stored, never the raw biometric template.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}

      <form onSubmit={searchUsers} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-bg-surface p-4">
        <div className="min-w-[220px] flex-1">
          <Input
            label="Canonical CEJOS user lookup"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, unique ID or email"
          />
        </div>
        <Button type="submit" variant="secondary" disabled={query.trim().length < 2}>
          <Search className="h-3.5 w-3.5" /> Search
        </Button>
      </form>

      {users.length > 0 && (
        <div className="divide-y divide-border rounded-lg border border-border">
          {users.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => setSelectedUser(user)}
              className={`flex w-full items-center justify-between gap-3 p-3 text-left text-sm hover:bg-bg-elevated ${
                selectedUser?.id === user.id ? "bg-bg-elevated" : ""
              }`}
            >
              <span>
                <span className="font-medium text-text-primary">{user.name}</span>{" "}
                <span className="font-mono text-xs text-text-muted">{user.unique_id}</span>
              </span>
              <span className="text-xs text-text-muted">
                {user.role} · {user.status}
              </span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={createEnrollment} className="surface-card grid gap-3 rounded-lg border border-border bg-bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4 text-sm">
          {selectedUser ? (
            <span className="text-text-primary">
              Enrolling <strong>{selectedUser.name}</strong>{" "}
              <span className="font-mono text-xs text-text-muted">{selectedUser.unique_id}</span>
            </span>
          ) : (
            <span className="text-text-muted">Select a canonical user from the lookup above.</span>
          )}
        </div>
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Credential type
          <select
            value={credentialType}
            onChange={(e) => setCredentialType(e.target.value as BiometricCredentialType)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            {CREDENTIAL_TYPES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs font-medium uppercase text-text-muted">
          Gate (optional)
          <select
            value={gateId}
            onChange={(e) => setGateId(e.target.value)}
            className="mt-1 h-11 rounded-md border border-border bg-bg-surface px-3 text-sm normal-case text-text-primary"
          >
            <option value="">All gates</option>
            {gates.map((gate) => (
              <option key={gate.id} value={gate.id}>
                {gate.gate_code} — {gate.name}
              </option>
            ))}
          </select>
        </label>
        <Input
          label="Opaque credential reference"
          value={credentialReference}
          onChange={(e) => setCredentialReference(e.target.value)}
          placeholder="vault://ref or terminal enrollment token"
          helper="Hashed before storage. Templates/images/base64 are rejected."
        />
        <div className="flex items-end">
          <Button
            type="submit"
            loading={busy === "create"}
            disabled={!selectedUser || credentialReference.trim().length < 6}
            className="w-full"
          >
            Create enrollment
          </Button>
        </div>
      </form>

      {loading ? (
        <p className="text-sm text-text-muted">Loading enrollments…</p>
      ) : enrollments.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
          No biometric enrollments yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-bg-elevated text-xs uppercase text-text-muted">
              <tr>
                <th className="p-3">User</th>
                <th className="p-3">Credential</th>
                <th className="p-3">Gate</th>
                <th className="p-3">Fingerprint</th>
                <th className="p-3">Status</th>
                <th className="p-3">Enrolled</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {enrollments.map((enrollment) => (
                <tr key={enrollment.id}>
                  <td className="p-3">
                    <p className="font-medium text-text-primary">{enrollment.user_name ?? enrollment.user_id}</p>
                    <p className="font-mono text-xs text-text-muted">{enrollment.user_unique_id ?? ""}</p>
                  </td>
                  <td className="p-3 text-xs text-text-muted">{enrollment.credential_type}</td>
                  <td className="p-3 font-mono text-xs text-text-muted">{enrollment.gate_code ?? "All gates"}</td>
                  <td className="p-3 font-mono text-[11px] text-text-muted">
                    {enrollment.credential_fingerprint.slice(0, 16)}…
                  </td>
                  <td className="p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone(enrollment.status)}`}>
                      {enrollment.status}
                    </span>
                  </td>
                  <td className="p-3 text-xs text-text-muted">{formatWhen(enrollment.enrolled_at)}</td>
                  <td className="p-3">
                    {enrollment.status !== "REVOKED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy === `revoke:${enrollment.id}`}
                        onClick={() => void revoke(enrollment)}
                      >
                        Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
