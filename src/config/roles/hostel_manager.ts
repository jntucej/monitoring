// src/config/roles/hostel_manager.ts
// Hostel Manager — forest · calm

import type { RoleConfig } from "./types";

export const HOSTEL_MANAGER_CONFIG: RoleConfig = {
  id: "hostel_manager",
  label: "Hostel Manager",
  identity: {
    accent: "forest",
    accentMuted: "forest-muted",
    surfaceTint: "#f0fdf4",
    radius: "sm",
    motionPreset: "calm",
  },
  vocabulary: {
    residents: "your residents",
    rooms: "room status",
    blocks: "your blocks",
    allocation: "room allocation",
  },
  home: [
    { widget: "RoomOccupancyHeatmap", size: "lg" },
    { widget: "AllocationQueue", size: "md" },
  ],
  signature: "RoomOccupancyHeatmap",
  emptyCopy: {
    no_rooms: "No rooms in your assignment yet.",
  },
  loadingCopy: {
    dashboard: "Loading room occupancy…",
  },
  botPersona: {
    subtitle: "Rooms · Blocks · Allocation",
    chips: ["Room occupancy", "Allocation queue", "Block status",],
    questions: ["Which rooms are at capacity?", "How many allocation requests are pending?", "What's the occupancy rate per block?",],
  },
  onboarding: {
    steps: [
      { target: "occupancy", title: "Room occupancy heatmap", body: "Colour-coded grid: green is available, amber is partial, red is full." },
    ],
  },
  greetingTemplate: "{blockCount} blocks — {occupancy}% occupancy, {allocationCount} pending allocations",
  capabilities: [
    { id: "hm.occupancy.view", label: "View occupancy heatmap", kind: "ux", when: () => true },
    { id: "hm.occupancy.manage", label: "Manage room allocations", kind: "security", when: () => true },
    { id: "hm.leave.view", label: "View hostel leave queue", kind: "ux", when: () => true },
    { id: "hm.leave.approve", label: "Approve hostel leave", kind: "security", when: () => true },
    { id: "hm.incident.view", label: "View hostel incidents", kind: "ux", when: () => true },
    { id: "hm.incident.resolve", label: "Resolve incidents", kind: "security", when: () => true },
    { id: "hm.mess.rebate.view", label: "View mess rebate sync", kind: "ux", when: () => true },
    { id: "hm.escalate", label: "Escalate to chief warden / deputy warden", kind: "security", when: () => true },
  ],
  profileSections: [
    { key: "professional", title: "Hostel operations", fields: ["designation", "office_location"] },
    { key: "relationships", title: "Hostel relationships", fields: ["reports_to", "delegates_to"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone", "office_location"] },
  ],
};
