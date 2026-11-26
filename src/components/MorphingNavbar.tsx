"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { getAeroMode } from "@/lib/corsa-data";
import { useCorsa } from "./CorsaProvider";

interface NavItem {
  id: string;
  label: string;
  href: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: "design", label: "DESIGN", href: "#design" },
  { id: "aero", label: "AERO", href: "#aero" },
  { id: "atelier", label: "ATELIER", href: "#atelier" },
  { id: "reserve", label: "RESERVE", href: "#reserve" },
] as const;

interface PillMetrics {
  left: number;
  width: number;
  visible: boolean;
}

export function MorphingNavbar() {
  const { aeroMode, subscribeScroll, scrollTo, prefersReducedMotion } =
    useCorsa();
  const activeAero = getAeroMode(aeroMode);

  const [activeId, setActiveId] = useState<string>("design");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [pill, setPill] = useState<PillMetrics>({
    left: 0,
    width: 0,
    visible: false,
  });

  const navListRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const targetId = hoveredId ?? activeId;

  const syncPill = useCallback((id: string) => {
    const container = navListRef.current;
    const el = itemRefs.current[id];
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    setPill({
      left: elRect.left - containerRect.left,
      width: elRect.width,
      visible: true,
    });
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => syncPill(targetId));
    return () => window.cancelAnimationFrame(raf);
  }, [targetId, isScrolled, syncPill]);

  useEffect(() => {
    const handleResize = () => syncPill(hoveredId ?? activeId);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [activeId, hoveredId, syncPill]);

  useEffect(() => {
    const unsubscribe = subscribeScroll(({ progress, scroll }) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
      const nextScrolled = scroll > 64;
      setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
    });
    return unsubscribe;
  }, [subscribeScroll]);

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) =>
      document.getElementById(item.id)
    ).filter((el): el is HTMLElement => el !== null);

    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visibleEntries[0]?.target.id) {
          setActiveId(visibleEntries[0].target.id);
        }
      },
      {
        rootMargin: "-35% 0px -45% 0px",
        threshold: [0.1, 0.25, 0.5, 0.75],
      }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const handleMagneticMove = (
    e: React.MouseEvent<HTMLButtonElement>,
    id: string
  ) => {
    if (prefersReducedMotion) return;
    const btn = itemRefs.current[id];
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    btn.style.transform = `translate3d(${(relX * 7).toFixed(2)}px, ${(relY * 4.5).toFixed(2)}px, 0)`;
  };

  const handleMagneticLeave = (id: string) => {
    const btn = itemRefs.current[id];
    if (btn) {
      btn.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-4 sm:px-6 sm:pt-5"
      aria-label="Primary studio navigation"
    >
      <nav
        className={[
          "pointer-events-auto relative flex items-center justify-between gap-2 overflow-hidden rounded-full border transition-all duration-500 ease-out",
          "max-w-[calc(100vw-24px)] backdrop-blur-2xl",
          isScrolled
            ? "border-white/14 bg-[#0D0F14]/86 px-2.5 py-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] sm:gap-4 sm:px-3.5"
            : "border-white/10 bg-[#12141A]/68 px-3 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] sm:gap-6 sm:px-4",
        ].join(" ")}
      >
        {/* Specular top rim glint */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />

        {/* Brand emblem */}
        <button
          type="button"
          onClick={() => scrollTo(0)}
          className="group flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-2 py-1 text-left transition-colors hover:text-[#EDE8DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6EA8FF]"
          aria-label="Return to CORSA 01 top"
        >
          <span className="relative flex h-5 w-5 items-center justify-center rounded-full border border-white/15 bg-white/[0.04]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EDE8DF] transition-transform duration-300 group-hover:scale-125" />
          </span>
          <span className="font-display text-[11px] font-medium tracking-[0.26em] text-[#EDE8DF] sm:text-xs">
            CORSA
            <span className="ml-1 font-mono text-[10px] tracking-[0.14em] text-[#A8ADB8]">
              01
            </span>
          </span>
        </button>

        {/* Center magnetic nav pills */}
        <div
          ref={navListRef}
          onMouseLeave={() => setHoveredId(null)}
          className="relative flex items-center gap-0.5 sm:gap-1"
        >
          {/* Sliding specular highlight pill */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 rounded-full border border-white/14 bg-gradient-to-b from-white/[0.13] to-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_20px_rgba(110,168,255,0.12)] transition-all duration-300 ease-out"
            style={{
              left: `${pill.left}px`,
              width: `${pill.width}px`,
              opacity: pill.visible ? 1 : 0,
            }}
          />

          {NAV_ITEMS.map((item) => {
            const isSelected = activeId === item.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  itemRefs.current[item.id] = node;
                }}
                type="button"
                onClick={() => scrollTo(item.href)}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseMove={(e) => handleMagneticMove(e, item.id)}
                onMouseLeave={() => handleMagneticLeave(item.id)}
                className={[
                  "relative z-10 cursor-pointer rounded-full px-2.5 py-1.5 font-mono text-[10px] tracking-[0.18em] transition-colors duration-200 will-change-transform sm:px-3.5 sm:text-[11px] sm:tracking-[0.22em]",
                  isSelected
                    ? "text-[#EDE8DF]"
                    : "text-[#A8ADB8] hover:text-[#EDE8DF]",
                ].join(" ")}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Live active aero drag readout */}
        <button
          type="button"
          onClick={() => scrollTo("#aero")}
          title={`Active Aero Mode: ${activeAero.name} (${activeAero.cd.toFixed(3)} Cd)`}
          className="hidden shrink-0 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] text-[#EDE8DF] transition-colors hover:border-white/20 hover:bg-white/[0.06] md:flex"
        >
          <span
            className="h-1.5 w-1.5 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: activeAero.accentHex,
              boxShadow: `0 0 10px ${activeAero.accentHex}`,
            }}
          />
          <span className="tabular-nums">{activeAero.cd.toFixed(3)} Cd</span>
        </button>

        {/* Scroll progress hairline along bottom inner edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 bottom-0 h-[1.5px] overflow-hidden rounded-full bg-white/[0.06]"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#EDE8DF]/70 via-[#6EA8FF] to-[#F59E0B]"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </nav>
    </header>
  );
}
