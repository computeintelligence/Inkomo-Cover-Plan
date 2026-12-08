import React, { useEffect, useState } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, Beef, CreditCard, User, ChevronLeft, Banknote, PiggyBank, LogOut, Shield, Truck } from "lucide-react";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { brandAsset } from "@/lib/brandAssets";
import MemberMobileNav from "@/components/layout/MemberMobileNav";

const navItems = [
  { path: "/dashboard", icon: LayoutDashboard, label: "Home" },
  { path: "/payments", icon: Banknote, label: "Payments" },
  { path: "/savings", icon: PiggyBank, label: "Savings" },
  { path: "/livestock", icon: Beef, label: "Market" },
  { path: "/delivery", icon: Truck, label: "Delivery" },
  { path: "/card", icon: CreditCard, label: "My Card" },
  { path: "/profile", icon: User, label: "Profile" },
];

const rootPaths = navItems.map((n) => n.path);

export default function MemberLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isChildRoute = !rootPaths.includes(location.pathname);
  const { memberProfile, logout } = useMemberSession();
  const [sidebarHovered, setSidebarHovered] = useState(false);

  // Guard: must have a phone-based member session
  useEffect(() => {
    if (!memberProfile) {
      navigate("/member-login", { replace: true });
    }
  }, [memberProfile]);

  return (
    <div className="min-h-screen bg-background flex">
      {/* Desktop sidebar */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className={`hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-all duration-200 ${
          sidebarHovered ? "w-64" : "w-14"
        }`}
      >
        <div className="flex w-64 flex-col h-full">
          <div className="flex min-h-[64px] items-center gap-3 border-b border-sidebar-border p-3">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-white p-1">
              <img
                src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
                alt="Inkomo Cover Plan"
                className="h-7 w-auto object-contain"
              />
            </div>
            <span
              className={`whitespace-nowrap text-sm font-semibold transition-opacity duration-150 ${
                sidebarHovered ? "opacity-100" : "opacity-0"
              }`}
            >
              Inkomo Member
            </span>
          </div>

          <nav className="flex-1 min-h-0 space-y-0.5 overflow-y-auto p-2">
            {navItems.map(({ path, icon: Icon, label }) => {
              const active = location.pathname === path;
              return (
                <Link
                  key={path}
                  to={path}
                  title={label}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-sidebar-accent text-sidebar-primary"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  }`}
                >
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  <span
                    className={`whitespace-nowrap transition-opacity duration-150 ${
                      sidebarHovered ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    {label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="space-y-0.5 border-t border-sidebar-border p-2">
            <Link
              to="/privacy-centre"
              title="Privacy Centre"
              className="flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <Shield className="w-5 h-5 flex-shrink-0" />
              <span
                className={`whitespace-nowrap transition-opacity duration-150 ${
                  sidebarHovered ? "opacity-100" : "opacity-0"
                }`}
              >
                Privacy Centre
              </span>
            </Link>
            <button
              onClick={logout}
              title="Sign Out"
              className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <LogOut className="w-5 h-5 flex-shrink-0" />
              <span
                className={`whitespace-nowrap transition-opacity duration-150 ${
                  sidebarHovered ? "opacity-100" : "opacity-0"
                }`}
              >
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-14">
        {/* Mobile header — safe area top */}
        <header
          className="lg:hidden sticky top-0 z-30 bg-primary px-4 text-primary-foreground shadow-md"
          style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))", paddingBottom: "0.75rem" }}
        >
          <div className="mx-auto flex max-w-lg items-center gap-3">
            {isChildRoute && (
              <button
                onClick={() => navigate(-1)}
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
                aria-label="Go back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="bg-white rounded-lg p-1 flex items-center justify-center">
              <img
                src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
                alt="Inkomo Cover Plan"
                className="h-9 w-auto object-contain"
              />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Link
                to="/privacy-centre"
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
                aria-label="Privacy Centre"
                title="Privacy Centre"
              >
                <Shield className="w-4 h-4" />
              </Link>
              <button
                onClick={logout}
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
                aria-label="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Content — clears the mobile pill nav */}
        <main className="mx-auto w-full max-w-lg px-4 py-4 pb-[calc(8rem_+_env(safe-area-inset-bottom))] lg:max-w-6xl lg:px-8 lg:py-8 lg:pb-10">
          {isChildRoute && (
            <button
              onClick={() => navigate(-1)}
              className="mb-4 hidden items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground lg:inline-flex"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          )}
          <Outlet />
        </main>
      </div>

      {/* Mobile floating nav + menu sheet */}
      <MemberMobileNav navItems={navItems} />
    </div>
  );
}
