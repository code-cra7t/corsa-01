"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown } from "lucide-react";
import {
  PAINT_FINISHES,
  STUDIO_IMAGE_HEIGHT,
  STUDIO_IMAGE_WIDTH,
  getAeroMode,
  getPaintFinish,
} from "@/lib/corsa-data";
import { useCorsa } from "./CorsaProvider";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

const PAINT_TINT_RGB: Record<string, [number, number, number]> = {
  chalk: [248, 242, 232],
  obsidian: [196, 210, 232],
  moss: [148, 232, 188],
  rosso: [255, 152, 138],
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function HeroStudio() {
  const {
    paintId,
    setPaintId,
    aeroMode,
    prefersReducedMotion,
    scrollTo,
  } = useCorsa();

  const activePaint = getPaintFinish(paintId);
  const activeAero = getAeroMode(aeroMode);

  const [headlightsOn, setHeadlightsOn] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageZoomRef = useRef<HTMLDivElement | null>(null);
  const imageFrameRef = useRef<HTMLDivElement | null>(null);
  const titleBlockRef = useRef<HTMLDivElement | null>(null);
  const softboxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drlCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const paintIdRef = useRef(paintId);
  const headlightsOnRef = useRef(headlightsOn);
  const ignitionStartRef = useRef<number>(0);
  const drlLevelRef = useRef<number>(0);

  const drawSoftboxOnceRef = useRef<(() => void) | null>(null);
  const drawDrlOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    paintIdRef.current = paintId;
    if (prefersReducedMotion && drawSoftboxOnceRef.current) {
      drawSoftboxOnceRef.current();
    }
  }, [paintId, prefersReducedMotion]);

  useEffect(() => {
    headlightsOnRef.current = headlightsOn;
    ignitionStartRef.current = performance.now();
    if (prefersReducedMotion) {
      drlLevelRef.current = headlightsOn ? 1 : 0;
      drawDrlOnceRef.current?.();
    }
  }, [headlightsOn, prefersReducedMotion]);

  // Pointer target & damped softbox rig position (normalized 0..1)
  const pointerRef = useRef({
    targetX: 0.56,
    targetY: 0.36,
    currentX: 0.56,
    currentY: 0.36,
    active: false,
    lastMoveAt: 0,
  });

  // Entrance + GSAP scroll-scrubbed cinematic zoom
  useEffect(() => {
    const section = sectionRef.current;
    const stageZoom = stageZoomRef.current;
    const titleBlock = titleBlockRef.current;
    if (!section || !stageZoom || !titleBlock) return;

    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-hero-reveal]",
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1.0,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
        }
      );

      gsap.fromTo(
        stageZoom,
        { scale: 1.0, yPercent: 0 },
        {
          scale: 1.08,
          yPercent: 4.5,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        }
      );

      gsap.fromTo(
        titleBlock,
        { yPercent: 0, opacity: 1 },
        {
          yPercent: -24,
          opacity: 0.1,
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "75% top",
            scrub: true,
          },
        }
      );
    }, section);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  // Deepened cursor-tracked overhead linear studio softbox + concrete floor specular canvas
  useEffect(() => {
    const canvas = softboxCanvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const startTime = performance.now();

    const resize = () => {
      const rect = section.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(section);

    const drawFrame = (now: number) => {
      const elapsed = (now - startTime) * 0.001;
      const p = pointerRef.current;

      const idleMs = now - p.lastMoveAt;
      if (!p.active || idleMs > 3000) {
        p.targetX = 0.5 + Math.sin(elapsed * 0.38) * 0.25;
        p.targetY = 0.36 + Math.cos(elapsed * 0.27) * 0.09;
      }

      const ease = prefersReducedMotion ? 1 : 0.08;
      p.currentX += (p.targetX - p.currentX) * ease;
      p.currentY += (p.targetY - p.currentY) * ease;

      ctx.clearRect(0, 0, width, height);

      const cx = p.currentX * width;
      const dxNorm = p.currentX - 0.5;
      const dyNorm = p.currentY - 0.5;
      const [tr, tg, tb] = PAINT_TINT_RGB[paintIdRef.current] ?? [248, 242, 232];

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      // 1. Overhead linear studio softbox bar & volumetric ceiling spill
      const rigX = width * (0.18 + p.currentX * 0.64);
      const rigY = height * (0.14 + p.currentY * 0.14);
      const rigAngle = dxNorm * 0.34 - 0.06;
      const barLen = Math.min(width * 0.44, 560);

      ctx.save();
      ctx.translate(rigX, rigY);
      ctx.rotate(rigAngle);

      // Soft wide ceiling diffuser bloom
      const bankGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, barLen * 0.72);
      bankGrad.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.24)`);
      bankGrad.addColorStop(0.28, "rgba(220, 234, 255, 0.12)");
      bankGrad.addColorStop(0.65, "rgba(110, 168, 255, 0.035)");
      bankGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.save();
      ctx.scale(1.35, 0.32);
      ctx.fillStyle = bankGrad;
      ctx.beginPath();
      ctx.arc(0, 0, barLen * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Razor architectural overhead softbox light tube glint
      const tubeGrad = ctx.createLinearGradient(-barLen * 0.48, 0, barLen * 0.48, 0);
      tubeGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      tubeGrad.addColorStop(0.2, `rgba(${tr}, ${tg}, ${tb}, 0.14)`);
      tubeGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.42)");
      tubeGrad.addColorStop(0.8, `rgba(${tr}, ${tg}, ${tb}, 0.14)`);
      tubeGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.strokeStyle = tubeGrad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-barLen * 0.48, 0);
      ctx.lineTo(barLen * 0.48, 0);
      ctx.stroke();
      ctx.restore();

      // 2. Sculpted specular lacquer ribbon sliding across hood, A-pillar & shoulder line
      const bodyX = width * (0.22 + p.currentX * 0.56);
      const bodyY = height * (0.50 + dyNorm * 0.16);
      const bodyRadius = Math.min(width * 0.38, 520);

      ctx.save();
      ctx.translate(bodyX, bodyY);
      ctx.rotate(-0.16 + dxNorm * 0.28);
      ctx.scale(1.55, 0.34);

      const lacquerGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, bodyRadius * 0.65);
      lacquerGrad.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.30)`);
      lacquerGrad.addColorStop(0.32, `rgba(${tr}, ${tg}, ${tb}, 0.13)`);
      lacquerGrad.addColorStop(0.68, "rgba(110, 168, 255, 0.04)");
      lacquerGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = lacquerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, bodyRadius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Sharp grazing canopy highlight arc that bends dynamically with pointer X
      const arcSpan = Math.min(width * 0.36, 440);
      const arcY = height * (0.42 + dyNorm * 0.14);
      const arcGrad = ctx.createLinearGradient(
        bodyX - arcSpan * 0.5,
        arcY,
        bodyX + arcSpan * 0.5,
        arcY
      );
      arcGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      arcGrad.addColorStop(0.35, `rgba(${tr}, ${tg}, ${tb}, 0.18)`);
      arcGrad.addColorStop(0.5, `rgba(255, 255, 255, 0.38)`);
      arcGrad.addColorStop(0.65, `rgba(${tr}, ${tg}, ${tb}, 0.18)`);
      arcGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bodyX - arcSpan * 0.5, arcY + dxNorm * 18);
      ctx.quadraticCurveTo(
        bodyX,
        arcY - 12 - Math.abs(dxNorm) * 8,
        bodyX + arcSpan * 0.5,
        arcY - dxNorm * 18
      );
      ctx.stroke();

      // 4. Pronounced polished concrete floor reflection pool tracking the overhead rig
      const floorX = lerp(cx, rigX, 0.35);
      const floorY = height * (0.81 + dyNorm * 0.05);
      const floorR = Math.min(width * 0.48, 640);

      ctx.save();
      ctx.translate(floorX, floorY);
      ctx.scale(1.85, 0.22);

      const floorGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, floorR * 0.62);
      floorGrad.addColorStop(0, `rgba(${tr}, ${tg}, ${tb}, 0.20)`);
      floorGrad.addColorStop(0.38, "rgba(205, 220, 245, 0.08)");
      floorGrad.addColorStop(0.75, "rgba(110, 168, 255, 0.02)");
      floorGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.arc(0, 0, floorR * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Horizontal grazing floor concrete sheen band
      const bandW = Math.min(width * 0.52, 680);
      const bandGrad = ctx.createLinearGradient(
        floorX - bandW * 0.5,
        floorY,
        floorX + bandW * 0.5,
        floorY
      );
      bandGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      bandGrad.addColorStop(0.5, `rgba(${tr}, ${tg}, ${tb}, 0.14)`);
      bandGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.strokeStyle = bandGrad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(floorX - bandW * 0.5, floorY + 2);
      ctx.lineTo(floorX + bandW * 0.5, floorY + 2);
      ctx.stroke();

      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawSoftboxOnceRef.current = () => drawFrame(performance.now());
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      drawSoftboxOnceRef.current = null;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [prefersReducedMotion]);

  // Pixel-locked Headlight Blade Ignition & Floor Bounce Reflection Canvas
  useEffect(() => {
    const canvas = drlCanvasRef.current;
    const frame = imageFrameRef.current;
    if (!canvas || !frame) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = frame.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(frame);

    const drawDrlFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      const targetLevel = headlightsOnRef.current ? 1 : 0;
      const rampSpeed = targetLevel > drlLevelRef.current ? 2.4 : 3.2;

      if (prefersReducedMotion) {
        drlLevelRef.current = targetLevel;
      } else {
        const diff = targetLevel - drlLevelRef.current;
        if (Math.abs(diff) < 0.002) {
          drlLevelRef.current = targetLevel;
        } else {
          drlLevelRef.current += Math.sign(diff) * Math.min(Math.abs(diff), dt * rampSpeed);
        }
      }

      ctx.clearRect(0, 0, width, height);

      const level = drlLevelRef.current;
      if (level > 0.004) {
        // Exact CSS `object-cover object-[50%_58%] md:object-[50%_62%]` projection
        const isMd = window.innerWidth >= 768;
        const posY = isMd ? 0.62 : 0.58;
        const scale = Math.max(
          width / STUDIO_IMAGE_WIDTH,
          height / STUDIO_IMAGE_HEIGHT
        );
        const drawW = STUDIO_IMAGE_WIDTH * scale;
        const drawH = STUDIO_IMAGE_HEIGHT * scale;
        const offsetX = (width - drawW) * 0.5;
        const offsetY = (height - drawH) * posY;

        const px = (nx: number) => offsetX + nx * drawW;
        const py = (ny: number) => offsetY + ny * drawH;

        const elapsedSinceIgnition = (now - ignitionStartRef.current) * 0.001;
        // Sequential photonic blade sweep during ignition ramp
        const sweep = prefersReducedMotion
          ? 1
          : Math.min(1, Math.max(0.05, level * 1.45));
        // Brief optical zenith flash at ignition lock-in (~0.35s)
        const flashBurst =
          !prefersReducedMotion && headlightsOnRef.current
            ? Math.exp(-Math.pow((elapsedSinceIgnition - 0.36) / 0.14, 2)) * 0.62
            : 0;
        // Subtle organic crystalline shimmer while ignited
        const pulse = prefersReducedMotion
          ? 1
          : 0.94 + Math.sin(now * 0.0028) * 0.06;
        const intensity = Math.min(1.65, level * pulse + flashBurst);

        ctx.save();
        ctx.globalCompositeOperation = "screen";

        // 1. Concrete floor bounce illumination directly ahead of front splitter
        const floorCenterX = px(0.245);
        const floorCenterY = py(0.875);
        const floorRx = drawW * 0.185;
        const floorRy = drawH * 0.095;

        ctx.save();
        ctx.translate(floorCenterX, floorCenterY);
        ctx.rotate(-0.04);
        ctx.scale(1, floorRy / Math.max(1, floorRx));
        const bounceGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, floorRx);
        bounceGrad.addColorStop(0, `rgba(225, 240, 255, ${0.26 * intensity})`);
        bounceGrad.addColorStop(0.45, `rgba(110, 168, 255, ${0.12 * intensity})`);
        bounceGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bounceGrad;
        ctx.beginPath();
        ctx.arc(0, 0, floorRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2. Volumetric forward atmospheric light cone projecting left-forward
        const coneOriginX = px(0.365);
        const coneOriginY = py(0.642);
        const coneGrad = ctx.createLinearGradient(
          coneOriginX,
          coneOriginY,
          px(0.08),
          py(0.84)
        );
        coneGrad.addColorStop(0, `rgba(224, 240, 255, ${0.24 * intensity})`);
        coneGrad.addColorStop(0.32, `rgba(130, 186, 255, ${0.09 * intensity})`);
        coneGrad.addColorStop(1, "rgba(110, 168, 255, 0)");

        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(px(0.332), py(0.652));
        ctx.lineTo(px(0.414), py(0.608));
        ctx.lineTo(px(0.11), py(0.755));
        ctx.lineTo(px(0.07), py(0.91));
        ctx.closePath();
        ctx.fill();

        // Far-left passenger DRL forward whisper cone
        const leftConeGrad = ctx.createLinearGradient(
          px(0.24),
          py(0.632),
          px(0.05),
          py(0.74)
        );
        leftConeGrad.addColorStop(0, `rgba(224, 240, 255, ${0.18 * intensity})`);
        leftConeGrad.addColorStop(1, "rgba(110, 168, 255, 0)");
        ctx.fillStyle = leftConeGrad;
        ctx.beginPath();
        ctx.moveTo(px(0.244), py(0.623));
        ctx.lineTo(px(0.236), py(0.642));
        ctx.lineTo(px(0.04), py(0.77));
        ctx.lineTo(px(0.05), py(0.66));
        ctx.closePath();
        ctx.fill();

        // Helper for multi-pass optical LED blade bloom
        const drawBladeStroke = (
          points: ReadonlyArray<readonly [number, number]>,
          coreWidth: number
        ) => {
          if (points.length < 2) return;
          const totalSegs = points.length - 1;
          const maxT = sweep * totalSegs;

          const buildPath = () => {
            ctx.beginPath();
            ctx.moveTo(px(points[0][0]), py(points[0][1]));
            for (let i = 0; i < totalSegs; i++) {
              const segT = Math.min(1, Math.max(0, maxT - i));
              if (segT <= 0) break;
              const x = lerp(points[i][0], points[i + 1][0], segT);
              const y = lerp(points[i][1], points[i + 1][1], segT);
              ctx.lineTo(px(x), py(y));
            }
          };

          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          // Outer cobalt atmospheric halo
          buildPath();
          ctx.strokeStyle = `rgba(110, 168, 255, ${0.34 * intensity})`;
          ctx.lineWidth = coreWidth * 9.5;
          ctx.shadowColor = "rgba(110, 168, 255, 0.85)";
          ctx.shadowBlur = 22 * scale;
          ctx.stroke();

          // Mid ice-white optical bloom
          buildPath();
          ctx.strokeStyle = `rgba(218, 238, 255, ${0.65 * intensity})`;
          ctx.lineWidth = coreWidth * 3.6;
          ctx.shadowColor = "rgba(235, 246, 255, 0.95)";
          ctx.shadowBlur = 10 * scale;
          ctx.stroke();

          // Razor pure white LED filament core
          buildPath();
          ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(1, 0.95 * intensity)})`;
          ctx.lineWidth = coreWidth;
          ctx.shadowBlur = 4 * scale;
          ctx.stroke();

          ctx.shadowBlur = 0;
        };

        // 3. Upper Main L-Shaped LED DRL Blade (exact pixel-traced coordinates)
        drawBladeStroke(
          [
            [0.333, 0.653],
            [0.365, 0.646],
            [0.391, 0.638],
            [0.415, 0.608],
          ],
          Math.max(1.6, 2.2 * scale)
        );

        // Secondary inner double-blade DRL filament
        drawBladeStroke(
          [
            [0.346, 0.644],
            [0.382, 0.633],
            [0.404, 0.614],
          ],
          Math.max(1.2, 1.5 * scale)
        );

        // 4. Lower Air-Curtain Razor LED Accent Blade
        drawBladeStroke(
          [
            [0.323, 0.695],
            [0.354, 0.689],
            [0.386, 0.685],
          ],
          Math.max(1.4, 1.9 * scale)
        );

        // 5. Far-Left Nose Wrap DRL Glint
        drawBladeStroke(
          [
            [0.236, 0.637],
            [0.244, 0.623],
          ],
          Math.max(1.4, 1.8 * scale)
        );

        // 6. Crystalline horizontal anamorphic lens flare at main projector & corner
        const drawAnamorphicFlare = (
          nx: number,
          ny: number,
          flareW: number,
          strength: number
        ) => {
          const fx = px(nx);
          const fy = py(ny);
          const halfW = flareW * scale;

          const flareGrad = ctx.createLinearGradient(
            fx - halfW,
            fy,
            fx + halfW,
            fy
          );
          flareGrad.addColorStop(0, "rgba(110, 168, 255, 0)");
          flareGrad.addColorStop(
            0.35,
            `rgba(140, 195, 255, ${0.32 * strength * intensity})`
          );
          flareGrad.addColorStop(
            0.5,
            `rgba(255, 255, 255, ${0.88 * strength * intensity})`
          );
          flareGrad.addColorStop(
            0.65,
            `rgba(140, 195, 255, ${0.32 * strength * intensity})`
          );
          flareGrad.addColorStop(1, "rgba(110, 168, 255, 0)");

          ctx.strokeStyle = flareGrad;
          ctx.lineWidth = Math.max(1.2, 1.6 * scale);
          ctx.beginPath();
          ctx.moveTo(fx - halfW, fy + 2 * scale);
          ctx.lineTo(fx + halfW, fy - 2 * scale);
          ctx.stroke();

          // Soft specular orb core
          const orbR = Math.max(14, 34 * scale);
          const orbGrad = ctx.createRadialGradient(fx, fy, 1, fx, fy, orbR);
          orbGrad.addColorStop(0, `rgba(255, 255, 255, ${0.72 * strength * intensity})`);
          orbGrad.addColorStop(0.32, `rgba(170, 212, 255, ${0.3 * strength * intensity})`);
          orbGrad.addColorStop(1, "rgba(110, 168, 255, 0)");
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(fx, fy, orbR, 0, Math.PI * 2);
          ctx.fill();
        };

        if (sweep > 0.65) {
          const flareStrength = Math.min(1, (sweep - 0.65) / 0.35);
          drawAnamorphicFlare(0.402, 0.618, 128, flareStrength);
          drawAnamorphicFlare(0.354, 0.648, 72, flareStrength * 0.72);
          drawAnamorphicFlare(0.241, 0.629, 64, flareStrength * 0.58);
        }

        ctx.restore();
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(drawDrlFrame);
      }
    };

    drawDrlOnceRef.current = () => drawDrlFrame(performance.now());
    rafId = window.requestAnimationFrame(drawDrlFrame);

    return () => {
      drawDrlOnceRef.current = null;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [prefersReducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    pointerRef.current.targetX = Math.min(1, Math.max(0, nx));
    pointerRef.current.targetY = Math.min(1, Math.max(0, ny));
    pointerRef.current.active = true;
    pointerRef.current.lastMoveAt = performance.now();
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  return (
    <section
      id="design"
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden bg-[#090A0D]"
    >
      {/* Full-bleed darkroom studio photograph stack with pixel-locked DRL ignition canvas */}
      <div
        ref={stageZoomRef}
        className="pointer-events-none absolute inset-0 flex items-center justify-center will-change-transform"
      >
        <div
          ref={imageFrameRef}
          className="relative h-[58svh] w-full sm:h-[72svh] md:h-full"
        >
          {PAINT_FINISHES.map((paint) => {
            const isActive = paint.id === paintId;
            return (
              <div
                key={paint.id}
                aria-hidden={!isActive}
                className="absolute inset-0 transition-opacity duration-700 ease-out"
                style={{ opacity: isActive ? 1 : 0 }}
              >
                <Image
                  src={paint.image}
                  alt={`CORSA 01 Electric Grand Tourer in ${paint.name} inside dark concrete studio`}
                  fill
                  preload={paint.id === "chalk" ? true : undefined}
                  loading={paint.id === "chalk" ? undefined : "eager"}
                  sizes="100vw"
                  quality={92}
                  className="object-cover object-[50%_58%] md:object-[50%_62%]"
                />
              </div>
            );
          })}

          {/* Pixel-locked LED Headlight Blade Ignition & Floor Bounce Layer */}
          <canvas
            ref={drlCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          />
        </div>

        {/* Darkroom architectural framing vignettes */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#090A0D] via-[#090A0D]/26 via-35% to-[#090A0D]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#090A0D]/80 via-transparent to-[#090A0D]/80"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090A0D] via-[#090A0D]/72 to-transparent"
        />
      </div>

      {/* Real interactive overhead linear softbox light-reflection canvas */}
      <canvas
        ref={softboxCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      />

      {/* Top architectural editorial heading positioned cleanly in upper darkroom */}
      <div
        ref={titleBlockRef}
        className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-col items-center px-5 pt-24 text-center sm:px-8 sm:pt-28 md:pt-30"
      >
        <div
          data-hero-reveal
          className="mb-3 flex flex-wrap items-center justify-center gap-3 font-mono text-[10px] tracking-[0.28em] text-[#A8ADB8] uppercase sm:text-[11px]"
        >
          <span>MODENA · STUDIO 04</span>
          <span className="h-3 w-px bg-white/15" aria-hidden="true" />
          <span className="text-[#EDE8DF]/85">SERIES 01 / 50</span>
          <span
            className="hidden h-3 w-px bg-white/15 sm:inline-block"
            aria-hidden="true"
          />
          <span className="hidden text-[#A8ADB8]/80 sm:inline">
            SWEEP CURSOR · LINEAR SOFTBOX RIG
          </span>
        </div>

        <h1
          data-hero-reveal
          className="font-display bg-gradient-to-b from-[#FAF7F2] via-[#EDE8DF] to-[#A8ADB8]/72 bg-clip-text text-[clamp(3rem,10.2vw,8.5rem)] leading-[0.92] font-light tracking-[0.22em] text-transparent uppercase select-none"
        >
          CORSA 01
        </h1>

        <p
          data-hero-reveal
          className="mt-3 max-w-xl font-sans text-xs tracking-[0.22em] text-[#A8ADB8] uppercase sm:mt-4 sm:text-sm"
        >
          Electric Grand Tourer · Tri-Motor Carbon Monocoque
        </p>
      </div>

      {/* Bottom darkroom editorial hairline telemetry + Headlight Ignition & Paint Swatches */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-5 pb-7 sm:px-8 sm:pb-9 lg:flex-row lg:items-end lg:justify-between">
        {/* Clean editorial hairline telemetry strip — zero boxed pills */}
        <div
          data-hero-reveal
          className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-0"
        >
          {[
            {
              value: `${activeAero.cd.toFixed(3)} Cd`,
              label: "ACTIVE DRAG",
              highlight: true,
            },
            { value: "1,040 PS", label: "TRI-MOTOR", highlight: false },
            { value: "2.1s", label: "0–100 KM/H", highlight: false },
            { value: "740 km", label: "WLTP RANGE", highlight: false },
          ].map((stat, idx) => (
            <div
              key={stat.label}
              className={[
                "flex flex-col",
                idx > 0
                  ? "sm:ml-6 sm:border-l sm:border-white/12 sm:pl-6"
                  : "",
              ].join(" ")}
            >
              <span
                className={[
                  "font-mono text-sm font-medium tracking-[0.06em] tabular-nums sm:text-base",
                  stat.highlight ? "text-[#6EA8FF]" : "text-[#EDE8DF]",
                ].join(" ")}
              >
                {stat.value}
              </span>
              <span className="mt-0.5 font-mono text-[9px] tracking-[0.22em] text-[#A8ADB8]/75 uppercase">
                {stat.label}
              </span>
            </div>
          ))}
        </div>

        {/* Center subtle scroll prompt (desktop) */}
        <button
          type="button"
          onClick={() => scrollTo("#aero")}
          data-hero-reveal
          className="group hidden cursor-pointer flex-col items-center gap-2 pb-1 text-[#A8ADB8] transition-colors hover:text-[#EDE8DF] xl:flex"
          aria-label="Scroll to Wind-Tunnel Aerodynamics"
        >
          <span className="font-mono text-[9px] tracking-[0.28em] uppercase">
            WIND TUNNEL
          </span>
          <ArrowDown className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-y-1" />
        </button>

        {/* Bottom-right: Headlight Blade Ignition Pill + Anodized Paint Swatch Selector */}
        <div
          data-hero-reveal
          className="flex flex-wrap items-center gap-2.5 self-start sm:gap-3 lg:self-auto"
        >
          {/* Headlight Blade Ignition Toggle Pill */}
          <button
            type="button"
            role="switch"
            aria-checked={headlightsOn}
            onClick={() => setHeadlightsOn((prev) => !prev)}
            className={[
              "group relative flex cursor-pointer items-center gap-3 rounded-full border px-4 py-2.5 backdrop-blur-2xl transition-all duration-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]",
              headlightsOn
                ? "border-[#A9CCFF]/45 bg-[#101828]/82 shadow-[0_14px_40px_rgba(0,0,0,0.6),0_0_26px_rgba(110,168,255,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]"
                : "border-white/12 bg-[#0B0D12]/74 shadow-[0_18px_46px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.1)] hover:border-white/24 hover:bg-[#11141C]/82",
            ].join(" ")}
          >
            {/* Sculpted LED light-blade icon indicator */}
            <span
              aria-hidden="true"
              className="relative flex h-5 w-7 items-center justify-center"
            >
              <svg
                viewBox="0 0 28 16"
                fill="none"
                className="h-4 w-7 overflow-visible"
              >
                <path
                  d="M2 12.5L16.5 10.5L26 3.5"
                  stroke={headlightsOn ? "#FFFFFF" : "#7E8490"}
                  strokeWidth={headlightsOn ? "2.1" : "1.5"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="transition-all duration-300"
                  style={{
                    filter: headlightsOn
                      ? "drop-shadow(0 0 6px rgba(130, 192, 255, 0.95))"
                      : "none",
                  }}
                />
                <path
                  d="M4 14.5L17 13.3"
                  stroke={headlightsOn ? "#A9CCFF" : "#5B606B"}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  className="transition-all duration-300"
                />
              </svg>
            </span>

            <span className="flex flex-col text-left">
              <span className="font-mono text-[9px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                LIGHT BLADES
              </span>
              <span
                className={[
                  "font-mono text-[11px] font-medium tracking-[0.14em] uppercase transition-colors",
                  headlightsOn ? "text-[#EAF3FF]" : "text-[#EDE8DF]/85",
                ].join(" ")}
              >
                {headlightsOn ? "IGNITED" : "IGNITE DRL"}
              </span>
            </span>
          </button>

          {/* Anodized Paint Swatch Pill */}
          <div
            role="radiogroup"
            aria-label="Quick studio finish selector"
            className="relative flex items-center justify-between gap-4 rounded-full border border-white/12 bg-[#0B0D12]/74 px-4 py-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/24 to-transparent"
            />

            <div className="flex flex-col pr-1">
              <span className="font-mono text-[9px] tracking-[0.24em] text-[#A8ADB8] uppercase">
                LACQUER · {activePaint.code}
              </span>
              <span className="font-sans text-xs font-medium tracking-[0.04em] text-[#EDE8DF] sm:text-sm">
                {activePaint.name}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {PAINT_FINISHES.map((paint) => {
                const selected = paint.id === paintId;
                return (
                  <button
                    key={paint.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={paint.name}
                    title={paint.name}
                    onClick={() => setPaintId(paint.id)}
                    className={[
                      "group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-transform duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]",
                      selected
                        ? "scale-110 ring-1 ring-[#EDE8DF] ring-offset-2 ring-offset-[#0B0D12]"
                        : "opacity-80 hover:scale-105 hover:opacity-100",
                    ].join(" ")}
                  >
                    <span
                      className="h-6 w-6 rounded-full border border-white/22 shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_2px_6px_rgba(0,0,0,0.6)]"
                      style={{ background: paint.swatchBackground }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
