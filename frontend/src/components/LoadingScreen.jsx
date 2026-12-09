"use client";

import { Zap } from "lucide-react";

export default function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#ECECE9]">
      <div className="relative flex items-center justify-center">
        {/* Soft pulsing burnt-orange aura */}
        <span className="absolute h-24 w-24 animate-ping rounded-full bg-[#E85D3F]/20" />
        {/* Rotating dual-tone ring */}
        <span className="h-16 w-16 animate-spin rounded-full border-[3px] border-[#E85D3F]/20 border-t-[#E85D3F] border-r-[#242426]" />
        {/* Center brand badge */}
        <span className="absolute flex h-10 w-10 items-center justify-center rounded-full bg-[#E85D3F] text-white shadow-md">
          <Zap className="h-5 w-5 animate-pulse" />
        </span>
      </div>
    </main>
  );
}
