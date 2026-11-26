"use client";

import React from "react";
import { CorsaProvider } from "./CorsaProvider";
import { MorphingNavbar } from "./MorphingNavbar";
import { HeroStudio } from "./HeroStudio";
import { WindTunnelAero } from "./WindTunnelAero";
import { AtelierConfigurator } from "./AtelierConfigurator";
import { ReserveCommission } from "./ReserveCommission";

export function CorsaExperience() {
  return (
    <CorsaProvider>
      <div className="relative min-h-screen w-full overflow-x-clip bg-[#090A0D] text-[#EDE8DF] selection:bg-[#6EA8FF]/30 selection:text-[#EDE8DF]">
        <MorphingNavbar />
        <main>
          <HeroStudio />
          <WindTunnelAero />
          <AtelierConfigurator />
          <ReserveCommission />
        </main>
      </div>
    </CorsaProvider>
  );
}
