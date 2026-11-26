"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  type AeroModeId,
  type DriveModeId,
  type PaintId,
  type TrimId,
} from "@/lib/corsa-data";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export interface ScrollTelemetry {
  progress: number;
  velocity: number;
  scroll: number;
}

type ScrollListener = (telemetry: ScrollTelemetry) => void;

interface CorsaContextValue {
  paintId: PaintId;
  setPaintId: (id: PaintId) => void;
  aeroMode: AeroModeId;
  setAeroMode: (mode: AeroModeId) => void;
  windSpeed: number;
  setWindSpeed: (speed: number) => void;
  trimId: TrimId;
  setTrimId: (id: TrimId) => void;
  driveMode: DriveModeId;
  setDriveMode: (mode: DriveModeId) => void;
  chassisSlot: number;
  setChassisSlot: (slot: number) => void;
  prefersReducedMotion: boolean;
  scrollTelemetryRef: React.RefObject<ScrollTelemetry>;
  subscribeScroll: (listener: ScrollListener) => () => void;
  scrollTo: (target: string | number) => void;
  setScrollLocked: (locked: boolean) => void;
}

const CorsaContext = createContext<CorsaContextValue | null>(null);

export function CorsaProvider({ children }: { children: React.ReactNode }) {
  const [paintId, setPaintId] = useState<PaintId>("chalk");
  const [aeroMode, setAeroMode] = useState<AeroModeId>("touring");
  const [windSpeed, setWindSpeed] = useState<number>(210);
  const [trimId, setTrimId] = useState<TrimId>("cognac");
  const [driveMode, setDriveMode] = useState<DriveModeId>("corsa");
  const [chassisSlot, setChassisSlot] = useState<number>(42);
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState<boolean>(false);

  const lenisRef = useRef<Lenis | null>(null);
  const isLockedRef = useRef<boolean>(false);
  const scrollTelemetryRef = useRef<ScrollTelemetry>({
    progress: 0,
    velocity: 0,
    scroll: 0,
  });
  const listenersRef = useRef<Set<ScrollListener>>(new Set());

  const subscribeScroll = useCallback((listener: ScrollListener) => {
    listenersRef.current.add(listener);
    listener(scrollTelemetryRef.current);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const notifyListeners = useCallback((telemetry: ScrollTelemetry) => {
    scrollTelemetryRef.current = telemetry;
    listenersRef.current.forEach((fn) => fn(telemetry));
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => {
      mediaQuery.removeEventListener("change", updatePreference);
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      const handleNativeScroll = () => {
        const docEl = document.documentElement;
        const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
        const scroll = window.scrollY;
        const progress = Math.min(1, Math.max(0, scroll / maxScroll));
        notifyListeners({ progress, velocity: 0, scroll });
        ScrollTrigger.update();
      };
      handleNativeScroll();
      window.addEventListener("scroll", handleNativeScroll, { passive: true });
      return () => {
        window.removeEventListener("scroll", handleNativeScroll);
      };
    }

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
    });
    lenisRef.current = lenis;

    if (isLockedRef.current) {
      lenis.stop();
    }

    const handleLenisScroll = (e: Lenis) => {
      const limit = Math.max(1, e.limit);
      const progress = Math.min(1, Math.max(0, e.scroll / limit));
      notifyListeners({
        progress,
        velocity: e.velocity,
        scroll: e.scroll,
      });
      ScrollTrigger.update();
    };

    lenis.on("scroll", handleLenisScroll);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const handleResize = () => {
      ScrollTrigger.refresh();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      gsap.ticker.remove(tick);
      lenis.off("scroll", handleLenisScroll);
      lenis.destroy();
      lenisRef.current = null;
      document.body.style.overflow = "";
    };
  }, [prefersReducedMotion, notifyListeners]);

  const setScrollLocked = useCallback((locked: boolean) => {
    isLockedRef.current = locked;
    if (locked) {
      lenisRef.current?.stop();
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
      lenisRef.current?.start();
    }
  }, []);

  const scrollTo = useCallback(
    (target: string | number) => {
      if (lenisRef.current && !prefersReducedMotion) {
        lenisRef.current.scrollTo(target, {
          duration: 1.25,
          easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        });
        return;
      }

      if (typeof target === "number") {
        window.scrollTo({
          top: target,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      } else {
        const el = document.querySelector(target);
        if (el) {
          el.scrollIntoView({
            behavior: prefersReducedMotion ? "auto" : "smooth",
            block: "start",
          });
        }
      }
    },
    [prefersReducedMotion]
  );

  const value = useMemo<CorsaContextValue>(
    () => ({
      paintId,
      setPaintId,
      aeroMode,
      setAeroMode,
      windSpeed,
      setWindSpeed,
      trimId,
      setTrimId,
      driveMode,
      setDriveMode,
      chassisSlot,
      setChassisSlot,
      prefersReducedMotion,
      scrollTelemetryRef,
      subscribeScroll,
      scrollTo,
      setScrollLocked,
    }),
    [
      paintId,
      aeroMode,
      windSpeed,
      trimId,
      driveMode,
      chassisSlot,
      prefersReducedMotion,
      subscribeScroll,
      scrollTo,
      setScrollLocked,
    ]
  );

  return (
    <CorsaContext.Provider value={value}>{children}</CorsaContext.Provider>
  );
}

export function useCorsa(): CorsaContextValue {
  const ctx = useContext(CorsaContext);
  if (!ctx) {
    throw new Error("useCorsa must be used inside CorsaProvider");
  }
  return ctx;
}
