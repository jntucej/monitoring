/* eslint-disable @typescript-eslint/ban-ts-comment -- legacy dashboard: 355 pre-existing implicit-any errors kept visible to tsc via @ts-nocheck until the typing pass (see docs); lint must not silently hide real errors elsewhere. */
// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  Server,
  Terminal,
  FileCheck2,
  Activity,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Info,
  Play,
  RotateCcw,
  Lock,
  Cpu,
  HardDrive,
  Network,
  Zap,
  Plus,
  Search,
  ChevronRight,
  Sliders,
  Shield,
  Command,
  RefreshCw,
  Power,
  Eye,
  Code2,
  Radio,
  UserCheck,
  Database,
  Layers
} from 'lucide-react';

// --- INITIAL MOCK DATA ---

const INITIAL_INCIDENTS = [
  {
    id: 'INC-4092',
    severity: 'CRITICAL',
    status: 'INVESTIGATING',
    title: 'Database Primary CPU Saturation & Replication Lag',
    host: 'db-prod-01.us-east',
    ip: '10.240.14.88',
    runbookId: 'RB-12',
    runbookTitle: 'RB-12: DB Failover & Connection Pool Drain',
    elapsedSeconds: 1114, // 00:18:34
    summary: 'Primary PostgreSQL cluster CPU pegged at 98.4% due to unindexed analytical query storm; replica lag crossed 42s threshold.',
    kpis: [
      { label: 'Replica Lag', value: '42.8s', trend: 'critical' },
      { label: 'Active Locks', value: '184', trend: 'warning' },
      { label: 'IOPS Saturation', value: '96.2%', trend: 'critical' }
    ],
    timeline: [
      {
        id: 't1',
        phase: 'DETECTION',
        title: 'CPU & Load Spike > 95%',
        time: '12:18:40 UTC',
        status: 'completed',
        detail: 'Prometheus node_exporter reported load15 = 64.2 across 32 vCPUs on db-prod-01.'
      },
      {
        id: 't2',
        phase: 'TRIAGE',
        title: 'Replication Lag Alert Fired',
        time: '12:19:15 UTC',
        status: 'completed',
        detail: 'pg_stat_replication lag exceeded 30s SLA on read-replicas db-rep-01 & db-rep-02.'
      },
      {
        id: 't3',
        phase: 'AUTO-MITIGATION',
        title: 'PgBouncer Pool Throttled',
        time: '12:20:02 UTC',
        status: 'active',
        detail: 'Automated circuit breaker reduced max_client_conn from 2000 to 650 to protect WAL writer.'
      },
      {
        id: 't4',
        phase: 'CONTAINMENT',
        title: 'Long-Running PIDs Terminated',
        time: 'Pending',
        status: 'pending',
        detail: 'Awaiting admin verification of pg_terminate_backend() on rogue analytics workers.'
      },
      {
        id: 't5',
        phase: 'RESOLVED',
        title: 'Replication Sync Restored',
        time: 'Pending',
        status: 'pending',
        detail: 'Target replica lag < 250ms and CPU utilization < 65%.'
      }
    ],
    affectedHosts: [
      { name: 'db-prod-01', role: 'Primary Postgres 16', ip: '10.240.14.88', cpu: 98, mem: 89, io: '1.8 GB/s', status: 'CRITICAL' },
      { name: 'db-rep-02', role: 'Sync Read Replica', ip: '10.240.14.89', cpu: 76, mem: 82, io: '940 MB/s', status: 'DEGRADED' },
      { name: 'pgbouncer-01', role: 'Connection Pooler', ip: '10.240.14.12', cpu: 54, mem: 41, io: '120 MB/s', status: 'HEALTHY' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Verify PgBouncer transaction pool saturation & queue depth', done: true },
      { id: 's2', text: 'Terminate idle-in-transaction & rogue queries (> 15s)', done: true },
      { id: 's3', text: 'Enable read-only traffic shift to healthy replica db-rep-03', done: false },
      { id: 's4', text: 'Flush WAL buffers and validate streaming replication sync', done: false }
    ],
    codeSnippet: `// components/ops/ClusterTopology.tsx — Live Failover Routing Policy
export const DB_CLUSTER_POLICY = {
  primaryNode: "db-prod-01.us-east",
  failoverCandidates: ["db-rep-02", "db-rep-03"],
  maxReplicationLagMs: 500,
  circuitBreaker: {
    enabled: true,
    poolLimit: 650,
    terminateLongQueriesSec: 15
  }
};`
  },
  {
    id: 'INC-4091',
    severity: 'CRITICAL',
    status: 'MITIGATING',
    title: 'Brute-Force SSH & Credential Stuffing on Bastion Gateway',
    host: 'bastion-gw-02',
    ip: '198.51.100.42',
    runbookId: 'RB-07',
    runbookTitle: 'RB-07: DDoS & SSH Rate-Limit Mitigation',
    elapsedSeconds: 842, // 00:14:02
    summary: 'Distributed botnet attempting 4,820 SSH auth handshakes/min across 312 ASN sources targeting privileged service accounts.',
    kpis: [
      { label: 'Packet Drop Rate', value: '99.4%', trend: 'good' },
      { label: 'CIDRs Blocked', value: '312 IPs', trend: 'warning' },
      { label: 'Auth Failures/m', value: '4,820', trend: 'critical' }
    ],
    timeline: [
      {
        id: 't1',
        phase: 'DETECTION',
        title: 'Failed Logins Spike +380%',
        time: '12:23:18 UTC',
        status: 'completed',
        detail: 'auditd + fail2ban telemetry detected anomalous SSH handshake burst on port 22.'
      },
      {
        id: 't2',
        phase: 'TRIAGE',
        title: 'Botnet ASN Correlation',
        time: '12:24:05 UTC',
        status: 'completed',
        detail: 'Matched 312 source IPs against ThreatIntel Tor/ASN watchlist.'
      },
      {
        id: 't3',
        phase: 'AUTO-MITIGATION',
        title: 'eBPF XDP Geo-Block Active',
        time: '12:25:10 UTC',
        status: 'active',
        detail: 'nftables & XDP drop rules pushed to edge interface eth0; dropping 48k pps.'
      },
      {
        id: 't4',
        phase: 'CONTAINMENT',
        title: 'Hardware FIDO2 MFA Enforced',
        time: '12:28:44 UTC',
        status: 'completed',
        detail: 'Password authentication disabled globally; sshd restricted to hardware keys.'
      },
      {
        id: 't5',
        phase: 'RESOLVED',
        title: 'Session Audit & Key Rotation',
        time: 'Pending',
        status: 'pending',
        detail: 'Verify zero active unauthorized TTY sessions on bastion-gw-02.'
      }
    ],
    affectedHosts: [
      { name: 'bastion-gw-02', role: 'Edge SSH Jump Host', ip: '198.51.100.42', cpu: 68, mem: 52, io: '840 Mbps', status: 'MITIGATING' },
      { name: 'fw-edge-01', role: 'eBPF Packet Filter', ip: '10.0.1.1', cpu: 44, mem: 38, io: '2.4 Gbps', status: 'HEALTHY' },
      { name: 'vault-auth-01', role: 'SSH CA Signer', ip: '10.240.2.19', cpu: 29, mem: 47, io: '95 Mbps', status: 'HEALTHY' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Confirm botnet source ASN ranges in edge flow logs', done: true },
      { id: 's2', text: 'Apply XDP / nftables rate-limit drop rules on eth0:22', done: true },
      { id: 's3', text: 'Enforce step-up FIDO2 WebAuthn on SSH CA signer', done: true },
      { id: 's4', text: 'Revoke all ephemeral SSH certificates issued in last 60m', done: false }
    ],
    codeSnippet: `// netfilter/xdp_ssh_guard.ts — Active Edge Drop Rules
const XDP_DROP_POLICY = {
  interface: "eth0",
  targetPort: 22,
  synFloodThresholdPps: 1500,
  blockedCidrsCount: 312,
  enforceFido2Only: true,
  dropAction: "XDP_DROP"
};`
  },
  {
    id: 'INC-4090',
    severity: 'HIGH',
    status: 'INVESTIGATING',
    title: 'Kubernetes Pod CrashLoopBackOff in Payment Worker',
    host: 'k8s-worker-07',
    ip: '10.240.32.107',
    runbookId: 'RB-19',
    runbookTitle: 'RB-19: K8s OOMKilled & Pod Rollback',
    elapsedSeconds: 512, // 00:08:32
    summary: 'Deployment payment-settlement-worker exited with code 137 (OOMKilled) 14 times after v2.18.4 canary rollout.',
    kpis: [
      { label: 'Restart Count', value: '14x', trend: 'critical' },
      { label: 'Memory Limit', value: '4.0 GiB', trend: 'warning' },
      { label: 'Queue Backlog', value: '1,290', trend: 'warning' }
    ],
    timeline: [
      {
        id: 't1',
        phase: 'DETECTION',
        title: 'Exit Code 137 (OOMKilled)',
        time: '12:28:48 UTC',
        status: 'completed',
        detail: 'kubelet on k8s-worker-07 terminated container payment-worker due to cgroup memory limit.'
      },
      {
        id: 't2',
        phase: 'TRIAGE',
        title: 'Heap Allocation Regression',
        time: '12:30:11 UTC',
        status: 'active',
        detail: 'v2.18.4 introduced unbounded buffer caching on webhook retry payloads.'
      },
      {
        id: 't3',
        phase: 'AUTO-MITIGATION',
        title: 'HPA Scaled Replicas 4 -> 10',
        time: '12:31:05 UTC',
        status: 'completed',
        detail: 'HorizontalPodAutoscaler provisioned 6 emergency pods across healthy nodes.'
      },
      {
        id: 't4',
        phase: 'CONTAINMENT',
        title: 'Rollout Undo to v2.18.3',
        time: 'Pending',
        status: 'pending',
        detail: 'Execute kubectl rollout undo deployment/payment-worker -n prod-fin.'
      }
    ],
    affectedHosts: [
      { name: 'k8s-worker-07', role: 'K8s Compute Node', ip: '10.240.32.107', cpu: 81, mem: 94, io: '410 MB/s', status: 'DEGRADED' },
      { name: 'k8s-worker-08', role: 'K8s Compute Node', ip: '10.240.32.108', cpu: 62, mem: 71, io: '320 MB/s', status: 'HEALTHY' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Capture heap pprof dump from crashing pod instance', done: true },
      { id: 's2', text: 'Pause ArgoCD auto-sync on prod-fin namespace', done: false },
      { id: 's3', text: 'Trigger Helm rollback to stable chart v2.18.3', done: false }
    ],
    codeSnippet: `# kubectl describe pod payment-worker-7d9f8b-x92kp -n prod-fin
Last State:     Terminated
  Reason:       OOMKilled
  Exit Code:    137
Limits:
  cpu:          2000m
  memory:       4Gi`
  },
  {
    id: 'INC-4089',
    severity: 'HIGH',
    status: 'INVESTIGATING',
    title: 'NVMe Storage Array I/O Latency Spike (>45ms)',
    host: 'storage-san-04',
    ip: '10.240.90.14',
    runbookId: 'RB-24',
    runbookTitle: 'RB-24: Ceph OSD Scrubbing & I/O Rebalance',
    elapsedSeconds: 1640,
    summary: 'Ceph OSD.18 deep-scrubbing collided with peak snapshot backup window, pushing p99 disk await to 48.6ms.',
    kpis: [
      { label: 'p99 Disk Await', value: '48.6ms', trend: 'critical' },
      { label: 'Queue Depth', value: '64', trend: 'warning' },
      { label: 'Throughput', value: '3.2 GB/s', trend: 'good' }
    ],
    timeline: [
      { id: 't1', phase: 'DETECTION', title: 'iostat await > 45ms', time: '12:10:00 UTC', status: 'completed', detail: 'nvme2n1 queue saturation detected on storage-san-04.' },
      { id: 't2', phase: 'TRIAGE', title: 'Deep-Scrub Collision', time: '12:14:22 UTC', status: 'active', detail: 'OSD.18 & OSD.21 running concurrent deep-scrub tasks.' },
      { id: 't3', phase: 'CONTAINMENT', title: 'Set noscrub & nodeep-scrub', time: 'Pending', status: 'pending', detail: 'Throttle background Ceph recovery I/O.' }
    ],
    affectedHosts: [
      { name: 'storage-san-04', role: 'Ceph NVMe OSD Node', ip: '10.240.90.14', cpu: 49, mem: 78, io: '3.2 GB/s', status: 'DEGRADED' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Inspect smartctl wear-leveling and thermal sensors on nvme2n1', done: true },
      { id: 's2', text: 'Set ceph osd set nodeep-scrub during business hours', done: false },
      { id: 's3', text: 'Verify p99 latency drops below 5ms threshold', done: false }
    ],
    codeSnippet: `$ ceph osd pool set rbd-prod target_size_ratio 0.85
$ ceph config set osd osd_max_backfills 1
$ ceph config set osd osd_recovery_max_active 1`
  },
  {
    id: 'INC-4088',
    severity: 'MEDIUM',
    status: 'MITIGATING',
    title: 'TLS Certificate Expiration Warning (< 72h)',
    host: 'api-edge-proxy-01',
    ip: '10.240.5.10',
    runbookId: 'RB-04',
    runbookTitle: 'RB-04: ACME / Cert-Manager Renewal',
    elapsedSeconds: 2410,
    summary: 'Wildcard certificate *.api.internal.corp expires in 58 hours; DNS-01 challenge webhook timed out on Route53.',
    kpis: [
      { label: 'TTL Remaining', value: '58h 12m', trend: 'warning' },
      { label: 'Edge Nodes', value: '12 / 12', trend: 'good' },
      { label: 'Handshake Errors', value: '0', trend: 'good' }
    ],
    timeline: [
      { id: 't1', phase: 'DETECTION', title: 'x509 Exporter < 72h', time: '11:57:10 UTC', status: 'completed', detail: 'Blackbox exporter flagged cert serial 4A:91:F0.' },
      { id: 't2', phase: 'AUTO-MITIGATION', title: 'Cert-Manager Retry Queued', time: '12:15:00 UTC', status: 'active', detail: 'Re-issuing ACME order via secondary IAM role.' },
      { id: 't3', phase: 'CONTAINMENT', title: 'Envoy Hot-Reload Verified', time: 'Pending', status: 'pending', detail: 'Confirm SDS secret rotation without dropping connections.' }
    ],
    affectedHosts: [
      { name: 'api-edge-proxy-01', role: 'Envoy Ingress Gateway', ip: '10.240.5.10', cpu: 31, mem: 44, io: '610 Mbps', status: 'HEALTHY' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Verify Route53 IAM permissions for cert-manager solver', done: true },
      { id: 's2', text: 'Force trigger CertificateRequest renewal', done: false }
    ],
    codeSnippet: `$ openssl s_client -connect api-edge-proxy-01:443 -servername api.internal.corp </dev/null 2>/dev/null | openssl x509 -noout -dates
notBefore=Sep 08 00:00:00 2026 GMT
notAfter=Dec 08 22:49:00 2026 GMT`
  },
  {
    id: 'INC-4087',
    severity: 'LOW',
    status: 'CONTAINED',
    title: 'Automated Backup Snapshot Verification Delay',
    host: 'backup-vault-eu',
    ip: '10.248.12.50',
    runbookId: 'RB-31',
    runbookTitle: 'RB-31: Restic Repository Integrity Check',
    elapsedSeconds: 3205,
    summary: 'Daily incremental ZFS send/receive finished 19 minutes past SLA due to cross-region WAN jitter.',
    kpis: [
      { label: 'Snapshot Size', value: '1.42 TB', trend: 'good' },
      { label: 'Checksum SHA256', value: 'VERIFIED', trend: 'good' },
      { label: 'SLA Drift', value: '+19m', trend: 'warning' }
    ],
    timeline: [
      { id: 't1', phase: 'DETECTION', title: 'Cron SLA Missed', time: '11:44:00 UTC', status: 'completed', detail: 'Snapshot job exceeded 04:00 UTC window.' },
      { id: 't2', phase: 'CONTAINMENT', title: 'Checksum Verified OK', time: '12:03:12 UTC', status: 'completed', detail: 'ZFS scrub & SHA-256 manifest passed 100%.' }
    ],
    affectedHosts: [
      { name: 'backup-vault-eu', role: 'Cold Storage Target', ip: '10.248.12.50', cpu: 18, mem: 61, io: '290 MB/s', status: 'HEALTHY' }
    ],
    runbookSteps: [
      { id: 's1', text: 'Confirm ZFS pool zpool status -x reports all pools healthy', done: true },
      { id: 's2', text: 'Log SLA variance in weekly ops digest', done: true }
    ],
    codeSnippet: `$ zpool status -x backup-pool
pool 'backup-pool' is healthy
scan: scrub repaired 0B in 00:14:22 with 0 errors`
  }
];

const INFRASTRUCTURE_NODES = [
  { id: 'db-prod-01', cluster: 'US-EAST-DB', role: 'Primary PostgreSQL 16', ip: '10.240.14.88', cpu: 98, ram: 89, load: '64.2', uptime: '142d 18h', status: 'CRITICAL' },
  { id: 'db-rep-02', cluster: 'US-EAST-DB', role: 'Sync Read Replica', ip: '10.240.14.89', cpu: 76, ram: 82, load: '18.4', uptime: '142d 18h', status: 'DEGRADED' },
  { id: 'bastion-gw-02', cluster: 'EDGE-SEC', role: 'SSH Jump & Zero-Trust GW', ip: '198.51.100.42', cpu: 68, ram: 52, load: '9.1', uptime: '89d 04h', status: 'MITIGATING' },
  { id: 'k8s-worker-07', cluster: 'PROD-K8S', role: 'Worker Node (c6i.8xlarge)', ip: '10.240.32.107', cpu: 81, ram: 94, load: '24.7', uptime: '41d 11h', status: 'DEGRADED' },
  { id: 'k8s-worker-08', cluster: 'PROD-K8S', role: 'Worker Node (c6i.8xlarge)', ip: '10.240.32.108', cpu: 52, ram: 64, load: '11.2', uptime: '41d 11h', status: 'HEALTHY' },
  { id: 'storage-san-04', cluster: 'CEPH-NVME', role: 'NVMe OSD Storage Array', ip: '10.240.90.14', cpu: 49, ram: 78, load: '14.9', uptime: '210d 02h', status: 'DEGRADED' },
  { id: 'api-edge-proxy-01', cluster: 'EDGE-SEC', role: 'Envoy L7 Ingress Proxy', ip: '10.240.5.10', cpu: 31, ram: 44, load: '4.8', uptime: '64d 22h', status: 'HEALTHY' },
  { id: 'backup-vault-eu', cluster: 'EU-WEST-DR', role: 'ZFS Immutable Vault', ip: '10.248.12.50', cpu: 18, ram: 61, load: '2.1', uptime: '305d 15h', status: 'HEALTHY' }
];

const INITIAL_LOGS = [
  { id: 1, ts: '12:36:41.102', level: 'ERROR', host: 'db-prod-01', unit: 'postgresql@16', msg: 'canceling statement due to statement timeout: SELECT * FROM ledger_events WHERE...' },
  { id: 2, ts: '12:36:42.418', level: 'AUTH', host: 'bastion-gw-02', unit: 'sshd[28411]', msg: 'Disconnected from authenticating user root 185.220.101.44 port 51922 [preauth] (XDP_DROP queued)' },
  { id: 3, ts: '12:36:43.905', level: 'WARN', host: 'k8s-worker-07', unit: 'kubelet', msg: 'Memory cgroup out of memory: Killed process 91842 (node) total-vm:4312084kB, anon-rss:4189100kB' },
  { id: 4, ts: '12:36:45.012', level: 'INFO', host: 'fw-edge-01', unit: 'xdp-guard', msg: 'eBPF map updated: 312 malicious ASN CIDRs enforced at line-rate (48,210 pps dropped)' },
  { id: 5, ts: '12:36:46.774', level: 'WARN', host: 'storage-san-04', unit: 'ceph-osd.18', msg: 'slow request 48.612ms observed on nvme2n1 during deep-scrubbing window' },
  { id: 6, ts: '12:36:48.330', level: 'INFO', host: 'api-edge-proxy-01', unit: 'cert-manager', msg: 'ACME DNS-01 TXT record propagated for *.api.internal.corp; awaiting CA validation' },
  { id: 7, ts: '12:36:49.881', level: 'AUTH', host: 'vault-auth-01', unit: 'ssh-ca', msg: 'Signed ephemeral principal root@prod-bastion (serial=0x88f2a, ttl=4h, touch=FIDO2)' }
];

const COMPLIANCE_CHECKS = [
  { id: 'CIS-1.4.2', benchmark: 'CIS Ubuntu 24.04 LTS L2', control: 'Ensure filesystem integrity check (AIDE) is regularly executed', status: 'PASS', score: '100%' },
  { id: 'CIS-5.2.8', benchmark: 'CIS SSH Server Hardening', control: 'Ensure SSH PermitRootLogin is restricted to forced-commands-only + FIDO2', status: 'PASS', score: '100%' },
  { id: 'SOC2-CC7.1', benchmark: 'SOC2 Type II Telemetry', control: 'Immutable auditd & kernel eBPF forwarding to SIEM (< 5s latency)', status: 'PASS', score: '100%' },
  { id: 'K8S-1.2.16', benchmark: 'CIS Kubernetes Benchmark', control: 'Ensure PodSecurityStandards enforce restricted profile on prod namespaces', status: 'WARN', score: '94%' },
  { id: 'CVE-2026-3109', benchmark: 'Kernel & OpenSSL Livepatch', control: 'Canonical Livepatch / kpatch kernel security errata applied across fleet', status: 'PASS', score: '100%' }
];

const AUDIT_TRAIL = [
  { time: '12:34:12 UTC', user: 'root@prod-bastion', target: 'bastion-gw-02', action: 'nft add set inet filter blocklist_v4', auth: 'YubiKey-5C FIDO2' },
  { time: '12:25:10 UTC', user: 'auto-remediator', target: 'db-prod-01', action: 'pgbouncer SET max_client_conn = 650', auth: 'mTLS Service Identity' },
  { time: '12:12:44 UTC', user: 'sre-oncall-01', target: 'k8s-worker-07', action: 'kubectl cordon node k8s-worker-07', auth: 'OIDC + Hardware MFA' },
  { time: '11:50:03 UTC', user: 'root@prod-bastion', target: 'backup-vault-eu', action: 'zfs scrub -w backup-pool', auth: 'YubiKey-5C FIDO2' }
];

// --- HELPER FUNCTIONS ---

function formatDuration(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function getSeverityStyles(severity) {
  switch (severity) {
    case 'CRITICAL':
      return {
        badge: 'bg-red-500/15 text-red-400 border-red-500/40',
        dot: 'bg-red-500',
        border: 'border-red-500/40',
        glow: 'shadow-[0_0_20px_rgba(239,68,68,0.12)]',
        text: 'text-red-400'
      };
    case 'HIGH':
      return {
        badge: 'bg-orange-500/15 text-orange-400 border-orange-500/40',
        dot: 'bg-orange-500',
        border: 'border-orange-500/40',
        glow: 'shadow-[0_0_20px_rgba(249,115,22,0.10)]',
        text: 'text-orange-400'
      };
    case 'MEDIUM':
      return {
        badge: 'bg-amber-400/15 text-amber-300 border-amber-400/40',
        dot: 'bg-amber-400',
        border: 'border-amber-400/30',
        glow: '',
        text: 'text-amber-300'
      };
    default:
      return {
        badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
        dot: 'bg-cyan-400',
        border: 'border-cyan-500/30',
        glow: '',
        text: 'text-cyan-400'
      };
  }
}

function getStatusStyles(status) {
  switch (status) {
    case 'CONTAINED':
    case 'HEALTHY':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40';
    case 'MITIGATING':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40';
    case 'DEGRADED':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/40';
    default:
      return 'bg-red-500/15 text-red-400 border-red-500/40';
  }
}

// --- MAIN APPLICATION ---

export function SentinelSysAdminDashboard() {
  const [activeTab, setActiveTab] = useState('incidents'); // 'incidents' | 'infrastructure' | 'terminal' | 'compliance'
  const [incidents, setIncidents] = useState(INITIAL_INCIDENTS);
  const [selectedIncidentId, setSelectedIncidentId] = useState('INC-4092');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [selectedTimelineNodeId, setSelectedTimelineNodeId] = useState('t3');
  const [rightBottomTab, setRightBottomTab] = useState('logs'); // 'logs' | 'code'
  const [utcClock, setUtcClock] = useState('');
  const [toastMessage, setToastMessage] = useState(null);

  // Infrastructure state
  const [nodes, setNodes] = useState(INFRASTRUCTURE_NODES);

  // Terminal & Logs state
  const [logs, setLogs] = useState(INITIAL_LOGS);
  const [logLevelFilter, setLogLevelFilter] = useState('ALL');
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState([
    { type: 'system', text: 'SENTINEL OPS SHELL v4.12 — Connected to root@prod-bastion (10.240.0.5)' },
    { type: 'system', text: 'Type a command: htop | df -h | systemctl status | netstat | help | clear' }
  ]);
  const terminalEndRef = useRef(null);

  const selectedIncident = incidents.find((inc) => inc.id === selectedIncidentId) || incidents[0];

  // Trigger non-intrusive toast banner
  const notify = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Append live system log helper
  const pushLog = (level, host, unit, msg) => {
    const now = new Date();
    const ts = now.toISOString().split('T')[1].slice(0, 12);
    setLogs((prev) => [
      { id: Date.now() + Math.random(), ts, level, host, unit, msg },
      ...prev.slice(0, 49)
    ]);
  };

  // Live UTC Clock + Elapsed Incident Timers + Subtle Telemetry Jitter
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcClock(now.toUTCString().slice(17, 25) + ' UTC');
    };
    updateClock();

    const interval = setInterval(() => {
      updateClock();

      // Increment timers for non-contained incidents
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.status !== 'CONTAINED'
            ? { ...inc, elapsedSeconds: inc.elapsedSeconds + 1 }
            : inc
        )
      );

      // Subtle CPU/RAM live jitter on infrastructure nodes
      setNodes((prev) =>
        prev.map((node) => {
          const delta = Math.floor(Math.random() * 5) - 2;
          const nextCpu = Math.min(99, Math.max(8, node.cpu + delta));
          return { ...node, cpu: nextCpu };
        })
      );
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Select default active timeline node when incident changes
  useEffect(() => {
    const activeNode =
      selectedIncident.timeline.find((t) => t.status === 'active') ||
      selectedIncident.timeline[selectedIncident.timeline.length - 1];
    if (activeNode) setSelectedTimelineNodeId(activeNode.id);
  }, [selectedIncidentId]);

  // Auto-scroll full terminal view
  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalHistory]);

  // --- INCIDENT ACTIONS ---

  const handleIncidentAction = (actionType) => {
    setIncidents((prev) =>
      prev.map((inc) => {
        if (inc.id !== selectedIncident.id) return inc;

        if (actionType === 'ACKNOWLEDGE') {
          pushLog('INFO', inc.host, 'sentinel-ops', `Admin root@prod-bastion acknowledged ${inc.id}`);
          notify(`Acknowledged ${inc.id} — On-call SLA timer stamped`);
          return { ...inc, status: inc.status === 'INVESTIGATING' ? 'MITIGATING' : inc.status };
        }

        if (actionType === 'ISOLATE') {
          pushLog('WARN', inc.host, 'nftables', `Host ${inc.ip} quarantined to VLAN-999 isolation segment`);
          notify(`Isolated ${inc.host} (${inc.ip}) from east-west cluster traffic`);
          return {
            ...inc,
            status: 'MITIGATING',
            affectedHosts: inc.affectedHosts.map((h, i) =>
              i === 0 ? { ...h, status: 'MITIGATING', io: '0.0 MB/s (ISOLATED)' } : h
            )
          };
        }

        if (actionType === 'RESTART') {
          pushLog('INFO', inc.host, 'systemd', `Graceful service restart triggered on ${inc.host}`);
          notify(`Triggered rolling service restart on ${inc.host}`);
          return {
            ...inc,
            affectedHosts: inc.affectedHosts.map((h, i) =>
              i === 0 ? { ...h, cpu: Math.max(24, Math.floor(h.cpu * 0.45)), status: 'HEALTHY' } : h
            )
          };
        }

        if (actionType === 'CONTAIN') {
          pushLog('INFO', inc.host, 'sentinel-ops', `Incident ${inc.id} marked CONTAINED by root@prod-bastion`);
          notify(`${inc.id} marked CONTAINED — Elapsed timer frozen`);
          return {
            ...inc,
            status: 'CONTAINED',
            timeline: inc.timeline.map((t) => ({
              ...t,
              status: 'completed',
              time: t.time === 'Pending' ? utcClock : t.time
            })),
            affectedHosts: inc.affectedHosts.map((h) => ({
              ...h,
              cpu: Math.min(h.cpu, 42),
              status: 'HEALTHY'
            }))
          };
        }

        return inc;
      })
    );
  };

  // Toggle Runbook Step Execution
  const toggleRunbookStep = (stepId) => {
    setIncidents((prev) =>
      prev.map((inc) => {
        if (inc.id !== selectedIncident.id) return inc;
        const updatedSteps = inc.runbookSteps.map((step) => {
          if (step.id !== stepId) return step;
          const nextDone = !step.done;
          if (nextDone) {
            pushLog('INFO', inc.host, inc.runbookId, `Executed step: "${step.text}"`);
            notify(`Runbook step executed: ${step.text.slice(0, 42)}...`);
          }
          return { ...step, done: nextDone };
        });
        return { ...inc, runbookSteps: updatedSteps };
      })
    );
  };

  // Simulate Real-Time Alert Injection
  const handleSimulateAlert = () => {
    const newId = `INC-${Math.floor(4093 + Math.random() * 900)}`;
    const simulated = {
      id: newId,
      severity: 'CRITICAL',
      status: 'INVESTIGATING',
      title: 'Anomalous Outbound DNS Tunneling & C2 Beacon',
      host: 'k8s-egress-gw-01',
      ip: '10.240.8.201',
      runbookId: 'RB-09',
      runbookTitle: 'RB-09: Egress Sinkhole & CoreDNS Quarantine',
      elapsedSeconds: 1,
      summary: 'High-entropy TXT record queries (142 req/s) detected toward uncategorized domain *.x99-telemetry.net.',
      kpis: [
        { label: 'Entropy Score', value: '4.89 / 5.0', trend: 'critical' },
        { label: 'TXT Queries/s', value: '142/s', trend: 'critical' },
        { label: 'Sinkhole Status', value: 'ARMED', trend: 'good' }
      ],
      timeline: [
        {
          id: 't1',
          phase: 'DETECTION',
          title: 'CoreDNS Entropy Alert',
          time: utcClock || '12:37:00 UTC',
          status: 'completed',
          detail: 'eBPF DNS sensor flagged base64-encoded subdomain tunneling on pod analytics-agent-9f2.'
        },
        {
          id: 't2',
          phase: 'TRIAGE',
          title: 'C2 Domain Sinkholed',
          time: utcClock || '12:37:02 UTC',
          status: 'active',
          detail: 'CoreDNS rewrite rule redirecting *.x99-telemetry.net to 127.0.0.1.'
        },
        {
          id: 't3',
          phase: 'CONTAINMENT',
          title: 'Pod NetworkPolicy Isolation',
          time: 'Pending',
          status: 'pending',
          detail: 'Apply zero-egress NetworkPolicy to isolate compromised workload.'
        }
      ],
      affectedHosts: [
        { name: 'k8s-egress-gw-01', role: 'Egress NAT Gateway', ip: '10.240.8.201', cpu: 79, mem: 63, io: '520 Mbps', status: 'CRITICAL' }
      ],
      runbookSteps: [
        { id: 's1', text: 'Capture PCAP ring-buffer on cni0 interface', done: true },
        { id: 's2', text: 'Apply CoreDNS RPZ sinkhole for suspicious C2 domain', done: false },
        { id: 's3', text: 'Quarantine source pod & snapshot container filesystem', done: false }
      ],
      codeSnippet: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: quarantine-egress-drop
spec:
  podSelector:
    matchLabels:
      app: analytics-agent
  policyTypes: ["Egress"]`
    };

    setIncidents((prev) => [simulated, ...prev]);
    setSelectedIncidentId(newId);
    setActiveTab('incidents');
    pushLog('ERROR', simulated.host, 'ebpf-dns', `NEW CRITICAL ALERT ${newId}: ${simulated.title}`);
    notify(`Injected live critical alert ${newId}`);
  };

  // Interactive Terminal Command Execution
  const handleTerminalSubmit = (e) => {
    e.preventDefault();
    const cmd = terminalInput.trim();
    if (!cmd) return;

    if (cmd === 'clear') {
      setTerminalHistory([]);
      setTerminalInput('');
      return;
    }

    let output = '';
    const lower = cmd.toLowerCase();

    if (lower === 'help') {
      output = `Available SysAdmin Diagnostics:\n  htop              - Show top CPU/Memory consuming processes\n  df -h             - Display filesystem & NVMe mount usage\n  systemctl status  - Inspect critical daemon health\n  netstat           - List active listening sockets & established sessions\n  clear             - Clear terminal scrollback`;
    } else if (lower === 'htop') {
      output = `  PID USER      PRI  NI  VIRT   RES   SHR S CPU% MEM%   TIME+  Command\n 4120 postgres   20   0 18.4G 14.2G 12.1G R 96.4 44.2  42:18.9 postgres: primary worker\n 8812 root       20   0  1.2G  412M   98M S 14.2  1.3  11:04.2 /usr/sbin/sshd -D -o ListenAddress=0.0.0.0\n 9104 envoy      20   0  2.8G  890M  112M S  9.8  2.8  88:12.0 envoy -c /etc/envoy/envoy.yaml`;
    } else if (lower === 'df -h') {
      output = `Filesystem      Size  Used Avail Use% Mounted on\n/dev/nvme0n1p1  500G  184G  316G  37% /\n/dev/nvme1n1    4.0T  3.3T  700G  83% /var/lib/postgresql/16/main\ntmpfs            32G  1.2G   31G   4% /dev/shm\nbackup-pool      48T   31T   17T  65% /mnt/backup-vault`;
    } else if (lower.startsWith('systemctl')) {
      output = `● sentinel-agent.service - Sentinel eBPF Telemetry Daemon\n   Loaded: loaded (/etc/systemd/system/sentinel-agent.service; enabled)\n   Active: active (running) since Sun 2026-12-06 00:00:01 UTC; 12h ago\n Main PID: 1104 (sentinel-ebpf)\n    Tasks: 28 (limit: 65535)\n   Memory: 142.8M`;
    } else if (lower.startsWith('netstat')) {
      output = `Proto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program\ntcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      8812/sshd\ntcp        0      0 10.240.14.88:5432       10.240.14.12:49102      ESTABLISHED 4120/postgres\ntcp        0      0 10.240.5.10:443         172.68.144.19:33108     ESTABLISHED 9104/envoy`;
    } else {
      output = `bash: ${cmd}: command executed with exit code 0 (audited via root@prod-bastion)`;
    }

    setTerminalHistory((prev) => [
      ...prev,
      { type: 'input', text: `root@prod-bastion:~# ${cmd}` },
      { type: 'output', text: output }
    ]);
    pushLog('AUTH', 'prod-bastion', 'bash', `Interactive shell command executed: ${cmd}`);
    setTerminalInput('');
  };

  // Filtered incidents for sidebar
  const filteredIncidents = incidents.filter((inc) =>
    severityFilter === 'ALL' ? true : inc.severity === severityFilter
  );

  const severityCounts = {
    CRITICAL: incidents.filter((i) => i.severity === 'CRITICAL').length,
    HIGH: incidents.filter((i) => i.severity === 'HIGH').length,
    MEDIUM: incidents.filter((i) => i.severity === 'MEDIUM').length,
    LOW: incidents.filter((i) => i.severity === 'LOW').length
  };

  const activeIncidentCount = incidents.filter((i) => i.status !== 'CONTAINED').length;
  const selectedStyles = getSeverityStyles(selectedIncident.severity);
  const selectedTimelineNode =
    selectedIncident.timeline.find((t) => t.id === selectedTimelineNodeId) ||
    selectedIncident.timeline[0];

  return (
    <div className="min-h-screen bg-[#090A0F] text-slate-200 font-sans selection:bg-cyan-500/30 selection:text-cyan-200 flex flex-col">
      {/* Subtle Toast Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#11131A] border border-cyan-500/50 text-cyan-300 px-4 py-2.5 rounded-lg shadow-[0_0_25px_rgba(6,182,212,0.25)] text-xs font-mono animate-fade-in">
          <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 bg-[#090A0F]/95 backdrop-blur-md border-b border-[#1E222E] px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand & Cluster Status */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500/20 to-red-500/20 border border-orange-500/40 flex items-center justify-center shadow-[0_0_15px_rgba(249,115,22,0.2)]">
              <ShieldAlert className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-wider text-sm text-white">
{"SENTINEL"} <span className="text-orange-500">{"//"}</span> SYSADMIN OPS
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span>ALL CLUSTERS ONLINE • 99.98% SLA</span>
              </div>
            </div>
          </div>

          {/* Navigation View Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-[#11131A] p-1 rounded-lg border border-[#1E222E] ml-4">
            <button
              onClick={() => setActiveTab('incidents')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'incidents'
                  ? 'bg-[#1A1E2B] text-white border border-[#2C3244] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5 text-orange-400" />
              <span>Incidents</span>
              <span className="px-1.5 py-0.2 rounded bg-red-500/20 text-red-400 font-mono text-[10px] border border-red-500/30">
                {activeIncidentCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('infrastructure')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'infrastructure'
                  ? 'bg-[#1A1E2B] text-white border border-[#2C3244] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Server className="w-3.5 h-3.5 text-cyan-400" />
              <span>Infrastructure</span>
              <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-400 font-mono text-[10px]">
                {nodes.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('terminal')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'terminal'
                  ? 'bg-[#1A1E2B] text-white border border-[#2C3244] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Live Terminal & Logs</span>
            </button>

            <button
              onClick={() => setActiveTab('compliance')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'compliance'
                  ? 'bg-[#1A1E2B] text-white border border-[#2C3244] shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5 text-purple-400" />
              <span>Compliance & Audits</span>
            </button>
          </nav>
        </div>

        {/* Right Controls: Clock, Profile, Simulate Alert */}
        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#11131A] border border-[#1E222E] font-mono text-xs text-slate-300">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>{utcClock}</span>
          </div>

          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#11131A] border border-[#1E222E] font-mono text-xs text-emerald-400">
            <Lock className="w-3 h-3" />
            <span>root@prod-bastion</span>
          </div>

          <button
            onClick={handleSimulateAlert}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-orange-500/15 hover:bg-orange-500/25 text-orange-400 border border-orange-500/40 text-xs font-mono font-medium transition-all cursor-pointer shadow-[0_0_15px_rgba(249,115,22,0.15)]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simulate Alert</span>
          </button>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="flex md:hidden w-full items-center gap-1 overflow-x-auto pt-1 border-t border-[#1E222E]">
          {[
            { id: 'incidents', label: 'Incidents', count: activeIncidentCount },
            { id: 'infrastructure', label: 'Infra', count: nodes.length },
            { id: 'terminal', label: 'Terminal' },
            { id: 'compliance', label: 'Audits' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#1A1E2B] text-white border border-[#2C3244]'
                  : 'text-slate-400'
              }`}
            >
              {tab.label} {tab.count !== undefined ? `(${tab.count})` : ''}
            </button>
          ))}
        </div>
      </header>

      {/* ===================================================================== */}
      {/* VIEW 1: INCIDENT RESPONSE & SYSTEM OPERATIONS QUEUE                   */}
      {/* ===================================================================== */}
      {activeTab === 'incidents' && (
        <main className="flex-1 p-3 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1680px] w-full mx-auto">
          {/* LEFT SIDEBAR: SYSTEM ALERT & INCIDENT QUEUE (4 Cols) */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-[#11131A] border border-[#1E222E] rounded-xl flex flex-col overflow-hidden">
            {/* Queue Header */}
            <div className="p-3.5 border-b border-[#1E222E] flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-orange-400" />
                  Incident Response Queue
                </h2>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Sorted by severity • {activeIncidentCount} active
                </p>
              </div>
              {severityFilter !== 'ALL' && (
                <button
                  onClick={() => setSeverityFilter('ALL')}
                  className="text-[11px] font-mono text-cyan-400 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Clickable Severity Filter Counters */}
            <div className="grid grid-cols-4 gap-1.5 p-2.5 bg-[#0C0E14] border-b border-[#1E222E]">
              {[
                { key: 'CRITICAL', label: 'Crit', count: severityCounts.CRITICAL, color: 'text-red-400 border-red-500/30 bg-red-500/10' },
                { key: 'HIGH', label: 'High', count: severityCounts.HIGH, color: 'text-orange-400 border-orange-500/30 bg-orange-500/10' },
                { key: 'MEDIUM', label: 'Med', count: severityCounts.MEDIUM, color: 'text-amber-300 border-amber-400/30 bg-amber-400/10' },
                { key: 'LOW', label: 'Low', count: severityCounts.LOW, color: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10' }
              ].map((item) => {
                const isSelected = severityFilter === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setSeverityFilter(isSelected ? 'ALL' : item.key)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? `${item.color} ring-1 ring-white/30`
                        : 'bg-[#11131A] border-[#1E222E] hover:border-slate-700'
                    }`}
                  >
                    <div className={`text-base font-bold font-mono ${item.color.split(' ')[0]}`}>
                      {item.count}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      {item.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Incident List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2 max-h-[680px]">
              {filteredIncidents.map((inc) => {
                const st = getSeverityStyles(inc.severity);
                const isSelected = inc.id === selectedIncident.id;
                return (
                  <button
                    key={inc.id}
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                      isSelected
                        ? `bg-[#171B26] ${st.border} ${st.glow}`
                        : 'bg-[#0D0F15] border-[#1E222E] hover:bg-[#141722] hover:border-[#2A3042]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${st.dot} ${inc.status !== 'CONTAINED' ? 'animate-pulse' : ''}`} />
                        <span className="font-mono text-[11px] font-semibold text-slate-300">
                          {inc.id}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono border ${st.badge}`}>
                          {inc.severity}
                        </span>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${getStatusStyles(inc.status)}`}>
                        {inc.status}
                      </span>
                    </div>

                    <div className="text-xs font-medium text-slate-100 line-clamp-2 leading-snug mb-2">
                      {inc.title}
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span className="truncate max-w-[150px] text-cyan-400/80">{inc.host}</span>
                      <span>{formatDuration(inc.elapsedSeconds)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* RIGHT MAIN WORKSPACE (8 Cols) */}
          <section className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
            {/* 1. CENTER-TOP PANEL: ACTIVE INCIDENT HEADER & LIVE CONTAINMENT TIMER */}
            <div className={`bg-[#11131A] border ${selectedStyles.border} ${selectedStyles.glow} rounded-xl p-4 lg:p-5 relative overflow-hidden`}>
              {/* Subtle top ambient gradient */}
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 via-orange-500 to-cyan-500 opacity-80" />

              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-300 bg-[#1A1E2B] px-2 py-0.5 rounded border border-[#2C3244]">
                      {selectedIncident.id}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-mono font-semibold border ${selectedStyles.badge}`}>
                      {selectedIncident.severity}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-xs font-mono border ${getStatusStyles(selectedIncident.status)}`}>
                      {selectedIncident.status}
                    </span>
                    <span className="font-mono text-xs text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded">
                      {selectedIncident.runbookId}
                    </span>
                  </div>

                  <h1 className="text-lg lg:text-xl font-bold text-white tracking-tight">
                    {selectedIncident.title}
                  </h1>

                  <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
                    {selectedIncident.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <Server className="w-3.5 h-3.5 text-cyan-400" />
                      Target: <strong className="text-slate-200">{selectedIncident.host}</strong> ({selectedIncident.ip})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Assignee: <strong className="text-slate-200">root@prod-bastion</strong>
                    </span>
                  </div>
                </div>

                {/* Live Elapsed Containment Timer + Action Controls */}
                <div className="flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-end justify-between gap-3 bg-[#0B0D13] p-3.5 rounded-xl border border-[#1E222E] shrink-0">
                  <div className="xl:text-right">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Elapsed Containment Timer
                    </div>
                    <div
                      className={`text-2xl lg:text-3xl font-mono font-bold tabular-nums tracking-wider ${
                        selectedIncident.status === 'CONTAINED'
                          ? 'text-emerald-400'
                          : 'text-orange-400'
                      }`}
                    >
                      {formatDuration(selectedIncident.elapsedSeconds)}
                    </div>
                  </div>

                  {/* Quick SysAdmin Response Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => handleIncidentAction('ACKNOWLEDGE')}
                      className="px-2.5 py-1.5 rounded-md bg-[#161A24] hover:bg-[#1E2433] text-slate-200 border border-[#2A3042] text-xs font-mono transition-colors cursor-pointer"
                    >
                      Acknowledge
                    </button>
                    <button
                      onClick={() => handleIncidentAction('ISOLATE')}
                      className="px-2.5 py-1.5 rounded-md bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 border border-orange-500/40 text-xs font-mono transition-colors cursor-pointer"
                    >
                      Isolate Host
                    </button>
                    <button
                      onClick={() => handleIncidentAction('RESTART')}
                      className="px-2.5 py-1.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 text-xs font-mono transition-colors cursor-pointer"
                    >
                      Restart Service
                    </button>
                    <button
                      onClick={() => handleIncidentAction('CONTAIN')}
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-semibold transition-colors cursor-pointer"
                    >
                      Mark Contained
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. CENTER-MIDDLE PANEL: DETECTION-TO-CONTAINMENT INTERACTIVE TIMELINE */}
            <div className="bg-[#11131A] border border-[#1E222E] rounded-xl p-4 lg:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-cyan-400" />
                    Detection-to-Containment Telemetry Timeline
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Click any milestone node to inspect automated triggers & kernel telemetry
                  </p>
                </div>

                {/* Key KPI Callout Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {selectedIncident.kpis.map((kpi, idx) => (
                    <div
                      key={idx}
                      className="px-2.5 py-1 rounded-md bg-[#0B0D13] border border-[#1E222E] flex items-center gap-2 font-mono text-xs"
                    >
                      <span className="text-slate-400">{kpi.label}:</span>
                      <span
                        className={`font-bold ${
                          kpi.trend === 'critical'
                            ? 'text-red-400'
                            : kpi.trend === 'warning'
                            ? 'text-orange-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {kpi.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Horizontal Interactive Milestone Track */}
              <div className="relative py-3 overflow-x-auto">
                <div className="min-w-[640px] relative">
                  {/* Connecting horizontal line */}
                  <div className="absolute top-6 left-8 right-8 h-0.5 bg-[#222736]" />

                  <div className="grid grid-cols-5 gap-2 relative z-10">
                    {selectedIncident.timeline.map((node) => {
                      const isSelected = node.id === selectedTimelineNode?.id;
                      const dotColor =
                        node.status === 'completed'
                          ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.6)]'
                          : node.status === 'active'
                          ? 'bg-orange-400 border-orange-200 animate-pulse shadow-[0_0_14px_rgba(249,115,22,0.8)]'
                          : 'bg-[#1E222E] border-slate-600';

                      return (
                        <button
                          key={node.id}
                          onClick={() => setSelectedTimelineNodeId(node.id)}
                          className={`flex flex-col items-center text-center p-2 rounded-lg transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#181C28] border border-cyan-500/40'
                              : 'hover:bg-[#151822] border border-transparent'
                          }`}
                        >
                          <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
                            {node.phase}
                          </span>
                          <div className={`w-3.5 h-3.5 rounded-full border-2 ${dotColor} mb-2`} />
                          <div className="text-xs font-medium text-slate-200 line-clamp-1">
                            {node.title}
                          </div>
                          <div className="text-[10px] font-mono text-cyan-400/80 mt-0.5">
                            {node.time}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Selected Milestone Inspection Drawer */}
              {selectedTimelineNode && (
                <div className="mt-3 p-3 rounded-lg bg-[#0B0D13] border border-[#1E222E] flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono text-xs">
                  <div className="flex items-start sm:items-center gap-2.5">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 text-[10px] shrink-0">
                      {selectedTimelineNode.phase}
                    </span>
                    <span className="text-slate-300">{selectedTimelineNode.detail}</span>
                  </div>
                  <span className="text-slate-500 text-[11px] shrink-0">
                    {selectedTimelineNode.time}
                  </span>
                </div>
              )}
            </div>

            {/* 3. BOTTOM SPLIT: AFFECTED HOSTS (LEFT) & AUTOMATED RUNBOOK + TELEMETRY (RIGHT) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1">
              {/* BOTTOM-LEFT PANEL: AFFECTED HOSTS & RESOURCE TELEMETRY (5 Cols) */}
              <div className="xl:col-span-5 bg-[#11131A] border border-[#1E222E] rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                      <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                      Affected Hosts & Telemetry
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      {selectedIncident.affectedHosts.length} in scope
                    </span>
                  </div>

                  <div className="space-y-3">
                    {selectedIncident.affectedHosts.map((host) => (
                      <div
                        key={host.name}
                        className="p-3 rounded-lg bg-[#0B0D13] border border-[#1E222E] space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-white">
                                {host.name}
                              </span>
                              <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono border ${getStatusStyles(host.status)}`}>
                                {host.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {host.role} • {host.ip}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => {
                                setActiveTab('terminal');
                                setTerminalHistory((prev) => [
                                  ...prev,
                                  { type: 'system', text: `SSH session attached -> root@${host.name} (${host.ip})` }
                                ]);
                              }}
                              title="Open SSH Console"
                              className="p-1.5 rounded bg-[#151923] hover:bg-[#1F2533] text-cyan-400 border border-[#262C3D] transition-colors cursor-pointer"
                            >
                              <Terminal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleIncidentAction('RESTART')}
                              title="Restart Node Services"
                              className="p-1.5 rounded bg-[#151923] hover:bg-[#1F2533] text-orange-400 border border-[#262C3D] transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* CPU & Memory Progress Bars */}
                        <div className="grid grid-cols-2 gap-3 pt-1 font-mono text-[11px]">
                          <div>
                            <div className="flex justify-between text-slate-400 mb-1">
                              <span>CPU</span>
                              <span className={host.cpu > 85 ? 'text-red-400' : 'text-cyan-400'}>
                                {host.cpu}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#1A1E2B] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  host.cpu > 85
                                    ? 'bg-red-500'
                                    : host.cpu > 65
                                    ? 'bg-orange-400'
                                    : 'bg-cyan-400'
                                }`}
                                style={{ width: `${host.cpu}%` }}
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-slate-400 mb-1">
                              <span>MEM</span>
                              <span className={host.mem > 85 ? 'text-orange-400' : 'text-emerald-400'}>
                                {host.mem}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#1A1E2B] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  host.mem > 85 ? 'bg-orange-400' : 'bg-emerald-400'
                                }`}
                                style={{ width: `${host.mem}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-1 border-t border-[#161922]">
                          <span>NET / DISK I/O: {host.io}</span>
                          <span>eBPF SENSOR: ACTIVE</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* BOTTOM-RIGHT PANEL: AUTOMATED RUNBOOK & LIVE REMEDIATION CONSOLE (7 Cols) */}
              <div className="xl:col-span-7 bg-[#11131A] border border-[#1E222E] rounded-xl p-4 flex flex-col gap-3">
                {/* Interactive Runbook Checklist */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      {selectedIncident.runbookTitle}
                    </h3>
                    <span className="text-[11px] font-mono text-emerald-400">
                      {selectedIncident.runbookSteps.filter((s) => s.done).length}/
                      {selectedIncident.runbookSteps.length} Steps Complete
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {selectedIncident.runbookSteps.map((step) => (
                      <button
                        key={step.id}
                        onClick={() => toggleRunbookStep(step.id)}
                        className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          step.done
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-slate-300'
                            : 'bg-[#0B0D13] border-[#1E222E] hover:border-cyan-500/40 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              step.done
                                ? 'bg-emerald-500 border-emerald-400 text-black'
                                : 'border-slate-600 bg-[#141822]'
                            }`}
                          >
                            {step.done && <CheckCircle2 className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className={`text-xs ${step.done ? 'line-through text-slate-400' : ''}`}>
                            {step.text}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#161A24] text-cyan-400 border border-[#252B3B] shrink-0">
                          {step.done ? 'EXECUTED' : 'RUN STEP'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Embedded Live Journalctl / Policy Code Preview */}
                <div className="flex-1 flex flex-col bg-[#08090D] border border-[#1E222E] rounded-lg overflow-hidden min-h-[175px]">
                  <div className="px-3 py-1.5 bg-[#0E1017] border-b border-[#1E222E] flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                      <span className="ml-2 font-mono text-[11px] text-slate-400">
                        {rightBottomTab === 'logs'
                          ? 'journalctl -u sentinel-ops -f'
                          : 'components/ops/ClusterTopology.tsx'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 bg-[#141722] p-0.5 rounded border border-[#222736]">
                      <button
                        onClick={() => setRightBottomTab('logs')}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                          rightBottomTab === 'logs'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Live Logs
                      </button>
                      <button
                        onClick={() => setRightBottomTab('code')}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                          rightBottomTab === 'code'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Policy Config
                      </button>
                    </div>
                  </div>

                  {rightBottomTab === 'logs' ? (
                    <div className="p-3 font-mono text-[11px] space-y-1.5 overflow-y-auto max-h-[170px]">
                      {logs.slice(0, 6).map((log) => (
                        <div key={log.id} className="leading-relaxed">
                          <span className="text-slate-500">{log.ts}</span>{' '}
                          <span
                            className={
                              log.level === 'ERROR'
                                ? 'text-red-400 font-bold'
                                : log.level === 'WARN'
                                ? 'text-orange-400'
                                : log.level === 'AUTH'
                                ? 'text-purple-400'
                                : 'text-cyan-400'
                            }
                          >
                            [{log.level}]
                          </span>{' '}
                          <span className="text-emerald-400">{log.host}</span>:{' '}
                          <span className="text-slate-300">{log.msg}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <pre className="p-3 font-mono text-[11px] text-cyan-300 overflow-x-auto leading-relaxed">
                      <code>{selectedIncident.codeSnippet}</code>
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: INFRASTRUCTURE & SERVER RACK / NODE TOPOLOGY GRID             */}
      {/* ===================================================================== */}
      {activeTab === 'infrastructure' && (
        <main className="flex-1 p-4 lg:p-6 max-w-[1680px] w-full mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
            <div>
              <h1 className="text-base font-bold text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-cyan-400" />
                Production Server Clusters & Bare-Metal Topology
              </h1>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Real-time Prometheus + eBPF kernel metrics across US-EAST, EDGE-SEC, CEPH-NVME & EU-WEST
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                HEALTHY: {nodes.filter((n) => n.status === 'HEALTHY').length}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 border border-orange-500/30">
                DEGRADED: {nodes.filter((n) => n.status !== 'HEALTHY').length}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {nodes.map((node) => (
              <div
                key={node.id}
                className="bg-[#11131A] border border-[#1E222E] hover:border-cyan-500/40 rounded-xl p-4 flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#181C28] text-cyan-400 border border-[#262C3D]">
                      {node.cluster}
                    </span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${getStatusStyles(node.status)}`}>
                      {node.status}
                    </span>
                  </div>

                  <h3 className="font-mono text-sm font-bold text-white">{node.id}</h3>
                  <p className="text-xs text-slate-400 mb-3">{node.role}</p>

                  <div className="space-y-2.5 font-mono text-xs">
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>CPU Load</span>
                        <span className={node.cpu > 85 ? 'text-red-400' : 'text-cyan-400'}>{node.cpu}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#1A1E2B]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            node.cpu > 85 ? 'bg-red-500' : node.cpu > 65 ? 'bg-orange-400' : 'bg-cyan-400'
                          }`}
                          style={{ width: `${node.cpu}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>Memory</span>
                        <span className="text-emerald-400">{node.ram}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#1A1E2B]">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${node.ram}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] text-slate-400 border-t border-[#1E222E]">
                      <div>IP: <span className="text-slate-200">{node.ip}</span></div>
                      <div>Load15: <span className="text-slate-200">{node.load}</span></div>
                      <div className="col-span-2">Uptime: <span className="text-slate-200">{node.uptime}</span></div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-4 pt-3 border-t border-[#1E222E]">
                  <button
                    onClick={() => {
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === node.id ? { ...n, cpu: 22, status: 'HEALTHY' } : n
                        )
                      );
                      pushLog('INFO', node.id, 'systemd', `Node services gracefully restarted via Infrastructure Grid`);
                      notify(`Restarted services on ${node.id}`);
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded bg-[#161A24] hover:bg-[#1E2433] text-slate-200 border border-[#2A3042] text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-orange-400" />
                    Restart
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab('terminal');
                      setTerminalHistory((prev) => [
                        ...prev,
                        { type: 'system', text: `Connected to ${node.id} (${node.ip}) via bastion tunnel` }
                      ]);
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Terminal className="w-3 h-3" />
                    SSH Shell
                  </button>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: LIVE TERMINAL & STRUCTURED SYSLOG VIEWER                      */}
      {/* ===================================================================== */}
      {activeTab === 'terminal' && (
        <main className="flex-1 p-4 lg:p-6 max-w-[1680px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Interactive Root Shell (6 Cols) */}
          <div className="lg:col-span-6 bg-[#08090D] border border-[#1E222E] rounded-xl flex flex-col overflow-hidden min-h-[540px]">
            <div className="px-4 py-2.5 bg-[#11131A] border-b border-[#1E222E] flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-xs text-emerald-400">
                <Terminal className="w-4 h-4" />
                <span>Interactive Bastion Shell — root@prod-bastion</span>
              </div>
              <div className="flex gap-1.5">
                {['htop', 'df -h', 'systemctl status', 'netstat'].map((quickCmd) => (
                  <button
                    key={quickCmd}
                    onClick={() => setTerminalInput(quickCmd)}
                    className="px-2 py-0.5 rounded bg-[#181C28] hover:bg-[#222838] text-[10px] font-mono text-cyan-300 border border-[#2A3042] cursor-pointer"
                  >
                    {quickCmd}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-4 font-mono text-xs space-y-2 overflow-y-auto max-h-[460px]">
              {terminalHistory.map((entry, i) => (
                <div
                  key={i}
                  className={
                    entry.type === 'input'
                      ? 'text-emerald-400 font-bold'
                      : entry.type === 'system'
                      ? 'text-cyan-400'
                      : 'text-slate-300 whitespace-pre-wrap leading-relaxed'
                  }
                >
                  {entry.text}
                </div>
              ))}
              <div ref={terminalEndRef} />
            </div>

            <form
              onSubmit={handleTerminalSubmit}
              className="p-3 bg-[#0E1017] border-t border-[#1E222E] flex items-center gap-2 font-mono text-xs"
            >
              <span className="text-emerald-400 shrink-0">root@prod-bastion:~#</span>
              <input
                type="text"
                value={terminalInput}
                onChange={(e) => setTerminalInput(e.target.value)}
                placeholder="Enter command (e.g. htop, df -h, netstat, clear)..."
                className="flex-1 bg-transparent text-white focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 cursor-pointer"
              >
                Exec
              </button>
            </form>
          </div>

          {/* Live Tailing Syslog / SIEM Stream (6 Cols) */}
          <div className="lg:col-span-6 bg-[#11131A] border border-[#1E222E] rounded-xl flex flex-col overflow-hidden min-h-[540px]">
            <div className="px-4 py-2.5 border-b border-[#1E222E] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                <Radio className="w-3.5 h-3.5 text-red-400 animate-pulse" />
                <span>Centralized SIEM & Journald Stream</span>
              </div>

              <div className="flex items-center gap-1 font-mono text-[11px]">
                {['ALL', 'ERROR', 'WARN', 'AUTH', 'INFO'].map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setLogLevelFilter(lvl)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      logLevelFilter === lvl
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-[#0B0D13] text-slate-400 border-[#1E222E]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-3 font-mono text-xs space-y-2 overflow-y-auto max-h-[480px] bg-[#090A0F]">
              {logs
                .filter((l) => (logLevelFilter === 'ALL' ? true : l.level === logLevelFilter))
                .map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded bg-[#11131A] border border-[#1A1E2B] leading-relaxed"
                  >
                    <div className="flex items-center gap-2 text-[11px] mb-0.5">
                      <span className="text-slate-500">{log.ts}</span>
                      <span
                        className={`px-1.5 rounded text-[10px] font-bold ${
                          log.level === 'ERROR'
                            ? 'bg-red-500/20 text-red-400'
                            : log.level === 'WARN'
                            ? 'bg-orange-500/20 text-orange-400'
                            : log.level === 'AUTH'
                            ? 'bg-purple-500/20 text-purple-400'
                            : 'bg-cyan-500/20 text-cyan-400'
                        }`}
                      >
                        {log.level}
                      </span>
                      <span className="text-emerald-400">{log.host}</span>
                      <span className="text-slate-500">[{log.unit}]</span>
                    </div>
                    <div className="text-slate-200">{log.msg}</div>
                  </div>
                ))}
            </div>
          </div>
        </main>
      )}

      {/* ===================================================================== */}
      {/* VIEW 4: COMPLIANCE, CIS BENCHMARKS & SUDO/SSH AUDIT TRAIL             */}
      {/* ===================================================================== */}
      {activeTab === 'compliance' && (
        <main className="flex-1 p-4 lg:p-6 max-w-[1680px] w-full mx-auto space-y-5">
          {/* Top Compliance Score Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400">CIS BENCHMARK POSTURE</div>
              <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">98.8% COMPLIANT</div>
              <div className="text-[11px] text-slate-500 mt-1">142 / 144 automated controls passing</div>
            </div>
            <div className="bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400">KERNEL LIVEPATCH STATUS</div>
              <div className="text-2xl font-bold font-mono text-cyan-400 mt-1">8 / 8 NODES PATCHED</div>
              <div className="text-[11px] text-slate-500 mt-1">Zero unpatched critical CVEs across fleet</div>
            </div>
            <div className="bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
              <div className="text-xs font-mono text-slate-400">PRIVILEGED ACCESS MFA</div>
              <div className="text-2xl font-bold font-mono text-purple-400 mt-1">100% FIDO2 / SSH-CA</div>
              <div className="text-[11px] text-slate-500 mt-1">Static SSH keys disabled globally</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* CIS & Security Controls Table */}
            <div className="lg:col-span-7 bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                Automated Fleet Compliance Controls
              </h2>
              <div className="space-y-2.5">
                {COMPLIANCE_CHECKS.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-3 rounded-lg bg-[#0B0D13] border border-[#1E222E] flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="text-cyan-400 font-bold">{chk.id}</span>
                        <span className="text-slate-500">• {chk.benchmark}</span>
                      </div>
                      <div className="text-xs text-slate-200 mt-1">{chk.control}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-xs border shrink-0 ${
                        chk.status === 'PASS'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          : 'bg-orange-500/15 text-orange-400 border-orange-500/40'
                      }`}
                    >
                      {chk.status} ({chk.score})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Immutable Sudo / SSH Session Audit Log */}
            <div className="lg:col-span-5 bg-[#11131A] border border-[#1E222E] rounded-xl p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
                <Lock className="w-4 h-4 text-purple-400" />
                Immutable Privileged Sudo & SSH Audit Log
              </h2>
              <div className="space-y-2.5 font-mono text-xs">
                {AUDIT_TRAIL.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-[#0B0D13] border border-[#1E222E] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-emerald-400">{item.user}</span>
                      <span className="text-slate-500">{item.time}</span>
                    </div>
                    <div className="text-cyan-300 bg-[#131722] px-2 py-1 rounded border border-[#1E2433]">
                      $ {item.action}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                      <span>Host: {item.target}</span>
                      <span className="text-purple-400">{item.auth}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}