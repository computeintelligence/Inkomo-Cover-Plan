import React, { useState } from "react";
import { Outlet, Link, useLocation, useParams } from "react-router-dom";
import { db } from "@/api/supabaseClient";
import { LayoutDashboard, Users, Beef, ShoppingCart, Menu, X, LogOut, MapPin, RefreshCw, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRANCHES } from "@/lib/branches";
import SmsFabButton from "@/components/shared/SmsFabButton";
import AppPasswordGate from "@/components/shared/AppPasswordGate";
import { useAuth } from "@/lib/AuthContext";
import { brandAsset } from "@/lib/brandAssets";

export default function BranchLayout() {
  const { branchId } = useParams();
  return (
    <AppPasswordGate branchId={branchId}>
      <BranchShell branchId={branchId} />
    </AppPasswordGate>
  );
}

function BranchShell({ branchId }) {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const branch = BRANCHES[branchId];

  const navItems = [
    { path: `/branch-portal/${branchId}/dashboard`, icon: LayoutDashboard, label: "Dashboard" },
    { path: `/branch-portal/${branchId}/inventory`, icon: Beef, label: "Cattle Stock" },
    { path: `/branch-portal/${branchId}/pos`, icon: ShoppingCart, label: "Point of Sale" },
    { path: `/branch-portal/${branchId}/members`, icon: Users, label: "Members" },
    { path: `/branch-portal/${branchId}/beneficiaries`, icon: UsersRound, label: "Beneficiaries" },
  ];

  return (
    <div className="min-h-screen bg-background flex">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-sidebar text-sidebar-foreground transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="flex flex-col h-full">
          <div className="p-5 border-b border-sidebar-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="bg-white rounded-lg p-1">
                  <img src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")} alt="Inkomo Cover Plan" className="h-9 w-auto object-contain" />
                </div>
                <div className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-sidebar-primary" />
                  <p className="text-xs text-sidebar-primary">{branch?.label}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={() => window.location.reload()}
                  title="Refresh page"
                  className="text-sidebar-foreground/60 hover:text-sidebar-foreground p-1.5 rounded-md hover:bg-sidebar-accent transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground p-1.5 rounded-md hover:bg-sidebar-accent transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
            {navItems.map(({ path, icon: Icon, label }) => {
              const active = location.pathname === path;
              return (
                <Link key={path} to={path} onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active ? "bg-sidebar-accent text-sidebar-primary" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"}`}
                >
                  <Icon className="w-4 h-4" />{label}
                </Link>
              );
            })}
          </nav>

          <div className="p-3 border-t border-sidebar-border">
            <div className="px-3 py-2 mb-1">
              <p className="text-xs text-sidebar-foreground/50">{user?.full_name || branch?.label}</p>
              <p className="text-xs text-sidebar-primary capitalize">{user?.role?.replace("_", " ") || "branch operator"}</p>
            </div>
            <button onClick={() => db.auth.logout()} className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground w-full transition-colors">
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 flex items-center gap-3 lg:px-6">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-muted-foreground hover:text-foreground">
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-semibold text-sm">{branch?.label} Branch Portal</h2>
            {branch?.isHeadOffice && <p className="text-xs text-accent">Head Office</p>}
          </div>
          <div className="ml-auto">
            <Link to="/admin" className="text-xs text-muted-foreground hover:text-primary underline">← Admin Panel</Link>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
      <SmsFabButton />
    </div>
  );
}