"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DRIVE_MODES,
  PAINT_FINISHES,
  type PaintId,
  getDriveMode,
  getPaintFinish,
} from "@/lib/corsa-data";
import { useCorsa } from "./CorsaProvider";

type StudioLighting = "softbox" | "nocturne";

interface LaunchTelemetry {
  speedKmh: number;
  powerKw: number;
  gForce: number;
  frontTorquePct: number;
  rearLeftTorquePct: number;
  rearRightTorquePct: number;
  recordedSplit: number | null;
  phase: "standby" | "launching" | "regen";
}

interface SynthNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  filter: BiquadFilterNode;
  oscSub: OscillatorNode;
  oscMid: OscillatorNode;
  oscHarmonic: OscillatorNode;
}

const INITIAL_TELEMETRY: LaunchTelemetry = {
  speedKmh: 0,
  powerKw: 0,
  gForce: 0,
  frontTorquePct: 0,
  rearLeftTorquePct: 0,
  rearRightTorquePct: 0,
  recordedSplit: null,
  phase: "standby",
};

export function AtelierConfigurator() {
  const {
    paintId,
    setPaintId,
    driveMode,
    setDriveMode,
    prefersReducedMotion,
  } = useCorsa();

  // Part A: Edge-to-Edge Finish Comparator state
  const [leftPaintId, setLeftPaintId] = useState<PaintId>("chalk");
  const [rightPaintId, setRightPaintId] = useState<PaintId>("moss");
  const [lighting, setLighting] = useState<StudioLighting>("softbox");
  const [isDraggingBlade, setIsDraggingBlade] = useState<boolean>(false);
  const [ariaSplitPct, setAriaSplitPct] = useState<number>(52);

  const leftPaint = getPaintFinish(leftPaintId);
  const rightPaint = getPaintFinish(rightPaintId);
  const activeDrive = getDriveMode(driveMode);

  // Refs for buttery 60fps direct-DOM Titanium Light Blade physics
  const stageRef = useRef<HTMLDivElement | null>(null);
  const leftClipRef = useRef<HTMLDivElement | null>(null);
  const bladeRef = useRef<HTMLDivElement | null>(null);
  const splitLabelRef = useRef<HTMLSpanElement | null>(null);
  const targetPctRef = useRef<number>(52);
  const currentPctRef = useRef<number>(52);
  const draggingRef = useRef<boolean>(false);

  // Part B: Full-Width Electric Launch Ribbon state
  const [isEngaged, setIsEngaged] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [telemetry, setTelemetry] =
    useState<LaunchTelemetry>(INITIAL_TELEMETRY);

  const engagedRef = useRef<boolean>(false);
  const soundEnabledRef = useRef<boolean>(false);
  const driveRef = useRef(activeDrive);
  const pointerDownTimeRef = useRef<number>(0);
  const latchedRef = useRef<boolean>(false);

  // Live physics simulation state for launch ribbon
  const simRef = useRef({
    speedKmh: 0,
    elapsedLaunchSec: 0,
    recordedSplit: null as number | null,
    lastUiPush: 0,
  });

  // WebAudio tri-motor harmonic synthesizer ref
  const synthRef = useRef<SynthNodes | null>(null);

  useEffect(() => {
    driveRef.current = activeDrive;
  }, [activeDrive]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Smooth spring/damped RAF for the draggable Titanium Light Blade
  useEffect(() => {
    let rafId = 0;

    const applySplit = (pct: number) => {
      const clamped = Math.min(96, Math.max(4, pct));
      if (leftClipRef.current) {
        leftClipRef.current.style.clipPath = `inset(0 ${(100 - clamped).toFixed(3)}% 0 0)`;
      }
      if (bladeRef.current) {
        bladeRef.current.style.left = `${clamped.toFixed(3)}%`;
      }
      if (splitLabelRef.current) {
        splitLabelRef.current.textContent = `${Math.round(clamped)} / ${100 - Math.round(clamped)}`;
      }
    };

    applySplit(currentPctRef.current);

    if (prefersReducedMotion) {
      return;
    }

    const tick = () => {
      const diff = targetPctRef.current - currentPctRef.current;
      if (Math.abs(diff) > 0.02) {
        const damping = draggingRef.current ? 0.34 : 0.16;
        currentPctRef.current += diff * damping;
        applySplit(currentPctRef.current);
      } else if (currentPctRef.current !== targetPctRef.current) {
        currentPctRef.current = targetPctRef.current;
        applySplit(currentPctRef.current);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion]);

  const setBladeTarget = useCallback(
    (pct: number) => {
      const clamped = Math.min(96, Math.max(4, pct));
      targetPctRef.current = clamped;
      setAriaSplitPct(Math.round(clamped));
      if (prefersReducedMotion) {
        currentPctRef.current = clamped;
        if (leftClipRef.current) {
          leftClipRef.current.style.clipPath = `inset(0 ${(100 - clamped).toFixed(3)}% 0 0)`;
        }
        if (bladeRef.current) {
          bladeRef.current.style.left = `${clamped.toFixed(3)}%`;
        }
        if (splitLabelRef.current) {
          splitLabelRef.current.textContent = `${Math.round(clamped)} / ${100 - Math.round(clamped)}`;
        }
      }
    },
    [prefersReducedMotion]
  );

  const clientXToPct = (clientX: number): number => {
    const stage = stageRef.current;
    if (!stage) return 52;
    const rect = stage.getBoundingClientRect();
    return ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest("[data-comparator-control]")) return;

    draggingRef.current = true;
    setIsDraggingBlade(true);
    setBladeTarget(clientXToPct(e.clientX));
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture issues
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    setBladeTarget(clientXToPct(e.clientX));
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDraggingBlade(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const handleBladeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setBladeTarget(targetPctRef.current - 4);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setBladeTarget(targetPctRef.current + 4);
    } else if (e.key === "Home") {
      e.preventDefault();
      setBladeTarget(10);
    } else if (e.key === "End") {
      e.preventDefault();
      setBladeTarget(90);
    }
  };

  const handleSelectLeftPaint = (id: PaintId) => {
    setLeftPaintId(id);
    setPaintId(id);
  };

  const handleSelectRightPaint = (id: PaintId) => {
    setRightPaintId(id);
    setPaintId(id);
  };

  // Lazily initialize clean WebAudio tri-motor harmonic synthesizer on user click
  const ensureAudioSynth = useCallback((): SynthNodes | null => {
    if (typeof window === "undefined") return null;
    if (synthRef.current) {
      if (synthRef.current.ctx.state === "suspended") {
        void synthRef.current.ctx.resume();
      }
      return synthRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(360, ctx.currentTime);
    filter.Q.setValueAtTime(2.4, ctx.currentTime);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.55, ctx.currentTime);

    const midGain = ctx.createGain();
    midGain.gain.setValueAtTime(0.28, ctx.currentTime);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.14, ctx.currentTime);

    const oscSub = ctx.createOscillator();
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(56, ctx.currentTime);

    const oscMid = ctx.createOscillator();
    oscMid.type = "triangle";
    oscMid.frequency.setValueAtTime(178, ctx.currentTime);

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = "sine";
    oscHarmonic.frequency.setValueAtTime(358, ctx.currentTime);

    oscSub.connect(subGain).connect(filter);
    oscMid.connect(midGain).connect(filter);
    oscHarmonic.connect(harmGain).connect(filter);
    filter.connect(masterGain).connect(ctx.destination);

    oscSub.start();
    oscMid.start();
    oscHarmonic.start();

    const nodes: SynthNodes = {
      ctx,
      masterGain,
      filter,
      oscSub,
      oscMid,
      oscHarmonic,
    };
    synthRef.current = nodes;
    return nodes;
  }, []);

  const updateAudioHarmonics = useCallback(
    (speedKmh: number, loadFactor: number, active: boolean) => {
      const synth = synthRef.current;
      if (!synth) return;
      const now = synth.ctx.currentTime;

      if (!soundEnabledRef.current || (!active && speedKmh < 1.5)) {
        synth.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
        return;
      }

      const speedNorm = Math.min(1, speedKmh / 340);
      const subFreq = 54 + speedNorm * 112 + loadFactor * 18;
      const midFreq = 172 + speedNorm * 720 + loadFactor * 75;
      const harmFreq = 346 + speedNorm * 1440 + loadFactor * 140;
      const cutoff = 320 + speedNorm * 2200 + loadFactor * 650;
      const gainTarget = Math.min(
        0.095,
        0.012 + speedNorm * 0.052 + loadFactor * 0.032
      );

      synth.oscSub.frequency.setTargetAtTime(subFreq, now, 0.04);
      synth.oscMid.frequency.setTargetAtTime(midFreq, now, 0.04);
      synth.oscHarmonic.frequency.setTargetAtTime(harmFreq, now, 0.04);
      synth.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
      synth.masterGain.gain.setTargetAtTime(gainTarget, now, 0.06);
    },
    []
  );

  // Clean up WebAudio context on unmount
  useEffect(() => {
    return () => {
      const synth = synthRef.current;
      if (synth) {
        try {
          synth.oscSub.stop();
          synth.oscMid.stop();
          synth.oscHarmonic.stop();
          void synth.ctx.close();
        } catch {
          // Ignore teardown errors
        }
        synthRef.current = null;
      }
    };
  }, []);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEnabledRef.current = next;
    if (next) {
      ensureAudioSynth();
    } else if (synthRef.current) {
      const now = synthRef.current.ctx.currentTime;
      synthRef.current.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  };

  // Real-time 60fps Launch Ribbon Physics & Tri-Motor Torque Vectoring Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const mode = driveRef.current;
      const sim = simRef.current;
      const launching = engagedRef.current;
      const maxKmh = mode.maxSimulatedKmh;
      const peakKw = Math.round(mode.powerPs * 0.7355);

      let gForce = 0;
      let powerKw = 0;
      let loadFactor = 0;
      let phase: LaunchTelemetry["phase"] = "standby";

      if (launching) {
        phase = "launching";
        sim.elapsedLaunchSec += dt;

        // Physically calibrated tri-motor launch curve (0-100 km/h in ~2.1s Track)
        const baseAccel = 100 / mode.zeroToHundred; // km/h per sec avg 0-100
        const speedRatio = Math.min(1, sim.speedKmh / maxKmh);
        const aeroDragFactor = Math.pow(speedRatio, 1.85);
        const instantAccelKmhPerSec =
          baseAccel * (1.26 - 0.94 * aeroDragFactor);

        const prevSpeed = sim.speedKmh;
        sim.speedKmh = Math.min(
          maxKmh,
          sim.speedKmh + Math.max(0, instantAccelKmhPerSec) * dt
        );

        if (prevSpeed < 100 && sim.speedKmh >= 100 && sim.recordedSplit === null) {
          sim.recordedSplit = Math.max(
            mode.zeroToHundred - 0.04,
            Math.round(sim.elapsedLaunchSec * 100) / 100
          );
        }

        const actualDeltaMs = ((sim.speedKmh - prevSpeed) / 3.6) / Math.max(0.001, dt);
        gForce = Math.max(0.08, Math.min(1.52, actualDeltaMs / 9.81));
        loadFactor = Math.min(1, 0.45 + (1 - speedRatio * 0.35) * 0.55);
        powerKw = Math.round(peakKw * Math.min(1, 0.35 + loadFactor * 0.65));
      } else if (sim.speedKmh > 0.4) {
        // Regenerative deceleration
        phase = "regen";
        const decelKmhPerSec = 58 + (sim.speedKmh / 340) * 86;
        const prevSpeed = sim.speedKmh;
        sim.speedKmh = Math.max(0, sim.speedKmh - decelKmhPerSec * dt);
        const actualDeltaMs = ((sim.speedKmh - prevSpeed) / 3.6) / Math.max(0.001, dt);
        gForce = Math.max(-0.82, actualDeltaMs / 9.81);
        powerKw = -Math.round(
          Math.min(390, 90 + (sim.speedKmh / 340) * 300)
        );
        loadFactor = 0.22;

        if (sim.speedKmh <= 0.4) {
          sim.speedKmh = 0;
          sim.elapsedLaunchSec = 0;
          phase = "standby";
          gForce = 0;
          powerKw = 0;
        }
      } else {
        sim.speedKmh = 0;
        sim.elapsedLaunchSec = 0;
        phase = "standby";
      }

      // Update WebAudio tri-motor harmonics smoothly every frame
      updateAudioHarmonics(sim.speedKmh, loadFactor, launching);

      // Push React state at ~30Hz (or immediately when settling at 0)
      if (now - sim.lastUiPush > 32 || (phase === "standby" && sim.lastUiPush > 0)) {
        sim.lastUiPush = phase === "standby" ? 0 : now;

        const [frontBase, rearBase] = mode.torqueSplit;
        const activeLoad =
          phase === "launching"
            ? Math.min(1, 0.32 + (powerKw / Math.max(1, peakKw)) * 0.68)
            : phase === "regen"
              ? Math.min(0.6, Math.abs(powerKw) / 500)
              : 0;

        // Subtle dynamic tri-motor left/right micro-vectoring shimmer under launch load
        const yawTrim =
          phase === "launching"
            ? Math.sin(now * 0.009) * 5.5
            : 0;

        const frontTorquePct = Math.round(frontBase * activeLoad * 1.35);
        const rearEachBase = (rearBase * 0.5) * activeLoad * 1.48;
        const rearLeftTorquePct = Math.min(
          100,
          Math.max(0, Math.round(rearEachBase + yawTrim))
        );
        const rearRightTorquePct = Math.min(
          100,
          Math.max(0, Math.round(rearEachBase - yawTrim))
        );

        setTelemetry({
          speedKmh: Math.round(sim.speedKmh),
          powerKw,
          gForce: Math.round(gForce * 100) / 100,
          frontTorquePct: Math.min(100, Math.max(0, frontTorquePct)),
          rearLeftTorquePct,
          rearRightTorquePct,
          recordedSplit: sim.recordedSplit,
          phase,
        });
      }

      if (engagedRef.current || sim.speedKmh > 0) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = 0;
      }
    };

    if (isEngaged || simRef.current.speedKmh > 0) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(step);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isEngaged, driveMode, updateAudioHarmonics]);

  const startLaunch = () => {
    if (soundEnabledRef.current) {
      ensureAudioSynth();
    }
    if (simRef.current.speedKmh < 5) {
      simRef.current.elapsedLaunchSec = 0;
      simRef.current.recordedSplit = null;
    }
    engagedRef.current = true;
    setIsEngaged(true);
  };

  const stopLaunch = () => {
    engagedRef.current = false;
    latchedRef.current = false;
    setIsEngaged(false);
  };

  const handleLaunchPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointerDownTimeRef.current = performance.now();
    // If already latched running, pressing again stops it on pointerup
    if (latchedRef.current && engagedRef.current) {
      stopLaunch();
      return;
    }
    startLaunch();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
  };

  const handleLaunchPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (!engagedRef.current) return;
    const heldMs = performance.now() - pointerDownTimeRef.current;
    // Quick click (< 220ms) latches the launch pull; long press acts as direct press-and-hold
    if (heldMs < 220) {
      latchedRef.current = true;
    } else {
      stopLaunch();
    }
  };

  const handleLaunchKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!engagedRef.current) {
        startLaunch();
      }
    }
  };

  const handleLaunchKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      stopLaunch();
    }
  };

  const horizonPct = Math.min(100, (telemetry.speedKmh / 340) * 100);
  const speedStr = String(telemetry.speedKmh).padStart(3, "0");

  return (
    <section
      id="atelier"
      className="relative w-full overflow-hidden border-t border-white/[0.08] bg-[#090A0D]"
    >
      {/* PART A — Edge-to-Edge Interactive Titanium Light-Blade Studio Curtain Comparator */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        className="relative h-[84vh] min-h-[600px] w-full cursor-ew-resize touch-pan-y overflow-hidden bg-[#07080B] select-none"
      >
        {/* Base Layer (RIGHT Finish) */}
        <div className="pointer-events-none absolute inset-0">
          <Image
            src={rightPaint.image}
            alt={`CORSA 01 right studio finish in ${rightPaint.name}`}
            fill
            sizes="100vw"
            quality={92}
            className={[
              "object-cover object-center transition-all duration-700 ease-out",
              lighting === "nocturne"
                ? "brightness-[0.72] contrast-[1.24] saturate-[1.15]"
                : "brightness-[1.02] contrast-[1.04]",
            ].join(" ")}
          />
        </div>

        {/* Clipped Layer (LEFT Finish) — smoothly sliced by Titanium Light Blade */}
        <div
          ref={leftClipRef}
          className="pointer-events-none absolute inset-0 will-change-[clip-path]"
          style={{ clipPath: "inset(0 48% 0 0)" }}
        >
          <Image
            src={leftPaint.image}
            alt={`CORSA 01 left studio finish in ${leftPaint.name}`}
            fill
            sizes="100vw"
            quality={92}
            className={[
              "object-cover object-center transition-all duration-700 ease-out",
              lighting === "nocturne"
                ? "brightness-[0.72] contrast-[1.24] saturate-[1.15]"
                : "brightness-[1.02] contrast-[1.04]",
            ].join(" ")}
          />
        </div>

        {/* Studio Lighting Architectural Atmosphere Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background:
              lighting === "nocturne"
                ? "radial-gradient(62% 36% at 50% 34%, rgba(110, 168, 255, 0.16) 0%, rgba(16, 24, 42, 0.08) 46%, rgba(5, 6, 9, 0.56) 100%)"
                : "radial-gradient(75% 42% at 50% 16%, rgba(250, 247, 242, 0.12) 0%, transparent 62%)",
          }}
        />

        {/* Nocturne Rim Roofline Optical Grazing Sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[24%] h-24 transition-opacity duration-700"
          style={{
            opacity: lighting === "nocturne" ? 1 : 0,
            background:
              "radial-gradient(38% 100% at 54% 50%, rgba(165, 206, 255, 0.22), transparent 72%)",
            mixBlendMode: "screen",
          }}
        />

        {/* Seamless top & bottom darkroom edge blends */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#090A0D] via-[#090A0D]/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090A0D] via-[#090A0D]/68 to-transparent"
        />

        {/* Glowing Vertical Titanium Light Blade */}
        <div
          ref={bladeRef}
          className="pointer-events-none absolute inset-y-0 z-20 will-change-[left]"
          style={{ left: "52%" }}
        >
          {/* Wide optical titanium scatter glow */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 -left-12 w-24"
            style={{
              background:
                "linear-gradient(90deg, rgba(110,168,255,0) 0%, rgba(190,218,255,0.14) 44%, rgba(255,255,255,0.34) 50%, rgba(190,218,255,0.14) 56%, rgba(110,168,255,0) 100%)",
              mixBlendMode: "screen",
            }}
          />

          {/* Machined Titanium Laser Core */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 -left-[0.75px] w-[1.5px] bg-gradient-to-b from-white/10 via-[#FAF7F2] to-white/10"
            style={{
              boxShadow: isDraggingBlade
                ? "0 0 18px rgba(255,255,255,0.95), 0 0 42px rgba(110,168,255,0.75)"
                : "0 0 12px rgba(255,255,255,0.75), 0 0 26px rgba(110,168,255,0.4)",
            }}
          />

          {/* Sculpted Titanium Center Drag Reticle (Keyboard Accessible Slider) */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Compare exterior lacquer finishes"
            aria-valuemin={4}
            aria-valuemax={96}
            aria-valuenow={ariaSplitPct}
            onKeyDown={handleBladeKeyDown}
            className={[
              "pointer-events-auto absolute top-1/2 left-0 flex h-12 w-8 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border bg-[#0A0C10]/82 backdrop-blur-xl transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]",
              isDraggingBlade
                ? "scale-110 border-white/75 shadow-[0_0_28px_rgba(110,168,255,0.55),inset_0_1px_0_rgba(255,255,255,0.5)]"
                : "border-white/35 shadow-[0_10px_30px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.3)] hover:scale-105 hover:border-white/55",
            ].join(" ")}
          >
            <ChevronLeft className="h-3.5 w-3.5 -mr-0.5 text-[#EDE8DF]" />
            <ChevronRight className="h-3.5 w-3.5 -ml-0.5 text-[#EDE8DF]" />
          </div>
        </div>

        {/* Top Editorial Architectural Overlay — Zero Boxes */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto max-w-[1440px] px-5 pt-20 sm:px-8 sm:pt-22">
          <div className="flex items-start justify-between gap-6 border-b border-white/[0.08] pb-4">
            {/* Left Finish Editorial Caption */}
            <div className="flex flex-col">
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.24em] text-[#A8ADB8] uppercase">
                <span>ACT III · ATELIER</span>
                <span className="h-3 w-px bg-white/15" aria-hidden="true" />
                <span className="text-[#EDE8DF]/90">LEFT · {leftPaint.code}</span>
                {paintId === leftPaint.id && (
                  <span className="text-[#6EA8FF]">· ACTIVE BUILD</span>
                )}
              </div>
              <h2 className="mt-1.5 font-display text-xl font-light tracking-[0.14em] text-[#EDE8DF] uppercase sm:text-3xl">
                {leftPaint.name}
              </h2>
              <span className="mt-0.5 font-mono text-[10px] tracking-[0.16em] text-[#A8ADB8]/80 uppercase">
                {leftPaint.finishType} · {leftPaint.priceLabel}
              </span>
            </div>

            {/* Center Blade Ratio Micro-Indicator (Desktop) */}
            <div className="hidden flex-col items-center pt-1 text-center lg:flex">
              <span className="font-mono text-[9px] tracking-[0.26em] text-[#A8ADB8]/80 uppercase">
                TITANIUM LIGHT BLADE
              </span>
              <span
                ref={splitLabelRef}
                className="mt-1 font-mono text-xs tracking-[0.18em] text-[#EDE8DF]/90 tabular-nums"
              >
                52 / 48
              </span>
            </div>

            {/* Right Finish Editorial Caption */}
            <div className="flex flex-col items-end text-right">
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.24em] text-[#A8ADB8] uppercase">
                {paintId === rightPaint.id && paintId !== leftPaint.id && (
                  <span className="text-[#6EA8FF]">ACTIVE BUILD ·</span>
                )}
                <span className="text-[#EDE8DF]/90">RIGHT · {rightPaint.code}</span>
              </div>
              <p className="mt-1.5 font-display text-xl font-light tracking-[0.14em] text-[#EDE8DF] uppercase sm:text-3xl">
                {rightPaint.name}
              </p>
              <span className="mt-0.5 font-mono text-[10px] tracking-[0.16em] text-[#A8ADB8]/80 uppercase">
                {rightPaint.finishType} · {rightPaint.priceLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Floating Minimal Frosted Glass Finish & Studio Lighting Dock */}
        <div
          data-comparator-control
          className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center px-4 sm:bottom-8"
        >
          <div className="pointer-events-auto relative flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-white/12 bg-[#0B0D12]/78 px-4 py-2.5 shadow-[0_24px_65px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:gap-5 md:flex-nowrap md:rounded-full md:px-6">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />

            {/* Left Finish Discs */}
            <div
              role="radiogroup"
              aria-label="Left studio lacquer finish"
              className="flex items-center gap-2.5"
            >
              <span className="font-mono text-[9px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                LEFT
              </span>
              <div className="flex items-center gap-1.5">
                {PAINT_FINISHES.map((paint) => {
                  const selected = paint.id === leftPaintId;
                  return (
                    <button
                      key={`left-${paint.id}`}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`Left finish: ${paint.name}`}
                      title={`Left: ${paint.name}`}
                      onClick={() => handleSelectLeftPaint(paint.id)}
                      className={[
                        "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]",
                        selected
                          ? "scale-110 ring-1 ring-[#EDE8DF] ring-offset-2 ring-offset-[#0B0D12]"
                          : "opacity-75 hover:scale-105 hover:opacity-100",
                      ].join(" ")}
                    >
                      <span
                        className="h-5 w-5 rounded-full border border-white/22 shadow-[inset_0_1px_2px_rgba(255,255,255,0.45)]"
                        style={{ background: paint.swatchBackground }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-white/12 sm:block"
            />

            {/* Right Finish Discs */}
            <div
              role="radiogroup"
              aria-label="Right studio lacquer finish"
              className="flex items-center gap-2.5"
            >
              <span className="font-mono text-[9px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                RIGHT
              </span>
              <div className="flex items-center gap-1.5">
                {PAINT_FINISHES.map((paint) => {
                  const selected = paint.id === rightPaintId;
                  return (
                    <button
                      key={`right-${paint.id}`}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`Right finish: ${paint.name}`}
                      title={`Right: ${paint.name}`}
                      onClick={() => handleSelectRightPaint(paint.id)}
                      className={[
                        "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]",
                        selected
                          ? "scale-110 ring-1 ring-[#EDE8DF] ring-offset-2 ring-offset-[#0B0D12]"
                          : "opacity-75 hover:scale-105 hover:opacity-100",
                      ].join(" ")}
                    >
                      <span
                        className="h-5 w-5 rounded-full border border-white/22 shadow-[inset_0_1px_2px_rgba(255,255,255,0.45)]"
                        style={{ background: paint.swatchBackground }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-white/12 md:block"
            />

            {/* Studio Lighting Toggle (Softbox / Nocturne Rim) */}
            <div
              role="radiogroup"
              aria-label="Studio lighting environment"
              className="flex items-center gap-1"
            >
              {(
                [
                  { id: "softbox", label: "SOFTBOX" },
                  { id: "nocturne", label: "NOCTURNE RIM" },
                ] as const
              ).map((mode) => {
                const selected = lighting === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setLighting(mode.id)}
                    className={[
                      "cursor-pointer rounded-full px-3 py-1.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-all duration-300",
                      selected
                        ? "bg-white/[0.11] text-[#EDE8DF] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                        : "text-[#A8ADB8] hover:text-[#EDE8DF]",
                    ].join(" ")}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* PART B — FULL-WIDTH Interactive Press-and-Hold Electric Launch Ribbon (1,040 PS) */}
      <div className="relative w-full border-y border-white/10 bg-[#090A0D] py-14 sm:py-18">
        {/* Subtle full-width ambient OLED horizon glow synced to launch velocity */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: Math.max(0.08, horizonPct / 100),
            background: `radial-gradient(60% 80% at ${Math.max(15, horizonPct)}% 65%, ${activeDrive.glowRgba} 0%, transparent 70%)`,
          }}
        />

        <div className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-8">
          {/* Top Hairline Cockpit Mode & E-Harmonic Audio Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
            <div className="flex flex-wrap items-center gap-6">
              <span className="font-mono text-[10px] tracking-[0.26em] text-[#A8ADB8] uppercase">
                OLED LAUNCH HORIZON · {activeDrive.powerPs.toLocaleString()} PS
              </span>

              {/* Drive Mode Hairline Tabs */}
              <div
                role="radiogroup"
                aria-label="Powertrain drive mode"
                className="flex items-center gap-5"
              >
                {DRIVE_MODES.map((mode) => {
                  const selected = mode.id === driveMode;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDriveMode(mode.id)}
                      className={[
                        "relative cursor-pointer pb-1 font-mono text-[11px] tracking-[0.22em] uppercase transition-colors",
                        selected
                          ? "text-[#EDE8DF]"
                          : "text-[#A8ADB8]/70 hover:text-[#EDE8DF]",
                      ].join(" ")}
                    >
                      <span>{mode.name}</span>
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-[21px] h-[2px] transition-all duration-300"
                        style={{
                          backgroundColor: selected
                            ? mode.accentHex
                            : "transparent",
                          boxShadow: selected
                            ? `0 0 12px ${mode.accentHex}`
                            : "none",
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* WebAudio Tri-Motor Harmonic Sound Toggle Pill */}
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={handleToggleSound}
              className={[
                "flex cursor-pointer items-center gap-2.5 rounded-full border px-3.5 py-1.5 font-mono text-[10px] tracking-[0.2em] uppercase transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]",
                soundEnabled
                  ? "border-[#6EA8FF]/45 bg-[#6EA8FF]/10 text-[#EDE8DF]"
                  : "border-white/12 bg-transparent text-[#A8ADB8] hover:border-white/25 hover:text-[#EDE8DF]",
              ].join(" ")}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#6EA8FF]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-[#A8ADB8]" />
              )}
              <span>SOUND {soundEnabled ? "ON" : "OFF"}</span>
            </button>
          </div>

          {/* Main Borderless Horizon Telemetry Row */}
          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end">
            {/* Giant Tabular Digital Velocity Display */}
            <div className="lg:col-span-5">
              <div className="flex items-baseline gap-4">
                <span
                  className="font-display text-[clamp(4.4rem,10vw,8.6rem)] leading-[0.84] font-light tracking-[-0.04em] text-[#EDE8DF] tabular-nums"
                  style={{
                    textShadow:
                      telemetry.phase === "launching"
                        ? `0 0 42px ${activeDrive.glowRgba}`
                        : "none",
                  }}
                >
                  {speedStr}
                </span>
                <div className="flex flex-col">
                  <span className="font-mono text-xs tracking-[0.24em] text-[#A8ADB8] uppercase">
                    KM/H
                  </span>
                  <span
                    className="mt-1 font-mono text-[10px] tracking-[0.2em] uppercase"
                    style={{ color: activeDrive.accentHex }}
                  >
                    {telemetry.phase === "launching"
                      ? activeDrive.vectorBias
                      : telemetry.phase === "regen"
                        ? "REGEN RECOVERY"
                        : activeDrive.chassisLabel}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-5 font-mono text-[11px] tracking-[0.16em] text-[#A8ADB8] uppercase tabular-nums">
                <span>
                  0–100:{" "}
                  <strong className="font-medium text-[#EDE8DF]">
                    {telemetry.recordedSplit !== null
                      ? `${telemetry.recordedSplit.toFixed(2)}s`
                      : `${activeDrive.zeroToHundred.toFixed(1)}s SPEC`}
                  </strong>
                </span>
                <span className="h-3 w-px bg-white/15" aria-hidden="true" />
                <span>
                  OUTPUT:{" "}
                  <strong className="font-medium text-[#EDE8DF]">
                    {telemetry.powerKw >= 0
                      ? `${telemetry.powerKw} kW`
                      : `${telemetry.powerKw} kW REGEN`}
                  </strong>
                </span>
              </div>
            </div>

            {/* Live G-Force + Tri-Motor Torque Vectoring Hairlines */}
            <div className="grid grid-cols-1 gap-8 border-t border-white/10 pt-8 sm:grid-cols-12 lg:col-span-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              {/* Longitudinal G-Force */}
              <div className="flex flex-col justify-between sm:col-span-4">
                <span className="font-mono text-[10px] tracking-[0.24em] text-[#A8ADB8] uppercase">
                  LONGITUDINAL G
                </span>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span
                    className="font-display text-4xl font-light tracking-[-0.02em] tabular-nums sm:text-5xl"
                    style={{
                      color:
                        telemetry.gForce > 0.8
                          ? activeDrive.accentHex
                          : "#EDE8DF",
                    }}
                  >
                    {telemetry.gForce >= 0
                      ? `+${telemetry.gForce.toFixed(2)}`
                      : telemetry.gForce.toFixed(2)}
                  </span>
                  <span className="font-mono text-xs tracking-[0.18em] text-[#A8ADB8]">
                    G
                  </span>
                </div>
                <span className="mt-2 font-mono text-[10px] tracking-[0.16em] text-[#A8ADB8]/75 uppercase tabular-nums">
                  PEAK {activeDrive.torqueNm.toLocaleString()} NM
                </span>
              </div>

              {/* Tri-Motor Front / Rear-Left / Rear-Right Torque Vectoring Bars */}
              <div className="flex flex-col justify-between gap-4 sm:col-span-8 sm:border-l sm:border-white/10 sm:pl-8">
                <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                  <span>TRI-MOTOR TORQUE VECTORING</span>
                  <span className="tabular-nums text-[#EDE8DF]/80">
                    SPLIT {activeDrive.torqueSplit[0]}/{activeDrive.torqueSplit[1]}
                  </span>
                </div>

                {[
                  {
                    label: "FRONT AXLE · DECOUPLED",
                    pct: telemetry.frontTorquePct,
                  },
                  {
                    label: "REAR LEFT · AXIAL-FLUX",
                    pct: telemetry.rearLeftTorquePct,
                  },
                  {
                    label: "REAR RIGHT · AXIAL-FLUX",
                    pct: telemetry.rearRightTorquePct,
                  },
                ].map((motor) => (
                  <div key={motor.label} className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.18em] uppercase tabular-nums">
                      <span className="text-[#A8ADB8]">{motor.label}</span>
                      <span className="text-[#EDE8DF]">{motor.pct}%</span>
                    </div>
                    <div className="h-[2px] w-full overflow-hidden bg-white/10">
                      <div
                        className="h-full transition-[width] duration-75 ease-out"
                        style={{
                          width: `${motor.pct}%`,
                          backgroundColor: activeDrive.accentHex,
                          boxShadow:
                            motor.pct > 15
                              ? `0 0 12px ${activeDrive.accentHex}`
                              : "none",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Full-Width Luminous OLED Velocity Horizon Bar */}
          <div className="mt-10 sm:mt-12">
            <div className="relative h-[3px] w-full bg-white/10">
              <div
                className="relative h-full transition-[width] duration-75 ease-out"
                style={{
                  width: `${horizonPct}%`,
                  background:
                    "linear-gradient(90deg, #EDE8DF 0%, #6EA8FF 58%, #F59E0B 100%)",
                  boxShadow:
                    horizonPct > 2
                      ? `0 0 18px ${activeDrive.glowRgba}, 0 0 6px rgba(255,255,255,0.65)`
                      : "none",
                }}
              >
                {horizonPct > 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 right-0 h-3 w-3 translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_16px_#FFFFFF,0_0_28px_#6EA8FF]"
                  />
                )}
              </div>
            </div>

            {/* Calibrated Ruler Ticks */}
            <div className="mt-2.5 flex items-center justify-between font-mono text-[9px] tracking-[0.2em] text-[#A8ADB8]/70 uppercase tabular-nums">
              <span>000</span>
              <span>080</span>
              <span>160</span>
              <span>240</span>
              <span>340 KM/H</span>
            </div>
          </div>

          {/* Sculptural Tactile Press-and-Hold Launch Actuator */}
          <div className="mt-9 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <button
              type="button"
              onPointerDown={handleLaunchPointerDown}
              onPointerUp={handleLaunchPointerUp}
              onPointerCancel={stopLaunch}
              onKeyDown={handleLaunchKeyDown}
              onKeyUp={handleLaunchKeyUp}
              aria-pressed={isEngaged}
              className={[
                "group relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-full border px-7 py-4 font-mono text-xs tracking-[0.24em] uppercase transition-all duration-300 select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]",
                isEngaged
                  ? "border-white/60 bg-white/[0.12] text-[#FFFFFF] shadow-[0_0_40px_rgba(110,168,255,0.28),inset_0_1px_0_rgba(255,255,255,0.35)]"
                  : "border-white/22 bg-white/[0.03] text-[#EDE8DF] hover:border-white/45 hover:bg-white/[0.07]",
              ].join(" ")}
            >
              {/* Live charge hairline along bottom inside button */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#EDE8DF]/12 via-[#6EA8FF]/18 to-[#F59E0B]/20 transition-[width] duration-100"
                style={{ width: `${horizonPct}%` }}
              />
              <span
                className="relative z-10 h-2 w-2 rounded-full transition-all duration-200"
                style={{
                  backgroundColor: isEngaged ? "#FFFFFF" : activeDrive.accentHex,
                  boxShadow: isEngaged
                    ? "0 0 14px #FFFFFF"
                    : `0 0 10px ${activeDrive.accentHex}`,
                }}
              />
              <span className="relative z-10 font-medium">
                {isEngaged
                  ? `LAUNCH ENGAGED · ${activeDrive.powerPs.toLocaleString()} PS`
                  : `HOLD TO LAUNCH · ${activeDrive.powerPs.toLocaleString()} PS`}
              </span>
            </button>

            <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/70 uppercase">
              PRESS &amp; HOLD OR CLICK TO ENGAGE · RELEASE FOR REGEN
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
