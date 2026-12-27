"use client";

/**
 * @deprecated RETIRED 2026-12-27 — this component renders a hardcoded
 * 95-node "5-layer memory graph" with NO backend (zero fetch calls, zero
 * persistence). It has been superseded by `MemoryGraph.tsx`, which is bound to
 * GET /api/sysadmin/memory-graph (real confirmed_knowledge + campus_knowledge_docs
 * + agent_abstentions + agent_traces).
 *
 * Kept on disk only because the build directive forbids deleting legacy
 * components before all consumers are verified. The sole consumer
 * (/sysadmin/cejos/studio/knowledge-graph) now imports MemoryGraph instead.
 * DO NOT wire this component to any page — it displays fabricated data.
 * Removal candidate once a cleanup pass confirms zero references.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Network,
  Search,
  Plus,
  Sparkles,
  AlertTriangle,
  FileWarning,
  ChevronRight,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Eye,
  EyeOff,
  Activity,
  Database,
  Brain,
  Clock,
  Shield,
  CheckCircle2,
  XCircle,
  GitBranch,
  FileText,
  Cpu,
  Layers,
  RotateCcw,
  Code,
  X,
  ArrowRight,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Zap,
  Check,
} from 'lucide-react';

// ============================================================================
// 1. INITIAL UNIVERSITYOS KNOWLEDGE GRAPH & 5-LAYER MEMORY DATASET (95+ NODES)
// ============================================================================

function buildInitialGraph() {
  const nodes = [];
  const edges = [];

  const addNode = (n) => nodes.push(n);
  const addEdge = (source, target, relation, dashed = false) => {
    edges.push({
      id: `e-${source}-${target}-${edges.length}`,
      source,
      target,
      relation,
      dashed,
    });
  };

  // --- 5 CENTRAL LUMINOUS HUBS ---
  addNode({
    id: 'hub-context',
    label: 'UniversityOS Context Engine',
    category: 'memory',
    subType: 'Core Hub',
    isHub: true,
    status: 'ACTIVE',
    x: 0,
    y: 0,
    radius: 16,
    memory_id: 'mem_core_context_001',
    memory_type: 'Institutional',
    source_reference: 'pgvector://jntuhcej/context_engine_v2',
    confidence: 99,
    effective_from: '2023-07-01',
    effective_until: '2050-06-30',
    approved_by: 'PRINCIPAL + SYSADMIN',
    tombstoned_at: null,
    citation: '[UniversityOS · Core · Authoritative]',
    content:
      'Central 5-layer institutional knowledge & memory fabric powering 48 logical AUTOPILOT agents across JNTUHCEJ. Enforces strict tenant_id RLS, effective-dated regulation scoping, and tombstoned_at circular recall.',
  });

  addNode({
    id: 'hub-jjr23',
    label: 'JJR23 Academic Regulations',
    category: 'knowledge',
    subType: 'Regulation',
    isHub: true,
    status: 'CONFIRMED',
    regScope: 'JJR23',
    x: -230,
    y: -110,
    radius: 13,
    memory_id: 'mem_reg_jjr23',
    memory_type: 'Institutional',
    source_reference: 'r2://jntuhcej/regulations/JJR23_BTech_Autonomous.pdf',
    confidence: 99,
    effective_from: '2023-07-01',
    effective_until: '2026-12-31',
    approved_by: 'PRINCIPAL (CAC Chair)',
    tombstoned_at: null,
    citation: '[JJR23 · All Depts · Official]',
    content:
      'Authoritative JNTUHCEJ Autonomous B.Tech Regulations (JJR23). Defines >=75% Safe attendance gate, 65–74% CAC Medical Condonation (₹1,000), <65% Detained, CIE/SEE 40:60 evaluation split, and 8-year max degree completion window.',
  });

  addNode({
    id: 'hub-sessions',
    label: 'AUTOPILOT Sessions',
    category: 'sessions',
    subType: 'Orchestrator Hub',
    isHub: true,
    status: 'ACTIVE',
    x: 235,
    y: -95,
    radius: 13,
    memory_id: 'mem_autopilot_orch',
    memory_type: 'Working',
    source_reference: 'autopilot://runtime/session_ledger',
    confidence: 98,
    effective_from: '2026-01-01',
    effective_until: '2050-12-31',
    approved_by: 'SYSADMIN',
    tombstoned_at: null,
    citation: '[AUTOPILOT · Runtime v1.0]',
    content:
      'Durable multi-agent execution ledger. Every session records Intent -> Context Retrieved -> RAG Chunks Cited -> Deterministic Policy Check -> Tool Execution -> Episodic Memory Written.',
  });

  addNode({
    id: 'hub-confirmed',
    label: 'Confirmed Knowledge',
    category: 'memory',
    subType: 'Institutional Memory',
    isHub: true,
    status: 'CONFIRMED',
    x: -175,
    y: 185,
    radius: 12,
    memory_id: 'mem_layer_institutional',
    memory_type: 'Institutional',
    source_reference: 'postgres://jntuhcej/confirmed_knowledge',
    confidence: 99,
    effective_from: '2023-07-01',
    effective_until: '2050-12-31',
    approved_by: 'HOD / OIE / PRINCIPAL',
    tombstoned_at: null,
    citation: '[JJR23 · Verified KB · Official]',
    content:
      'Verified, authority-approved institutional facts promoted from official circulars and resolved @agent Knowledge Gap Cards. Serves as deterministic Fast-Lookup fallback when llm_circuit_open = true.',
  });

  addNode({
    id: 'hub-operational',
    label: 'Operational Memory',
    category: 'memory',
    subType: 'Operational Memory',
    isHub: true,
    status: 'ACTIVE',
    x: 195,
    y: 175,
    radius: 12,
    memory_id: 'mem_layer_operational',
    memory_type: 'Operational',
    source_reference: 'postgres://jntuhcej/domain_outbox_&_h0201',
    confidence: 97,
    effective_from: '2026-01-01',
    effective_until: '2050-12-31',
    approved_by: 'SYSADMIN',
    tombstoned_at: null,
    citation: '[Edge Ops · H0201 + Outbox]',
    content:
      'Live operational state: H0201 biometric terminal heartbeats (300s debounce), transactional domain_outbox relay (FOR UPDATE SKIP LOCKED), 1-min deadline_watches curfew ticker, and OmniRoute circuit-breaker state.',
  });

  // Connect central hubs
  addEdge('hub-context', 'hub-jjr23', 'GOVERNED_BY');
  addEdge('hub-context', 'hub-sessions', 'EXECUTED_BY');
  addEdge('hub-context', 'hub-confirmed', 'RETRIEVED_CHUNK');
  addEdge('hub-context', 'hub-operational', 'PRODUCED_MEMORY');
  addEdge('hub-sessions', 'hub-jjr23', 'CITES');
  addEdge('hub-sessions', 'hub-confirmed', 'RETRIEVED_CHUNK');
  addEdge('hub-sessions', 'hub-operational', 'PRODUCED_MEMORY');
  addEdge('hub-confirmed', 'hub-jjr23', 'CITES');

  // --- INSTITUTIONAL KNOWLEDGE DOCUMENTS (NAMED EXPLORER ITEMS) ---
  const docs = [
    {
      id: 'doc-jjr27',
      label: 'JJR27 Draft Policy',
      regScope: 'JJR27',
      x: -360,
      y: -195,
      status: 'ACTIVE',
      effFrom: '2027-07-01',
      effTo: '2031-06-30',
      approved: 'OIE (Draft) -> PRINCIPAL',
      content:
        'Next-generation JJR27 Autonomous Regulations effective 2027. Introduces NEP-2020 Academic Bank of Credits (ABC), flexible minor/honours tracks, and updated condonation slab (₹1,500).',
    },
    {
      id: 'doc-hallticket',
      label: 'Hall Ticket Eligibility Rules',
      regScope: 'JJR23',
      x: -385,
      y: -75,
      status: 'CONFIRMED',
      effFrom: '2023-07-01',
      effTo: '2050-06-30',
      approved: 'OIE + PRINCIPAL',
      content:
        'JSONLogic Gate: (attendance_pct >= 75 OR (attendance_pct >= 65 AND cac_medical_approved)) AND dues_balance_inr == 0 AND disciplinary_clearance == true. Auto-re-evaluates on post-lock AMENDMENT.',
    },
    {
      id: 'doc-curfew',
      label: 'Hostel Curfew & Outing Policy',
      regScope: 'JJR23',
      x: -325,
      y: 35,
      status: 'CONFIRMED',
      effFrom: '2023-07-01',
      effTo: '2050-06-30',
      approved: 'CHIEF_WARDEN -> PRINCIPAL',
      content:
        'Girls Hostel curfew 21:00 IST; Boys Hostel curfew 22:00 IST. 5-step Outing Pass: Student -> Parent Telephonic OTP -> Deputy Warden -> Chief Warden -> H0201 Biometric Gate Exit.',
    },
    {
      id: 'doc-mess',
      label: 'Mess Rebate 3-Day Rule',
      regScope: 'JJR23',
      x: -280,
      y: 120,
      status: 'CONFIRMED',
      effFrom: '2023-07-01',
      effTo: '2050-06-30',
      approved: 'CHIEF_WARDEN',
      content:
        'Students absent for >=3 consecutive days with prior approved Outing Pass qualify for daily mess bill rebate (₹65–₹84/day). Fixed room rent (₹250) and maintenance (₹750) remain unchanged.',
    },
    {
      id: 'doc-fees',
      label: 'Fee & Condonation Slabs',
      regScope: 'JJR23',
      x: -145,
      y: -235,
      status: 'CONFIRMED',
      effFrom: '2023-07-01',
      effTo: '2027-06-30',
      approved: 'ACCOUNTS + PRINCIPAL',
      content:
        'Condonation fee ₹1,000 (JJR23) / ₹1,500 (JJR27). Exam registration late fee slabs: ₹100 / ₹1,000 / ₹2,000 / ₹5,000 reconciled via SBI Collect / UPI UTR idempotency key.',
    },
    {
      id: 'doc-naac',
      label: 'NAAC/NBA Evidence Archive',
      regScope: 'ALL',
      x: -35,
      y: -260,
      status: 'CONFIRMED',
      effFrom: '2023-07-01',
      effTo: '2050-06-30',
      approved: 'IQAC + PRINCIPAL',
      content:
        'Tiered archival policy: official circulars, approval cards, Noted audit trails, and RAG tombstones remain in hot PostgreSQL for 1 year and cold Cloudflare R2 for 8 years.',
    },
    {
      id: 'doc-cir-2026-14',
      label: 'Circular CIR-2026-14 (Exam Late Fees)',
      regScope: 'JJR23',
      x: -115,
      y: -145,
      status: 'ACTIVE',
      effFrom: '2026-11-15',
      effTo: '2027-01-31',
      approved: 'OIE',
      content:
        'Official Examination Branch Circular CIR-2026-14 announcing B.Tech III/IV Year Semester Exam registration window and ₹1,000 late-fee cutoff dates.',
    },
  ];

  docs.forEach((d) => {
    addNode({
      id: d.id,
      label: d.label,
      category: 'knowledge',
      subType: 'Document',
      status: d.status,
      regScope: d.regScope,
      x: d.x,
      y: d.y,
      radius: 8,
      memory_id: `mem_${d.id}`,
      memory_type: 'Institutional',
      source_reference: `pgvector://jntuhcej/chunks/${d.id}`,
      confidence: 98,
      effective_from: d.effFrom,
      effective_until: d.effTo,
      approved_by: d.approved,
      tombstoned_at: null,
      citation: `[${d.regScope === 'ALL' ? 'JNTUHCEJ' : d.regScope} · Official]`,
      content: d.content,
    });
    addEdge(d.id, 'hub-jjr23', 'GOVERNED_BY');
    addEdge(d.id, 'hub-confirmed', 'PROMOTED_TO');
  });

  // --- AGENT SESSIONS (AUTOPILOT EXECUTION HISTORY) ---
  const sessions = [
    {
      id: 'ses-0841',
      label: 'SES-0841 Principal Attendance Shortage Report',
      x: 365,
      y: -195,
      latency: '4.21s',
      cost: '$0.018',
      cites: 'doc-hallticket',
      trace: [
        'Intent: Principal requested dept-wise <75% attendance report + HOD alert',
        'Context Retrieved: JJR23 active cohort (7 departments, 1,420 students)',
        'RAG Chunks Cited: Hall Ticket Eligibility Rules [JJR23 · Official]',
        'Policy Check: L2 Approval Required for outbound HOD notifications',
        'Tool Execution: student_attendance_query -> report_generator (PDF)',
        'Episodic Memory Written: mem_epi_0841 (14 students flagged in CSE-A)',
      ],
    },
    {
      id: 'ses-0842',
      label: 'SES-0842 Post-Lock Amendment Hall Ticket Auto-Unlock',
      x: 410,
      y: -95,
      latency: '2.84s',
      cost: '$0.009',
      cites: 'doc-hallticket',
      trace: [
        'Intent: Faculty approved post-lock attendance dispute (HTNO 23JJ1A0514)',
        'Context Retrieved: ATTENDANCE_LOCKED (reason: AMENDMENT) outbox event',
        'RAG Chunks Cited: JJR23 Academic Regulations + Hall Ticket Gate',
        'Policy Check: L3 Autonomous (Deterministic JSONLogic re-evaluation)',
        'Tool Execution: hall_ticket_gate.recompute -> 73.1% -> 76.4% ELIGIBLE',
        'Episodic Memory Written: Hall Ticket auto-unlocked; zero manual Exam Branch edit',
      ],
    },
    {
      id: 'ses-0843',
      label: 'SES-0843 Girls Hostel Curfew Watch Escalation',
      x: 385,
      y: 15,
      latency: '1.12s',
      cost: '$0.004',
      cites: 'doc-curfew',
      trace: [
        'Intent: 1-min deadline_watches ticker detected BREACHED 21:00 curfew',
        'Context Retrieved: Active Outing Pass #OP-9912 (no closing H0201 GATE_IN)',
        'RAG Chunks Cited: Hostel Curfew & Outing Policy [Girls Hostel 21:00]',
        'Policy Check: L3 Autonomous Escalation along escalation_chain[]',
        'Tool Execution: telegram_dispatch(@cej_server_bot) -> Deputy Warden + Parent SMS',
        'Episodic Memory Written: Escalation logged with Noted audit trail',
      ],
    },
    {
      id: 'ses-0844',
      label: 'SES-0844 Circular Recall & RAG Tombstone',
      x: 295,
      y: -245,
      latency: '1.95s',
      cost: '$0.006',
      cites: 'tomb-004',
      trace: [
        'Intent: OIE recalled outdated exam circular CIR-2025-09',
        'Context Retrieved: 6 linked pgvector chunks + 4 active class_feed cards',
        'RAG Chunks Cited: Circular CIR-2025-09 (Superseded)',
        'Policy Check: L2 Verified by OIE + Principal Sign-off',
        'Tool Execution: UPDATE knowledge_chunks SET tombstoned_at = NOW()',
        'Episodic Memory Written: Chat cards stamped SUPERSEDED; RAG blinded to stale rule',
      ],
    },
    {
      id: 'ses-0845',
      label: 'SES-0845 @agent 3x Doubt Cluster Resolution',
      x: 345,
      y: 105,
      latency: '3.10s',
      cost: '$0.011',
      cites: 'doc-mess',
      trace: [
        'Intent: Semantic clustering detected 3+ identical @agent abstentions',
        'Context Retrieved: cosine_distance < 0.15 across CSE-A & ECE-B',
        'RAG Chunks Cited: Mess Rebate 3-Day Rule (missing form template)',
        'Policy Check: L2 Knowledge Gap Card routed to stage_1_role (Hostel Manager)',
        'Tool Execution: Approved answer promoted to confirmed_knowledge',
        'Episodic Memory Written: @agent permanently taught for all future students',
      ],
    },
    {
      id: 'ses-0846',
      label: 'SES-0846 H0201 Gate Debounce & Catch-Up',
      x: 315,
      y: 235,
      latency: '0.42s',
      cost: '$0.001',
      cites: 'hub-operational',
      trace: [
        'Intent: Main Gate H0201 biometric terminal reconnected after 12m offline',
        'Context Retrieved: 48 batched punches + 3 duplicate card taps within 300s',
        'RAG Chunks Cited: spatial_policies.hardware_profile (H0201 Ground Truth)',
        'Policy Check: L3 Deterministic Guard (punch_at >= last_gate_at)',
        'Tool Execution: 3 duplicates -> DUPLICATE_IGNORED; 0 false curfew alarms',
        'Episodic Memory Written: Operational telemetry synced to Prometheus/Grafana',
      ],
    },
  ];

  sessions.forEach((s) => {
    addNode({
      id: s.id,
      label: s.label,
      category: 'sessions',
      subType: 'Agent Session',
      status: 'ACTIVE',
      x: s.x,
      y: s.y,
      radius: 8,
      memory_id: `mem_${s.id}`,
      memory_type: 'Episodic',
      source_reference: `autopilot://sessions/${s.id}`,
      confidence: 97,
      effective_from: '2026-12-06',
      effective_until: '2034-12-06',
      approved_by: 'AUTOPILOT Policy Engine',
      tombstoned_at: null,
      latency: s.latency,
      cost: s.cost,
      trace: s.trace,
    });
    addEdge(s.id, 'hub-sessions', 'EXECUTED_BY');
    addEdge(s.id, s.cites, 'CITES');
    addEdge(s.id, 'mem-episodic', 'PRODUCED_MEMORY');
  });

  // --- 5-LAYER MEMORY STORE NODES ---
  const memLayers = [
    {
      id: 'mem-working',
      label: 'Working Memory (Active Task Context)',
      x: 90,
      y: -155,
      mType: 'Working',
      desc: 'Ephemeral Redis-backed task context held during active AUTOPILOT planning and multi-agent tool invocation.',
    },
    {
      id: 'mem-user',
      label: 'User Memory (Role & Dept Preferences)',
      x: 95,
      y: 95,
      mType: 'User',
      desc: 'Scoped role preferences (Principal Focus Mode, HOD department filters, Student residential status) enforced via RBAC/ABAC.',
    },
    {
      id: 'mem-episodic',
      label: 'Episodic Memory (Past Decisions & Outcomes)',
      x: 65,
      y: 235,
      mType: 'Episodic',
      desc: 'Governed institutional history of past agent executions, approvals, overrides, and verified outcomes.',
    },
  ];

  memLayers.forEach((m) => {
    addNode({
      id: m.id,
      label: m.label,
      category: 'memory',
      subType: `${m.mType} Memory`,
      status: 'ACTIVE',
      x: m.x,
      y: m.y,
      radius: 9,
      memory_id: `mem_layer_${m.mType.toLowerCase()}`,
      memory_type: m.mType,
      source_reference: `universityos://memory/${m.mType.toLowerCase()}`,
      confidence: 99,
      effective_from: '2026-01-01',
      effective_until: '2050-12-31',
      approved_by: 'UniversityOS Kernel',
      tombstoned_at: null,
      citation: `[5-Layer Memory · ${m.mType}]`,
      content: m.desc,
    });
    addEdge(m.id, 'hub-context', 'GOVERNED_BY');
    addEdge(m.id, 'hub-sessions', 'PRODUCED_MEMORY');
  });

  // --- KNOWLEDGE GAPS & TOMBSTONES ---
  addNode({
    id: 'gap-019',
    label: 'GAP-019 (3x Abstention: Mess Rebate Form)',
    category: 'gaps',
    subType: 'Knowledge Gap',
    status: 'GAP_CLUSTER',
    x: -75,
    y: 295,
    radius: 9.5,
    memory_id: 'mem_gap_019',
    memory_type: 'Working',
    source_reference: 'postgres://jntuhcej/unanswered_doubt_clusters/gap_019',
    confidence: 64,
    effective_from: '2026-12-06',
    effective_until: 'Pending Approval',
    approved_by: 'Pending: HOSTEL_MANAGER',
    tombstoned_at: null,
    citation: '[Clustered 3x · cosine < 0.15]',
    abstentions: [
      'Student 23JJ1A0542 (CSE-A): "Where do I upload the signed mess rebate form for 4 days leave?"',
      'Student 23JJ1A0419 (ECE-B): "Is physical warden signature still needed for 3-day mess rebate?"',
      'Student 24JJ1A0508 (CSE-B): "How many hours before leaving must I submit mess rebate?"',
    ],
    proposedAnswer:
      'Submit the digital Mess Rebate form in Hostel & Mess Workbench at least 24 hours before departure. Minimum 3 consecutive days required; auto-routed to Deputy Warden & Mess Incharge.',
  });
  addEdge('gap-019', 'hub-confirmed', 'PROMOTED_TO', true);
  addEdge('gap-019', 'doc-mess', 'CITES');

  addNode({
    id: 'tomb-004',
    label: 'TOMB-004 (Superseded Circular CIR-2025-09)',
    category: 'gaps',
    subType: 'Tombstoned Circular',
    status: 'SUPERSEDED',
    x: 150,
    y: -290,
    radius: 9,
    memory_id: 'mem_tomb_004',
    memory_type: 'Institutional',
    source_reference: 'r2://jntuhcej/archive/CIR-2025-09_RECALLED.pdf',
    confidence: 100,
    effective_from: '2025-08-01',
    effective_until: '2026-11-14',
    approved_by: 'OIE (Recalled)',
    tombstoned_at: '2026-11-15T10:14:22Z',
    citation: '[SUPERSEDED · RAG Tombstoned]',
    content:
      'RECALLED: Superseded by CIR-2026-14. All 6 linked pgvector chunks stamped with tombstoned_at to prevent stale retrieval; class chat cards stamped with crimson SUPERSEDED banner.',
  });
  addEdge('tomb-004', 'doc-cir-2026-14', 'TOMBSTONED_BY', true);
  addEdge('tomb-004', 'hub-jjr23', 'CITES', true);

  // --- DENSE SATELLITE CONSTELLATION (75+ REALISTIC CHUNKS, ROLES, TOOLS, POLICIES) ---
  const satellites = [
    // Around JJR23 Hub
    { p: 'hub-jjr23', cat: 'knowledge', names: ['CIE 40% Split', 'SEE 60% Split', 'Credit Matrix 160', 'Lateral Entry 120Cr', 'Detention <65%', 'Medical Condonation', 'Transitory Equiv.', 'SGPA/CGPA Formula', 'Lab Absent (-1)', 'Mid-Term Bonus', 'Supplementary Rules', 'Revaluation RC/RV', 'Course Reg Cutoff', 'Minor/Honours Track', 'Mandatory Non-Credit'] },
    // Around AUTOPILOT Sessions Hub
    { p: 'hub-sessions', cat: 'sessions', names: ['Principal Exec Agent', 'Academic Reg Agent', 'Helpdesk Agent', 'Reporting Agent', 'Infra Agent', 'CEJOS Agent', 'Exam Controller Agent', 'Hostel Warden Agent', 'OmniRoute Gateway', 'Policy Engine Guard', 'StepUpModal Quorum', 'Telegram @cej_bot', 'Dry-Run Simulator', 'Pre-Flight Linter', 'Tool Allowlist'] },
    // Around Confirmed Knowledge Hub
    { p: 'hub-confirmed', cat: 'memory', names: ['FAQ: Condonation Fee', 'FAQ: Outing Quota', 'FAQ: Bonafide Cert', 'FAQ: ePASS Sync', 'FAQ: Lab Swap', 'FAQ: Library NKN', 'FAQ: Anti-Ragging', 'FAQ: Exam Timetable', 'Chunk #412 (JJR23)', 'Chunk #418 (Hostel)', 'Chunk #425 (Fees)', 'Chunk #431 (NAAC)', 'Chunk #449 (Curfew)', 'Chunk #455 (Mess)', 'Chunk #462 (Credits)'] },
    // Around Operational Memory Hub
    { p: 'hub-operational', cat: 'memory', names: ['H0201 Main Gate', 'H0201 Girls Hostel', 'H0201 Boys Hostel', '300s Debounce Guard', '30m GPS Cutoff', 'domain_outbox Relay', 'processed_events', 'deadline_watches', 'llm_circuit_open', 'Redis Catalog Cache', 'Cloudflare R2 8-Yr', 'Tailscale Edge Tunnel', 'Prometheus Alerts', 'Grafana 4-Dim', 'DLQ Replay Queue'] },
    // Around Context Engine Center
    { p: 'hub-context', cat: 'memory', names: ['Tenant: JNTUHCEJ', 'RLS Isolation Policy', 'Dept: CSE', 'Dept: ECE', 'Dept: EEE', 'Dept: MECH', 'Dept: IT', 'Dept: H&S', 'Role: Principal', 'Role: HOD', 'Role: OIE', 'Role: Faculty', 'Role: Student', 'Role: Chief Warden', 'Role: SysAdmin'] },
  ];

  const relations = ['CITES', 'RETRIEVED_CHUNK', 'GOVERNED_BY', 'PRODUCED_MEMORY', 'EXECUTED_BY', 'PROMOTED_TO'];

  satellites.forEach((group, gIdx) => {
    const parent = nodes.find((n) => n.id === group.p);
    group.names.forEach((name, idx) => {
      const angle = (idx / group.names.length) * Math.PI * 2 + gIdx * 0.45;
      const dist = 75 + ((idx * 37 + gIdx * 23) % 125);
      const id = `sat-${gIdx}-${idx}`;
      const x = parent.x + Math.cos(angle) * dist;
      const y = parent.y + Math.sin(angle) * dist;
      addNode({
        id,
        label: name,
        category: group.cat,
        subType: group.cat === 'knowledge' ? 'RAG Chunk' : group.cat === 'sessions' ? 'Agent / Tool' : 'Memory Node',
        status: 'ACTIVE',
        x,
        y,
        radius: 4.2 + (idx % 3) * 0.9,
        memory_id: `mem_${id}`,
        memory_type: group.cat === 'knowledge' ? 'Institutional' : group.cat === 'sessions' ? 'Working' : 'Operational',
        source_reference: `pgvector://jntuhcej/${id}`,
        confidence: 92 + (idx % 8),
        effective_from: '2023-07-01',
        effective_until: '2050-06-30',
        approved_by: 'UniversityOS Kernel',
        tombstoned_at: null,
        citation: `[JNTUHCEJ · ${parent.label}]`,
        content: `Indexed entity "${name}" connected to ${parent.label} inside the UniversityOS Context Engine (VECTOR(768) embedding verified under tenant_id = jntuhcej).`,
      });
      addEdge(id, group.p, relations[(idx + gIdx) % relations.length]);
      // Cross-link to neighbor for dense spiderweb look
      if (idx > 0) {
        addEdge(id, `sat-${gIdx}-${idx - 1}`, 'CITES');
      }
      if (idx % 3 === 0) {
        addEdge(id, 'hub-context', 'GOVERNED_BY');
      }
    });
  });

  return { nodes, edges };
}

// ============================================================================
// 2. MAIN STUDIO APPLICATION
// ============================================================================

export default function App() {
  const initial = useMemo(() => buildInitialGraph(), []);
  const [nodes, setNodes] = useState(initial.nodes);
  const [edges, setEdges] = useState(initial.edges);

  // View & Filter State
  const [activeMode, setActiveMode] = useState('Full Graph');
  const [selectedYear, setSelectedYear] = useState(2026);
  const [searchQuery, setSearchQuery] = useState('');
  const [explorerFilter, setExplorerFilter] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedId, setSelectedId] = useState('hub-context');
  const [hoveredId, setHoveredId] = useState(null);
  const [showLabels, setShowLabels] = useState(true);
  const [animatePulses, setAnimatePulses] = useState(true);
  const [relationSearch, setRelationSearch] = useState('');
  const [showRawJson, setShowRawJson] = useState(false);

  // Category visibility checkboxes
  const [visibleCats, setVisibleCats] = useState({
    knowledge: true,
    sessions: true,
    memory: true,
    gaps: true,
  });

  // Explorer accordion state
  const [openGroups, setOpenGroups] = useState({
    knowledge: true,
    sessions: true,
    memory: true,
    gaps: true,
  });

  // Canvas Camera & Interaction Refs
  const canvasRef = useRef(null);
  const camRef = useRef({ x: 0, y: 0, zoom: 0.92 });
  const dragRef = useRef({ mode: null, nodeId: null, startX: 0, startY: 0, camStartX: 0, camStartY: 0 });
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const activeRegulation = selectedYear <= 2026 ? 'JJR23' : selectedYear <= 2031 ? 'JJR27' : 'R32-NEP';
  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedId) || nodes[0], [nodes, selectedId]);

  // Center camera on a specific node
  const focusNode = useCallback((node) => {
    if (!node) return;
    setSelectedId(node.id);
    camRef.current = { x: -node.x * camRef.current.zoom, y: -node.y * camRef.current.zoom, zoom: Math.max(camRef.current.zoom, 1.05) };
  }, []);

  const resetCamera = useCallback(() => {
    camRef.current = { x: 0, y: 0, zoom: 0.92 };
  }, []);

  // --- LIVE AUTONOMOUS ACTIONS ---
  const handleRunAgentSession = () => {
    const num = 847 + nodes.filter((n) => n.id.startsWith('ses-dyn-')).length;
    const sesId = `ses-dyn-${Date.now()}`;
    const epiId = `epi-dyn-${Date.now()}`;
    const angle = Math.random() * Math.PI * 2;
    const sx = 235 + Math.cos(angle) * 145;
    const sy = -95 + Math.sin(angle) * 125;

    const newSession = {
      id: sesId,
      label: `SES-0${num} Autonomous ${activeRegulation} Compliance Audit`,
      category: 'sessions',
      subType: 'Agent Session',
      status: 'ACTIVE',
      x: sx,
      y: sy,
      radius: 9,
      memory_id: `mem_${sesId}`,
      memory_type: 'Episodic',
      source_reference: `autopilot://sessions/SES-0${num}`,
      confidence: 99,
      effective_from: `${selectedYear}-12-06`,
      effective_until: `${selectedYear + 8}-12-06`,
      approved_by: 'AUTOPILOT Policy Engine',
      tombstoned_at: null,
      latency: '2.14s',
      cost: '$0.008',
      trace: [
        `Intent: Autonomous ${activeRegulation} compliance check (${selectedYear})`,
        'Context Retrieved: 7 departments, 1,420 active student cohorts',
        `RAG Chunks Cited: ${activeRegulation} Academic Regulations + Hall Ticket Rules`,
        'Policy Check: L3 Autonomous Read & Verify (0 violations)',
        'Tool Execution: attendance.analyze -> outbox.emit(AUDIT_OK)',
        `Episodic Memory Written: mem_${epiId} linked to Operational Memory`,
      ],
    };

    const newEpisodic = {
      id: epiId,
      label: `Episodic #${num} (${activeRegulation} Verified)`,
      category: 'memory',
      subType: 'Episodic Memory',
      status: 'CONFIRMED',
      x: sx + 48,
      y: sy + 52,
      radius: 6.5,
      memory_id: `mem_${epiId}`,
      memory_type: 'Episodic',
      source_reference: `postgres://jntuhcej/episodic/${epiId}`,
      confidence: 98,
      effective_from: `${selectedYear}-12-06`,
      effective_until: `${selectedYear + 8}-12-06`,
      approved_by: 'AUTOPILOT Verifier',
      tombstoned_at: null,
      citation: `[${activeRegulation} · Episodic]`,
      content: `Recorded verified execution outcome for SES-0${num} under ${activeRegulation} (${selectedYear}). Zero cross-tenant RLS leaks.`,
    };

    setNodes((prev) => [...prev, newSession, newEpisodic]);
    setEdges((prev) => [
      ...prev,
      { id: `e-${sesId}-hub`, source: sesId, target: 'hub-sessions', relation: 'EXECUTED_BY' },
      { id: `e-${sesId}-reg`, source: sesId, target: activeRegulation === 'JJR27' ? 'doc-jjr27' : 'hub-jjr23', relation: 'CITES' },
      { id: `e-${sesId}-epi`, source: sesId, target: epiId, relation: 'PRODUCED_MEMORY' },
      { id: `e-${epiId}-ops`, source: epiId, target: 'hub-operational', relation: 'PRODUCED_MEMORY' },
    ]);
    setSelectedId(sesId);
  };

  const handleClusterAbstentions = () => {
    const gapId = `gap-dyn-${Date.now()}`;
    const num = 20 + nodes.filter((n) => n.id.startsWith('gap-dyn-')).length;
    const newGap = {
      id: gapId,
      label: `GAP-0${num} (3x Abstention: ${activeRegulation} Lab Swap)`,
      category: 'gaps',
      subType: 'Knowledge Gap',
      status: 'GAP_CLUSTER',
      x: -115 + (Math.random() - 0.5) * 90,
      y: 265 + (Math.random() - 0.5) * 60,
      radius: 9.5,
      memory_id: `mem_${gapId}`,
      memory_type: 'Working',
      source_reference: `postgres://jntuhcej/unanswered_doubt_clusters/${gapId}`,
      confidence: 61,
      effective_from: `${selectedYear}-12-06`,
      effective_until: 'Pending Approval',
      approved_by: 'Pending: HOD_CSE',
      tombstoned_at: null,
      citation: '[Clustered 3x · cosine < 0.15]',
      abstentions: [
        'Student 23JJ1A0512 (CSE-A): "Can we swap Thursday afternoon OS Lab to Friday morning?"',
        'Student 23JJ1A0529 (CSE-A): "Who approves a temporary lab batch swap under JJR23?"',
        'Student 23JJ1A0561 (CSE-A): "Does a lab swap require HOD or Faculty approval?"',
      ],
      proposedAnswer:
        'Temporary lab slot swaps require Subject Faculty confirmation + 1-click HOD approval via @cej_server_bot. Attendance automatically syncs to the swapped period.',
    };
    setNodes((prev) => [...prev, newGap]);
    setEdges((prev) => [
      ...prev,
      { id: `e-${gapId}-kb`, source: gapId, target: 'hub-confirmed', relation: 'PROMOTED_TO', dashed: true },
      { id: `e-${gapId}-ses`, source: gapId, target: 'hub-sessions', relation: 'EXECUTED_BY' },
    ]);
    setSelectedId(gapId);
  };

  const handlePromoteGap = (gapNode) => {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === gapNode.id
          ? {
              ...n,
              category: 'memory',
              subType: 'Confirmed Knowledge',
              status: 'CONFIRMED',
              memory_type: 'Institutional',
              confidence: 99,
              approved_by: 'HOD / HOSTEL_MANAGER (1-Click)',
              effective_until: '2050-06-30',
              citation: `[${activeRegulation} · CSE-A · Official]`,
              content: gapNode.proposedAnswer || gapNode.content,
            }
          : n
      )
    );
    setEdges((prev) =>
      prev.map((e) => (e.source === gapNode.id && e.target === 'hub-confirmed' ? { ...e, dashed: false } : e))
    );
  };

  const handleRecallCircular = (targetId = 'doc-cir-2026-14') => {
    const corrId = `corr-${Date.now()}`;
    const targetNode = nodes.find((n) => n.id === targetId);
    if (!targetNode || targetNode.status === 'SUPERSEDED') return;

    const nowIso = new Date().toISOString();
    const corrigendum = {
      id: corrId,
      label: `Corrigendum COR-${selectedYear}-15 (Replaces ${targetNode.label.slice(0, 12)})`,
      category: 'knowledge',
      subType: 'Corrigendum',
      status: 'CONFIRMED',
      regScope: activeRegulation,
      x: targetNode.x + 75,
      y: targetNode.y - 55,
      radius: 8.5,
      memory_id: `mem_${corrId}`,
      memory_type: 'Institutional',
      source_reference: `r2://jntuhcej/circulars/COR-${selectedYear}-15.pdf`,
      confidence: 100,
      effective_from: `${selectedYear}-12-06`,
      effective_until: `${selectedYear + 1}-06-30`,
      approved_by: 'OIE + PRINCIPAL',
      tombstoned_at: null,
      citation: `[${activeRegulation} · Corrigendum · Official]`,
      content: `Official Corrigendum superseding "${targetNode.label}". Old RAG chunks tombstoned and class chat cards stamped SUPERSEDED.`,
    };

    setNodes((prev) => [
      ...prev.map((n) =>
        n.id === targetId
          ? {
              ...n,
              status: 'SUPERSEDED',
              tombstoned_at: nowIso,
              citation: '[SUPERSEDED · RAG Tombstoned]',
            }
          : n
      ),
      corrigendum,
    ]);
    setEdges((prev) => [
      ...prev.map((e) => (e.source === targetId || e.target === targetId ? { ...e, dashed: true } : e)),
      { id: `e-${targetId}-${corrId}`, source: targetId, target: corrId, relation: 'TOMBSTONED_BY', dashed: true },
      { id: `e-${corrId}-hub`, source: corrId, target: 'hub-jjr23', relation: 'GOVERNED_BY' },
    ]);
    setSelectedId(targetId);
  };

  // --- HTML5 CANVAS 2D LUMINOUS GRAPH RENDERER ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let tick = 0;

    const isNodeVisible = (n) => {
      if (!visibleCats[n.category]) return false;
      if (activeMode === 'Agent Sessions' && n.category !== 'sessions' && !n.isHub) return false;
      if (activeMode === '5-Layer Memory' && n.category !== 'memory' && !n.isHub) return false;
      if (activeMode === 'Provenance & Recalls' && n.status !== 'SUPERSEDED' && n.status !== 'GAP_CLUSTER' && !n.isHub)
        return false;
      return true;
    };

    const render = () => {
      tick += 0.015;
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep pitch-black studio canvas with subtle radial center glow
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, w, h);

      const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.55);
      bgGrad.addColorStop(0, 'rgba(56, 189, 248, 0.07)');
      bgGrad.addColorStop(0.5, 'rgba(14, 165, 233, 0.02)');
      bgGrad.addColorStop(1, 'rgba(5, 8, 15, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const cam = camRef.current;
      const toScreen = (nx, ny) => ({
        sx: w / 2 + cam.x + nx * cam.zoom,
        sy: h / 2 + cam.y + ny * cam.zoom,
      });

      const curNodes = nodesRef.current;
      const curEdges = edgesRef.current;
      const nodeMap = new Map(curNodes.map((n) => [n.id, n]));

      const focusId = hoveredId || selectedId;
      const neighborSet = new Set([focusId]);
      curEdges.forEach((e) => {
        if (e.source === focusId) neighborSet.add(e.target);
        if (e.target === focusId) neighborSet.add(e.source);
      });

      // 1. Draw Luminous Filaments (Edges)
      curEdges.forEach((e, idx) => {
        const a = nodeMap.get(e.source);
        const b = nodeMap.get(e.target);
        if (!a || !b || !isNodeVisible(a) || !isNodeVisible(b)) return;

        const pa = toScreen(a.x, a.y);
        const pb = toScreen(b.x, b.y);
        const isConnected = e.source === focusId || e.target === focusId;
        const isTomb = a.status === 'SUPERSEDED' || b.status === 'SUPERSEDED' || e.relation === 'TOMBSTONED_BY';

        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        if (e.dashed || isTomb) {
          ctx.setLineDash([4, 4]);
        } else {
          ctx.setLineDash([]);
        }

        if (isTomb) {
          ctx.strokeStyle = isConnected ? 'rgba(244, 63, 94, 0.75)' : 'rgba(244, 63, 94, 0.22)';
          ctx.lineWidth = isConnected ? 1.4 : 0.7;
        } else if (isConnected) {
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
          ctx.lineWidth = 1.4;
        } else {
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
          ctx.lineWidth = 0.65;
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Animated Light Pulses on connected edges
        if (animatePulses && (isConnected || (a.isHub && b.isHub))) {
          const t = (tick * 0.55 + idx * 0.19) % 1;
          const px = pa.sx + (pb.sx - pa.sx) * t;
          const py = pa.sy + (pb.sy - pa.sy) * t;
          ctx.beginPath();
          ctx.arc(px, py, isConnected ? 2.4 : 1.7, 0, Math.PI * 2);
          ctx.fillStyle = isTomb ? '#fb7185' : '#e0f2fe';
          ctx.fill();
        }

        // Edge Relation Label on hover/selection
        if (hoveredId && isConnected && cam.zoom > 0.65) {
          const mx = (pa.sx + pb.sx) / 2;
          const my = (pa.sy + pb.sy) / 2;
          ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
          ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
          ctx.textAlign = 'center';
          ctx.fillText(e.relation, mx, my - 3);
        }
      });

      // 2. Draw Luminous Constellation Nodes
      curNodes.forEach((n) => {
        if (!isNodeVisible(n)) return;
        const { sx, sy } = toScreen(n.x, n.y);
        if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;

        const isSel = n.id === selectedId;
        const isHov = n.id === hoveredId;
        const isNeighbor = neighborSet.has(n.id);
        const matchesSearch = !searchQuery || n.label.toLowerCase().includes(searchQuery.toLowerCase());
        const isHistoricalReg = selectedYear >= 2027 && n.regScope === 'JJR23';
        const isFutureHighlight = selectedYear >= 2027 && n.regScope === 'JJR27';

        const r = Math.max(2.5, n.radius * Math.min(cam.zoom, 1.35));

        let coreColor = '#e0f2fe';
        let glowColor = 'rgba(56, 189, 248, 0.55)';
        if (n.status === 'SUPERSEDED') {
          coreColor = '#fb7185';
          glowColor = 'rgba(244, 63, 94, 0.55)';
        } else if (n.status === 'GAP_CLUSTER') {
          coreColor = '#fbbf24';
          glowColor = 'rgba(245, 158, 11, 0.6)';
        } else if (n.category === 'sessions') {
          coreColor = '#7dd3fc';
          glowColor = 'rgba(14, 165, 233, 0.55)';
        } else if (n.memory_type === 'Episodic' || n.memory_type === 'Working') {
          coreColor = '#c4b5fd';
          glowColor = 'rgba(139, 92, 246, 0.5)';
        } else if (isFutureHighlight) {
          coreColor = '#6ee7b7';
          glowColor = 'rgba(16, 185, 129, 0.65)';
        }

        const alpha = !matchesSearch ? 0.14 : isHistoricalReg && !isSel ? 0.45 : isNeighbor || n.isHub ? 1 : 0.72;
        ctx.globalAlpha = alpha;

        // Soft Radial Halo
        if (n.isHub || isSel || isHov || n.status === 'GAP_CLUSTER' || isFutureHighlight) {
          const haloR = r * (n.isHub ? 3.2 : 2.6);
          const grad = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, haloR);
          grad.addColorStop(0, glowColor);
          grad.addColorStop(1, 'rgba(5, 8, 15, 0)');
          ctx.beginPath();
          ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }

        // Core Circle
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = coreColor;
        ctx.fill();

        if (isSel || isHov || n.status === 'SUPERSEDED') {
          ctx.beginPath();
          ctx.arc(sx, sy, r + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = n.status === 'SUPERSEDED' ? '#f43f5e' : '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Crisp Labels
        if (showLabels && (n.isHub || isSel || isHov || isNeighbor || cam.zoom > 1.05)) {
          ctx.font = n.isHub || isSel ? '600 11px Inter, system-ui, sans-serif' : '9.5px Inter, system-ui, sans-serif';
          ctx.fillStyle = isSel || n.isHub ? '#f8fafc' : 'rgba(203, 213, 225, 0.82)';
          ctx.textAlign = 'left';
          ctx.fillText(n.label, sx + r + 5, sy + 3.5);
        }

        ctx.globalAlpha = 1;
      });

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [activeMode, visibleCats, selectedId, hoveredId, showLabels, animatePulses, searchQuery, selectedYear]);

  // --- CANVAS POINTER EVENTS (PAN, ZOOM, NODE DRAG, HOVER, SELECT) ---
  const screenToWorld = (clientX, clientY) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = camRef.current;
    return {
      wx: (sx - rect.width / 2 - cam.x) / cam.zoom,
      wy: (sy - rect.height / 2 - cam.y) / cam.zoom,
    };
  };

  const findNodeAt = (wx, wy) => {
    for (let i = nodesRef.current.length - 1; i >= 0; i--) {
      const n = nodesRef.current[i];
      if (!visibleCats[n.category]) continue;
      if (Math.hypot(n.x - wx, n.y - wy) <= Math.max(n.radius + 7, 12)) return n;
    }
    return null;
  };

  const onMouseDown = (e) => {
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    if (hit) {
      setSelectedId(hit.id);
      dragRef.current = { mode: 'node', nodeId: hit.id, startX: e.clientX, startY: e.clientY };
    } else {
      dragRef.current = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        camStartX: camRef.current.x,
        camStartY: camRef.current.y,
      };
    }
  };

  const onMouseMove = (e) => {
    const d = dragRef.current;
    if (d.mode === 'pan') {
      camRef.current.x = d.camStartX + (e.clientX - d.startX);
      camRef.current.y = d.camStartY + (e.clientY - d.startY);
      return;
    }
    if (d.mode === 'node' && d.nodeId) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      setNodes((prev) => prev.map((n) => (n.id === d.nodeId ? { ...n, x: wx, y: wy } : n)));
      return;
    }
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    setHoveredId(hit ? hit.id : null);
  };

  const onMouseUp = () => {
    dragRef.current.mode = null;
  };

  const onWheel = (e) => {
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    camRef.current.zoom = Math.max(0.4, Math.min(2.5, camRef.current.zoom * factor));
  };

  // Connected relations for Right Inspector
  const connectedRelations = useMemo(() => {
    if (!selectedNode) return [];
    const list = [];
    edges.forEach((e) => {
      if (e.source === selectedNode.id) {
        const target = nodes.find((n) => n.id === e.target);
        if (target) list.push({ dir: 'out', relation: e.relation, node: target });
      } else if (e.target === selectedNode.id) {
        const source = nodes.find((n) => n.id === e.source);
        if (source) list.push({ dir: 'in', relation: e.relation, node: source });
      }
    });
    return list.filter((r) => !relationSearch || r.node.label.toLowerCase().includes(relationSearch.toLowerCase()));
  }, [selectedNode, edges, nodes, relationSearch]);

  // Explorer grouped items (curated top-level items + dynamic nodes)
  const explorerGroups = useMemo(() => {
    const q = explorerFilter.toLowerCase();
    const filterFn = (n) => !n.id.startsWith('sat-') && (!q || n.label.toLowerCase().includes(q));
    return [
      { key: 'knowledge', title: 'Institutional Knowledge', items: nodes.filter((n) => n.category === 'knowledge' && filterFn(n)) },
      { key: 'sessions', title: 'Agent Sessions (AUTOPILOT)', items: nodes.filter((n) => n.category === 'sessions' && filterFn(n)) },
      { key: 'memory', title: '5-Layer Memory Store', items: nodes.filter((n) => n.category === 'memory' && filterFn(n)) },
      { key: 'gaps', title: 'Knowledge Gaps & Tombstones', items: nodes.filter((n) => n.category === 'gaps' && filterFn(n)) },
    ];
  }, [nodes, explorerFilter]);

  return (
    <div className="w-full h-full overflow-hidden flex flex-col bg-[#05080f] text-[#f1f5f9] font-sans select-none">
      {/* ================================================================ */}
      {/* 1. TOP TOOLBAR (44px)                                            */}
      {/* ================================================================ */}
      <header className="shrink-0 bg-[#0d121c] border-b border-[#1c2536] px-3 py-1.5 text-xs z-30">
        {/* Row 1: Brand + Mode Pills + ml-auto Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap py-1">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 rounded-md bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center shadow-[0_0_12px_rgba(56,189,248,0.4)]">
              <Network className="w-3.5 h-3.5 text-cyan-300" />
            </div>
            <span className="font-bold text-sm tracking-tight text-white">Knowledge Graph</span>
          </div>

          <div className="hidden sm:flex items-center gap-1 ml-1 bg-[#080c14] p-0.5 rounded-lg border border-[#1c2536]">
            {['Full Graph', 'Agent Sessions', '5-Layer Memory', 'Provenance & Recalls'].map((m) => (
              <button
                key={m}
                onClick={() => setActiveMode(m)}
                className={`px-2 py-1 rounded-md text-[10px] font-medium transition ${
                  activeMode === m ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/30' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1 flex-wrap">
            <button
              onClick={handleRunAgentSession}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-medium transition text-[10px]"
            >
              <Plus className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Run Agent Session</span>
            </button>
            <button
              onClick={handleClusterAbstentions}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-medium transition text-[10px]"
            >
              <Sparkles className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Cluster 3x</span>
            </button>
            <button
              onClick={() => handleRecallCircular('doc-cir-2026-14')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 font-medium transition text-[10px]"
            >
              <FileWarning className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Recall Circular</span>
            </button>
          </div>
        </div>

        {/* Row 2: Search + Year Selector + Counters */}
        <div className="flex items-center gap-2 flex-wrap py-1 border-t border-[#1c2536]/50">
          <div className="relative w-40 sm:w-32 md:w-40 lg:w-48 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2 top-1.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery) {
                  const found = nodes.find((n) => n.label.toLowerCase().includes(searchQuery.toLowerCase()));
                  if (found) focusNode(found);
                }
              }}
              placeholder="Search nodes..."
              className="w-full bg-[#080c14] border border-[#1c2536] rounded-md pl-7 pr-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-[#080c14] border border-[#1c2536] rounded-md px-2 py-1">
            <Clock className="w-3 h-3 text-cyan-400" />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-[10px] font-mono text-white focus:outline-none"
            >
              {[2026, 2027, 2028, 2030, 2032, 2035, 2040, 2050].map((y) => (
                <option key={y} value={y} className="bg-[#0d121c]">
                  {y}
                </option>
              ))}
            </select>
            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300">
              {activeRegulation}
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
            <span>{nodes.length}N</span>
            <span>·</span>
            <span>{edges.length}E</span>
          </div>
        </div>
      </header>

      {/* ================================================================ */}
      {/* 2. MAIN WORKSPACE (ICON RAIL + EXPLORER + CANVAS + INSPECTOR)    */}
      {/* ================================================================ */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Icon Rail (44px) */}
        <aside className="w-11 shrink-0 bg-[#090d15] border-r border-[#1c2536] flex flex-col items-center py-2.5 gap-2">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            title="Toggle Explorer"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
          {[
            { icon: Network, mode: 'Full Graph', title: 'Graph Explorer' },
            { icon: Cpu, mode: 'Agent Sessions', title: 'Agent Sessions' },
            { icon: Brain, mode: '5-Layer Memory', title: '5-Layer Memory' },
            { icon: AlertTriangle, mode: 'Provenance & Recalls', title: 'Gaps & Tombstones' },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeMode === item.mode;
            return (
              <button
                key={item.mode}
                onClick={() => setActiveMode(item.mode)}
                title={item.title}
                className={`p-2 rounded-lg transition ${
                  active ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
          <div className="mt-auto">
            <button
              onClick={resetCamera}
              title="Reset Camera"
              className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Left Explorer Sidebar (250px, collapsible) */}
        {sidebarOpen && (
          <aside className="w-[250px] max-md:hidden shrink-0 bg-[#0b0f17] border-r border-[#1c2536] flex flex-col min-h-0">
            <div className="p-2.5 border-b border-[#1c2536] space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Entity & Memory Explorer
              </div>
              <div className="relative">
                <Search className="w-3 h-3 text-slate-500 absolute left-2 top-2" />
                <input
                  value={explorerFilter}
                  onChange={(e) => setExplorerFilter(e.target.value)}
                  placeholder="Filter entities..."
                  className="w-full bg-[#060910] border border-[#1c2536] rounded-md pl-6 pr-2 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2 text-xs">
              {explorerGroups.map((grp) => (
                <div key={grp.key} className="space-y-1">
                  <div className="flex items-center justify-between px-1 py-1 rounded hover:bg-white/5">
                    <button
                      onClick={() => setOpenGroups((p) => ({ ...p, [grp.key]: !p[grp.key] }))}
                      className="flex items-center gap-1 text-[11px] font-semibold text-slate-300 truncate"
                    >
                      {openGroups[grp.key] ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
                      {grp.title}
                    </button>
                    <input
                      type="checkbox"
                      checked={visibleCats[grp.key]}
                      onChange={() => setVisibleCats((p) => ({ ...p, [grp.key]: !p[grp.key] }))}
                      className="accent-cyan-400 w-3 h-3 cursor-pointer"
                    />
                  </div>

                  {openGroups[grp.key] && (
                    <div className="pl-3 space-y-0.5">
                      {grp.items.map((item) => {
                        const isSel = item.id === selectedId;
                        return (
                          <button
                            key={item.id}
                            onClick={() => focusNode(item)}
                            className={`w-full text-left px-2 py-1 rounded text-[11px] flex items-center gap-1.5 truncate transition ${
                              isSel
                                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/30'
                                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                item.status === 'SUPERSEDED'
                                  ? 'bg-rose-400'
                                  : item.status === 'GAP_CLUSTER'
                                  ? 'bg-amber-400'
                                  : item.category === 'sessions'
                                  ? 'bg-sky-400'
                                  : 'bg-cyan-300'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Center Interactive Luminous Knowledge Graph Canvas */}
        <main className="flex-1 relative bg-[#05080f] min-w-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
            onWheel={onWheel}
            className="w-full h-full block cursor-grab active:cursor-grabbing"
          />

          {/* Bottom-Left Floating Controls & Legend */}
          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 bg-[#0b0f17]/90 backdrop-blur-md border border-[#1c2536] rounded-xl px-3 py-1.5 text-[11px] shadow-2xl">
            <div className="flex items-center gap-3 pr-2 border-r border-[#1c2536]">
              <span className="flex items-center gap-1 text-cyan-200"><span className="w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_6px_#38bdf8]" /> Institutional</span>
              <span className="flex items-center gap-1 text-sky-300"><span className="w-2 h-2 rounded-full bg-sky-400" /> Sessions</span>
              <span className="flex items-center gap-1 text-amber-300"><span className="w-2 h-2 rounded-full bg-amber-400" /> Gap</span>
              <span className="flex items-center gap-1 text-rose-300"><span className="w-2 h-2 rounded-full bg-rose-400" /> Tombstoned</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => (camRef.current.zoom = Math.min(2.5, camRef.current.zoom * 1.18))}
                className="p-1 rounded hover:bg-white/10 text-slate-300"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => (camRef.current.zoom = Math.max(0.4, camRef.current.zoom * 0.85))}
                className="p-1 rounded hover:bg-white/10 text-slate-300"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button onClick={resetCamera} className="p-1 rounded hover:bg-white/10 text-slate-300" title="Fit to Screen">
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setShowLabels((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] border ${
                  showLabels ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200' : 'border-[#1c2536] text-slate-400'
                }`}
              >
                Labels
              </button>
              <button
                onClick={() => setAnimatePulses((v) => !v)}
                className={`px-2 py-0.5 rounded text-[10px] border ${
                  animatePulses ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-200' : 'border-[#1c2536] text-slate-400'
                }`}
              >
                Pulses
              </button>
            </div>
          </div>
        </main>

        {/* Right Inspector Panel (320px) */}
        <aside className="w-[320px] max-xl:hidden shrink-0 bg-[#0b0f17] border-l border-[#1c2536] flex flex-col min-h-0 text-xs">
          {selectedNode && (
            <>
              {/* Inspector Header */}
              <div className="p-3.5 border-b border-[#1c2536] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#161e2e] text-cyan-300 border border-[#243047]">
                    {selectedNode.subType}
                  </span>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      selectedNode.status === 'SUPERSEDED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : selectedNode.status === 'GAP_CLUSTER'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {selectedYear >= 2027 && selectedNode.regScope === 'JJR23' ? 'HISTORICAL' : selectedNode.status}
                  </span>
                </div>
                <h2 className="text-sm font-bold text-white leading-snug">{selectedNode.label}</h2>
              </div>

              {/* Scrollable Inspector Content */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
                {/* Provenance & Governance Card */}
                <div className="rounded-xl bg-[#070a12] border border-[#1c2536] p-3 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <span>Provenance & Governance</span>
                    <span className="font-mono text-cyan-400">tenant: jntuhcej</span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 font-mono text-[10.5px]">
                    <span className="text-slate-500">memory_id</span>
                    <span className="text-slate-200 truncate">{selectedNode.memory_id}</span>
                    <span className="text-slate-500">memory_type</span>
                    <span className="text-cyan-300">{selectedNode.memory_type}</span>
                    <span className="text-slate-500">effective</span>
                    <span className="text-slate-200">{selectedNode.effective_from} → {selectedNode.effective_until}</span>
                    <span className="text-slate-500">approved_by</span>
                    <span className="text-slate-200 truncate">{selectedNode.approved_by}</span>
                    {selectedNode.tombstoned_at && (
                      <>
                        <span className="text-rose-400">tombstoned_at</span>
                        <span className="text-rose-300 truncate">{selectedNode.tombstoned_at}</span>
                      </>
                    )}
                  </div>
                  <div className="pt-1">
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-slate-500">Confidence Score</span>
                      <span className="font-mono text-emerald-400">{selectedNode.confidence}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#161e2e] overflow-hidden">
                      <div className="h-full bg-cyan-400" style={{ width: `${selectedNode.confidence}%` }} />
                    </div>
                  </div>
                </div>

                {/* Context-Specific Content: Agent Session Trace OR Knowledge Gap OR Chunk */}
                {selectedNode.trace ? (
                  <div className="rounded-xl bg-[#070a12] border border-[#1c2536] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                        AUTOPILOT Session Trace
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {selectedNode.latency} · {selectedNode.cost}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {selectedNode.trace.map((step, i) => (
                        <div key={i} className="flex items-start gap-2 text-[11px] text-slate-300 leading-relaxed">
                          <span className="font-mono text-[10px] text-cyan-400 mt-0.5">0{i + 1}</span>
                          <span>{step}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : selectedNode.status === 'GAP_CLUSTER' && selectedNode.abstentions ? (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                      3x Clustered @agent Abstentions (cosine &lt; 0.15)
                    </div>
                    <div className="space-y-1.5 text-[11px] text-amber-100/90">
                      {selectedNode.abstentions.map((q, i) => (
                        <div key={i} className="p-2 rounded bg-[#070a12]/80 border border-amber-500/20">
                          {q}
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => handlePromoteGap(selectedNode)}
                      className="w-full py-2 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#05080f] font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve & Promote to Confirmed KB
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#070a12] border border-[#1c2536] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-mono text-cyan-300">{selectedNode.citation}</span>
                      <span className="font-mono text-slate-500">VECTOR(768)</span>
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed">{selectedNode.content}</p>
                    <div className="font-mono text-[10px] text-slate-500 truncate pt-1 border-t border-[#1c2536]">
                      {selectedNode.source_reference}
                    </div>
                  </div>
                )}

                {/* Connected Entities & Relations */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Connected Entities ({connectedRelations.length})
                    </span>
                  </div>
                  <input
                    value={relationSearch}
                    onChange={(e) => setRelationSearch(e.target.value)}
                    placeholder="Filter relations..."
                    className="w-full bg-[#070a12] border border-[#1c2536] rounded-md px-2.5 py-1 text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <div className="space-y-1 max-h-44 overflow-y-auto">
                    {connectedRelations.map((r, idx) => (
                      <button
                        key={idx}
                        onClick={() => focusNode(r.node)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#070a12] hover:bg-[#111827] border border-[#1c2536] flex items-center justify-between gap-2 transition"
                      >
                        <span className="truncate text-[11px] text-slate-200">{r.node.label}</span>
                        <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 shrink-0">
                          {r.dir === 'out' ? `${r.relation} →` : `← ${r.relation}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Context-Aware Action Bar */}
              <div className="p-3 border-t border-[#1c2536] flex items-center gap-2 bg-[#090d15]">
                {selectedNode.category === 'knowledge' && selectedNode.status !== 'SUPERSEDED' && (
                  <button
                    onClick={() => handleRecallCircular(selectedNode.id)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-semibold text-[11px] transition"
                  >
                    Tombstone / Recall
                  </button>
                )}
                <button
                  onClick={() => setShowRawJson((v) => !v)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#161e2e] hover:bg-[#1e293b] border border-[#243047] text-slate-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition"
                >
                  <Code className="w-3.5 h-3.5 text-cyan-400" /> Inspect JSON
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Raw JSON Modal */}
      {showRawJson && selectedNode && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0b0f17] border border-[#1c2536] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 bg-[#0d121c] border-b border-[#1c2536] flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-cyan-300">Raw Provenance & Graph Entity JSON</span>
              <button onClick={() => setShowRawJson(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono text-cyan-200 overflow-auto max-h-[65vh] bg-[#05080f]">
              {JSON.stringify(selectedNode, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}