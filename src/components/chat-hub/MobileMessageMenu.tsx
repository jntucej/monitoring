"use client";

/**
 * MobileMessageMenu — bottom-sheet contextual action menu for mobile message
 * rows. Mirrors the desktop hover bar (React/Reply/Copy/Recall) as a Drawer
 * placed at the bottom on mobile, per PART 4.
 */

import { Copy, Trash2 } from "lucide-react";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";

interface MobileMessageMenuProps {
  isOpen: boolean;
  onClose: () => void;
  message: string;
  messageId: string | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onDelete: () => void;
  isOwn: boolean;
  isRecalled: boolean;
}

export function MobileMessageMenu({
  isOpen,
  onClose,
  message,
  messageId,
  onReact,
  onReply,
  onCopy,
  onDelete,
  isOwn,
  isRecalled,
}: MobileMessageMenuProps) {
  const reactEmoji = (emoji: string) => {
    void onReact(emoji);
    onClose();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Message actions"
      placement="bottom"
      showClose
    >
      <div className="flex flex-col gap-1.5 p-4">
        {/* Quick reactions */}
        <div className="flex items-center gap-1">
          <span className="mr-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">React</span>
          {["👍", "❤️", "😂", "🙏", "🔥", "👏"].map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => reactEmoji(e)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[16px] hover:bg-bg-elevated transition-colors"
            >
              {e}
            </button>
          ))}
        </div>
        <div className="h-px w-full bg-border-subtle my-2" />
        {/* Primary actions */}
        <Button variant="ghost" size="sm" type="button" onClick={() => (onReply(), onClose())} className="w-full justify-start text-text-primary">
          <span className="mr-2 text-[13px] leading-none">↩</span> Reply
        </Button>
        <Button variant="ghost" size="sm" type="button" onClick={() => (onCopy(), onClose())} className="w-full justify-start text-text-primary">
          <Copy className="mr-2 h-4 w-4" /> Copy message
        </Button>
        {isOwn && messageId && !isRecalled && (
          <Button variant="danger" size="sm" type="button" onClick={() => (onDelete(), onClose())} className="w-full justify-start text-action-danger">
            <Trash2 className="mr-2 h-4 w-4" /> Recall message
          </Button>
        )}
      </div>
    </Drawer>
  );
}
