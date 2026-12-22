"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

type Props = {
  classId: string;
  onClose: () => void;
};

export default function ClassScheduleModal({ classId, onClose }: Props) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [cancel, setCancel] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/faculty/class/${classId}`, { method: "GET" });
        const data = await res.json();
        if (data.success) {
          setStartTime(data.data.startTime ?? "");
          setEndTime(data.data.endTime ?? "");
        } else {
          setError(data.error?.message ?? "Failed to load class schedule");
        }
      } catch {
        setError("Failed to load class schedule");
      } finally {
        setLoading(false);
      }
    })();
  }, [classId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/faculty/class/${classId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startTime: cancel ? undefined : startTime,
          endTime: cancel ? undefined : endTime,
          cancel: cancel || undefined,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error?.message ?? "Failed to save class schedule");
        return;
      }
      onClose();
    } catch {
      setError("Failed to save class schedule");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Edit Class Schedule">
      <div className="space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <label htmlFor="class-schedule-start" className="text-xs font-medium text-text-muted">Start time (24‑h)</label>
              <Input
                id="class-schedule-start"
                type="time"
                value={startTime}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStartTime(e.target.value)}
                disabled={cancel}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="class-schedule-end" className="text-xs font-medium text-text-muted">End time (24‑h)</label>
              <Input
                id="class-schedule-end"
                type="time"
                value={endTime}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEndTime(e.target.value)}
                disabled={cancel}
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="cancel-class"
                checked={cancel}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCancel(e.target.checked)}
              />
              <label htmlFor="cancel-class" className="text-sm text-text-secondary">
                Cancel this class
              </label>
            </div>
          </>
        )}
      </div>

      <div className="border-t border-gray-200 mt-4 pt-4 text-xs text-gray-500">
        Changes will be reflected instantly; students receive a notification.
      </div>

      {error && <div className="text-sm text-rose-600">{error}</div>}

      <div className="flex justify-end gap-2 pt-4">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
        </Button>
      </div>
    </Modal>
  );
}
