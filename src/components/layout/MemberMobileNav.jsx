import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Shield, LogOut } from "lucide-react";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { brandAsset } from "@/lib/brandAssets";

// Tabs shown in the floating pill; everything else lives in the menu sheet.
const primaryPaths = ["/dashboard", "/payments", "/savings", "/profile"];

export default function MemberMobileNav({ navItems }) {
  const location = useLocation();
  const { logout } = useMemberSession();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const primary = primaryPaths
    .map((path) => navItems.find((n) => n.path === path))
    .filter(Boolean);

  const renderTab = ({ path, icon: Icon, label }) => {
    const active = location.pathname === path;
    return (
      <Link
        key={path}
        to={path}
        aria-current={active ? "page" : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
          active ? "text-primary" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
        <span className="text-[10px] font-semibold leading-tight">{label}</span>
      </Link>
    );
  };

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Menu sheet */}
      {open && (
        <div
          className="lg:hidden fixed inset-x-2 z-40 max-h-[calc(100vh-10rem)] overflow-y-auto rounded-2xl border border-border bg-card p-3 shadow-2xl"
          style={{ top: "calc(4.75rem + env(safe-area-inset-top))" }}
        >
          <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/50 p-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-white p-1">
              <img
                src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
                alt="Inkomo Cover Plan"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Inkomo Cover Plan</p>
              <p className="text-xs text-muted-foreground">Member portal</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="ml-auto flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="mb-1 mt-4 px-2 text-[11px] font-semibold uppercase tracking-widest text-primary">
            Member portal
          </p>
          <div className="space-y-0.5">
            {navItems.map(({ path, icon: Icon, label }) => {
              const active = location.pathname === path;
              return (
                <Link
                  key={path}
                  to={path}
                  className={`flex items-center gap-3 rounded-xl px-2 py-3 text-sm font-medium transition-colors ${
                    active ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted"
                  }`}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  {label}
                </Link>
              );
            })}
          </div>

          <p className="mb-1 mt-4 px-2 text-[11px] font-semibold uppercase tracking-widest text-primary">
            Information
          </p>
          <div className="space-y-0.5">
            <Link
              to="/privacy-centre"
              className="flex items-center gap-3 rounded-xl px-2 py-3 text-sm font-medium text-foreground hover:bg-muted"
            >
              <Shield className="w-5 h-5 flex-shrink-0" />
              Privacy Centre
            </Link>
            <button
              onClick={logout}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-sm font-medium text-foreground hover:bg-muted"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Floating pill nav */}
      <nav
        className="lg:hidden fixed inset-x-0 z-50"
        style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <div className="relative mx-auto w-[calc(100%-1.5rem)] max-w-md rounded-full border border-border bg-card shadow-2xl">
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="absolute left-1/2 top-0 flex h-14 w-14 -translate-x-1/2 -translate-y-[55%] items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl shadow-primary/40 ring-4 ring-card transition-transform active:scale-95"
          >
            {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
          <div className="grid grid-cols-5 items-center px-1 py-2">
            {primary.slice(0, 2).map(renderTab)}
            <span aria-hidden className="h-10" />
            {primary.slice(2).map(renderTab)}
          </div>
        </div>
      </nav>
    </>
  );
}
