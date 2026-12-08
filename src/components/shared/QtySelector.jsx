import React from "react";
import { Minus, Plus } from "lucide-react";

export default function QtySelector({ value, onChange, min = 0, max = 99, size = "sm" }) {
  const qty = value || 0;
  const btnCls = size === "sm"
    ? "h-6 w-6 rounded-md border border-input flex items-center justify-center hover:bg-muted disabled:opacity-40 disabled:pointer-events-none"
    : "h-8 w-8 rounded-md border border-input flex items-center justify-center hover:bg-muted disabled:opacity-40 disabled:pointer-events-none";
  const iconCls = size === "sm" ? "w-3 h-3" : "w-4 h-4";
  return (
    <div className="flex items-center gap-1 flex-shrink-0">
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange(Math.max(min, qty - 1)); }}
        className={btnCls}
        disabled={qty <= min}
      >
        <Minus className={iconCls} />
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums">{qty}×</span>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange(Math.min(max, qty + 1)); }}
        className={btnCls}
        disabled={qty >= max}
      >
        <Plus className={iconCls} />
      </button>
    </div>
  );
}