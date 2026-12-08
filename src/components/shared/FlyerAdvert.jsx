import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { brandAsset } from "@/lib/brandAssets";

const FLYER_IMAGE = brandAsset("1885e4391_WhatsAppImage2026-09-07at41712PM.jpeg");

/**
 * A dismissible digital advert showing the Inkomo flyer, scrolling
 * continuously from bottom to top. Once dismissed it stays hidden for the
 * current browser session.
 */
export default function FlyerAdvert() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem("inkomo_flyer_dismissed") === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (dismissed) sessionStorage.setItem("inkomo_flyer_dismissed", "1");
    } catch {
      /* ignore */
    }
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border-2 border-accent/60 shadow-xl bg-black">
      {/* Dismiss button */}
      <button
        onClick={() => setDismissed(true)}
        aria-label="Close advert"
        className="absolute top-2 right-2 z-20 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      {/* "Ad" tag */}
      <span className="absolute top-2 left-2 z-20 bg-accent text-accent-foreground text-[10px] font-bold uppercase px-2 py-0.5 rounded">
        Ad
      </span>

      {/* Scrolling window */}
      <div className="relative h-[320px] overflow-hidden sm:h-[380px]">
        <div className="inkomo-flyer-scroll flex flex-col items-center will-change-transform">
          <img
            src={FLYER_IMAGE}
            alt="Inkomo Plan Funeral Cover"
            className="w-full max-w-sm object-contain pointer-events-none select-none"
            draggable={false}
          />
          <img
            src={FLYER_IMAGE}
            alt="Inkomo Plan Funeral Cover"
            className="w-full max-w-sm object-contain pointer-events-none select-none"
            aria-hidden="true"
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
}