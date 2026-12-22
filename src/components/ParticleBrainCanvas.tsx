import { useEffect, useRef } from 'react';
import type { BrainState } from '../types/jarvis';
import {
  computeBrainStateMetrics,
  generateBrainGeometry,
} from '../utils/jarvisLogic';

interface ParticleBrainCanvasProps {
  state: BrainState;
  audioLevel?: number;
  className?: string;
}

const BRAIN_GEOMETRY = generateBrainGeometry(260, 2026);

export function ParticleBrainCanvas({
  state,
  audioLevel = 0,
  className = '',
}: ParticleBrainCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<BrainState>(state);
  const audioLevelRef = useRef<number>(audioLevel);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    audioLevelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    let angleY = 0.35;
    let rafId = 0;
    let lastDrawTime = 0;
    const minFrameMs = 32; // Smooth ~30fps cadence with minimal main-thread load

    const particleCount = BRAIN_GEOMETRY.particles.length;
    const projected = Array.from({ length: particleCount }, (_, idx) => ({
      sx: 0,
      sy: 0,
      depth: 0,
      scale: 1,
      idx,
    }));
    const sortedOrder = Array.from({ length: particleCount }, (_, idx) => idx);

    const drawScene = (now: number, dt: number) => {
      const timeSec = now / 1000;
      const currentState = stateRef.current;
      const currentAudio = audioLevelRef.current;

      const metrics = computeBrainStateMetrics(
        currentState,
        prefersReducedMotion ? 0 : timeSec,
        currentAudio,
      );

      if (!prefersReducedMotion) {
        angleY += dt * metrics.rotationSpeed;
      }

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseRadius = Math.min(width, height) * 0.31;
      const [pr, pg, pb] = metrics.primaryRgb;
      const [sr, sg, sb] = metrics.secondaryRgb;

      // 1. Ambient neural core halo
      const haloRadius = baseRadius * (1.55 + metrics.pulseAmplitude * 1.4);
      const haloGrad = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.1,
        cx,
        cy,
        haloRadius,
      );
      haloGrad.addColorStop(
        0,
        `rgba(${pr}, ${pg}, ${pb}, ${Math.min(0.28, 0.14 * metrics.glowStrength)})`,
      );
      haloGrad.addColorStop(
        0.55,
        `rgba(${sr}, ${sg}, ${sb}, ${Math.min(0.12, 0.05 * metrics.glowStrength)})`,
      );
      haloGrad.addColorStop(1, 'rgba(6, 10, 18, 0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Precision orbital rings
      const outerRingR = baseRadius * 1.38;
      const innerRingR = baseRadius * 1.16;

      ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, ${
        currentState === 'idle' ? 0.15 : 0.3
      })`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, outerRingR, 0, Math.PI * 2);
      ctx.stroke();

      const arcOffset = prefersReducedMotion ? 0 : timeSec * 0.35;
      ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${
        currentState === 'speaking' || currentState === 'listening' ? 0.54 : 0.25
      })`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const start = arcOffset + (i * Math.PI * 2) / 3;
        ctx.moveTo(
          cx + Math.cos(start) * innerRingR,
          cy + Math.sin(start) * innerRingR,
        );
        ctx.arc(cx, cy, innerRingR, start, start + 0.55);
      }
      ctx.stroke();

      if (
        !prefersReducedMotion &&
        (currentState === 'listening' || currentState === 'speaking')
      ) {
        const ripplePhase =
          (timeSec * (currentState === 'speaking' ? 1.4 : 0.9)) % 1;
        const rippleRadius = baseRadius * (1.05 + ripplePhase * 0.55);
        const rippleAlpha =
          (1 - ripplePhase) * (currentState === 'speaking' ? 0.48 : 0.36);
        ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${rippleAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rippleRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3. Project 3D brain particles in-place
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);
      const tiltX = 0.22;
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const fov = 3.2;
      const pulseSpeed = currentState === 'speaking' ? 10 : 3.5;

      for (let i = 0; i < particleCount; i++) {
        const p = BRAIN_GEOMETRY.particles[i];
        const localPulse = prefersReducedMotion
          ? 1
          : 1 +
            metrics.pulseAmplitude * Math.sin(timeSec * pulseSpeed + p.phase);

        const px = p.x * localPulse;
        const py = p.y * localPulse;
        const pz = p.z * localPulse;

        const rx = px * cosY - pz * sinY;
        const rz1 = px * sinY + pz * cosY;
        const ry = py * cosX - rz1 * sinX;
        const rz = py * sinX + rz1 * cosX;

        const scale = fov / (fov + rz + 1.15);
        const target = projected[i];
        target.sx = cx + rx * baseRadius * 1.45 * scale;
        target.sy = cy + ry * baseRadius * 1.45 * scale;
        target.depth = rz;
        target.scale = scale;
      }

      // 4. Batched synaptic filament links (3 depth buckets = 3 stroke calls total)
      ctx.lineWidth = 0.85;
      const bucketAlphas = [
        metrics.linkOpacity * 0.35,
        metrics.linkOpacity * 0.7,
        metrics.linkOpacity * 1.15,
      ];

      for (let bucket = 0; bucket < 3; bucket++) {
        const isBrightBucket = bucket === 2;
        const r = isBrightBucket ? sr : pr;
        const g = isBrightBucket ? sg : pg;
        const b = isBrightBucket ? sb : pb;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.85, bucketAlphas[bucket]).toFixed(3)})`;
        ctx.beginPath();

        for (let i = 0; i < BRAIN_GEOMETRY.edges.length; i++) {
          const edge = BRAIN_GEOMETRY.edges[i];
          const pa = projected[edge.a];
          const pbNode = projected[edge.b];
          const avgDepth = (pa.depth + pbNode.depth) * 0.5;
          const edgeBucket = avgDepth > 0.25 ? 0 : avgDepth > -0.25 ? 1 : 2;
          if (edgeBucket !== bucket) continue;
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pbNode.sx, pbNode.sy);
        }
        ctx.stroke();
      }

      // 5. Depth-sort indices back-to-front and render particles
      sortedOrder.sort((a, b) => projected[b].depth - projected[a].depth);

      const blinkFreq =
        currentState === 'speaking'
          ? 15
          : currentState === 'listening'
            ? 8
            : currentState === 'thinking'
              ? 11
              : 2.2;

      // Soft outer glow pass (single batched fill)
      ctx.fillStyle = `rgba(${pr}, ${pg}, ${pb}, ${(0.18 * metrics.blinkFactor).toFixed(3)})`;
      ctx.beginPath();
      for (let i = 0; i < particleCount; i++) {
        const idx = sortedOrder[i];
        const p = BRAIN_GEOMETRY.particles[idx];
        if (p.layer !== 'cortex') continue;
        const item = projected[idx];
        if (item.depth > 0.35) continue;
        const r = Math.max(2.2, p.baseSize * item.scale * 2.3);
        ctx.moveTo(item.sx + r, item.sy);
        ctx.arc(item.sx, item.sy, r, 0, Math.PI * 2);
      }
      ctx.fill();

      // Core particle pass (3 luminosity buckets for sharp blinking)
      const coreStyles = [
        `rgba(${pr}, ${pg}, ${pb}, ${(0.38 * metrics.blinkFactor).toFixed(3)})`,
        `rgba(${pr}, ${pg}, ${pb}, ${Math.min(0.95, 0.78 * metrics.blinkFactor).toFixed(3)})`,
        `rgba(${sr}, ${sg}, ${sb}, ${Math.min(1, 0.96 * metrics.blinkFactor + 0.12).toFixed(3)})`,
      ];

      for (let tier = 0; tier < 3; tier++) {
        ctx.fillStyle = coreStyles[tier];
        ctx.beginPath();
        for (let i = 0; i < particleCount; i++) {
          const idx = sortedOrder[i];
          const p = BRAIN_GEOMETRY.particles[idx];
          const item = projected[idx];

          const nodeBlink = prefersReducedMotion
            ? 0.75
            : 0.5 + 0.5 * Math.sin(timeSec * blinkFreq + p.phase * 2.3);
          const depthScore = Math.max(0, Math.min(1, 0.75 - item.depth * 0.4));
          const energy = nodeBlink * 0.65 + depthScore * 0.35;

          const nodeTier = energy < 0.42 ? 0 : energy < 0.76 ? 1 : 2;
          if (nodeTier !== tier) continue;

          const radius =
            p.baseSize *
            item.scale *
            (1 +
              (currentState === 'speaking'
                ? nodeBlink * 0.45
                : currentState === 'listening'
                  ? nodeBlink * 0.25
                  : 0));
          const clampedR = Math.max(0.9, radius);
          ctx.moveTo(item.sx + clampedR, item.sy);
          ctx.arc(item.sx, item.sy, clampedR, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    };

    const renderFrame = (now: number) => {
      if (lastDrawTime === 0 || now - lastDrawTime >= minFrameMs) {
        const dt =
          lastDrawTime === 0
            ? 0.016
            : Math.min(0.06, (now - lastDrawTime) / 1000);
        lastDrawTime = now;
        drawScene(now, dt);
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="brain-canvas"
      data-brain-state={state}
      aria-label={`Visualização neural do JARVIS — estado ${state}`}
      className={`block h-full w-full ${className}`}
    />
  );
}
