"use client";

import { useEffect, useRef } from "react";

interface DataShard {
  angle: number;
  dist: number;
  speed: number;
  width: number;
  height: number;
  skew: number;
  rotation: number;
  filled: boolean;
  scanlines: boolean;
  alpha: number;
}

interface StarMote {
  angle: number;
  dist: number;
  speed: number;
  size: number;
  alpha: number;
}

interface GreatSageBackgroundProps {
  viewportOffset?: { x: number; y: number; zoom: number };
  isUnlockPulsing?: boolean;
  hasActiveSelection?: boolean;
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation: number,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    pts.push({ x, y });
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  return pts;
}

/**
 * Animated geometric mind-space background inspired by Great Sage (Tensura):
 * - Deep monochrome obsidian void with perspective radial rays
 * - Counter-rotating sacred polygon lattice with vertex nodes & inner micro-squares
 * - Sweeping scanline crescent ribbons orbiting the central focal lens
 * - Drifting 3D parallelogram data shards and star motes
 */
export function GreatSageBackground({
  viewportOffset = { x: 0, y: 0, zoom: 1 },
  isUnlockPulsing = false,
  hasActiveSelection = false,
}: GreatSageBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef(viewportOffset);
  const pulseIntensityRef = useRef(0);
  const selectionBoostRef = useRef(0);

  viewportRef.current = viewportOffset;

  useEffect(() => {
    if (isUnlockPulsing) {
      pulseIntensityRef.current = 1;
    }
  }, [isUnlockPulsing]);

  useEffect(() => {
    selectionBoostRef.current = hasActiveSelection ? 1 : 0;
  }, [hasActiveSelection]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Deterministic-feel procedural shards & motes
    const shards: DataShard[] = Array.from({ length: 44 }, (_, i) => ({
      angle: (i / 44) * Math.PI * 2 + ((i * 17) % 7) * 0.13,
      dist: 0.08 + ((i * 29) % 100) / 105,
      speed: 0.00055 + (i % 5) * 0.00022,
      width: 12 + (i % 4) * 7,
      height: 7 + (i % 3) * 4.5,
      skew: 4 + (i % 3) * 2.5,
      rotation: ((i % 7) - 3) * 0.08,
      filled: i % 3 !== 0,
      scanlines: i % 2 === 0,
      alpha: 0.14 + (i % 5) * 0.06,
    }));

    const motes: StarMote[] = Array.from({ length: 70 }, (_, i) => ({
      angle: (i / 70) * Math.PI * 2 + (i % 11) * 0.21,
      dist: 0.05 + ((i * 37) % 100) / 100,
      speed: 0.00035 + (i % 4) * 0.00018,
      size: 1 + (i % 3) * 0.75,
      alpha: 0.2 + (i % 5) * 0.11,
    }));

    const rayAngles = Array.from({ length: 32 }, (_, i) => {
      // Slightly clustered twin-ray pairs like Great Sage's perspective lattice
      const base = (i / 32) * Math.PI * 2;
      return i % 2 === 0 ? base : base - 0.045;
    });

    let rafId = 0;
    let time = 12;
    let smoothSelect = 0;

    const renderFrame = () => {
      time += prefersReducedMotion ? 0 : 0.016;
      pulseIntensityRef.current *= 0.94;
      smoothSelect += (selectionBoostRef.current - smoothSelect) * 0.08;

      const vp = viewportRef.current;
      // Subtle parallax tied to canvas pan so background stays centered yet feels spatial
      const parallaxX = Math.max(-42, Math.min(42, (vp.x % 600) * 0.035));
      const parallaxY = Math.max(-42, Math.min(42, (vp.y % 600) * 0.035));

      const cx = width * 0.5 + parallaxX * 0.35;
      const cy = height * 0.5 + parallaxY * 0.35;
      const maxRadius = Math.hypot(width, height) * 0.62;
      const minDim = Math.min(width, height);
      const pulse = pulseIntensityRef.current;

      // 1. Deep Void Vignette Fill
      const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxRadius);
      bgGrad.addColorStop(0, `rgba(22, 28, 38, ${0.95})`);
      bgGrad.addColorStop(0.28, "#090C12");
      bgGrad.addColorStop(0.75, "#05060A");
      bgGrad.addColorStop(1, "#020305");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Radiating Perspective Rays from Core
      ctx.save();
      for (let i = 0; i < rayAngles.length; i++) {
        const angle = rayAngles[i]! + time * 0.012;
        const shimmer = 0.55 + 0.45 * Math.sin(time * 1.3 + i * 0.9);
        const alpha = (0.045 + 0.065 * shimmer + pulse * 0.12) * (i % 3 === 0 ? 1.35 : 0.75);

        const innerR = minDim * 0.055;
        const x1 = cx + Math.cos(angle) * innerR;
        const y1 = cy + Math.sin(angle) * innerR;
        const x2 = cx + Math.cos(angle) * maxRadius;
        const y2 = cy + Math.sin(angle) * maxRadius;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(226, 238, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = i % 4 === 0 ? 1.25 : 0.7;
        ctx.stroke();
      }
      ctx.restore();

      // 3. Outer Sacred Heptagon & Cross-Chord Lattice
      const outerR = minDim * (0.43 + smoothSelect * 0.015);
      ctx.save();
      ctx.strokeStyle = `rgba(220, 234, 255, ${(0.16 + pulse * 0.18).toFixed(3)})`;
      ctx.lineWidth = 1.05;
      const outerVerts = drawPolygon(ctx, cx, cy, outerR, 7, time * 0.045);

      // Cross-chords skipping 1 vertex (star-polygon web seen in Tensura)
      ctx.strokeStyle = `rgba(210, 228, 255, ${(0.08 + pulse * 0.1).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let i = 0; i < outerVerts.length; i++) {
        const a = outerVerts[i]!;
        const b = outerVerts[(i + 2) % outerVerts.length]!;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Glowing vertex dots on outer polygon
      for (const v of outerVerts) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(240, 247, 255, 0.55)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(v.x, v.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(186, 218, 255, 0.12)";
        ctx.fill();
      }
      ctx.restore();

      // 4. Mid Counter-Rotating Polygon + Inner Micro-Square Ring
      const midR = minDim * 0.27;
      ctx.save();
      ctx.strokeStyle = `rgba(226, 238, 255, ${(0.13 + smoothSelect * 0.05).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      drawPolygon(ctx, cx, cy, midR, 9, -time * 0.065);

      const innerRingR = minDim * (0.145 + smoothSelect * 0.018);
      const innerVerts = drawPolygon(ctx, cx, cy, innerRingR, 12, time * 0.09);

      // Small luminous square glyph markers at inner dodecagon vertices
      ctx.fillStyle = `rgba(236, 245, 255, ${(0.34 + smoothSelect * 0.14).toFixed(3)})`;
      for (let i = 0; i < innerVerts.length; i++) {
        const pt = innerVerts[i]!;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(time * 0.09 + (i * Math.PI) / 6);
        ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
        ctx.restore();
      }
      ctx.restore();

      // 5. Signature Scanline Crescent Ribbons Orbiting the Core
      ctx.save();
      ctx.translate(cx, cy);
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        ctx.save();
        const baseRot = (rIdx === 0 ? 1 : -1) * time * 0.22 + rIdx * Math.PI * 0.85;
        ctx.rotate(baseRot);
        const arcR = minDim * (rIdx === 0 ? 0.185 : 0.125);
        const segments = 26;
        const arcSpan = Math.PI * (rIdx === 0 ? 0.72 : 0.58);

        for (let s = 0; s < segments; s++) {
          const t = s / segments;
          const taper = Math.sin(t * Math.PI); // Smooth crescent taper at both ends
          const thickness = (rIdx === 0 ? 13 : 9) * taper;
          const a0 = -arcSpan / 2 + t * arcSpan;
          const a1 = a0 + (arcSpan / segments) * 0.68; // Striped scanline gap!

          ctx.beginPath();
          ctx.arc(0, 0, arcR, a0, a1);
          ctx.strokeStyle = `rgba(235, 245, 255, ${(0.15 * taper + smoothSelect * 0.07 * taper).toFixed(3)})`;
          ctx.lineWidth = thickness;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      // 6. Drifting Parallelogram Data Shards & Starlight Motes
      ctx.save();
      for (const m of motes) {
        if (!prefersReducedMotion) {
          m.dist += m.speed;
          if (m.dist > 1) m.dist -= 0.95;
        }
        const r = m.dist * maxRadius;
        const x = cx + Math.cos(m.angle) * r;
        const y = cy + Math.sin(m.angle) * r;
        const edgeFade = Math.sin(Math.min(1, m.dist) * Math.PI);
        ctx.beginPath();
        ctx.arc(x, y, m.size * (0.6 + m.dist * 0.9), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235, 245, 255, ${(m.alpha * edgeFade).toFixed(3)})`;
        ctx.fill();
      }

      for (const sh of shards) {
        if (!prefersReducedMotion) {
          sh.dist += sh.speed * (0.55 + sh.dist * 1.15);
          if (sh.dist > 1) sh.dist = 0.07;
        }
        const r = sh.dist * maxRadius;
        const x = cx + Math.cos(sh.angle) * r;
        const y = cy + Math.sin(sh.angle) * r;
        const scale = 0.45 + sh.dist * 1.1;
        const fade = Math.sin(Math.min(1, (sh.dist - 0.05) / 0.95) * Math.PI);
        const alpha = Math.max(0, sh.alpha * fade);

        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(sh.rotation);
        ctx.scale(scale, scale);

        const w = sh.width;
        const h = sh.height;
        const sk = sh.skew;

        ctx.beginPath();
        ctx.moveTo(-w / 2 + sk, -h / 2);
        ctx.lineTo(w / 2 + sk, -h / 2);
        ctx.lineTo(w / 2 - sk, h / 2);
        ctx.lineTo(-w / 2 - sk, h / 2);
        ctx.closePath();

        if (sh.filled) {
          ctx.fillStyle = `rgba(226, 240, 255, ${(alpha * 0.55).toFixed(3)})`;
          ctx.fill();
          if (sh.scanlines) {
            ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        } else {
          ctx.strokeStyle = `rgba(226, 240, 255, ${(alpha * 0.9).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      // 7. Central Ethereal Great Sage Focal Lens (Tuned so centered node pops cleanly)
      const coreGlowR = minDim * (0.16 + smoothSelect * 0.04 + pulse * 0.08);
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreGlowR);
      coreGrad.addColorStop(
        0,
        `rgba(240, 248, 255, ${(0.22 + smoothSelect * 0.08 + pulse * 0.25).toFixed(3)})`,
      );
      coreGrad.addColorStop(
        0.32,
        `rgba(147, 197, 253, ${(0.09 + smoothSelect * 0.05 + pulse * 0.12).toFixed(3)})`,
      );
      coreGrad.addColorStop(1, "rgba(11, 13, 16, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreGlowR, 0, Math.PI * 2);
      ctx.fill();

      // Unlock Shockwave Ring when user completes a milestone
      if (pulse > 0.03) {
        const waveR = minDim * (0.08 + (1 - pulse) * 0.42);
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(167, 243, 208, ${(pulse * 0.55).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
    />
  );
}
