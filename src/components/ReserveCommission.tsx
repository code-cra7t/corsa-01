"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, Check, Copy, X } from "lucide-react";
import {
  AERO_MODES,
  ATELIER_LOCATIONS,
  BASE_PRICE_USD,
  CABIN_TRIMS,
  LEDGER_SPECS,
  PAINT_FINISHES,
  buildCommissionCode,
  computeAeroTelemetry,
  formatUsd,
  getAeroMode,
  getCabinTrim,
  getDriveMode,
  getPaintFinish,
} from "@/lib/corsa-data";
import { useCorsa } from "./CorsaProvider";

const AVAILABLE_CHASSIS_SLOTS = [14, 27, 42, 49] as const;

interface ReservationRecord {
  referenceId: string;
  fullName: string;
  email: string;
  atelierCity: string;
  atelierAddress: string;
  format: "in-person" | "digital";
  buildCode: string;
  createdAt: string;
}

export function ReserveCommission() {
  const {
    paintId,
    setPaintId,
    trimId,
    setTrimId,
    aeroMode,
    setAeroMode,
    driveMode,
    windSpeed,
    chassisSlot,
    setChassisSlot,
    prefersReducedMotion,
    scrollTo,
    setScrollLocked,
  } = useCorsa();

  const paint = getPaintFinish(paintId);
  const trim = getCabinTrim(trimId);
  const aero = getAeroMode(aeroMode);
  const drive = getDriveMode(driveMode);
  const aeroTelemetry = useMemo(
    () => computeAeroTelemetry(aero, windSpeed),
    [aero, windSpeed]
  );

  const buildCode = buildCommissionCode(paint, chassisSlot);
  const totalCommission = BASE_PRICE_USD + paint.price + trim.price;

  const [copied, setCopied] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [atelierId, setAtelierId] = useState<string>(ATELIER_LOCATIONS[0].id);
  const [viewingFormat, setViewingFormat] = useState<"in-person" | "digital">(
    "in-person"
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ReservationRecord | null>(
    null
  );

  const reserveBtnRef = useRef<HTMLButtonElement | null>(null);

  const selectedAtelier =
    ATELIER_LOCATIONS.find((loc) => loc.id === atelierId) ??
    ATELIER_LOCATIONS[0];

  // Lock Lenis cleanly while the slide-over commission drawer is open
  useEffect(() => {
    setScrollLocked(drawerOpen);
    return () => {
      setScrollLocked(false);
    };
  }, [drawerOpen, setScrollLocked]);

  // Close drawer cleanly on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  const plainTextSpec = useMemo(() => {
    return [
      "CORSA 01 — MODENA SPECIFICATION DOSSIER",
      "---------------------------------------",
      `Build Code        : ${buildCode}`,
      `Chassis Plaque    : #${String(chassisSlot).padStart(3, "0")} / 050`,
      `Powertrain        : 1,040 PS Tri-Motor · 1,380 Nm`,
      `Architecture      : 900V Solid-State · 118 kWh Carbon Tub`,
      `Acceleration      : 2.1 s (0-100 km/h) · 340 km/h Vmax`,
      `Range             : 740 km WLTP`,
      `Exterior Lacquer  : ${paint.name} (${paint.finishType}) — ${paint.priceLabel}`,
      `Cabin Trim        : ${trim.name} (${trim.materialNote}) — ${trim.priceLabel}`,
      `Active Aero       : ${aero.name} (${aero.cd.toFixed(3)} Cd · ${aero.wingAngleLabel} · ${aeroTelemetry.downforceKg} kg @ ${windSpeed} km/h)`,
      `Drive Calibration : ${drive.name} (${drive.powerPs} PS)`,
      `Estimated Total   : ${formatUsd(totalCommission)} USD`,
      `Atelier Delivery  : Q4 2027 · Modena Hand-Built`,
    ].join("\n");
  }, [
    buildCode,
    chassisSlot,
    paint,
    trim,
    aero,
    aeroTelemetry.downforceKg,
    windSpeed,
    drive,
    totalCommission,
  ]);

  const handleCopySpec = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plainTextSpec);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = plainTextSpec;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleMagneticMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (prefersReducedMotion || !reserveBtnRef.current) return;
    const rect = reserveBtnRef.current.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width - 0.5;
    const ry = (e.clientY - rect.top) / rect.height - 0.5;
    reserveBtnRef.current.style.transform = `translate3d(${(rx * 10).toFixed(2)}px, ${(ry * 6).toFixed(2)}px, 0)`;
  };

  const handleMagneticLeave = () => {
    if (reserveBtnRef.current) {
      reserveBtnRef.current.style.transform = "translate3d(0px, 0px, 0)";
    }
  };

  const handleSubmitReservation = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setFormError("Please enter your full name for the private dossier.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError("Please provide a valid private email address.");
      return;
    }

    setFormError(null);
    const refSuffix = String(chassisSlot).padStart(3, "0");
    setConfirmation({
      referenceId: `MOD-27-${paint.code.slice(0, 3)}-${refSuffix}`,
      fullName: trimmedName,
      email: trimmedEmail,
      atelierCity: selectedAtelier.city,
      atelierAddress: selectedAtelier.address,
      format: viewingFormat,
      buildCode,
      createdAt: new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    });
  };

  return (
    <section
      id="reserve"
      className="relative w-full overflow-hidden bg-[#090A0D] pt-24 sm:pt-32"
    >
      {/* Swiss-Italian Museum Hairline Specification Ledger */}
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        {/* Editorial Dossier Header */}
        <div className="flex flex-col justify-between gap-6 pb-10 sm:flex-row sm:items-end sm:pb-12">
          <div>
            <span className="block font-mono text-[10px] tracking-[0.28em] text-[#A8ADB8] uppercase">
              ACT IV · MODENA SPECIFICATION LEDGER
            </span>
            <h2 className="mt-2.5 font-display text-3xl font-light tracking-[0.16em] text-[#EDE8DF] uppercase sm:text-5xl">
              COMMISSION DOSSIER
            </h2>
          </div>

          <div className="flex flex-col items-start sm:items-end">
            <span className="font-mono text-[10px] tracking-[0.24em] text-[#A8ADB8]/80 uppercase">
              LIVE BUILD CODE
            </span>
            <span className="mt-1 font-mono text-lg font-medium tracking-[0.16em] text-[#EDE8DF] tabular-nums sm:text-xl">
              {buildCode}
            </span>
          </div>
        </div>

        {/* Pure 1px Hairline Specification Rows — Zero Boxed Cards */}
        <div className="divide-y divide-white/10 border-y border-white/10">
          {/* Core Engineering Rows 01–04 */}
          {LEDGER_SPECS.map((spec) => (
            <div
              key={spec.id}
              className="grid grid-cols-1 gap-2 py-5 transition-colors hover:bg-white/[0.015] sm:grid-cols-12 sm:items-baseline sm:gap-4 sm:py-6"
            >
              <div className="flex items-baseline gap-4 sm:col-span-4">
                <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                  {spec.index}
                </span>
                <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                  {spec.label}
                </span>
              </div>
              <div className="font-display text-lg font-light tracking-[0.06em] text-[#EDE8DF] sm:col-span-4 sm:text-xl">
                {spec.primaryValue}
              </div>
              <div className="font-sans text-xs leading-relaxed text-[#A8ADB8]/85 sm:col-span-4 sm:text-right">
                {spec.secondaryDetail}
              </div>
            </div>
          ))}

          {/* Row 05 — Live Exterior Lacquer with Inline Swatch Refinement */}
          <div className="grid grid-cols-1 gap-3 py-5 transition-colors hover:bg-white/[0.015] sm:grid-cols-12 sm:items-center sm:gap-4 sm:py-6">
            <div className="flex items-baseline gap-4 sm:col-span-4">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                05
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                EXTERIOR LACQUER
              </span>
            </div>
            <div className="flex items-center gap-3 sm:col-span-4">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                style={{ background: paint.swatchBackground }}
              />
              <span className="font-display text-lg font-light tracking-[0.05em] text-[#EDE8DF] sm:text-xl">
                {paint.name}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-4 sm:justify-end">
              <div
                role="radiogroup"
                aria-label="Select exterior lacquer in dossier"
                className="flex items-center gap-2"
              >
                {PAINT_FINISHES.map((p) => {
                  const selected = p.id === paintId;
                  return (
                    <button
                      key={`ledger-${p.id}`}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={p.name}
                      title={p.name}
                      onClick={() => setPaintId(p.id)}
                      className={[
                        "flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-transform",
                        selected
                          ? "scale-110 ring-1 ring-[#EDE8DF] ring-offset-2 ring-offset-[#090A0D]"
                          : "opacity-65 hover:scale-105 hover:opacity-100",
                      ].join(" ")}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-white/25"
                        style={{ background: p.swatchBackground }}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-[11px] tracking-[0.14em] text-[#A8ADB8] tabular-nums">
                {paint.priceLabel}
              </span>
            </div>
          </div>

          {/* Row 06 — Inline Hairline Cabin Trim Selector */}
          <div className="grid grid-cols-1 gap-3 py-5 transition-colors hover:bg-white/[0.015] sm:grid-cols-12 sm:items-center sm:gap-4 sm:py-6">
            <div className="flex items-baseline gap-4 sm:col-span-4">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                06
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                CABIN TRIM
              </span>
            </div>

            <div className="sm:col-span-8">
              <div
                role="radiogroup"
                aria-label="Cabin upholstery trim"
                className="flex flex-wrap items-center gap-x-6 gap-y-2.5 sm:justify-end"
              >
                {CABIN_TRIMS.map((option) => {
                  const selected = option.id === trimId;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setTrimId(option.id)}
                      className={[
                        "group relative flex cursor-pointer items-center gap-2 pb-1 font-sans text-sm tracking-[0.04em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]",
                        selected
                          ? "text-[#EDE8DF]"
                          : "text-[#A8ADB8]/65 hover:text-[#EDE8DF]",
                      ].join(" ")}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: option.gripPrimary }}
                      />
                      <span>{option.shortName}</span>
                      <span
                        aria-hidden="true"
                        className={[
                          "absolute inset-x-0 bottom-0 h-px transition-all duration-300",
                          selected ? "bg-[#EDE8DF]" : "bg-transparent",
                        ].join(" ")}
                      />
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 font-mono text-[10px] tracking-[0.14em] text-[#A8ADB8]/75 sm:text-right">
                {trim.materialNote} · {trim.priceLabel}
              </p>
            </div>
          </div>

          {/* Row 07 — Active Aero Calibration */}
          <div className="grid grid-cols-1 gap-3 py-5 transition-colors hover:bg-white/[0.015] sm:grid-cols-12 sm:items-center sm:gap-4 sm:py-6">
            <div className="flex items-baseline gap-4 sm:col-span-4">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                07
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                ACTIVE AERO
              </span>
            </div>
            <div className="flex items-baseline gap-2.5 sm:col-span-4">
              <span
                className="font-display text-lg font-light tracking-[0.05em] tabular-nums sm:text-xl"
                style={{ color: aero.accentHex }}
              >
                {aero.cd.toFixed(3)} Cd
              </span>
              <span className="font-mono text-[10px] tracking-[0.16em] text-[#A8ADB8] uppercase">
                {aero.wingAngleLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-4 sm:justify-end">
              {AERO_MODES.map((m) => {
                const selected = m.id === aeroMode;
                return (
                  <button
                    key={`ledger-aero-${m.id}`}
                    type="button"
                    onClick={() => setAeroMode(m.id)}
                    className={[
                      "relative cursor-pointer pb-0.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-colors",
                      selected
                        ? "text-[#EDE8DF]"
                        : "text-[#A8ADB8]/55 hover:text-[#EDE8DF]",
                    ].join(" ")}
                  >
                    {m.name}
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-px transition-colors"
                      style={{
                        backgroundColor: selected ? m.accentHex : "transparent",
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 08 — Selectable Chassis Plaque Number */}
          <div className="grid grid-cols-1 gap-3 py-5 transition-colors hover:bg-white/[0.015] sm:grid-cols-12 sm:items-center sm:gap-4 sm:py-6">
            <div className="flex items-baseline gap-4 sm:col-span-4">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                08
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                CHASSIS PLAQUE
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-5 sm:col-span-5">
              {AVAILABLE_CHASSIS_SLOTS.map((slot) => {
                const selected = slot === chassisSlot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setChassisSlot(slot)}
                    className={[
                      "relative cursor-pointer pb-1 font-mono text-sm tracking-[0.16em] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]",
                      selected
                        ? "text-[#EDE8DF]"
                        : "text-[#A8ADB8]/55 hover:text-[#EDE8DF]",
                    ].join(" ")}
                  >
                    #{String(slot).padStart(3, "0")}
                    <span
                      aria-hidden="true"
                      className={[
                        "absolute inset-x-0 bottom-0 h-px transition-all",
                        selected ? "bg-[#EDE8DF]" : "bg-transparent",
                      ].join(" ")}
                    />
                  </button>
                );
              })}
            </div>

            <div className="font-mono text-[10px] tracking-[0.18em] text-[#A8ADB8]/75 uppercase sm:col-span-3 sm:text-right">
              4 OF 50 AVAILABLE
            </div>
          </div>

          {/* Row 09 — Commission Total & Delivery Window */}
          <div className="grid grid-cols-1 gap-2 py-6 sm:grid-cols-12 sm:items-baseline sm:gap-4 sm:py-7">
            <div className="flex items-baseline gap-4 sm:col-span-4">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/55 tabular-nums">
                09
              </span>
              <span className="font-mono text-[11px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                ESTIMATED COMMISSION
              </span>
            </div>
            <div className="font-display text-3xl font-light tracking-[0.04em] text-[#EDE8DF] tabular-nums sm:col-span-4">
              {formatUsd(totalCommission)}
            </div>
            <div className="font-mono text-[10px] tracking-[0.18em] text-[#A8ADB8]/80 uppercase sm:col-span-4 sm:text-right">
              Q4 2027 · MODENA HAND-BUILT
            </div>
          </div>
        </div>

        {/* Minimalist Ledger Action Row: Copy Specification + Magnetic Reserve Private Viewing */}
        <div className="mt-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleCopySpec}
            className="group flex cursor-pointer items-center gap-2.5 border-b border-white/25 pb-2 font-mono text-[11px] tracking-[0.22em] text-[#EDE8DF]/90 uppercase transition-colors hover:border-[#EDE8DF] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#58A67E]" />
                <span className="text-[#8AE0B2]">Specification Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#A8ADB8] transition-colors group-hover:text-[#EDE8DF]" />
                <span>Copy Specification</span>
              </>
            )}
          </button>

          {/* Sculptural Magnetic Private Viewing Trigger */}
          <button
            ref={reserveBtnRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
            className="group flex cursor-pointer items-center gap-4 rounded-full bg-[#EDE8DF] px-7 py-4 font-mono text-xs font-medium tracking-[0.22em] text-[#090A0D] uppercase shadow-[0_18px_50px_rgba(237,232,223,0.14)] transition-[background-color,box-shadow,transform] duration-200 ease-out will-change-transform hover:bg-white hover:shadow-[0_20px_55px_rgba(237,232,223,0.24)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6EA8FF]"
          >
            <span>Reserve Private Viewing</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        </div>
      </div>

      {/* Slide-Over Private Commission Drawer (Locks Lenis cleanly while open) */}
      <div
        aria-hidden={!drawerOpen}
        className={[
          "fixed inset-0 z-[70] transition-opacity duration-400",
          drawerOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        ].join(" ")}
      >
        {/* Dark frosted darkroom scrim */}
        <div
          onClick={() => setDrawerOpen(false)}
          className="absolute inset-0 bg-[#040507]/78 backdrop-blur-md"
        />

        {/* Right Slide-Over Panel */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Private Viewing Commission Drawer"
          data-lenis-prevent
          className={[
            "absolute top-0 right-0 flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-white/12 bg-[#0A0C10] shadow-[-28px_0_90px_rgba(0,0,0,0.85)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
            drawerOpen ? "translate-x-0" : "translate-x-full",
          ].join(" ")}
        >
          {/* Flush Edge-to-Edge Configured Coupe Strip Header */}
          <div className="relative aspect-[16/8] w-full shrink-0 overflow-hidden border-b border-white/10 bg-[#07080B]">
            <Image
              src={paint.image}
              alt={`Configured CORSA 01 ${buildCode} in ${paint.name}`}
              fill
              sizes="(max-width: 640px) 100vw, 512px"
              className="object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0A0C10] via-[#0A0C10]/25 to-[#0A0C10]/60"
            />

            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close commission drawer"
              className="absolute top-5 right-5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-[#090A0D]/75 text-[#EDE8DF] backdrop-blur-xl transition-colors hover:border-white/40 hover:bg-[#090A0D]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="absolute right-6 bottom-4 left-6 flex items-end justify-between gap-4">
              <div>
                <span className="block font-mono text-[9px] tracking-[0.26em] text-[#A8ADB8] uppercase">
                  MODENA PRIVATE COMMISSION
                </span>
                <p className="mt-0.5 font-mono text-base font-medium tracking-[0.16em] text-[#EDE8DF]">
                  {buildCode}
                </p>
              </div>
              <span className="font-mono text-xs tracking-[0.12em] text-[#EDE8DF]/90 tabular-nums">
                {formatUsd(totalCommission)}
              </span>
            </div>
          </div>

          {/* Drawer Interior */}
          <div className="flex flex-1 flex-col justify-between p-6 sm:p-8">
            {confirmation ? (
              <div className="flex flex-1 flex-col justify-between gap-8">
                <div>
                  <span className="font-mono text-[10px] tracking-[0.26em] text-[#8AE0B2] uppercase">
                    ALLOCATION DOSSIER REGISTERED
                  </span>
                  <h3 className="mt-2 font-display text-2xl font-light tracking-[0.12em] text-[#EDE8DF] uppercase sm:text-3xl">
                    PRIVATE VIEWING RESERVED
                  </h3>
                  <p className="mt-3 font-sans text-sm leading-relaxed text-[#A8ADB8]">
                    Thank you,{" "}
                    <span className="text-[#EDE8DF]">
                      {confirmation.fullName}
                    </span>
                    . Your Modena commissioning director at our{" "}
                    <span className="text-[#EDE8DF]">
                      {confirmation.atelierCity}
                    </span>{" "}
                    salon has reserved build{" "}
                    <span className="font-mono text-[#6EA8FF]">
                      {confirmation.buildCode}
                    </span>{" "}
                    and dispatched your private invitation to{" "}
                    <span className="text-[#EDE8DF]">{confirmation.email}</span>
                    .
                  </p>

                  {/* Hairline Confirmation Summary */}
                  <dl className="mt-8 divide-y divide-white/10 border-y border-white/10 font-mono text-xs">
                    <div className="flex items-center justify-between py-3.5">
                      <dt className="text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                        REFERENCE
                      </dt>
                      <dd className="text-[#EDE8DF]">
                        {confirmation.referenceId}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-3.5">
                      <dt className="text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                        BUILD CODE
                      </dt>
                      <dd className="text-[#6EA8FF]">
                        {confirmation.buildCode}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-3.5">
                      <dt className="text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                        SALON
                      </dt>
                      <dd className="text-right text-[#EDE8DF]">
                        {confirmation.atelierCity} ·{" "}
                        {confirmation.atelierAddress}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-3.5">
                      <dt className="text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                        FORMAT
                      </dt>
                      <dd className="text-[#EDE8DF] uppercase">
                        {confirmation.format === "in-person"
                          ? "In-Person Salon"
                          : "Private Digital Spec"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-3.5">
                      <dt className="text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase">
                        DATE
                      </dt>
                      <dd className="text-[#A8ADB8]">
                        {confirmation.createdAt}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-6">
                  <button
                    type="button"
                    onClick={handleCopySpec}
                    className="flex cursor-pointer items-center gap-2 border-b border-white/25 pb-1.5 font-mono text-[11px] tracking-[0.2em] text-[#EDE8DF] uppercase transition-colors hover:border-white"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#58A67E]" />
                        <span className="text-[#8AE0B2]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Dossier</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setConfirmation(null)}
                      className="cursor-pointer font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8] uppercase transition-colors hover:text-[#EDE8DF]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="cursor-pointer rounded-full bg-[#EDE8DF] px-6 py-3 font-mono text-[11px] font-medium tracking-[0.2em] text-[#090A0D] uppercase transition-colors hover:bg-white"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitReservation}
                noValidate
                className="flex flex-1 flex-col justify-between gap-8"
              >
                <div className="space-y-7">
                  <div>
                    <h3 className="font-display text-2xl font-light tracking-[0.12em] text-[#EDE8DF] uppercase">
                      PRIVATE SALON VIEWING
                    </h3>
                    <p className="mt-1.5 font-mono text-[10px] tracking-[0.16em] text-[#A8ADB8] uppercase">
                      {paint.shortName} · {trim.shortName} · {aero.cd.toFixed(3)} Cd
                    </p>
                  </div>

                  {/* Swiss Hairline Underline Inputs */}
                  <div className="space-y-6">
                    <div>
                      <label
                        htmlFor="drawer-collector-name"
                        className="block font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase"
                      >
                        COLLECTOR NAME
                      </label>
                      <input
                        id="drawer-collector-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Lorenzo Conti"
                        className="mt-2 w-full border-b border-white/18 bg-transparent pb-2.5 font-sans text-base text-[#EDE8DF] placeholder:text-[#A8ADB8]/35 transition-colors focus:border-[#EDE8DF] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="drawer-collector-email"
                        className="block font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase"
                      >
                        PRIVATE EMAIL
                      </label>
                      <input
                        id="drawer-collector-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="l.conti@atelier.ch"
                        className="mt-2 w-full border-b border-white/18 bg-transparent pb-2.5 font-sans text-base text-[#EDE8DF] placeholder:text-[#A8ADB8]/35 transition-colors focus:border-[#EDE8DF] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Hairline Salon City Selector */}
                  <div>
                    <span className="block font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                      SALON CITY
                    </span>
                    <div className="mt-3 divide-y divide-white/10 border-y border-white/10">
                      {ATELIER_LOCATIONS.map((loc) => {
                        const selected = loc.id === atelierId;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => setAtelierId(loc.id)}
                            className={[
                              "flex w-full cursor-pointer items-center justify-between py-3 text-left transition-colors",
                              selected
                                ? "text-[#EDE8DF]"
                                : "text-[#A8ADB8]/65 hover:text-[#EDE8DF]",
                            ].join(" ")}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={[
                                  "h-1.5 w-1.5 rounded-full transition-all",
                                  selected
                                    ? "bg-[#EDE8DF] shadow-[0_0_10px_#EDE8DF]"
                                    : "bg-white/15",
                                ].join(" ")}
                              />
                              <span className="font-sans text-sm tracking-[0.04em]">
                                {loc.city}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] tracking-[0.12em] text-[#A8ADB8]/80">
                              {loc.address}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Consultation Format Hairline Tabs */}
                  <div>
                    <span className="block font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase">
                      SESSION FORMAT
                    </span>
                    <div className="mt-3 flex items-center gap-7">
                      {(
                        [
                          { id: "in-person", label: "In-Person Salon" },
                          { id: "digital", label: "Private Digital Spec" },
                        ] as const
                      ).map((opt) => {
                        const selected = viewingFormat === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setViewingFormat(opt.id)}
                            className={[
                              "relative cursor-pointer pb-1.5 font-mono text-[11px] tracking-[0.18em] uppercase transition-colors",
                              selected
                                ? "text-[#EDE8DF]"
                                : "text-[#A8ADB8]/60 hover:text-[#EDE8DF]",
                            ].join(" ")}
                          >
                            {opt.label}
                            <span
                              aria-hidden="true"
                              className={[
                                "absolute inset-x-0 bottom-0 h-px transition-all",
                                selected ? "bg-[#6EA8FF]" : "bg-transparent",
                              ].join(" ")}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="border-l-2 border-[#F59E0B] pl-3 font-mono text-[11px] text-[#FCD34D]"
                    >
                      {formError}
                    </p>
                  )}
                </div>

                <div className="space-y-3 border-t border-white/10 pt-6">
                  <button
                    type="submit"
                    className="group flex w-full cursor-pointer items-center justify-between rounded-full bg-[#EDE8DF] px-6 py-4 font-mono text-xs font-medium tracking-[0.22em] text-[#090A0D] uppercase transition-colors hover:bg-white"
                  >
                    <span>Confirm Private Viewing</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </button>
                  <p className="text-center font-mono text-[9px] tracking-[0.2em] text-[#A8ADB8]/65 uppercase">
                    CONFIDENTIAL MODENA ALLOCATION · NO PAYMENT REQUIRED
                  </p>
                </div>
              </form>
            )}
          </div>
        </aside>
      </div>

      {/* Ultra-Clean Architectural Footer + Giant Cropped CORSA 01 Watermark */}
      <footer className="relative mt-24 border-t border-white/[0.08] bg-[#07080B] pt-12 sm:mt-32">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-5 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[10px] tracking-[0.26em] text-[#EDE8DF] uppercase">
              CORSA AUTOMOBILI · MODENA ATELIER
            </span>
            <span className="font-mono text-[10px] tracking-[0.18em] text-[#A8ADB8]/65">
              44°38′49″N 10°55′30″E · ELECTRIC GRAND TOURER SERIES 01
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6 font-mono text-[10px] tracking-[0.22em] text-[#A8ADB8] uppercase">
            {[
              { label: "DESIGN", href: "#design" },
              { label: "AERO", href: "#aero" },
              { label: "ATELIER", href: "#atelier" },
              { label: "RESERVE", href: "#reserve" },
            ].map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => scrollTo(link.href)}
                className="cursor-pointer transition-colors hover:text-[#EDE8DF]"
              >
                {link.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-[#A8ADB8]/80 uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EDE8DF]/50" />
            <span>Crafted by Arceun</span>
          </div>
        </div>

        {/* Giant Cropped Architectural Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative mt-8 w-full overflow-hidden select-none sm:mt-10"
        >
          <p className="font-display w-full translate-y-[24%] bg-gradient-to-b from-[#EDE8DF]/[0.12] via-[#EDE8DF]/[0.05] to-transparent bg-clip-text text-center text-[clamp(4.4rem,18.2vw,19.5rem)] leading-[0.82] font-light tracking-[0.18em] whitespace-nowrap text-transparent uppercase">
            CORSA 01
          </p>
        </div>
      </footer>
    </section>
  );
}
