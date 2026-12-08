import React, { useState } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { db } from "@/api/supabaseClient";
import {
  LayoutDashboard,
  Users,
  FileText,
  Heart,
  BarChart3,
  Menu,
  X,
  LogOut,
  MapPin,
  Beef,
  PiggyBank,
  Wallet,
  Banknote,
  Shield,
  ShieldCheck,
  Truck,
  Table2,
  UserRound,
  UsersRound,
  Contact,
  ScrollText,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import { brandAsset } from "@/lib/brandAssets";
import { Button } from "@/components/ui/button";
import SmsFabButton from "@/components/shared/SmsFabButton";
import AppPasswordGate from "@/components/shared/AppPasswordGate";

const navItems = [
  { path: "/admin", icon: LayoutDashboard, label: "Dashboard" },
  { path: "/admin/branches", icon: MapPin, label: "Branches" },
  { path: "/admin/members", icon: Users, label: "All Members" },
  { path: "/admin/beneficiaries", icon: UsersRound, label: "Beneficiaries" },
  { path: "/admin/paying-members", icon: Table2, label: "Paying Members" },
  { path: "/admin/applicants", icon: UserRound, label: "Applicant Register" },
  { path: "/admin/agents", icon: Contact, label: "Agents & Commission" },
  { path: "/admin/inventory", icon: Beef, label: "Cattle Inventory" },
  { path: "/admin/delivery", icon: Truck, label: "Delivery Schedule" },
  { path: "/admin/claims", icon: FileText, label: "Claims" },
  { path: "/admin/benefits", icon: Heart, label: "Benefits" },
  { path: "/admin/stokvel", icon: PiggyBank, label: "Stokvel" },
  { path: "/admin/savings", icon: Wallet, label: "Savings & Credit" },
  { path: "/admin/payments", icon: Banknote, label: "Record Payment" },
  { path: "/admin/audit", icon: ScrollText, label: "Payment Audit" },
  { path: "/admin/whatsapp", icon: MessageCircle, label: "WhatsApp Channel" },
  { path: "/admin/reports", icon: BarChart3, label: "Reports" },
  { path: "/admin/popia", icon: Shield, label: "POPIA Compliance" },
  { path: "/admin/fsca", icon: ShieldCheck, label: "FSCA Compliance" },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const location = useLocation();

  const expanded = sidebarOpen || hovered;

  return (
    <AppPasswordGate>
    <div className="min-h-screen bg-background flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`fixed inset-y-0 left-0 z-[1100] bg-sidebar text-sidebar-foreground transition-all duration-200 overflow-hidden
          ${sidebarOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0"}
          ${hovered ? "lg:w-64" : "lg:w-14"}
        `}
      >
        <div className="flex flex-col h-full w-64">
          {/* Logo */}
          <div className="p-3 border-b border-sidebar-border flex items-center justify-between min-h-[64px]">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-lg p-1 flex-shrink-0 flex items-center justify-center w-9 h-9">
                <img
                  src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
                  alt="Inkomo"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <span className={`font-semibold text-sm text-sidebar-foreground whitespace-nowrap transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
                Inkomo Admin
              </span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                onClick={() => window.location.reload()}
                title="Refresh page"
                className="text-sidebar-foreground/60 hover:text-sidebar-foreground p-1.5 rounded-md hover:bg-sidebar-accent transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground p-1.5 rounded-md hover:bg-sidebar-accent transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
            {navItems.map(({ path, icon: Icon, label }) => {
              const active = location.pathname === path;
              return (
                <Link
                  key={path}
                  to={path}
                  onClick={() => setSidebarOpen(false)}
                  title={label}
                  className={`flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? "bg-sidebar-accent text-sidebar-primary"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  }`}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  <span className={`whitespace-nowrap transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Logout */}
          <div className="p-2 border-t border-sidebar-border">
            <button
              onClick={() => db.auth.logout()}
              title="Sign Out"
              className="flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground w-full transition-colors"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              <span className={`whitespace-nowrap transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}>
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main — offset by collapsed sidebar width on desktop */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-14">
        <header className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 flex items-center gap-3 lg:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-muted-foreground hover:text-foreground"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h2 className="font-semibold text-lg truncate">
            {navItems.find((n) => n.path === location.pathname)?.label || "Admin"}
          </h2>
        </header>
        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
      <SmsFabButton />
    </div>
    </AppPasswordGate>
  );
}