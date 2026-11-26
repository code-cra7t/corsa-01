export type PaintId = "chalk" | "obsidian" | "moss" | "rosso";
export type AeroModeId = "touring" | "track" | "aerolock";
export type TrimId = "cognac" | "alcantara" | "nordic";
export type DriveModeId = "touring" | "corsa" | "track";

export interface PaintFinish {
  id: PaintId;
  name: string;
  shortName: string;
  code: string;
  finishType: string;
  image: string;
  price: number;
  priceLabel: string;
  accentHex: string;
  swatchBackground: string;
  ambientGlow: string;
  description: string;
}

export interface AeroModeConfig {
  id: AeroModeId;
  name: string;
  pillLabel: string;
  subLabel: string;
  code: string;
  cd: number;
  cl: number;
  downforceAt250: number;
  frontBalancePct: number;
  wingAngleLabel: string;
  wingAngleDeg: number;
  rideHeightMm: number;
  maxSpeedKmh: number;
  wltpKm: number;
  streamPrimaryRgb: [number, number, number];
  streamSecondaryRgb: [number, number, number];
  accentHex: string;
  turbulence: number;
  summary: string;
}

export interface CabinTrim {
  id: TrimId;
  name: string;
  shortName: string;
  code: string;
  materialNote: string;
  price: number;
  priceLabel: string;
  gripPrimary: string;
  gripSecondary: string;
  stitchHex: string;
  ambientHex: string;
  swatchStyle: "leather" | "alcantara" | "wool";
}

export interface DriveModeSpec {
  id: DriveModeId;
  name: string;
  powerPs: number;
  torqueNm: number;
  zeroToHundred: number;
  maxSimulatedKmh: number;
  torqueSplit: [number, number]; // Front / Rear %
  accentHex: string;
  glowRgba: string;
  chassisLabel: string;
  vectorBias: string;
}

export interface LedgerSpecRow {
  id: string;
  index: string;
  label: string;
  primaryValue: string;
  secondaryDetail: string;
}

export interface AtelierLocation {
  id: string;
  city: string;
  address: string;
  timezone: string;
}

export const BASE_PRICE_USD = 248000;
export const FRONTAL_AREA_M2 = 2.18;
export const AIR_DENSITY_KG_M3 = 1.225;
export const STUDIO_IMAGE_WIDTH = 1376;
export const STUDIO_IMAGE_HEIGHT = 568;

export const PAINT_FINISHES: readonly PaintFinish[] = [
  {
    id: "chalk",
    name: "Warm Chalk Pearl",
    shortName: "Warm Chalk",
    code: "CHALK",
    finishType: "Satin Mineral Pearl",
    image: "/art/car-chalk.jpg",
    price: 0,
    priceLabel: "Atelier Standard",
    accentHex: "#EDE8DF",
    swatchBackground:
      "radial-gradient(circle at 30% 28%, #FAF7F2 0%, #DFD8CC 42%, #ABA396 78%, #696359 100%)",
    ambientGlow: "rgba(237, 232, 223, 0.22)",
    description:
      "Four-stage liquid mineral alabaster suspended over fine mica flake for monolithic concrete light reflection.",
  },
  {
    id: "obsidian",
    name: "Forged Obsidian",
    shortName: "Forged Obsidian",
    code: "OBSDN",
    finishType: "Liquid Stealth Metallic",
    image: "/art/car-obsidian.jpg",
    price: 8400,
    priceLabel: "+$8,400",
    accentHex: "#A8ADB8",
    swatchBackground:
      "radial-gradient(circle at 30% 26%, #646B78 0%, #2B2F38 40%, #14171D 76%, #07080B 100%)",
    ambientGlow: "rgba(168, 173, 184, 0.2)",
    description:
      "Micro-flaked basalt metallic lacquer engineered to sharpen every shoulder crease under darkroom grazing light.",
  },
  {
    id: "moss",
    name: "British Racing Moss",
    shortName: "British Moss",
    code: "MOSS",
    finishType: "Satin Heritage Emerald",
    image: "/art/car-moss.jpg",
    price: 11200,
    priceLabel: "+$11,200",
    accentHex: "#58A67E",
    swatchBackground:
      "radial-gradient(circle at 30% 28%, #5D9C79 0%, #24573D 45%, #113021 78%, #081810 100%)",
    ambientGlow: "rgba(88, 166, 126, 0.24)",
    description:
      "Low-sheen botanical emerald grounded in deep graphite undertone, paying homage to endurance GT bloodlines.",
  },
  {
    id: "rosso",
    name: "Rosso Corsa",
    shortName: "Rosso Corsa",
    code: "ROSSO",
    finishType: "Triple-Coat Italian Scarlet",
    image: "/art/car-rosso.jpg",
    price: 12800,
    priceLabel: "+$12,800",
    accentHex: "#E04842",
    swatchBackground:
      "radial-gradient(circle at 30% 26%, #F26C63 0%, #B72420 44%, #6D1110 78%, #340707 100%)",
    ambientGlow: "rgba(224, 72, 66, 0.26)",
    description:
      "Hand-sanded Modena crimson clearcoat infused with translucent ruby glass micro-spheres for deep studio luminosity.",
  },
] as const;

export const AERO_MODES: readonly AeroModeConfig[] = [
  {
    id: "touring",
    name: "Touring",
    pillLabel: "TOURING · 0.188 Cd",
    subLabel: "Laminar Grand Touring",
    code: "AERO-T",
    cd: 0.188,
    cl: 0.14,
    downforceAt250: 115,
    frontBalancePct: 45,
    wingAngleLabel: "0.0° Flush",
    wingAngleDeg: 0,
    rideHeightMm: 118,
    maxSpeedKmh: 310,
    wltpKm: 740,
    streamPrimaryRgb: [224, 236, 250],
    streamSecondaryRgb: [130, 178, 245],
    accentHex: "#DDE8F6",
    turbulence: 0.1,
    summary:
      "Active shutters sealed, flush rear aero deck, and laminar wheel-arch curtains maximize continent-crossing efficiency.",
  },
  {
    id: "track",
    name: "Track",
    pillLabel: "TRACK · +340kg Downforce",
    subLabel: "High-Downforce Apex",
    code: "AERO-X",
    cd: 0.242,
    cl: 0.48,
    downforceAt250: 340,
    frontBalancePct: 41,
    wingAngleLabel: "+14.5° Active",
    wingAngleDeg: 14.5,
    rideHeightMm: 94,
    maxSpeedKmh: 320,
    wltpKm: 615,
    streamPrimaryRgb: [110, 168, 255],
    streamSecondaryRgb: [56, 189, 248],
    accentHex: "#6EA8FF",
    turbulence: 0.3,
    summary:
      "Venturi underbody strakes open, dual-element rear wing deploys to +14.5°, and ride height drops 24 mm for relentless apex grip.",
  },
  {
    id: "aerolock",
    name: "Aero-Lock",
    pillLabel: "AERO-LOCK · 340 km/h",
    subLabel: "Low-Drag Slipstream",
    code: "AERO-V",
    cd: 0.179,
    cl: 0.22,
    downforceAt250: 195,
    frontBalancePct: 47,
    wingAngleLabel: "-3.5° DRS Slip",
    wingAngleDeg: -3.5,
    rideHeightMm: 88,
    maxSpeedKmh: 340,
    wltpKm: 690,
    streamPrimaryRgb: [245, 158, 11],
    streamSecondaryRgb: [253, 224, 130],
    accentHex: "#F59E0B",
    turbulence: 0.16,
    summary:
      "Chassis locks 30 mm lower into ground effect while rear plane trims to -3.5° DRS slip, slicing drag to 0.179 Cd at 340 km/h.",
  },
] as const;

export const CABIN_TRIMS: readonly CabinTrim[] = [
  {
    id: "cognac",
    name: "Cognac Saddle Leather",
    shortName: "Cognac Saddle",
    code: "COG",
    materialNote: "Full-aniline Tuscan hide · Open-pore smoked walnut",
    price: 6500,
    priceLabel: "+$6,500",
    gripPrimary: "#8E4B28",
    gripSecondary: "#5A2D16",
    stitchHex: "#E8A670",
    ambientHex: "#E08E4B",
    swatchStyle: "leather",
  },
  {
    id: "alcantara",
    name: "Charcoal Alcantara",
    shortName: "Charcoal Alcantara",
    code: "ALC",
    materialNote: "Perforated motorsport suede · Satin twill carbon",
    price: 0,
    priceLabel: "Included",
    gripPrimary: "#272A32",
    gripSecondary: "#17191F",
    stitchHex: "#6EA8FF",
    ambientHex: "#6EA8FF",
    swatchStyle: "alcantara",
  },
  {
    id: "nordic",
    name: "Nordic Bone Wool",
    shortName: "Nordic Bone",
    code: "NRD",
    materialNote: "Tailored Kvadrat mineral wool · Brushed titanium",
    price: 5200,
    priceLabel: "+$5,200",
    gripPrimary: "#C9C2B6",
    gripSecondary: "#8E877B",
    stitchHex: "#F5F2EB",
    ambientHex: "#EDE8DF",
    swatchStyle: "wool",
  },
] as const;

export const DRIVE_MODES: readonly DriveModeSpec[] = [
  {
    id: "touring",
    name: "Touring",
    powerPs: 760,
    torqueNm: 980,
    zeroToHundred: 2.8,
    maxSimulatedKmh: 245,
    torqueSplit: [38, 62],
    accentHex: "#EDE8DF",
    glowRgba: "rgba(237, 232, 223, 0.35)",
    chassisLabel: "COMFORT DAMPER",
    vectorBias: "LINEAR AWD",
  },
  {
    id: "corsa",
    name: "Corsa",
    powerPs: 940,
    torqueNm: 1210,
    zeroToHundred: 2.3,
    maxSimulatedKmh: 308,
    torqueSplit: [30, 70],
    accentHex: "#6EA8FF",
    glowRgba: "rgba(110, 168, 255, 0.45)",
    chassisLabel: "ACTIVE ROLL STABILIZED",
    vectorBias: "DYNAMIC YAW +",
  },
  {
    id: "track",
    name: "Track",
    powerPs: 1040,
    torqueNm: 1380,
    zeroToHundred: 2.1,
    maxSimulatedKmh: 340,
    torqueSplit: [24, 76],
    accentHex: "#F59E0B",
    glowRgba: "rgba(245, 158, 11, 0.48)",
    chassisLabel: "RACE LOCK -30MM",
    vectorBias: "TRI-VECTOR OVERBOOST",
  },
] as const;

export const LEDGER_SPECS: readonly LedgerSpecRow[] = [
  {
    id: "powertrain",
    index: "01",
    label: "POWERTRAIN",
    primaryValue: "1,040 PS Tri-Motor",
    secondaryDetail:
      "Dual rear axial-flux + decoupled front drive · 1,380 Nm · 1,000 Hz torque vectoring",
  },
  {
    id: "architecture",
    index: "02",
    label: "ARCHITECTURE",
    primaryValue: "900V Solid-State",
    secondaryDetail:
      "118 kWh structural carbon battery tub · 420 kW DC · 10–80% in 11 min",
  },
  {
    id: "acceleration",
    index: "03",
    label: "ACCELERATION",
    primaryValue: "2.1 s · 0–100 km/h",
    secondaryDetail:
      "0–200 km/h in 5.8 s · 340 km/h Vmax · Carbon-ceramic rotors",
  },
  {
    id: "range",
    index: "04",
    label: "RANGE",
    primaryValue: "740 km WLTP",
    secondaryDetail:
      "14.9 kWh / 100 km · Dual-source waste-heat recovery · Laminar underbody",
  },
] as const;

export const ATELIER_LOCATIONS: readonly AtelierLocation[] = [
  {
    id: "milan",
    city: "Milan",
    address: "Via Brera 28 · Private Courtyard",
    timezone: "CET",
  },
  {
    id: "zurich",
    city: "Zurich",
    address: "Talstrasse 82 · Glass Vault",
    timezone: "CET",
  },
  {
    id: "tokyo",
    city: "Tokyo",
    address: "Minami-Aoyama 5-7 · Concrete Studio",
    timezone: "JST",
  },
  {
    id: "monterey",
    city: "Monterey",
    address: "Quail Lodge · Commissioning Pavilion",
    timezone: "PST",
  },
] as const;

export function getPaintFinish(id: PaintId): PaintFinish {
  return PAINT_FINISHES.find((p) => p.id === id) ?? PAINT_FINISHES[0];
}

export function getAeroMode(id: AeroModeId): AeroModeConfig {
  return AERO_MODES.find((m) => m.id === id) ?? AERO_MODES[0];
}

export function getCabinTrim(id: TrimId): CabinTrim {
  return CABIN_TRIMS.find((t) => t.id === id) ?? CABIN_TRIMS[0];
}

export function getDriveMode(id: DriveModeId): DriveModeSpec {
  return DRIVE_MODES.find((d) => d.id === id) ?? DRIVE_MODES[0];
}

export interface AeroPhysicsTelemetry {
  downforceKg: number;
  frontDownforceKg: number;
  rearDownforceKg: number;
  dragForceN: number;
  aeroPowerKw: number;
  windMs: number;
}

export function computeAeroTelemetry(
  mode: AeroModeConfig,
  windSpeedKmh: number
): AeroPhysicsTelemetry {
  const speedRatio = windSpeedKmh / 250;
  const downforceKg = Math.round(mode.downforceAt250 * speedRatio * speedRatio);
  const frontDownforceKg = Math.round(
    (downforceKg * mode.frontBalancePct) / 100
  );
  const rearDownforceKg = Math.max(0, downforceKg - frontDownforceKg);

  const windMs = windSpeedKmh / 3.6;
  const dragForceN =
    0.5 * AIR_DENSITY_KG_M3 * mode.cd * FRONTAL_AREA_M2 * windMs * windMs;
  const aeroPowerKw = (dragForceN * windMs) / 1000;

  return {
    downforceKg,
    frontDownforceKg,
    rearDownforceKg,
    dragForceN: Math.round(dragForceN),
    aeroPowerKw: Math.round(aeroPowerKw * 10) / 10,
    windMs: Math.round(windMs * 10) / 10,
  };
}

export function buildCommissionCode(
  paint: PaintFinish,
  slotNumber: number
): string {
  const padded = String(slotNumber).padStart(3, "0");
  return `CRS-01-${paint.code}-${padded}`;
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}
