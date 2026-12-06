import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  Server,
  AlertTriangle,
  HardDrive,
  CheckCircle2,
  Clock,
  Terminal,
  RefreshCw,
  Search,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Activity,
  Cpu,
  Lock,
  Play,
  Layers,
  Database,
  Globe,
  X,
  Filter,
  Sliders,
  Zap,
  FileCode2,
  ExternalLink,
  Check,
  Radio,
  Wifi
} from 'lucide-react';

// --- INITIAL DATA & MOCK TELEMETRY ---

const ENVIRONMENTS = [
  { id: 'prod-01', name: 'Prod-Cluster-01', region: 'us-east-1', scoreOffset: 0 },
  { id: 'eu-core', name: 'EU-Sovereign-Core', region: 'eu-central-1', scoreOffset: 2 },
  { id: 'ap-edge', name: 'AP-South-Edge-Mesh', region: 'ap-south-1', scoreOffset: -3 },
  { id: 'staging', name: 'Staging-Canary-04', region: 'us-west-2', scoreOffset: -5 },
];

const INITIAL_CONTROLS = [
  {
    id: 'CTL-01',
    code: 'SYS-204',
    name: 'SSH Root Login Disabled & Hardware Key MFA',
    description: 'Enforces PermitRootLogin no and FIDO2/U2F hardware attestation across all bastion & compute nodes.',
    owner: 'SecOps',
    severity: 'High',
    state: 'Enforced',
    compliancePct: 100,
    nodesCovered: '142 / 142',
    lastAudit: '4m ago'
  },
  {
    id: 'CTL-02',
    code: 'NET-109',
    name: 'mTLS Strict Ingress Mesh & SPIFFE/SPIRE ID',
    description: 'Zero-trust workload identity injection and mutual TLS between all gateway and microservice pods.',
    owner: 'Platform Team',
    severity: 'Critical',
    state: 'Enforced',
    compliancePct: 98.6,
    nodesCovered: '1,240 / 1,258',
    lastAudit: '12m ago'
  },
  {
    id: 'CTL-03',
    code: 'DAT-502',
    name: 'PostgreSQL Row-Level Security & AES-256 GCM',
    description: 'Enforces tenant isolation RLS policies with automated key rotation every 72 hours via Vault.',
    owner: 'Database Reliability',
    severity: 'Critical',
    state: 'Warning',
    compliancePct: 91.4,
    nodesCovered: '32 / 35',
    lastAudit: '1h ago'
  },
  {
    id: 'CTL-04',
    code: 'SEC-881',
    name: 'Ephemeral Kernel Debugging & BPF Trace Auditing',
    description: 'eBPF program verification via restricted verifier hooks. Rootless kernel tracing enabled.',
    owner: 'Kernel Core',
    severity: 'Medium',
    state: 'Enforced',
    compliancePct: 100,
    nodesCovered: '142 / 142',
    lastAudit: '30m ago'
  },
  {
    id: 'CTL-05',
    code: 'OPS-303',
    name: 'Automated Container Image Vulnerability Gating',
    description: 'Blocks deployment of container images with unpatched CVSS >= 8.0 vulnerabilities in CI/CD pipeline.',
    owner: 'DevSecOps',
    severity: 'High',
    state: 'Drift Detected',
    compliancePct: 84.0,
    nodesCovered: '12 / 14 clusters',
    lastAudit: '2h ago'
  }
];

export function AegisSysOpsDashboard() {
  const [selectedEnv, setSelectedEnv] = useState(ENVIRONMENTS[0]);
  const [activeTab, setActiveTab] = useState('compliance');
  const [searchQuery, setSearchQuery] = useState('');
  const [controls, setControls] = useState(INITIAL_CONTROLS);
  const [runningRemediation, setRunningRemediation] = useState<string | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [utcTime, setUtcTime] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toUTCString().slice(17, 25));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const [logs, setLogs] = useState([
    { ts: '12:24:18', level: 'OK', unit: 'aegis-mesh', msg: 'SPIFFE/SPIRE SVID certificate rotation successfully verified.' },
    { ts: '12:22:05', level: 'WARN', unit: 'vault-sync', msg: 'Postgres RLS key rotation skew detected on node us-east-3b.' },
    { ts: '12:19:40', level: 'INFO', unit: 'kernel-bpf', msg: 'eBPF verifier attached to sys_enter_execve safely.' },
    { ts: '12:15:10', level: 'OK', unit: 'sec-agent', msg: 'Node hardware key attestation handshake passed.' },
  ]);

  const activeIncidentsCount = useMemo(() => {
    return controls.filter(c => c.state !== 'Enforced').length;
  }, [controls]);

  const handleRemediate = (id: string) => {
    setRunningRemediation(id);
    setLogs(prev => [
      { ts: utcTime || '12:25:00', level: 'INFO', unit: 'remediation-daemon', msg: `Initiated automated runbook playbook for control ${id}...` },
      ...prev
    ]);
    setTimeout(() => {
      setControls(prev =>
        prev.map(c => (c.id === id ? { ...c, state: 'Enforced', compliancePct: 100, lastAudit: 'Just now' } : c))
      );
      setRunningRemediation(null);
      setLogs(prev => [
        { ts: utcTime || '12:25:00', level: 'OK', unit: 'remediation-daemon', msg: `Control ${id} successfully reconciled and verified compliant.` },
        ...prev
      ]);
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-[#07090C] text-slate-200 font-sans antialiased flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Top Header Navigation & Status Bar */}
      <header className="border-b border-[#1E242B] bg-[#0A0D12] sticky top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-white text-sm">AEGIS</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#161B22] border border-[#21262D] text-slate-400">
                  SYS-OPS v4.2
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">Enterprise Infrastructure & Compliance Control Plane</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Cluster Selector */}
            <div className="relative">
              <select
                value={selectedEnv.id}
                onChange={(e) => {
                  const found = ENVIRONMENTS.find(ev => ev.id === e.target.value);
                  if (found) setSelectedEnv(found);
                }}
                aria-label="Select Infrastructure Environment"
                className="appearance-none bg-[#0F1216] border border-[#1E242B] text-xs font-mono text-slate-200 rounded-md pl-7 pr-8 py-1.5 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                {ENVIRONMENTS.map(env => (
                  <option key={env.id} value={env.id}>
                    {env.name} ({env.region})
                  </option>
                ))}
              </select>
              <Globe className="w-3.5 h-3.5 text-emerald-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <ChevronDown className="w-3 h-3 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Real-Time Ticking UTC Clock */}
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0F1216] border border-[#1E242B] text-xs font-mono tabular-nums text-slate-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{utcTime || '12:25:00 UTC'}</span>
            </div>

            {/* Root Status Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-mono text-emerald-300">
              <Lock className="w-3 h-3 text-emerald-400" />
              <span className="hidden sm:inline">SYS-ADMIN:</span>
              <span className="font-semibold text-emerald-400">ROOT</span>
            </div>
          </div>
        </div>

        {/* Mobile/Tablet Secondary Tab Strip */}
        <div className="flex lg:hidden overflow-x-auto border-t border-[#1E242B] px-3 py-1.5 gap-1.5 no-scrollbar">
          {[
            { id: 'compliance', label: 'Compliance & Patching', count: controls.length },
            { id: 'nodes', label: 'Nodes', count: '142' },
            { id: 'incidents', label: 'Incidents', count: activeIncidentsCount },
            { id: 'assets', label: 'Assets', count: '1,284' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                activeTab === tab.id
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200 bg-[#0F1216]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#161B22] text-[10px] font-mono">{tab.count}</span>
            </button>
          ))}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-[1600px] mx-auto px-4 py-6 flex-1 w-full space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#0D1117] border border-[#1E242B] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500" />
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span>SYSTEM COMPLIANCE</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tracking-tight text-white">94.8%</span>
              <span className="text-xs text-emerald-400 font-mono">+1.2% this week</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">142 nodes fully hardened in {selectedEnv.name}</p>
          </div>

          <div className="p-4 rounded-xl bg-[#0D1117] border border-[#1E242B] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500" />
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span>ACTIVE DRIFTS & WARNINGS</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tracking-tight text-white">{activeIncidentsCount}</span>
              <span className="text-xs text-amber-400 font-mono">Requires reconciliation</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">PostgreSQL RLS & CI/CD Gating</p>
          </div>

          <div className="p-4 rounded-xl bg-[#0D1117] border border-[#1E242B] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-blue-500" />
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span>ACTIVE MESH WORKLOADS</span>
              <Wifi className="w-4 h-4 text-blue-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tracking-tight text-white">1,258</span>
              <span className="text-xs text-blue-400 font-mono">mTLS Strict</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Zero unencrypted sidecars detected</p>
          </div>

          <div className="p-4 rounded-xl bg-[#0D1117] border border-[#1E242B] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-purple-500" />
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span>KERNEL eBPF PROBES</span>
              <Cpu className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tracking-tight text-white">48,291</span>
              <span className="text-xs text-purple-400 font-mono">Events / sec</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Zero unauthorized syscall anomalies</p>
          </div>
        </div>

        {/* Section Header & Search / Filters */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#0D1117] border border-[#1E242B] p-4 rounded-xl">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white tracking-tight">Enterprise Infrastructure Controls & Compliance</h2>
              <p className="text-xs text-slate-400">Manage security baselines, zero-trust policies, and automated runbook reconciliation.</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search controls, codes, owners..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#07090C] border border-[#1E242B] rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              onClick={() => {
                setLogs(prev => [
                  { ts: utcTime || '12:25:00', level: 'OK', unit: 'fleet-sync', msg: 'Full cluster inventory and compliance re-scan triggered.' },
                  ...prev
                ]);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161B22] border border-[#21262D] text-xs font-mono text-slate-300 hover:bg-[#1F242C] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Rescan</span>
            </button>
          </div>
        </div>

        {/* Controls Table / List */}
        <div className="bg-[#0D1117] border border-[#1E242B] rounded-xl overflow-hidden shadow-xl">
          <div className="px-4 py-3 bg-[#090B0E] border-b border-[#1E242B] flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400">Hardening Baselines & Compliance Controls</span>
            <span className="text-xs font-mono text-emerald-400">Showing {controls.length} controls</span>
          </div>

          <div className="divide-y divide-[#1E242B]">
            {controls
              .filter(c =>
                c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                c.owner.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((control) => (
                <div key={control.id} className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#12161D]/50 transition-colors">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#161B22] border border-[#21262D] text-emerald-400 font-semibold">
                        {control.code}
                      </span>
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                        control.severity === 'Critical'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                          : control.severity === 'High'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                          : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                      }`}>
                        {control.severity}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">Owner: {control.owner}</span>
                    </div>

                    <h3 className="text-sm font-semibold text-white">{control.name}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{control.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 md:gap-6 justify-between md:justify-end shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-[#1E242B]">
                    <div className="text-right">
                      <div className="text-xs font-mono text-slate-400">Compliance</div>
                      <div className="text-sm font-mono font-bold text-white">{control.compliancePct}%</div>
                      <div className="text-[10px] font-mono text-slate-500">{control.nodesCovered}</div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-mono text-slate-400">Status</div>
                      <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium ${
                        control.state === 'Enforced'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : control.state === 'Warning'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          control.state === 'Enforced' ? 'bg-emerald-400' : control.state === 'Warning' ? 'bg-amber-400' : 'bg-rose-400 animate-ping'
                        }`} />
                        <span>{control.state}</span>
                      </div>
                    </div>

                    <div>
                      {control.state === 'Enforced' ? (
                        <button
                          disabled
                          className="px-3 py-1.5 rounded-lg bg-[#161B22] border border-[#21262D] text-xs font-mono text-slate-500 cursor-not-allowed flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Compliant</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleRemediate(control.id)}
                          disabled={runningRemediation === control.id}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs font-mono hover:bg-emerald-400 transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                        >
                          {runningRemediation === control.id ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Reconciling...</span>
                            </>
                          ) : (
                            <>
                              <Zap className="w-3.5 h-3.5" />
                              <span>Auto-Remediate</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </main>

      {/* ==================== COLLAPSIBLE LIVE TERMINAL / JOURNALCTL DRAWER ==================== */}
      <footer className="border-t border-[#1E242B] bg-[#090B0E] mt-auto">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6">
          <button
            onClick={() => setTerminalOpen((prev) => !prev)}
            className="w-full py-2 flex items-center justify-between text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-200 font-semibold">AEGIS LIVE TELEMETRY STREAM</span>
              <span className="hidden sm:inline text-slate-500">
                — journalctl -u aegis-agent -f ({selectedEnv.name})
              </span>
            </div>
            <div className="flex items-center gap-2 text-emerald-400">
              <span>{terminalOpen ? 'Collapse Console' : 'Expand Console'}</span>
              {terminalOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </div>
          </button>

          {terminalOpen && (
            <div className="mb-3 p-3 rounded-lg bg-[#06080A] border border-[#1E242B] font-mono text-[11px] max-h-48 overflow-y-auto space-y-1">
              {logs.map((entry, idx) => (
                <div key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="text-slate-500 shrink-0 tabular-nums">{entry.ts}</span>
                  <span
                    className={`px-1.5 rounded text-[10px] shrink-0 ${
                      entry.level === 'WARN'
                        ? 'bg-amber-500/20 text-amber-400'
                        : entry.level === 'OK'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-blue-500/15 text-blue-400'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-teal-400 shrink-0">{entry.unit}:</span>
                  <span className="text-slate-300">{entry.msg}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
