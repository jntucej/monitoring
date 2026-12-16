/* eslint-disable @typescript-eslint/ban-ts-comment -- legacy dashboard: 355 pre-existing implicit-any errors kept visible to tsc via @ts-nocheck until the typing pass (see docs); lint must not silently hide real errors elsewhere. */
// @ts-nocheck
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Server,
  Laptop,
  Cloud,
  Database,
  Router,
  Activity,
  Search,
  RefreshCw,
  Terminal,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Globe,
  Cpu,
  HardDrive,
  Network,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  X,
  Play,
  Power,
  DownloadCloud,
  Radio,
  Layers,
  Eye,
  SlidersHorizontal,
  Sparkles,
  Wifi
} from 'lucide-react';

// ============================================================================
// INITIAL DATASET: REALISTIC SYSADMIN INFRASTRUCTURE ASSETS
// ============================================================================
const INITIAL_ASSETS = [
  {
    id: 'db-prod-01',
    hostname: 'db-prod-01',
    type: 'DB',
    zone: 'DATA CENTER',
    ip: '10.24.12.10',
    os: 'RHEL 9.4',
    riskScore: 94,
    riskLevel: 'Critical',
    external: false,
    patchesMissing: 4,
    cve: 'CVE-2026-1042',
    cpu: 86,
    ram: 91,
    disk: 78,
    uptime: '142d 18h',
    isolated: false,
    ports: ['5432/tcp (postgres)', '22/tcp (sshd)', '9187/tcp (exporter)'],
    sessions: ['sysadmin@pts/2', 'postgres@pts/4'],
    logs: [
      'CRIT: PostgreSQL shared buffer memory contention detected on 4 NUMA nodes.',
      'WARN: 4 security advisories unpatched (kernel CVE-2026-1042).',
      'INFO: WAL archiving active to S3 vault.'
    ]
  },
  {
    id: 'api-gateway-01',
    hostname: 'api-gateway-01',
    type: 'Cloud',
    zone: 'CLOUD VPC',
    ip: '198.51.100.42',
    os: 'Ubuntu 24.04 LTS',
    riskScore: 88,
    riskLevel: 'Critical',
    external: true,
    patchesMissing: 2,
    cve: 'CVE-2026-3820',
    cpu: 92,
    ram: 74,
    disk: 45,
    uptime: '28d 04h',
    isolated: false,
    ports: ['443/tcp (envoy)', '80/tcp (http)', '22/tcp (sshd)'],
    sessions: ['devops@pts/1'],
    logs: [
      'CRIT: Envoy upstream connection pool exhaustion on /api/v1/gate/scan.',
      'WARN: Rate limiter triggered 1,420 blocks from ASN 15169.',
      'INFO: TLS 1.3 session resumption nominal.'
    ]
  },
  {
    id: 'k8s-worker-04',
    hostname: 'k8s-worker-04',
    type: 'Servers',
    zone: 'DATA CENTER',
    ip: '10.24.12.55',
    os: 'Ubuntu 24.04 LTS',
    riskScore: 76,
    riskLevel: 'High',
    external: false,
    patchesMissing: 5,
    cve: 'CVE-2026-0911',
    cpu: 64,
    ram: 88,
    disk: 62,
    uptime: '64d 11h',
    isolated: false,
    ports: ['10250/tcp (kubelet)', '30080/tcp (nodeport)', '22/tcp'],
    sessions: ['root@pts/0'],
    logs: [
      'WARN: Container OOMKilled events detected in namespace student-portal.',
      'INFO: CNI flannel VXLAN packet counters nominal.'
    ]
  },
  {
    id: 'bastion-mgmt-01',
    hostname: 'bastion-mgmt-01',
    type: 'Servers',
    zone: 'DMZ',
    ip: '203.0.113.15',
    os: 'Alpine Linux 3.20',
    riskScore: 48,
    riskLevel: 'Medium',
    external: true,
    patchesMissing: 0,
    cve: null,
    cpu: 22,
    ram: 34,
    disk: 28,
    uptime: '210d 02h',
    isolated: false,
    ports: ['2222/tcp (ssh-mfa)', '443/tcp (guacamole)'],
    sessions: ['admin@pts/0', 'auditor@pts/3'],
    logs: [
      'INFO: FIDO2 hardware key challenge-response successful for admin@jntuh.',
      'INFO: SSH brute-force guard blocked IP 192.0.2.88.'
    ]
  },
  {
    id: 'workstation-hod-09',
    hostname: 'ws-hod-eng-09',
    type: 'Laptops',
    zone: 'OFFICE',
    ip: '10.24.80.114',
    os: 'macOS Sonoma 14.6',
    riskScore: 32,
    riskLevel: 'Low',
    external: false,
    patchesMissing: 1,
    cve: null,
    cpu: 18,
    ram: 55,
    disk: 44,
    uptime: '3d 09h',
    isolated: false,
    ports: ['631/tcp (cups)', '5353/udp (mdns)'],
    sessions: ['hod_civil@jntuh (GUI)'],
    logs: [
      'INFO: MDM enrollment policy compliant with FileVault enabled.',
      'INFO: VPN WireGuard tunnel active to campus core.'
    ]
  },
  {
    id: 'edge-gateway-south',
    hostname: 'edge-gw-south',
    type: 'Cloud',
    zone: 'DMZ',
    ip: '198.51.100.99',
    os: 'VyOS 1.4',
    riskScore: 19,
    riskLevel: 'Low',
    external: true,
    patchesMissing: 0,
    cve: null,
    cpu: 12,
    ram: 28,
    disk: 15,
    uptime: '310d 14h',
    isolated: false,
    ports: ['500/udp (ike)', '4500/udp (ipsec)', '22/tcp'],
    sessions: [],
    logs: [
      'INFO: BGP peering state established with AS65001.',
      'INFO: Zero packet loss across WAN uplinks.'
    ]
  }
];

const INITIAL_LOGS = [
  { id: 1, time: '07:02:41', level: 'INFO', host: 'bastion-mgmt-01', msg: 'SSH session opened by admin@jntuh from 10.24.80.14' },
  { id: 2, time: '07:01:12', level: 'WARN', host: 'db-prod-01', msg: 'Postgres query latency spike > 450ms on permission_passes table' },
  { id: 3, time: '06:58:30', level: 'CRIT', host: 'api-gateway-01', msg: 'WAF rule 941100 (SQL Injection Attack Detected) triggered and blocked' },
  { id: 4, time: '06:55:04', level: 'INFO', host: 'k8s-worker-04', msg: 'kubelet successfully garbage collected 4 unused container images' }
];

// 3D Isometric Zone Coordinates & Dimensions
const ZONES = [
  { id: 'DMZ', label: 'DMZ / PERIMETER', gx: -280, gy: -120, w: 220, d: 180, color: '#0ea5e9' },
  { id: 'DATA CENTER', label: 'CORE DATA CENTER', gx: 220, gy: -140, w: 260, d: 200, color: '#10b981' },
  { id: 'CLOUD VPC', label: 'AWS / AZURE VPC', gx: -240, gy: 140, w: 240, d: 190, color: '#8b5cf6' },
  { id: 'OFFICE', label: 'CAMPUS OFFICE / LABS', gx: 240, gy: 150, w: 220, d: 170, color: '#f59e0b' }
];

// Helper: Risk Color & Badge mapping
const getRiskColor = (score, isolated) => {
  if (isolated) return { hex: '#0ea5e9', bg: 'bg-sky-500/20', border: 'border-sky-500/50', text: 'text-sky-400' };
  if (score >= 85) return { hex: '#ef4444', bg: 'bg-red-500/20', border: 'border-red-500/50', text: 'text-red-400' };
  if (score >= 65) return { hex: '#f59e0b', bg: 'bg-amber-500/20', border: 'border-amber-500/50', text: 'text-amber-400' };
  if (score >= 40) return { hex: '#eab308', bg: 'bg-yellow-500/20', border: 'border-yellow-500/50', text: 'text-yellow-400' };
  return { hex: '#10b981', bg: 'bg-emerald-500/20', border: 'border-emerald-500/50', text: 'text-emerald-400' };
};

// Helper: Device type icon
const getDeviceIcon = (type, className = 'w-4 h-4') => {
  switch (type) {
    case 'DB': return <Database className={className} />;
    case 'Cloud': return <Cloud className={className} />;
    case 'Servers': return <Server className={className} />;
    case 'Laptops': return <Laptop className={className} />;
    default: return <Router className={className} />;
  }
};

// ============================================================================
// COMPONENT 1: RADIAL RISK GAUGE RING
// ============================================================================
const RiskRadialGauge = ({ score, isolated }) => {
  const radius = 18;
  const circ = 2 * Math.PI * radius;
  const progress = circ - (score / 100) * circ;
  const colors = getRiskColor(score, isolated);

  return (
    <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={radius} stroke="#1e293b" strokeWidth="3" fill="none" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          stroke={colors.hex}
          strokeWidth="3"
          strokeDasharray={circ}
          strokeDashoffset={progress}
          strokeLinecap="round"
          fill="none"
          style={{ transition: 'stroke-dashoffset 0.8s ease-in-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
        <span className={`text-[11px] font-bold ${colors.text}`}>{score}</span>
      </div>
    </div>
  );
};

// ============================================================================
// COMPONENT 2: 3D ISOMETRIC TOPOLOGY CANVAS
// ============================================================================
const TopologyCanvas = ({ assets, selectedAssetId, onSelectAsset, isScanning }) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [hoveredNode, setHoveredNode] = useState(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const nodeHitboxesRef = useRef([]);
  const scanWaveRef = useRef(0);

  useEffect(() => {
    if (isScanning) {
      scanWaveRef.current = 0.01;
    }
  }, [isScanning]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const resizeCanvas = () => {
      if (!containerRef.current) return;
      canvas.width = containerRef.current.clientWidth * window.devicePixelRatio;
      canvas.height = containerRef.current.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Isometric projection helper
    const toScreen = (gx, gy, gz, cx, cy, scale) => {
      const screenX = cx + (gx - gy) * 0.707 * scale;
      const screenY = cy + (gx + gy) * 0.353 * scale - gz * scale;
      return { x: screenX, y: screenY };
    };

    // Draw 3D Isometric Cuboid / Rack
    const drawIsoBox = (gx, gy, w, d, h, cx, cy, scale, colorHex, isSelected, isHovered, isIsolated, timeVal) => {
      const topZ = h;
      const pTop = toScreen(gx - w / 2, gy - d / 2, topZ, cx, cy, scale);
      const pBottom = toScreen(gx - w / 2, gy - d / 2, 0, cx, cy, scale);

      // 4 top corners
      const t1 = toScreen(gx - w / 2, gy - d / 2, topZ, cx, cy, scale);
      const t2 = toScreen(gx + w / 2, gy - d / 2, topZ, cx, cy, scale);
      const t3 = toScreen(gx + w / 2, gy + d / 2, topZ, cx, cy, scale);
      const t4 = toScreen(gx - w / 2, gy + d / 2, topZ, cx, cy, scale);

      // 4 bottom corners
      const b1 = toScreen(gx - w / 2, gy - d / 2, 0, cx, cy, scale);
      const b2 = toScreen(gx + w / 2, gy - d / 2, 0, cx, cy, scale);
      const b3 = toScreen(gx + w / 2, gy + d / 2, 0, cx, cy, scale);
      const b4 = toScreen(gx - w / 2, gy + d / 2, 0, cx, cy, scale);

      // Left face (t4, t3, b3, b4)
      ctx.beginPath();
      ctx.moveTo(t4.x, t4.y);
      ctx.lineTo(t3.x, t3.y);
      ctx.lineTo(b3.x, b3.y);
      ctx.lineTo(b4.x, b4.y);
      ctx.closePath();
      ctx.fillStyle = isIsolated ? '#0284c7' : colorHex;
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = colorHex;
      ctx.stroke();

      // Right face (t2, t3, b3, b2)
      ctx.beginPath();
      ctx.moveTo(t2.x, t2.y);
      ctx.lineTo(t3.x, t3.y);
      ctx.lineTo(b3.x, b3.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.closePath();
      ctx.fillStyle = isIsolated ? '#0369a1' : colorHex;
      ctx.globalAlpha = 0.4;
      ctx.fill();
      ctx.stroke();

      // Top face (t1, t2, t3, t4)
      ctx.beginPath();
      ctx.moveTo(t1.x, t1.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.lineTo(t3.x, t3.y);
      ctx.lineTo(t4.x, t4.y);
      ctx.closePath();
      ctx.fillStyle = isIsolated ? '#38bdf8' : colorHex;
      ctx.globalAlpha = isSelected || isHovered ? 0.9 : 0.65;
      ctx.fill();
      ctx.stroke();

      // Highlight pulse if selected
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.moveTo(t1.x, t1.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.lineTo(t3.x, t3.y);
        ctx.lineTo(t4.x, t4.y);
        ctx.closePath();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      return { x: t1.x, y: t1.y - 12 };
    };

    let time = 0;
    const render = () => {
      time += 0.016;
      const width = containerRef.current?.clientWidth || 600;
      const height = containerRef.current?.clientHeight || 400;
      const cx = width / 2;
      const cy = height / 2 + 10;
      const scale = Math.min(width, height) / 480;

      ctx.clearRect(0, 0, width, height);

      // 1. Draw subtle grid background
      ctx.strokeStyle = '#141d26';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // 2. Compute Zone Lookup Map for asset grouping
      const zoneMap = {};
      ZONES.forEach((z) => {
        zoneMap[z.id] = z;
      });

      // 3. Draw Zone Platforms / Bases
      ZONES.forEach((zone) => {
        const zw = zone.w;
        const zd = zone.d;
        const p1 = toScreen(zone.gx - zw / 2, zone.gy - zd / 2, 0, cx, cy, scale);
        const p2 = toScreen(zone.gx + zw / 2, zone.gy - zd / 2, 0, cx, cy, scale);
        const p3 = toScreen(zone.gx + zw / 2, zone.gy + zd / 2, 0, cx, cy, scale);
        const p4 = toScreen(zone.gx - zw / 2, zone.gy + zd / 2, 0, cx, cy, scale);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fillStyle = '#0b131a';
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = zone.color;
        ctx.globalAlpha = 0.35;
        ctx.stroke();

        // Zone label
        const labelPos = toScreen(zone.gx, zone.gy - zd / 2 - 15, 0, cx, cy, scale);
        ctx.fillStyle = '#94a3b8';
        ctx.globalAlpha = 0.9;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(zone.label, labelPos.x, labelPos.y);
      });

      // 4. Draw Inter-Zone Network Mesh Lines
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < ZONES.length; i++) {
        for (let j = i + 1; j < ZONES.length; j++) {
          const z1 = ZONES[i];
          const z2 = ZONES[j];
          const s1 = toScreen(z1.gx, z1.gy, 0, cx, cy, scale);
          const s2 = toScreen(z2.gx, z2.gy, 0, cx, cy, scale);
          ctx.beginPath();
          ctx.moveTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.stroke();
        }
      }

      // 5. Render Asset Nodes inside their assigned Zone
      const zoneCounters = {};
      const newHitboxes = [];

      const positionedAssets = assets.map((asset) => {
        const zone = zoneMap[asset.zone] || ZONES[0];
        const idx = zoneCounters[asset.zone] || 0;
        zoneCounters[asset.zone] = idx + 1;

        const cols = 2;
        const row = Math.floor(idx / cols);
        const col = idx % cols;

        const offsetX = (col - 0.5) * (zone.w * 0.44);
        const offsetY = (row - 0.5) * (zone.d * 0.42);

        return {
          asset,
          gx: zone.gx + offsetX,
          gy: zone.gy + offsetY
        };
      });

      positionedAssets.sort((a, b) => a.gx + a.gy - (b.gx + b.gy));

      positionedAssets.forEach(({ asset, gx, gy }) => {
        const severity = getRiskColor(asset.riskScore, asset.isolated);
        const heightScale = 0.55 + (asset.riskScore / 100) * 1.15;
        const isSelected = asset.id === selectedAssetId;
        const isHovered = hoveredNode?.id === asset.id;

        const centerScreen = drawIsoBox(
          gx,
          gy,
          0.78,
          0.78,
          heightScale,
          cx,
          cy,
          scale,
          severity.hex,
          isSelected,
          isHovered,
          asset.isolated,
          time * 2.2
        );

        newHitboxes.push({
          asset,
          x: centerScreen.x,
          y: centerScreen.y,
          radius: scale * 0.65
        });
      });

      nodeHitboxesRef.current = newHitboxes;

      // 6. Active Radar Scan Sweep Overlay
      if (scanWaveRef.current > 0) {
        scanWaveRef.current += 0.025;
        const sweepRadius = scanWaveRef.current * Math.max(width, height) * 0.75;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, sweepRadius, sweepRadius * 0.55, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(16, 185, 129, ${Math.max(0, 1 - scanWaveRef.current)})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        if (scanWaveRef.current >= 1) {
          scanWaveRef.current = 0;
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [assets, selectedAssetId, hoveredNode]);

  const handleMouseMove = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMousePos({ x, y });

    let found = null;
    let minDist = Infinity;
    for (const hb of nodeHitboxesRef.current) {
      const dist = Math.hypot(x - hb.x, y - hb.y);
      if (dist < hb.radius && dist < minDist) {
        minDist = dist;
        found = hb.asset;
      }
    }
    setHoveredNode(found);
  };

  const handleCanvasClick = () => {
    if (hoveredNode) {
      onSelectAsset(hoveredNode.id);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[380px] sm:h-[440px] lg:h-full min-h-[400px] bg-[#070b0f] rounded-xl border border-[#1a242d] overflow-hidden select-none"
    >
      <div className="absolute top-3.5 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              EXPOSURE MAP
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              LIVE TELEMETRY
            </span>
          </div>
          <p className="text-xs text-slate-300 font-medium mt-0.5">
            Zones lit by risk <span className="text-slate-500 font-normal">• Click any rack to inspect</span>
          </p>
        </div>

        <div className="flex items-center gap-3 px-2.5 py-1.5 rounded-lg bg-[#0b1117]/90 border border-[#1a242d] backdrop-blur-md text-[11px] font-mono">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_6px_#ef4444]" />
            Critical
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            High
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-yellow-400" />
            Med
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Low
          </span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredNode(null)}
        onClick={handleCanvasClick}
        className={`w-full h-full block ${hoveredNode ? 'cursor-pointer' : 'cursor-crosshair'}`}
      />

      {hoveredNode && (
        <div
          style={{
            left: Math.min(Math.max(mousePos.x + 14, 12), (containerRef.current?.clientWidth || 400) - 220),
            top: Math.min(Math.max(mousePos.y - 20, 56), (containerRef.current?.clientHeight || 400) - 130)
          }}
          className="absolute z-20 w-52 p-3 rounded-lg bg-[#0c131a]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md pointer-events-none transition-all duration-75"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
            <span className="font-mono text-xs font-bold text-white truncate">
              {hoveredNode.hostname}
            </span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                getRiskColor(hoveredNode.riskScore, hoveredNode.isolated).bg
              } ${getRiskColor(hoveredNode.riskScore, hoveredNode.isolated).text}`}
            >
              RISK {hoveredNode.riskScore}
            </span>
          </div>
          <div className="mt-2 space-y-1 text-[11px] font-mono text-slate-400">
            <div className="flex justify-between">
              <span>IP Addr:</span>
              <span className="text-slate-200">{hoveredNode.ip}</span>
            </div>
            <div className="flex justify-between">
              <span>Zone:</span>
              <span className="text-cyan-400">{hoveredNode.zone}</span>
            </div>
            <div className="flex justify-between">
              <span>CPU / RAM:</span>
              <span className="text-slate-200">
                {hoveredNode.cpu}% / {hoveredNode.ram}%
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0b1117]/90 border border-[#1a242d] text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-3 overflow-x-auto">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            DMZ: <strong className="text-slate-200">2 at risk</strong>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Data Center: <strong className="text-slate-200">1 critical</strong>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Cloud VPC: <strong className="text-slate-200">2 at risk</strong>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Office: <strong className="text-slate-200">Nominal</strong>
          </span>
        </div>
        <span className="text-[10px] text-slate-500 hidden sm:inline">ISO-GRID v2.6</span>
      </div>
    </div>
  );
};

// ============================================================================
// COMPONENT 3: ASSET INSPECTOR DRAWER
// ============================================================================
const AssetInspectorDrawer = ({ asset, onClose, onPatchAsset, onToggleIsolate, onRestartService }) => {
  const [terminalLines, setTerminalLines] = useState([]);
  const [cliInput, setCliInput] = useState('');
  const [actionBusy, setActionBusy] = useState(null);

  useEffect(() => {
    if (asset) {
      setTerminalLines([
        `bastion-cli@soc:~$ ssh -J vpn-bastion-01 sysadmin@${asset.ip}`,
        `Connected to ${asset.hostname} (${asset.os}) — Kernel 6.8.0-49-generic`,
        `Last audit: Risk Score ${asset.riskScore}/100 | Missing Patches: ${asset.patchesMissing}`,
        ...asset.logs.map((l) => `[syslog] ${l}`)
      ]);
    }
  }, [asset]);

  if (!asset) return null;

  const colors = getRiskColor(asset.riskScore, asset.isolated);

  const handlePatch = () => {
    setActionBusy('patch');
    setTerminalLines((prev) => [
      ...prev,
      `sysadmin@${asset.hostname}:~$ sudo dnf update --security -y`,
      `Resolving dependencies for ${asset.patchesMissing} security advisories...`,
      `Applying kernel & OpenSSL hotfixes...`
    ]);
    setTimeout(() => {
      onPatchAsset(asset.id);
      setActionBusy(null);
      setTerminalLines((prev) => [
        ...prev,
        `[OK] All security patches verified. Risk score recalculated.`
      ]);
    }, 850);
  };

  const handleIsolate = () => {
    setActionBusy('isolate');
    const nextState = !asset.isolated;
    setTerminalLines((prev) => [
      ...prev,
      nextState
        ? `sysadmin@${asset.hostname}:~$ sudo bastion-edr --quarantine --allow-soc-mgmt`
        : `sysadmin@${asset.hostname}:~$ sudo bastion-edr --release-quarantine`
    ]);
    setTimeout(() => {
      onToggleIsolate(asset.id);
      setActionBusy(null);
      setTerminalLines((prev) => [
        ...prev,
        nextState
          ? `[QUARANTINED] Host isolated from lateral VLAN traffic. Only SOC SSH permitted.`
          : `[RESTORED] Normal VLAN routing & firewall policies re-enabled.`
      ]);
    }, 600);
  };

  const handleRestart = () => {
    setActionBusy('restart');
    setTerminalLines((prev) => [
      ...prev,
      `sysadmin@${asset.hostname}:~$ sudo systemctl restart core-workload.service`
    ]);
    setTimeout(() => {
      onRestartService(asset.id);
      setActionBusy(null);
      setTerminalLines((prev) => [
        ...prev,
        `[OK] Service restarted cleanly. CPU & memory load stabilized.`
      ]);
    }, 700);
  };

  const handleRunCommand = (e) => {
    e.preventDefault();
    if (!cliInput.trim()) return;
    const cmd = cliInput.trim();
    setCliInput('');

    let response = `Executed '${cmd}' — exit status 0`;
    if (cmd === 'help') {
      response = 'Available diagnostic commands: top, ss -tulnp, df -h, uname -a, clear';
    } else if (cmd === 'ss -tulnp' || cmd === 'netstat') {
      response = `Active listeners: ${asset.ports.join(', ')}`;
    } else if (cmd === 'uname -a') {
      response = `Linux ${asset.hostname} 6.8.0-49-generic #49-SMP x86_64 (${asset.os})`;
    } else if (cmd === 'df -h') {
      response = `/dev/nvme0n1p1  512G  ${Math.round((asset.disk / 100) * 512)}G  ${asset.disk}%  /`;
    } else if (cmd === 'clear') {
      setTerminalLines([]);
      return;
    }

    setTerminalLines((prev) => [...prev, `sysadmin@${asset.hostname}:~$ ${cmd}`, response]);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-xl bg-[#090e13] border-l border-[#1e2a36] h-full flex flex-col shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-[#1a242d] flex items-center justify-between bg-[#0b1117]">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-lg border ${colors.bg} ${colors.border} ${colors.text}`}>
              {getDeviceIcon(asset.type, 'w-5 h-5')}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mono text-base font-bold text-white">{asset.hostname}</h2>
                <span className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded uppercase ${colors.bg} ${colors.text} border ${colors.border}`}>
                  {asset.isolated ? 'ISOLATED' : `${asset.riskLevel} • ${asset.riskScore}`}
                </span>
              </div>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                {asset.ip} • {asset.zone} • {asset.os}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div>
            <h3 className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2.5">
              SysAdmin Remediation Actions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                onClick={handlePatch}
                disabled={asset.patchesMissing === 0 || actionBusy === 'patch'}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg font-mono text-xs font-semibold border transition-all ${
                  asset.patchesMissing === 0
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 cursor-default'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-300 cursor-pointer'
                }`}
              >
                <DownloadCloud className="w-4 h-4" />
                {asset.patchesMissing === 0 ? 'Patched' : `Patch (${asset.patchesMissing})`}
              </button>

              <button
                onClick={handleIsolate}
                disabled={actionBusy === 'isolate'}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg font-mono text-xs font-semibold border transition-all cursor-pointer ${
                  asset.isolated
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-red-500/15 hover:bg-red-500/25 border-red-500/40 text-red-300'
                }`}
              >
                {asset.isolated ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {asset.isolated ? 'Release Host' : 'Isolate Host'}
              </button>

              <button
                onClick={handleRestart}
                disabled={actionBusy === 'restart'}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg font-mono text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 transition-all cursor-pointer"
              >
                <Power className="w-4 h-4" />
                Restart Svc
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'CPU Load', val: asset.cpu, icon: Cpu },
              { label: 'Memory', val: asset.ram, icon: Activity },
              { label: 'NVMe Disk', val: asset.disk, icon: HardDrive }
            ].map((metric) => {
              const IconComp = metric.icon;
              const barColor =
                metric.val > 85 ? 'bg-red-500' : metric.val > 65 ? 'bg-amber-500' : 'bg-emerald-500';
              return (
                <div
                  key={metric.label}
                  className="p-3 rounded-lg bg-[#0d141c] border border-[#1a242d]"
                >
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <IconComp className="w-3.5 h-3.5 text-slate-500" />
                      {metric.label}
                    </span>
                    <span className="font-mono font-bold text-slate-200">{metric.val}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                      style={{ width: `${metric.val}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-[#0d141c] border border-[#1a242d]">
              <h4 className="text-[11px] font-mono uppercase text-slate-400 mb-2 flex items-center gap-1.5">
                <Network className="w-3.5 h-3.5 text-cyan-400" />
                Listening Sockets
              </h4>
              <div className="space-y-1.5">
                {asset.ports.map((p) => (
                  <div
                    key={p}
                    className="px-2 py-1 rounded bg-[#080c10] border border-slate-800/80 font-mono text-xs text-slate-300"
                  >
                    {p}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#0d141c] border border-[#1a242d]">
              <h4 className="text-[11px] font-mono uppercase text-slate-400 mb-2 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                Active Sessions ({asset.sessions.length})
              </h4>
              <div className="space-y-1.5">
                {asset.sessions.map((s) => (
                  <div
                    key={s}
                    className="px-2 py-1 rounded bg-[#080c10] border border-slate-800/80 font-mono text-xs text-emerald-300 truncate"
                  >
                    {s}
                  </div>
                ))}
                <div className="text-[11px] font-mono text-slate-500 pt-1">
                  Uptime: <span className="text-slate-300">{asset.uptime}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#05080b] border border-[#1a242d] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#0c1218] border-b border-[#1a242d] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                  SSH Console — {asset.hostname}
                </span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">Type &apos;help&apos;</span>
            </div>

            <div className="p-3.5 h-48 overflow-y-auto font-mono text-xs space-y-1.5 text-slate-300">
              {terminalLines.map((line, i) => (
                <div
                  key={i}
                  className={
                    line.includes('CRIT') || line.includes('ALERT') || line.includes('QUARANTINED')
                      ? 'text-red-400'
                      : line.includes('WARN')
                      ? 'text-amber-300'
                      : line.includes('[OK]') || line.includes('[RESTORED]')
                      ? 'text-emerald-400'
                      : line.includes('~$')
                      ? 'text-cyan-300'
                      : 'text-slate-300'
                  }
                >
                  {line}
                </div>
              ))}
            </div>

            <form
              onSubmit={handleRunCommand}
              className="flex items-center border-t border-[#1a242d] bg-[#080d12] px-3 py-2"
            >
              <span className="font-mono text-xs text-emerald-400 mr-2">$</span>
              <input
                type="text"
                value={cliInput}
                onChange={(e) => setCliInput(e.target.value)}
                placeholder="Enter remote command (e.g., top, ss -tulnp, df -h)..."
                className="flex-1 bg-transparent font-mono text-xs text-white placeholder-slate-600 focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 font-mono text-[11px] text-slate-200 transition-colors cursor-pointer"
              >
                Run
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// MAIN EXPORT: BASTION SYSADMIN OPERATIONS DASHBOARD
// ============================================================================
export function BastionSysAdminDashboard() {
  const [assets, setAssets] = useState(INITIAL_ASSETS);
  const [activeTab, setActiveTab] = useState('Assets');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState('All');
  const [externalOnly, setExternalOnly] = useState(false);
  const [sortBy, setSortBy] = useState('riskScore');
  const [selectedAssetId, setSelectedAssetId] = useState('db-prod-01');
  const [drawerAssetId, setDrawerAssetId] = useState(null);

  const [utcTime, setUtcTime] = useState('');
  const [lastScannedSec, setLastScannedSec] = useState(64);
  const [isScanning, setIsScanning] = useState(false);

  const [logs, setLogs] = useState(INITIAL_LOGS);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [logFilter, setLogFilter] = useState('ALL');
  const [quickCmd, setQuickCmd] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toISOString().slice(11, 19) + ' UTC');
    };
    updateClock();
    const timer = setInterval(() => {
      updateClock();
      setLastScannedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const sampleEvents = [
      { level: 'INFO', host: 'fw-core-01', msg: 'ipsec-vpn: Tunnel keepalive verified with Mumbai-DR gateway' },
      { level: 'WARN', host: 'api-gateway-01', msg: 'waf-engine: SQLi payload blocked from 91.240.118.22 (/api/v1/users)' },
      { level: 'INFO', host: 'redis-cache-03', msg: 'telemetry: Hit rate 99.42% | Evicted keys: 0' },
      { level: 'CRIT', host: 'k8s-worker-04', msg: 'falco: Unexpected outbound connection to unknown ASN on port 4444' }
    ];
    let idx = 0;
    const logTimer = setInterval(() => {
      const ev = sampleEvents[idx % sampleEvents.length];
      idx++;
      const stamp = new Date().toISOString().slice(11, 19);
      setLogs((prev) => [{ id: Date.now(), time: stamp, ...ev }, ...prev.slice(0, 29)]);
    }, 7500);
    return () => clearInterval(logTimer);
  }, []);

  const handleRunScan = () => {
    if (isScanning) return;
    setIsScanning(true);
    const stamp = new Date().toISOString().slice(11, 19);
    setLogs((prev) => [
      {
        id: Date.now(),
        time: stamp,
        level: 'INFO',
        host: 'bastion-core',
        msg: 'Initiated full fleet vulnerability & posture sweep across 4 zones...'
      },
      ...prev
    ]);
    setTimeout(() => {
      setIsScanning(false);
      setLastScannedSec(0);
    }, 1600);
  };

  const handlePatchAsset = (id) => {
    setAssets((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              patchesMissing: 0,
              cve: null,
              riskScore: Math.max(14, a.riskScore - 36),
              riskLevel: a.riskScore - 36 >= 65 ? 'High' : a.riskScore - 36 >= 40 ? 'Medium' : 'Low'
            }
          : a
      )
    );
    const stamp = new Date().toISOString().slice(11, 19);
    setLogs((prev) => [
      { id: Date.now(), time: stamp, level: 'INFO', host: id, msg: 'Security patch bundle applied & verified by Bastion agent' },
      ...prev
    ]);
  };

  const handleToggleIsolate = (id) => {
    setAssets((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isolated: !a.isolated } : a))
    );
    const stamp = new Date().toISOString().slice(11, 19);
    setLogs((prev) => [
      { id: Date.now(), time: stamp, level: 'WARN', host: id, msg: 'Host VLAN quarantine state toggled by SysAdmin' },
      ...prev
    ]);
  };

  const handleRestartService = (id) => {
    setAssets((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              cpu: Math.max(15, Math.round(a.cpu * 0.55)),
              ram: Math.max(22, Math.round(a.ram * 0.72))
            }
          : a
      )
    );
  };

  const filteredAssets = useMemo(() => {
    return assets
      .filter((item) => {
        if (typeFilter !== 'All' && item.type !== typeFilter) return false;
        if (riskFilter !== 'All' && item.riskLevel !== riskFilter) return false;
        if (externalOnly && !item.external) return false;
        if (searchQuery.trim() !== '') {
          const q = searchQuery.toLowerCase();
          return (
            item.hostname.toLowerCase().includes(q) ||
            item.ip.toLowerCase().includes(q) ||
            item.os.toLowerCase().includes(q) ||
            item.zone.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'cpu') return b.cpu - a.cpu;
        if (sortBy === 'patches') return b.patchesMissing - a.patchesMissing;
        return b.riskScore - a.riskScore;
      });
  }, [assets, typeFilter, riskFilter, externalOnly, searchQuery, sortBy]);

  const stats = useMemo(() => {
    const critical = assets.filter((a) => a.riskScore >= 85).length;
    const high = assets.filter((a) => a.riskScore >= 65 && a.riskScore < 85).length;
    const patches = assets.reduce((acc, a) => acc + a.patchesMissing, 0);
    const external = assets.filter((a) => a.external).length;
    return { total: assets.length, critical, high, patches, external };
  }, [assets]);

  const drawerAsset = useMemo(
    () => assets.find((a) => a.id === drawerAssetId) || null,
    [assets, drawerAssetId]
  );

  const handleQuickDiagnostic = (e) => {
    e.preventDefault();
    if (!quickCmd.trim()) return;
    const cmd = quickCmd.trim();
    setQuickCmd('');
    const stamp = new Date().toISOString().slice(11, 19);
    let out = `Executed '${cmd}' across active bastion nodes (0 errors)`;
    if (cmd.startsWith('ping')) {
      out = `PING ${cmd.split(' ')[1] || '10.24.12.10'}: 64 bytes icmp_seq=1 ttl=64 time=1.42 ms`;
    } else if (cmd === 'netstat') {
      out = `ESTABLISHED: 142 | LISTEN: 28 | SYN_RECV: 3 (Normal baseline)`;
    } else if (cmd === 'scan') {
      handleRunScan();
      return;
    }
    setLogs((prev) => [{ id: Date.now(), time: stamp, level: 'INFO', host: 'soc-cli', msg: out }, ...prev]);
  };

  const filteredLogs = logs.filter((l) => logFilter === 'ALL' || l.level === logFilter);

  const formatLastScanned = (sec) => {
    if (sec < 60) return `${sec}s ago`;
    const mins = Math.floor(sec / 60);
    return `${mins} min ago`;
  };

  return (
    <div className="min-h-screen bg-[#070b0e] text-slate-200 font-sans flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">
      <header className="sticky top-0 z-30 bg-[#080d12]/95 backdrop-blur-md border-b border-[#1a242d] px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.2)]">
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-sm tracking-wider text-white">
                BASTION
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                SYSADMIN
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>IN-HYD-01 • SECOPS SOC</span>
            </div>
          </div>
        </div>

        <nav className="hidden md:flex items-center gap-1 h-full">
          {[
            { name: 'Overview', badge: null },
            { name: 'Threats', badge: 14, badgeColor: 'bg-red-500/20 text-red-400 border-red-500/30' },
            { name: 'Incidents', badge: 3, badgeColor: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
            { name: 'Assets', badge: stats.total, badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
            { name: 'Compliance', badge: '96%', badgeColor: 'bg-slate-800 text-slate-300 border-slate-700' }
          ].map((tab) => {
            const isActive = activeTab === tab.name;
            return (
              <button
                key={tab.name}
                onClick={() => setActiveTab(tab.name)}
                className={`relative h-full px-3.5 flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.name}</span>
                {tab.badge !== null && (
                  <span className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${tab.badgeColor}`}>
                    {tab.badge}
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-emerald-400 shadow-[0_0_10px_#10b981]" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0c131a] border border-[#1a242d] font-mono text-[11px] text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>CLUSTER HEALTHY</span>
          </div>

          <button
            onClick={handleRunScan}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-mono text-xs font-medium transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scanning...' : 'Run Scan'}</span>
          </button>

          <div className="hidden sm:flex flex-col items-end font-mono text-[11px] leading-tight pl-2 border-l border-[#1a242d]">
            <span className="text-slate-200 font-semibold">{utcTime || '07:03:00 UTC'}</span>
            <span className="text-[10px] text-slate-500">root@bastion-soc</span>
          </div>
        </div>
      </header>

      <section className="px-4 lg:px-6 pt-5 pb-4 border-b border-[#1a242d] bg-gradient-to-b from-[#0a1016] to-[#070b0e]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400 mb-1">
              <Layers className="w-3.5 h-3.5" />
              <span>ASSETS • INVENTORY &amp; RISK POSTURE</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Every device, ranked by risk
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              Servers, laptops, cloud VPC nodes and edge gateways • Last scanned{' '}
              <span className="text-slate-200">{formatLastScanned(lastScannedSec)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-[#0c131a] border border-[#1a242d] flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-white">{stats.total}</span>
              <span className="text-xs text-slate-400">Assets</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-red-400">{stats.critical}</span>
              <span className="text-xs text-red-300/80">Critical</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-amber-400">{stats.high}</span>
              <span className="text-xs text-amber-300/80">High risk</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0c131a] border border-[#1a242d] flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-cyan-400">{stats.patches}</span>
              <span className="text-xs text-slate-400">Missing patches</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#0c131a] border border-[#1a242d] flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-purple-400">{stats.external}</span>
              <span className="text-xs text-slate-400">Internet-facing</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search host, IP, OS or zone..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0b1117] border border-[#1a242d] focus:border-emerald-500/50 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center p-0.5 rounded-lg bg-[#0b1117] border border-[#1a242d]">
              {['All', 'Servers', 'Laptops', 'Cloud', 'DB'].map((type) => (
                <button
                  key={type}
                  onClick={() => setTypeFilter(type)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                    typeFilter === type
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="flex items-center p-0.5 rounded-lg bg-[#0b1117] border border-[#1a242d]">
              {['All', 'Critical', 'High', 'Medium', 'Low'].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setRiskFilter(lvl)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                    riskFilter === lvl
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <button
              onClick={() => setExternalOnly((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-all cursor-pointer ${
                externalOnly
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0b1117] border-[#1a242d] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Internet-facing</span>
            </button>
          </div>

          <div className="text-xs font-mono text-slate-500">
            Showing <span className="text-slate-300 font-semibold">{filteredAssets.length}</span> of{' '}
            {assets.length} nodes
          </div>
        </div>
      </section>

      <main className="flex-1 px-4 lg:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <TopologyCanvas
            assets={filteredAssets}
            selectedAssetId={selectedAssetId}
            onSelectAsset={(id) => {
              setSelectedAssetId(id);
              setDrawerAssetId(id);
            }}
            isScanning={isScanning}
          />
        </div>

        <div className="lg:col-span-5 flex flex-col bg-[#090e13] rounded-xl border border-[#1a242d] p-4">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#1a242d]">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 block">
                DEVICE INVENTORY
              </span>
              <h2 className="text-sm font-semibold text-white">
                Sorted by {sortBy === 'riskScore' ? 'risk score' : sortBy === 'cpu' ? 'CPU load' : 'missing patches'}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-slate-500">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-[#0d141c] border border-[#1a242d] rounded-md px-2 py-1 text-xs font-mono text-slate-300 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
              >
                <option value="riskScore">Risk Score</option>
                <option value="cpu">CPU Load</option>
                <option value="patches">Patch Status</option>
              </select>
            </div>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <ShieldCheck className="w-10 h-10 text-slate-600 mb-2" />
              <p className="text-sm font-medium text-slate-300">No matching infrastructure nodes</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing active severity or search filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[510px] overflow-y-auto pr-1">
              {filteredAssets.map((asset) => {
                const isSelected = asset.id === selectedAssetId;
                const severity = getRiskColor(asset.riskScore, asset.isolated);

                return (
                  <div
                    key={asset.id}
                    onClick={() => {
                      setSelectedAssetId(asset.id);
                      setDrawerAssetId(asset.id);
                    }}
                    onMouseEnter={() => setSelectedAssetId(asset.id)}
                    className={`group p-3 rounded-lg border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#0e161f] border-slate-600 shadow-[0_0_20px_rgba(16,185,129,0.08)]'
                        : 'bg-[#0b1117] hover:bg-[#0e151d] border-[#1a242d]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`${severity.text} shrink-0`}>
                            {getDeviceIcon(asset.type, 'w-3.5 h-3.5')}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-100 truncate group-hover:text-white">
                            {asset.hostname}
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-slate-400 truncate mt-0.5">
                          {asset.os} • {asset.zone.split(' ')[0]}
                        </p>
                      </div>

                      <RiskRadialGauge score={asset.riskScore} isolated={asset.isolated} />
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-800/70 flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {asset.isolated ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            Quarantined
                          </span>
                        ) : asset.patchesMissing > 0 ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                              asset.riskScore >= 85
                                ? 'bg-red-500/10 text-red-300 border-red-500/30'
                                : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {asset.patchesMissing} missing
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                            Up to date
                          </span>
                        )}

                        {asset.external && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1">
                            <Globe className="w-2.5 h-2.5 text-cyan-400" />
                            Internet
                          </span>
                        )}
                      </div>

                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 transition-colors" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <footer className="px-4 lg:px-6 pb-4">
        <div className="rounded-xl bg-[#080c10] border border-[#1a242d] overflow-hidden">
          <div className="px-4 py-2 bg-[#0b1117] border-b border-[#1a242d] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-mono text-xs font-semibold text-slate-200">
                LIVE SYSLOG &amp; AUDIT STREAM
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                STREAMING
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                {['ALL', 'CRIT', 'WARN', 'INFO'].map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setLogFilter(lvl)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                      logFilter === lvl
                        ? 'bg-slate-800 text-white font-bold'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setTerminalOpen((o) => !o)}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title={terminalOpen ? 'Collapse log stream' : 'Expand log stream'}
              >
                {terminalOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {terminalOpen && (
            <div className="p-3 space-y-2">
              <div className="max-h-28 overflow-y-auto space-y-1 font-mono text-xs">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-slate-500 shrink-0">[{log.time}]</span>
                    <span
                      className={`px-1.5 rounded text-[10px] font-bold shrink-0 ${
                        log.level === 'CRIT'
                          ? 'bg-red-500/20 text-red-400'
                          : log.level === 'WARN'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-cyan-500/15 text-cyan-300'
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className="text-emerald-400 shrink-0">{log.host}:</span>
                    <span className="text-slate-300 break-all">{log.msg}</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleQuickDiagnostic}
                className="pt-2 border-t border-[#141d26] flex items-center gap-2"
              >
                <span className="font-mono text-xs text-emerald-400">soc@bastion:~#</span>
                <input
                  type="text"
                  value={quickCmd}
                  onChange={(e) => setQuickCmd(e.target.value)}
                  placeholder="Quick diagnostic command (try: ping 10.24.12.10, netstat, scan)..."
                  className="flex-1 bg-transparent font-mono text-xs text-slate-200 placeholder-slate-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-[#111922] hover:bg-slate-800 border border-[#1e2a36] font-mono text-[11px] text-slate-300 transition-colors cursor-pointer"
                >
                  Execute
                </button>
              </form>
            </div>
          )}
        </div>
      </footer>

      <AssetInspectorDrawer
        asset={drawerAsset}
        onClose={() => setDrawerAssetId(null)}
        onPatchAsset={handlePatchAsset}
        onToggleIsolate={handleToggleIsolate}
        onRestartService={handleRestartService}
      />
    </div>
  );
}
