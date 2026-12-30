// src/components/integrity — the "Needs Wiring" UI kit (Phase B frontend slice 1).
//
// One shared kit every role shell plugs into (no route sprawl, no
// hardcoded enums — everything hydrates from useCatalog + the integrity
// endpoints):
//
//   import { NeedsWiringPill, WiringDrawer, FieldDetailDrawer,
//            PressableReadOnlyField, useIntegrityInbox } from
//            "@/components/integrity";
//
// Shell integration:
//   <NeedsWiringPill />            — top bar, any role shell (header slot)
//   <PressableReadOnlyField .../>  — any field your role can't own
//
// Roles WITHOUT an integrity inbox (student/parent/...) should pass
// enabled={false} to the pill (their server response is 403/empty).

export { NeedsWiringPill } from "./NeedsWiringPill";
export { IntegrityInboxStrip } from "./IntegrityInboxStrip";
export { WiringDrawer } from "./WiringDrawer";
export {
  FieldDetailDrawer,
  PressableReadOnlyField,
  type LockedFieldInfo,
} from "./FieldDetailDrawer";
export {
  useIntegrityInbox,
  useUncategorized,
  wireIssue,
  forwardIssue,
  ruleLabel,
  type InboxIssue,
  type InboxResponse,
  type UncategorizedPerson,
  type UncategorizedResponse,
} from "./useIntegrityInbox";
