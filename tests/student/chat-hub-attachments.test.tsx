// tests/student/chat-hub-attachments.test.tsx
// Attachment chips render only when the server supplies real attachment
// metadata — never placeholder/fake chips.
import { render, screen } from "@testing-library/react";

jest.mock("@/stores/authStore", () => ({
  __esModule: true,
  useAuthStore: jest.fn(() => ({ user: { id: "me", name: "Me" }, token: "t" })),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

// jsdom has no Element.scrollTo; MessageList calls it in a mount effect.
Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: jest.fn(), writable: true });

import { MessageList } from "@/components/chat-hub/MessageList";
import type { HubGroup, HubMessage, Reaction } from "@/hooks/useChatHub";

const group: HubGroup = {
  id: "g1", slug: "class-a", name: "Class A", category: "class", group_type: "class",
  scope_key: null, description: null, department_code: null, announcement_only: false,
  member_role: "member", member_count: 20, online_member_count: 5,
  last_message_at: null, last_message_preview: null, unread_count: 0, unnoted_count: 0,
  notification_mode: "all", mute_until: null, mention_policy: "notify",
  effective_notification_mode: "all", muted: false,
};

function msg(over: Partial<HubMessage> = {}): HubMessage {
  return {
    id: "m1", sender_kind: "user", message_type: "text", body: "hello",
    ref_kind: null, ref_id: null, metadata: {}, created_at: "2026-01-01T00:00:00Z",
    sender_name: "Me", sender_role: "student", noted_at: null, ...over,
  };
}

describe("MessageList attachment chips", () => {
  it("renders nothing when no attachments", () => {
    render(
      <MessageList
        group={group}
        messages={[msg({ body: "no attachments" })]}
        reactions={{}}
        prefs={{ notification_mode: "all", mute_until: null, mention_policy: "notify", muted_now: false, effective_mode: "all" }}
        onReact={jest.fn()}
        onReply={jest.fn()}
        onJumpTo={jest.fn()}
      />,
    );
    expect(screen.queryByText(/MB/)).not.toBeInTheDocument();
  });

  it("renders attachment chip only from server-supplied metadata", () => {
    render(
      <MessageList
        group={group}
        messages={[msg({ metadata: { attachments: [{ name: "notes.pdf", size: 1_234_567, url: "/api/files/notes.pdf" }] } })]}
        reactions={{}}
        prefs={{ notification_mode: "all", mute_until: null, mention_policy: "notify", muted_now: false, effective_mode: "all" }}
        onReact={jest.fn()}
        onReply={jest.fn()}
        onJumpTo={jest.fn()}
      />,
    );
    expect(screen.getByText("notes.pdf")).toBeInTheDocument();
    expect(screen.getByText(/1\.18 MB/)).toBeInTheDocument();
  });
});
