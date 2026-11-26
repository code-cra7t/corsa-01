"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  AERO_MODES,
  PAINT_FINISHES,
  STUDIO_IMAGE_HEIGHT,
  STUDIO_IMAGE_WIDTH,
  computeAeroTelemetry,
  getAeroMode,
} from "@/lib/corsa-data";
import { useCorsa } from "./CorsaProvider";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface ControlPoint {
  x: number;
  y: number;
}

// Traced directly from the 1376x568 CORSA 01 studio coupe profile (facing left)
const UPPER_PROFILE_POINTS: readonly ControlPoint[] = [
  { x: -0.05, y: 0.662 },
  { x: 0.12, y: 0.65 },
  { x: 0.215, y: 0.618 }, // nose tip
  { x: 0.275, y: 0.556 }, // hood rise
  { x: 0.34, y: 0.514 }, // fender crest
  { x: 0.395, y: 0.494 }, // windshield base
  { x: 0.47, y: 0.402 }, // windshield slope
  { x: 0.552, y: 0.354 }, // roof apex
  { x: 0.635, y: 0.386 }, // fastback upper curve
  { x: 0.708, y: 0.452 }, // rear glass taper
  { x: 0.768, y: 0.504 }, // rear aero deck / active flap
  { x: 0.855, y: 0.526 }, // wake stabilization
  { x: 1.06, y: 0.538 },
];

const UNDERBODY_PROFILE_POINTS: readonly ControlPoint[] = [
  { x: -0.05, y: 0.775 },
  { x: 0.16, y: 0.785 },
  { x: 0.23, y: 0.808 }, // front chin splitter compression
  { x: 0.48, y: 0.822 }, // flat Venturi floor
  { x: 0.73, y: 0.808 }, // diffuser throat
  { x: 0.82, y: 0.742 }, // diffuser expansion
  { x: 0.94, y: 0.695 }, // rear wake upwash
  { x: 1.06, y: 0.672 },
];

function samplePiecewiseSmooth(
  points: readonly ControlPoint[],
  nx: number
): number {
  if (nx <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (nx >= last.x) return last.y;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (nx >= p0.x && nx <= p1.x) {
      const t = (nx - p0.x) / Math.max(0.0001, p1.x - p0.x);
      const smooth = (1 - Math.cos(t * Math.PI)) * 0.5;
      return p0.y + (p1.y - p0.y) * smooth;
    }
  }
  return last.y;
}

interface StreamParticle {
  nx: number;
  layer: number;
  isUnderbody: boolean;
  speedMul: number;
  length: number;
  alpha: number;
  phase: number;
  width: number;
}

interface SmokeRibbon {
  headNx: number;
  originNx: number;
  layer: number;
  isUnderbody: boolean;
  verticalOffset: number;
  ribbonLength: number;
  speedMul: number;
  phase: number;
  intensity: number;
  thickness: number;
  age: number;
  maxAge: number;
}

function createInitialParticles(count: number): StreamParticle[] {
  const particles: StreamParticle[] = [];
  for (let i = 0; i < count; i++) {
    const isUnderbody = i >= count - 40;
    const layer = isUnderbody
      ? ((i - (count - 40)) / 40) * 0.9
      : Math.pow((i % 19) / 18, 1.25);

    particles.push({
      nx: Math.random() * 1.15 - 0.08,
      layer,
      isUnderbody,
      speedMul: 0.78 + Math.random() * 0.46,
      length: isUnderbody
        ? 0.045 + Math.random() * 0.05
        : 0.055 + Math.random() * 0.085,
      alpha: isUnderbody
        ? 0.28 + Math.random() * 0.36
        : (1 - layer * 0.58) * (0.38 + Math.random() * 0.46),
      phase: Math.random() * Math.PI * 2,
      width: isUnderbody
        ? 0.95 + Math.random() * 0.85
        : layer < 0.14
          ? 1.45 + Math.random() * 1.1
          : 0.75 + Math.random() * 1.0,
    });
  }
  return particles;
}

export function WindTunnelAero() {
  const {
    paintId,
    aeroMode,
    setAeroMode,
    windSpeed,
    setWindSpeed,
    prefersReducedMotion,
    scrollTelemetryRef,
  } = useCorsa();

  const activeAero = getAeroMode(aeroMode);
  const telemetry = useMemo(
    () => computeAeroTelemetry(activeAero, windSpeed),
    [activeAero, windSpeed]
  );

  const [isInjectingUi, setIsInjectingUi] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const simTargetRef = useRef({
    aero: activeAero,
    windSpeed,
    downforceKg: telemetry.downforceKg,
    frontDownforceKg: telemetry.frontDownforceKg,
    rearDownforceKg: telemetry.rearDownforceKg,
  });

  useEffect(() => {
    simTargetRef.current = {
      aero: activeAero,
      windSpeed,
      downforceKg: telemetry.downforceKg,
      frontDownforceKg: telemetry.frontDownforceKg,
      rearDownforceKg: telemetry.rearDownforceKg,
    };
  }, [activeAero, windSpeed, telemetry]);

  const pinProgressRef = useRef<number>(0.35);
  const drawOnceRef = useRef<(() => void) | null>(null);

  // Interactive Smoke Wand & Pitot Probe state (kept in ref for 60fps zero-rerender performance)
  const wandRef = useRef({
    active: false,
    injecting: false,
    x: 0.25,
    y: 0.56,
    lastSpawnAt: 0,
    lastHoverSpawnAt: 0,
    pendingBurst: 0,
  });

  // Pinned ScrollTrigger on desktop with gsap.matchMedia()
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || prefersReducedMotion) return;

    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      const trigger = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "+=70%",
        pin: true,
        pinSpacing: true,
        anticipatePin: 1,
        scrub: true,
        onUpdate: (self) => {
          pinProgressRef.current = self.progress;
        },
      });
      return () => {
        trigger.kill();
      };
    });

    return () => mm.revert();
  }, [prefersReducedMotion]);

  // 60fps Edge-to-Edge CFD Streamline + Interactive Smoke Ribbon Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let lastTime = performance.now();

    const particles = createInitialParticles(240);
    const smokeRibbons: SmokeRibbon[] = [];
    const MAX_SMOKE_RIBBONS = 96;

    const smooth = {
      r1: simTargetRef.current.aero.streamPrimaryRgb[0],
      g1: simTargetRef.current.aero.streamPrimaryRgb[1],
      b1: simTargetRef.current.aero.streamPrimaryRgb[2],
      r2: simTargetRef.current.aero.streamSecondaryRgb[0],
      g2: simTargetRef.current.aero.streamSecondaryRgb[1],
      b2: simTargetRef.current.aero.streamSecondaryRgb[2],
      speed: simTargetRef.current.windSpeed,
      turbulence: simTargetRef.current.aero.turbulence,
      wingAngle: simTargetRef.current.aero.wingAngleDeg,
      downforce: simTargetRef.current.downforceKg,
    };

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    const evaluateStreamY = (
      nx: number,
      layer: number,
      isUnderbody: boolean,
      timeSec: number,
      phase: number,
      wingDeg: number,
      turbulence: number,
      probeNx: number,
      probeNy: number,
      probeActive: boolean
    ): number => {
      let ny: number;

      if (isUnderbody) {
        const base = samplePiecewiseSmooth(UNDERBODY_PROFILE_POINTS, nx);
        const venturiOffset = layer * 0.055;
        const wakeMask = Math.max(0, Math.min(1, (nx - 0.72) / 0.22));
        const swirl =
          wakeMask *
          Math.sin(nx * 26 - timeSec * 12 + phase) *
          (0.014 + turbulence * 0.055);
        const upwash = wakeMask * (wingDeg > 5 ? -0.046 : -0.016);
        ny = base + venturiOffset + swirl + upwash;
      } else {
        const bodyY = samplePiecewiseSmooth(UPPER_PROFILE_POINTS, nx);
        const freestreamY = 0.655 - layer * 0.46;
        const influence = Math.exp(-Math.max(0, layer) * 2.35);
        const displacedY = bodyY - layer * 0.165;
        ny = freestreamY * (1 - influence) + displacedY * influence;

        // Active rear aero flap deflection around nx=0.68..0.98
        if (nx > 0.68) {
          const rearBell = Math.exp(-Math.pow((nx - 0.78) / 0.12, 2));
          const wingShift = -(wingDeg / 14.5) * 0.036 * influence * rearBell;
          ny += wingShift;
        }

        // Trailing rear-wing Karman vortex shedding past rear deck
        if (nx > 0.74) {
          const wakeFactor = Math.min(1, (nx - 0.74) / 0.2);
          const vortex =
            Math.sin(nx * 23 - timeSec * 11.5 + phase + layer * 4.2) *
            (0.012 + turbulence * 0.04) *
            wakeFactor *
            (0.45 + 0.55 * influence);
          ny += vortex;
        }
      }

      // Gentle local Pitot probe streamline deflection when hovering (not injecting)
      if (probeActive && !wandRef.current.injecting) {
        const dx = nx - probeNx;
        const dy = ny - probeNy;
        const distSq = dx * dx + dy * dy * 2.4;
        if (distSq < 0.015) {
          const force = Math.exp(-distSq * 195) * 0.036;
          ny += dy >= 0 ? force : -force;
        }
      }

      return ny;
    };

    // Solve streamline layer matching an arbitrary cursor injection point (nx, ny)
    const spawnSmokeRibbon = (
      nx: number,
      ny: number,
      timeSec: number,
      dense: boolean
    ) => {
      const clampedNx = Math.min(0.95, Math.max(-0.04, nx));
      const upperBodyAtX = samplePiecewiseSmooth(UPPER_PROFILE_POINTS, clampedNx);
      const isUnderbody = ny > Math.max(upperBodyAtX + 0.12, 0.72);

      let solvedLayer = 0;
      let residualOffset = 0;

      if (isUnderbody) {
        const baseUnder = samplePiecewiseSmooth(
          UNDERBODY_PROFILE_POINTS,
          clampedNx
        );
        solvedLayer = Math.min(
          1.1,
          Math.max(-0.15, (ny - baseUnder) / 0.055)
        );
        residualOffset = ny - (baseUnder + solvedLayer * 0.055);
      } else {
        // Binary search layer in [0..1.35] so streamline starts at exact pointer height
        let lo = 0;
        let hi = 1.35;
        for (let iter = 0; iter < 7; iter++) {
          const mid = (lo + hi) * 0.5;
          const midY = evaluateStreamY(
            clampedNx,
            mid,
            false,
            timeSec,
            0,
            smooth.wingAngle,
            smooth.turbulence,
            clampedNx,
            ny,
            false
          );
          if (midY > ny) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        solvedLayer = (lo + hi) * 0.5;
        const solvedY = evaluateStreamY(
          clampedNx,
          solvedLayer,
          false,
          timeSec,
          0,
          smooth.wingAngle,
          smooth.turbulence,
          clampedNx,
          ny,
          false
        );
        // Clamp initial residual so smoke hugging the nose sweeps cleanly over the bodywork
        residualOffset = Math.max(-0.045, Math.min(0.035, ny - solvedY));
      }

      const ribbon: SmokeRibbon = {
        headNx: clampedNx,
        originNx: clampedNx,
        layer: solvedLayer,
        isUnderbody,
        verticalOffset: residualOffset,
        ribbonLength: dense
          ? 0.22 + Math.random() * 0.16
          : 0.15 + Math.random() * 0.1,
        speedMul: dense
          ? 0.94 + Math.random() * 0.28
          : 0.9 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        intensity: dense ? 0.95 + Math.random() * 0.2 : 0.58 + Math.random() * 0.22,
        thickness: dense ? 2.1 + Math.random() * 1.4 : 1.3 + Math.random() * 0.8,
        age: 0,
        maxAge: dense ? 2.6 + Math.random() * 0.8 : 1.9 + Math.random() * 0.5,
      };

      if (smokeRibbons.length >= MAX_SMOKE_RIBBONS) {
        smokeRibbons.shift();
      }
      smokeRibbons.push(ribbon);
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;
      const timeSec = now * 0.001;

      const target = simTargetRef.current;
      const lerpFactor = prefersReducedMotion ? 1 : Math.min(1, dt * 6.5);

      smooth.r1 += (target.aero.streamPrimaryRgb[0] - smooth.r1) * lerpFactor;
      smooth.g1 += (target.aero.streamPrimaryRgb[1] - smooth.g1) * lerpFactor;
      smooth.b1 += (target.aero.streamPrimaryRgb[2] - smooth.b1) * lerpFactor;
      smooth.r2 += (target.aero.streamSecondaryRgb[0] - smooth.r2) * lerpFactor;
      smooth.g2 += (target.aero.streamSecondaryRgb[1] - smooth.g2) * lerpFactor;
      smooth.b2 += (target.aero.streamSecondaryRgb[2] - smooth.b2) * lerpFactor;
      smooth.speed += (target.windSpeed - smooth.speed) * lerpFactor;
      smooth.turbulence +=
        (target.aero.turbulence - smooth.turbulence) * lerpFactor;
      smooth.wingAngle +=
        (target.aero.wingAngleDeg - smooth.wingAngle) * lerpFactor;
      smooth.downforce += (target.downforceKg - smooth.downforce) * lerpFactor;

      // Exact CSS `object-cover object-center` projection for 1376x568 coupe photo
      const scale = Math.max(
        width / STUDIO_IMAGE_WIDTH,
        height / STUDIO_IMAGE_HEIGHT
      );
      const drawW = STUDIO_IMAGE_WIDTH * scale;
      const drawH = STUDIO_IMAGE_HEIGHT * scale;
      const offsetX = (width - drawW) * 0.5;
      const offsetY = (height - drawH) * 0.5;

      const toCanvasX = (nx: number) => offsetX + nx * drawW;
      const toCanvasY = (ny: number) => offsetY + ny * drawH;

      const wand = wandRef.current;
      const probeNx = (wand.x * width - offsetX) / drawW;
      const probeNy = (wand.y * height - offsetY) / drawH;

      // Emit interactive smoke ribbons from the Smoke Wand
      if (!prefersReducedMotion) {
        if (wand.pendingBurst > 0) {
          for (let b = 0; b < wand.pendingBurst; b++) {
            const spreadY = (b - (wand.pendingBurst - 1) * 0.5) * 0.016;
            const spreadX = (Math.random() - 0.5) * 0.015;
            spawnSmokeRibbon(probeNx + spreadX, probeNy + spreadY, timeSec, true);
          }
          wand.pendingBurst = 0;
        }

        if (wand.injecting && now - wand.lastSpawnAt > 26) {
          // Multi-strand high-density plume while dragging
          for (let s = 0; s < 3; s++) {
            const spreadY = (s - 1) * 0.014 + (Math.random() - 0.5) * 0.008;
            spawnSmokeRibbon(probeNx, probeNy + spreadY, timeSec, true);
          }
          wand.lastSpawnAt = now;
        } else if (wand.active && now - wand.lastHoverSpawnAt > 110) {
          // Subtle continuous tracer wisp when gliding the cursor across the tunnel
          spawnSmokeRibbon(
            probeNx,
            probeNy + (Math.random() - 0.5) * 0.01,
            timeSec,
            false
          );
          wand.lastHoverSpawnAt = now;
        }
      }

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural concrete wind-tunnel calibration grid
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.032)";
      ctx.lineWidth = 1;
      const gridStepX = Math.max(80, width / 12);
      for (let gx = gridStepX; gx < width; gx += gridStepX) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      const gridStepY = Math.max(68, height / 7);
      for (let gy = gridStepY; gy < height; gy += gridStepY) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
      ctx.restore();

      const c1 = `${Math.round(smooth.r1)}, ${Math.round(smooth.g1)}, ${Math.round(smooth.b1)}`;
      const c2 = `${Math.round(smooth.r2)}, ${Math.round(smooth.g2)}, ${Math.round(smooth.b2)}`;

      // Scroll-driven vertical laser CFD scan plane
      const scanNx = 0.16 + pinProgressRef.current * 0.68;
      const scanX = toCanvasX(scanNx);
      const scanGrad = ctx.createLinearGradient(scanX - 38, 0, scanX + 38, 0);
      scanGrad.addColorStop(0, `rgba(${c1}, 0)`);
      scanGrad.addColorStop(0.5, `rgba(${c1}, 0.09)`);
      scanGrad.addColorStop(1, `rgba(${c1}, 0)`);
      ctx.fillStyle = scanGrad;
      ctx.fillRect(scanX - 38, 0, 76, height);

      ctx.strokeStyle = `rgba(${c1}, 0.22)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.moveTo(scanX, height * 0.14);
      ctx.lineTo(scanX, height * 0.85);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // 1. Continuous subtle laminar reference ribbons
      const ribbonCount = 11;
      for (let r = 0; r < ribbonCount; r++) {
        const layer = Math.pow(r / (ribbonCount - 1), 1.35);
        const isBoundary = r === 0;
        const opacity = isBoundary ? 0.36 : (1 - layer * 0.72) * 0.14;

        ctx.beginPath();
        const steps = 42;
        for (let s = 0; s <= steps; s++) {
          const nx = -0.02 + (s / steps) * 1.06;
          const ny = evaluateStreamY(
            nx,
            layer,
            false,
            timeSec,
            r * 0.7,
            smooth.wingAngle,
            smooth.turbulence,
            probeNx,
            probeNy,
            wand.active
          );
          const px = toCanvasX(nx);
          const py = toCanvasY(ny);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }

        const ribbonGrad = ctx.createLinearGradient(
          toCanvasX(0.05),
          0,
          toCanvasX(0.96),
          0
        );
        ribbonGrad.addColorStop(0, `rgba(${c2}, 0)`);
        ribbonGrad.addColorStop(0.22, `rgba(${c2}, ${opacity * 0.75})`);
        ribbonGrad.addColorStop(0.55, `rgba(${c1}, ${opacity * 1.2})`);
        ribbonGrad.addColorStop(0.84, `rgba(${c2}, ${opacity * 0.8})`);
        ribbonGrad.addColorStop(1, `rgba(${c2}, 0)`);

        ctx.strokeStyle = ribbonGrad;
        ctx.lineWidth = isBoundary ? 2.0 : 1.0;
        ctx.stroke();
      }

      // 2. Flowing ambient CFD streamline tracer particles
      const scrollVelocityBoost = Math.min(
        0.45,
        Math.abs(scrollTelemetryRef.current?.velocity ?? 0) * 0.008
      );
      const baseFlowRate =
        (0.15 + ((smooth.speed - 80) / 260) * 0.56 + scrollVelocityBoost) *
        (prefersReducedMotion ? 0 : 1);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        const apexAccel =
          !p.isUnderbody && p.nx > 0.36 && p.nx < 0.72
            ? 1.28 - p.layer * 0.22
            : p.isUnderbody && p.nx > 0.24 && p.nx < 0.74
              ? 1.35
              : 1.0;

        p.nx += baseFlowRate * p.speedMul * apexAccel * dt;
        if (p.nx > 1.08) {
          p.nx = -0.06 - Math.random() * 0.08;
        }

        const tailSpan =
          p.length * (0.75 + ((smooth.speed - 80) / 260) * 1.05);
        const segs = 6;
        const headNx = p.nx;
        const tailNx = p.nx - tailSpan;

        const headNy = evaluateStreamY(
          headNx,
          p.layer,
          p.isUnderbody,
          timeSec,
          p.phase,
          smooth.wingAngle,
          smooth.turbulence,
          probeNx,
          probeNy,
          wand.active
        );
        const tailNy = evaluateStreamY(
          tailNx,
          p.layer,
          p.isUnderbody,
          timeSec,
          p.phase,
          smooth.wingAngle,
          smooth.turbulence,
          probeNx,
          probeNy,
          wand.active
        );

        const hx = toCanvasX(headNx);
        const hy = toCanvasY(headNy);
        const tx = toCanvasX(tailNx);
        const ty = toCanvasY(tailNy);

        if (hx < -60 || tx > width + 60) continue;

        const edgeFade =
          Math.min(1, Math.max(0, (headNx + 0.02) / 0.14)) *
          Math.min(1, Math.max(0, (1.04 - headNx) / 0.16));
        const finalAlpha = p.alpha * edgeFade;
        if (finalAlpha <= 0.01) continue;

        ctx.beginPath();
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const sx = tailNx + (headNx - tailNx) * frac;
          const sy = evaluateStreamY(
            sx,
            p.layer,
            p.isUnderbody,
            timeSec,
            p.phase,
            smooth.wingAngle,
            smooth.turbulence,
            probeNx,
            probeNy,
            wand.active
          );
          const cx = toCanvasX(sx);
          const cy = toCanvasY(sy);
          if (s === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }

        const pGrad = ctx.createLinearGradient(tx, ty, hx, hy);
        pGrad.addColorStop(0, `rgba(${c2}, 0)`);
        pGrad.addColorStop(0.65, `rgba(${c2}, ${finalAlpha * 0.55})`);
        pGrad.addColorStop(1, `rgba(${c1}, ${finalAlpha})`);

        ctx.strokeStyle = pGrad;
        ctx.lineWidth = p.width;
        ctx.lineCap = "round";
        ctx.stroke();

        if (!p.isUnderbody && p.layer < 0.2) {
          ctx.fillStyle = `rgba(255, 255, 255, ${finalAlpha * 0.65})`;
          ctx.beginPath();
          ctx.arc(hx, hy, p.width * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. User-Injected Luminous Aerodynamic Smoke Ribbons (Click & Drag Smoke Wand)
      for (let i = smokeRibbons.length - 1; i >= 0; i--) {
        const sr = smokeRibbons[i];
        sr.age += dt;

        const apexAccel =
          !sr.isUnderbody && sr.headNx > 0.36 && sr.headNx < 0.72
            ? 1.32
            : sr.isUnderbody && sr.headNx > 0.24 && sr.headNx < 0.74
              ? 1.38
              : 1.04;

        sr.headNx += Math.max(0.18, baseFlowRate) * sr.speedMul * apexAccel * dt;

        const lifeFrac = sr.age / sr.maxAge;
        const tailNx = Math.max(sr.originNx, sr.headNx - sr.ribbonLength);

        if (lifeFrac >= 1 || tailNx > 1.12) {
          smokeRibbons.splice(i, 1);
          continue;
        }

        const fadeIn = Math.min(1, sr.age * 7);
        const fadeOut = Math.pow(1 - lifeFrac, 1.35);
        const exitFade = Math.min(1, Math.max(0, (1.14 - sr.headNx) / 0.22));
        const alpha = sr.intensity * fadeIn * fadeOut * exitFade;

        if (alpha <= 0.015 || sr.headNx - tailNx < 0.004) continue;

        const sampleSmokePoint = (nx: number): [number, number] => {
          const distFromOrigin = Math.max(0, nx - sr.originNx);
          // Smoothly decay initial vertical offset as smoke conforms to car body
          const offsetDecay = Math.exp(-distFromOrigin * 6.5);
          let ny =
            evaluateStreamY(
              nx,
              sr.layer,
              sr.isUnderbody,
              timeSec,
              sr.phase,
              smooth.wingAngle,
              smooth.turbulence,
              probeNx,
              probeNy,
              false
            ) +
            sr.verticalOffset * offsetDecay;

          // Ensure injected upper smoke hugs cleanly above bodywork without clipping inside
          if (!sr.isUnderbody && nx > 0.2 && nx < 0.8) {
            const bodySurface = samplePiecewiseSmooth(UPPER_PROFILE_POINTS, nx);
            if (ny > bodySurface - 0.005) {
              ny = bodySurface - 0.005;
            }
          }

          // Extra curling trailing wing-tip vortex behind rear spoiler
          if (nx > 0.76) {
            const wake = Math.min(1, (nx - 0.76) / 0.18);
            ny +=
              Math.sin(nx * 28 - timeSec * 14 + sr.phase) *
              wake *
              (0.016 + smooth.turbulence * 0.042);
          }

          return [toCanvasX(nx), toCanvasY(ny)];
        };

        const segs = 16;
        const [startX, startY] = sampleSmokePoint(tailNx);
        const [endX, endY] = sampleSmokePoint(sr.headNx);

        const traceSmokePath = () => {
          ctx.beginPath();
          for (let s = 0; s <= segs; s++) {
            const f = s / segs;
            const nx = tailNx + (sr.headNx - tailNx) * f;
            const [px, py] = sampleSmokePoint(nx);
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        };

        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Pass A: Soft volumetric smoke plume bloom
        const plumeGrad = ctx.createLinearGradient(startX, startY, endX, endY);
        plumeGrad.addColorStop(0, `rgba(${c2}, 0)`);
        plumeGrad.addColorStop(0.35, `rgba(${c1}, ${alpha * 0.28})`);
        plumeGrad.addColorStop(0.8, `rgba(255, 255, 255, ${alpha * 0.34})`);
        plumeGrad.addColorStop(1, `rgba(${c1}, 0)`);

        traceSmokePath();
        ctx.strokeStyle = plumeGrad;
        ctx.lineWidth = sr.thickness * (4.4 + lifeFrac * 2.8);
        ctx.stroke();

        // Pass B: Razor-crisp silk laminar core filament
        const coreGrad = ctx.createLinearGradient(startX, startY, endX, endY);
        coreGrad.addColorStop(0, `rgba(${c2}, 0)`);
        coreGrad.addColorStop(0.28, `rgba(${c1}, ${alpha * 0.65})`);
        coreGrad.addColorStop(0.72, `rgba(255, 255, 255, ${Math.min(1, alpha * 0.96)})`);
        coreGrad.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.3})`);

        traceSmokePath();
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = sr.thickness;
        ctx.stroke();
      }

      // 4. Holographic downforce pressure vectors (Front Axle + Rear Active Wing)
      const drawDownforceVector = (
        nx: number,
        nyTop: number,
        kg: number,
        label: string
      ) => {
        const vx = toCanvasX(nx);
        const vy = toCanvasY(nyTop);
        if (vx < 44 || vx > width - 44) return;

        const arrowLen = Math.min(72, Math.max(22, 18 + (kg / 400) * 58));

        const vGrad = ctx.createLinearGradient(vx, vy - arrowLen, vx, vy);
        vGrad.addColorStop(0, `rgba(${c1}, 0.06)`);
        vGrad.addColorStop(1, `rgba(${c1}, 0.86)`);

        ctx.strokeStyle = vGrad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(vx, vy - arrowLen);
        ctx.lineTo(vx, vy);
        ctx.stroke();

        ctx.fillStyle = `rgba(${c1}, 0.9)`;
        ctx.beginPath();
        ctx.moveTo(vx, vy + 4);
        ctx.lineTo(vx - 4, vy - 4);
        ctx.lineTo(vx + 4, vy - 4);
        ctx.closePath();
        ctx.fill();

        const halo = ctx.createRadialGradient(vx, vy + 6, 1, vx, vy + 6, 20);
        halo.addColorStop(0, `rgba(${c1}, 0.38)`);
        halo.addColorStop(1, `rgba(${c1}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(vx, vy + 6, 20, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillStyle = "rgba(237, 232, 223, 0.85)";
        ctx.textAlign = "center";
        ctx.fillText(label, vx, vy - arrowLen - 8);
      };

      drawDownforceVector(
        0.315,
        0.485,
        target.frontDownforceKg,
        `F-AXLE · ${target.frontDownforceKg} KG`
      );
      drawDownforceVector(
        0.758,
        0.465 - (smooth.wingAngle / 14.5) * 0.02,
        target.rearDownforceKg,
        `R-WING ${target.aero.wingAngleLabel.split(" ")[0]} · ${target.rearDownforceKg} KG`
      );

      // 5. Interactive Smoke Wand & Pitot Reticle
      if (wand.active) {
        const px = wand.x * width;
        const py = wand.y * height;
        const localMs =
          (smooth.speed / 3.6) * (1.04 + (0.5 - wand.y) * 0.12);
        const dynPressureKpa = (0.5 * 1.225 * localMs * localMs) / 1000;
        const ringR = wand.injecting ? 18 : 13;

        if (wand.injecting) {
          const nozzleGlow = ctx.createRadialGradient(px, py, 2, px, py, 34);
          nozzleGlow.addColorStop(0, "rgba(255, 255, 255, 0.55)");
          nozzleGlow.addColorStop(0.4, `rgba(${c1}, 0.28)`);
          nozzleGlow.addColorStop(1, `rgba(${c1}, 0)`);
          ctx.fillStyle = nozzleGlow;
          ctx.beginPath();
          ctx.arc(px, py, 34, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = wand.injecting
          ? "rgba(255, 255, 255, 0.85)"
          : `rgba(${c1}, 0.55)`;
        ctx.lineWidth = wand.injecting ? 1.4 : 1;
        ctx.beginPath();
        ctx.arc(px, py, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(px - ringR - 6, py);
        ctx.lineTo(px - ringR + 4, py);
        ctx.moveTo(px + ringR - 4, py);
        ctx.lineTo(px + ringR + 6, py);
        ctx.moveTo(px, py - ringR - 6);
        ctx.lineTo(px, py - ringR + 4);
        ctx.moveTo(px, py + ringR - 4);
        ctx.lineTo(px, py + ringR + 6);
        ctx.stroke();

        ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillStyle = wand.injecting
          ? "rgba(255, 255, 255, 0.96)"
          : `rgba(${c1}, 0.9)`;
        ctx.textAlign = px > width - 190 ? "right" : "left";
        const labelX = px > width - 190 ? px - ringR - 12 : px + ringR + 12;
        ctx.fillText(
          wand.injecting
            ? `SMOKE WAND · ${localMs.toFixed(1)} M/S`
            : `PITOT ${localMs.toFixed(1)} M/S · ${dynPressureKpa.toFixed(2)} KPA`,
          labelX,
          py + 3
        );
      }

      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawOnceRef.current = () => drawFrame(performance.now());
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      drawOnceRef.current = null;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [prefersReducedMotion, scrollTelemetryRef]);

  useEffect(() => {
    if (prefersReducedMotion && drawOnceRef.current) {
      drawOnceRef.current();
    }
  }, [prefersReducedMotion, aeroMode, windSpeed]);

  const updateWandCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    wandRef.current.x = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))
    );
    wandRef.current.y = Math.min(
      1,
      Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))
    );
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only engage drag-injection on primary mouse button or touch tap
    if (e.pointerType === "mouse" && e.button !== 0) return;
    updateWandCoords(e);
    wandRef.current.active = true;
    wandRef.current.injecting = true;
    wandRef.current.pendingBurst = 7;
    wandRef.current.lastSpawnAt = performance.now();
    setIsInjectingUi(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updateWandCoords(e);
    wandRef.current.active = true;
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    wandRef.current.injecting = false;
    setIsInjectingUi(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const handleStagePointerLeave = () => {
    if (!wandRef.current.injecting) {
      wandRef.current.active = false;
    }
  };

  return (
    <section
      id="aero"
      ref={sectionRef}
      className="relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden border-t border-white/[0.08] bg-[#090A0D] lg:h-[100svh] lg:min-h-[660px]"
    >
      {/* Full-bleed dark concrete wind-tunnel chamber spanning edge-to-edge */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={handleStagePointerLeave}
        className="absolute inset-0 cursor-crosshair touch-pan-y select-none"
      >
        {/* Crossfading studio coupe tinted for crisp CFD streamline legibility */}
        <div className="pointer-events-none absolute inset-0">
          {PAINT_FINISHES.map((paint) => {
            const isActive = paint.id === paintId;
            return (
              <div
                key={paint.id}
                aria-hidden={!isActive}
                className="absolute inset-0 transition-opacity duration-700 ease-out"
                style={{ opacity: isActive ? 0.84 : 0 }}
              >
                <Image
                  src={paint.image}
                  alt={`CORSA 01 aerodynamic wind-tunnel chamber in ${paint.name}`}
                  fill
                  sizes="100vw"
                  quality={90}
                  className="object-cover object-center brightness-[0.78] contrast-[1.1]"
                />
              </div>
            );
          })}

          {/* Deep darkroom concrete tunnel framing vignettes */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#090A0D] via-[#090A0D]/12 via-25% to-[#090A0D]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#090A0D]/72 via-transparent to-[#090A0D]/72"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090A0D] via-[#090A0D]/68 to-transparent"
          />
        </div>

        {/* 60fps HTML5 Canvas CFD Streamline & Interactive Smoke Wand Engine */}
        <canvas
          ref={canvasRef}
          aria-label="Live interactive computational fluid dynamics wind-tunnel airflow over CORSA 01"
          className="relative z-10 h-full w-full"
        />
      </div>

      {/* Top Architectural Hairline HUD */}
      <div className="pointer-events-none relative z-20 mx-auto w-full max-w-[1440px] px-5 pt-20 sm:px-8 sm:pt-22">
        <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] tracking-[0.26em] text-[#A8ADB8] uppercase">
              <span style={{ color: activeAero.accentHex }}>
                ACT II · WIND TUNNEL
              </span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span className="text-[#EDE8DF]/90">
                CFD {activeAero.code} · RIDE {activeAero.rideHeightMm} MM
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-light tracking-[0.14em] text-[#EDE8DF] uppercase sm:text-3xl lg:text-[2.35rem]">
              ACTIVE AERODYNAMIC SCULPTURE
            </h2>
          </div>

          <div className="flex flex-col items-start gap-1.5 lg:items-end">
            <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] uppercase">
              <span
                className="h-1.5 w-1.5 rounded-full transition-all duration-300"
                style={{
                  backgroundColor: isInjectingUi
                    ? "#FFFFFF"
                    : activeAero.accentHex,
                  boxShadow: isInjectingUi
                    ? "0 0 12px #FFFFFF"
                    : `0 0 10px ${activeAero.accentHex}`,
                }}
              />
              <span
                className={
                  isInjectingUi ? "text-[#FFFFFF]" : "text-[#EDE8DF]/85"
                }
              >
                {isInjectingUi
                  ? "SMOKE WAND INJECTING · STREAMLINES LOCKED"
                  : "CLICK & DRAG ANYWHERE · INJECT SMOKE RIBBONS"}
              </span>
            </div>
            <p className="max-w-md font-sans text-xs leading-relaxed text-[#A8ADB8]/85 lg:text-right">
              {activeAero.summary}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Razor-Sleek Floating Frosted Glass Aero Dock (Unified Single Bar) */}
      <div className="pointer-events-none relative z-20 mx-auto w-full max-w-[1440px] px-4 pb-6 sm:px-8 sm:pb-8">
        <div className="pointer-events-auto relative mx-auto flex flex-col gap-4 rounded-2xl border border-white/12 bg-[#0B0D12]/76 px-4 py-3.5 shadow-[0_24px_65px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:rounded-full lg:px-6 lg:py-3">
          {/* Specular top hairline glint */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/28 to-transparent"
          />

          {/* Left: 3 Active Aero Mode Hairline Segments */}
          <div
            role="radiogroup"
            aria-label="Active Aero Mode"
            className="flex flex-wrap items-center gap-1 sm:flex-nowrap"
          >
            {AERO_MODES.map((mode) => {
              const selected = mode.id === aeroMode;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAeroMode(mode.id)}
                  className={[
                    "relative flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 font-mono text-[10px] tracking-[0.18em] uppercase transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF] sm:text-[11px]",
                    selected
                      ? "bg-white/[0.1] text-[#EDE8DF] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                      : "text-[#A8ADB8] hover:bg-white/[0.04] hover:text-[#EDE8DF]",
                  ].join(" ")}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full transition-all"
                    style={{
                      backgroundColor: mode.accentHex,
                      opacity: selected ? 1 : 0.3,
                      boxShadow: selected
                        ? `0 0 10px ${mode.accentHex}`
                        : "none",
                    }}
                  />
                  <span>{mode.name}</span>
                </button>
              );
            })}
          </div>

          <span
            aria-hidden="true"
            className="hidden h-7 w-px shrink-0 bg-white/10 lg:block"
          />

          {/* Center: Razor-Thin 80-340 km/h Airspeed Slider */}
          <div className="flex flex-1 flex-col gap-1.5 lg:max-w-xs">
            <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.2em] uppercase">
              <label htmlFor="wind-speed-slider" className="text-[#A8ADB8]">
                AIRSPEED
              </label>
              <span className="font-medium text-[#EDE8DF] tabular-nums">
                {windSpeed}{" "}
                <span className="text-[9px] text-[#A8ADB8]">KM/H</span>
              </span>
            </div>
            <input
              id="wind-speed-slider"
              type="range"
              min={80}
              max={340}
              step={2}
              value={windSpeed}
              onChange={(e) => setWindSpeed(Number(e.target.value))}
              className="corsa-slider w-full cursor-pointer"
              style={
                {
                  "--slider-accent": activeAero.accentHex,
                  "--slider-pct": `${((windSpeed - 80) / (340 - 80)) * 100}%`,
                } as React.CSSProperties
              }
            />
          </div>

          <span
            aria-hidden="true"
            className="hidden h-7 w-px shrink-0 bg-white/10 lg:block"
          />

          {/* Right: Live Hairline-Separated Cd, Downforce & Wing Telemetry */}
          <div className="flex items-center justify-between gap-5 border-t border-white/10 pt-3 sm:justify-start lg:border-t-0 lg:pt-0">
            <div className="flex flex-col">
              <span className="font-mono text-[9px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                DRAG
              </span>
              <span
                className="font-mono text-sm font-medium tabular-nums sm:text-base"
                style={{ color: activeAero.accentHex }}
              >
                {activeAero.cd.toFixed(3)} Cd
              </span>
            </div>

            <span className="h-6 w-px bg-white/10" aria-hidden="true" />

            <div className="flex flex-col">
              <span className="font-mono text-[9px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                DOWNFORCE
              </span>
              <span className="font-mono text-sm font-medium text-[#EDE8DF] tabular-nums sm:text-base">
                {telemetry.downforceKg}{" "}
                <span className="text-[10px] text-[#A8ADB8]">KG</span>
              </span>
            </div>

            <span
              className="hidden h-6 w-px bg-white/10 sm:block"
              aria-hidden="true"
            />

            <div className="hidden flex-col sm:flex">
              <span className="font-mono text-[9px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                WING · BALANCE
              </span>
              <span className="font-mono text-xs text-[#EDE8DF]/90 tabular-nums">
                {activeAero.wingAngleLabel.split(" ")[0]} ·{" "}
                {activeAero.frontBalancePct}/{100 - activeAero.frontBalancePct}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
