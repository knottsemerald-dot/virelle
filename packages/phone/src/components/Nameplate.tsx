// The house nameplate: her mark and house name, deliberately unboxed.
import React from "react";
import type { Nameplate as Plate } from "../lib/nameplate";
import { cn } from "../lib/utils";

export function Nameplate({ plate, className }: { plate: Plate; className?: string }) {
  return (
    <div className={cn("inline-flex max-w-[370px] flex-col items-center justify-center gap-0", className)}>
      {plate.logo && <img src={plate.logo} alt="" className="relative z-0 h-14 w-[150px] shrink-0 scale-[3.5] object-contain drop-shadow-md" />}
      {plate.name && (
        <span className="relative z-10 -mt-6 max-w-[360px] truncate text-[58px] font-semibold leading-none tracking-[0.055em] drop-shadow-md" style={{ fontFamily: "var(--font-heading, inherit)" }}>
          {plate.name}
        </span>
      )}
    </div>
  );
}
