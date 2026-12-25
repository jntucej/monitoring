"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface PipelineParticlesProps {
  stage: string;
  progress: number;
  className?: string;
}

const STAGE_COLORS: Record<string, THREE.Color> = {
  loading_model: new THREE.Color("#634eb8"),
  compacting_context: new THREE.Color("#4b3b8f"),
  searching: new THREE.Color("#4b3b8f"),
  fetching: new THREE.Color("#4b3b8f"),
  own_mind: new THREE.Color("#4b3b8f"),
  thinking: new THREE.Color("#634eb8"),
  talking: new THREE.Color("#22c55e"),
  done: new THREE.Color("#10b981"),
};

function ParticleSystem({ stage, progress }: { stage: string; progress: number }) {
  const pointsRef = useRef<THREE.Points>(null);
  const positionsRef = useRef<Float32Array | null>(null);
  const basePositionsRef = useRef<Float32Array | null>(null);
  const colorRef = useRef(STAGE_COLORS[stage] || STAGE_COLORS.thinking);

  // Initialize particles
  useEffect(() => {
    if (!pointsRef.current) return;

    const count = 800;
    const positions = new Float32Array(count * 3);
    const basePositions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const radius = 0.3 + Math.random() * 0.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
    }

    positionsRef.current = positions;
    basePositionsRef.current = basePositions;

    const geometry = pointsRef.current.geometry;
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.attributes.position.needsUpdate = true;
  }, []);

  // Animate based on stage and progress
  useFrame((_, delta) => {
    if (!pointsRef.current || !positionsRef.current || !basePositionsRef.current) return;

    const positions = positionsRef.current;
    const basePositions = basePositionsRef.current;
    const time = performance.now() * 0.001;
    const color = STAGE_COLORS[stage] || STAGE_COLORS.thinking;
    colorRef.current.lerp(color, 0.1);

    const isTalking = stage === "talking";
    const isThinking = stage === "thinking" || stage === "own_mind";
    const isLoading = stage === "loading_model" || stage === "compacting_context";

    for (let i = 0; i < positions.length / 3; i++) {
      const x = basePositions[i * 3];
      const y = basePositions[i * 3 + 1];
      const z = basePositions[i * 3 + 2];

      let dx = 0, dy = 0, dz = 0;

      if (isTalking) {
        // Pulse outward with progress
        const pulse = Math.sin(time * 8 + i * 0.1) * 0.02 * progress;
        const len = Math.sqrt(x * x + y * y + z * z) || 1;
        dx = (x / len) * pulse;
        dy = (y / len) * pulse;
        dz = (z / len) * pulse;
      } else if (isThinking) {
        // Slow orbital motion
        const speed = 0.3 + (i % 7) * 0.1;
        dx = Math.sin(time * speed + i) * 0.015;
        dy = Math.cos(time * speed + i * 1.3) * 0.015;
        dz = Math.sin(time * speed * 0.7 + i * 0.5) * 0.01;
      } else if (isLoading) {
        // Spiral inward
        const angle = time * 2 + i * 0.05;
        const radius = 0.3 + 0.5 * (1 - progress);
        dx = Math.cos(angle) * radius - x;
        dy = Math.sin(angle) * radius - y;
        dz = (progress - 1) * 0.02;
      } else {
        // Idle drift
        dx = Math.sin(time * 0.5 + i) * 0.005;
        dy = Math.cos(time * 0.5 + i * 1.1) * 0.005;
      }

      positions[i * 3] = x + dx;
      positions[i * 3 + 1] = y + dy;
      positions[i * 3 + 2] = z + dz;
    }

    pointsRef.current.geometry.attributes.position.needsUpdate = true;

    // Update material color
    const material = pointsRef.current.material as THREE.PointsMaterial;
    if (material) {
      material.color.lerp(colorRef.current, 0.1);
      material.opacity = 0.4 + 0.4 * progress;
      material.size = isTalking ? 0.025 : 0.02;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute name="position" count={800} itemSize={3} args={[new Float32Array(800 * 3), 3]} />
      </bufferGeometry>
      <pointsMaterial
        transparent
        vertexColors={false}
        size={0.02}
        opacity={0.6}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export function PipelineParticles({ stage, progress, className }: PipelineParticlesProps) {
  return (
    <div className={className} style={{ width: "100%", height: "100%", minHeight: 120 }}>
      <Canvas
        camera={{ position: [0, 0, 1.5], fov: 40 }}
        style={{ width: "100%", height: "100%" }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: false }}
      >
        <color attach="background" args={[0, 0, 0]} />
        <ParticleSystem stage={stage} progress={progress} />
      </Canvas>
    </div>
  );
}

export default PipelineParticles;