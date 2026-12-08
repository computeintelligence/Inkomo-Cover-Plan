import React, { useState, useEffect } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/api/supabaseClient";
import { brandAsset } from "@/lib/brandAssets";

// Per-branch portal passwords. Head office (no branchId) is opened by the super
// admin password only.
const BRANCH_PASSWORDS = {
  durban: "Qeeh!DBN",
};

// Super admin password — opens all branches
const SUPER_ADMIN_PASSWORD = "Admin2026";

// Supabase accounts that back the portal sessions. Branch accounts use the branch
// password with a trailing "!" so it satisfies the provider's minimum length,
// while the password people type stays exactly the same as before.
const ADMIN_EMAIL = "admin@inkomocoverplan.co.za";
const branchEmail = (branchId) => `${branchId}@inkomocoverplan.co.za`;

const passwordFor = (branchId) => (branchId && BRANCH_PASSWORDS[branchId]) || "Qeeh!";
const sessionKeyFor = (branchId) =>
  branchId ? `inkomo_portal_unlocked_${branchId}` : "inkomo_portal_unlocked";

export default function AppPasswordGate({ children, branchId }) {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  // Check session — locked again on every new session (tab close / browser reopen)
  useEffect(() => {
    const ok = sessionStorage.getItem(sessionKeyFor(branchId)) === "1";
    setUnlocked(ok);
  }, [branchId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const isSuper = password === SUPER_ADMIN_PASSWORD;
    const isBranch = !!branchId && password === passwordFor(branchId);
    if (!isSuper && !isBranch) {
      setError(true);
      setPassword("");
      return;
    }
    setBusy(true);
    try {
      await db.auth.signIn(
        isSuper ? ADMIN_EMAIL : branchEmail(branchId),
        isSuper ? SUPER_ADMIN_PASSWORD : `${password}!`
      );
      sessionStorage.setItem(sessionKeyFor(branchId), "1");
      setUnlocked(true);
      setError(false);
    } catch {
      setError(true);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  if (unlocked) return children;

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-br from-primary via-primary to-primary/80 flex flex-col items-center justify-center px-6">
      <div className="mb-8 text-center">
        <div className="flex items-center justify-center mb-4">
          <div className="bg-white rounded-2xl p-3 shadow-xl">
            <img
              src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
              alt="Inkomo Cover Plan"
              className="h-20 w-auto object-contain"
            />
          </div>
        </div>
        <h1 className="text-white font-display text-2xl font-bold mb-1">Inkomo Cover Plan</h1>
        <p className="text-white/60 text-sm uppercase tracking-wider font-medium">Portal Access</p>
      </div>

      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-sm">
        <div className="flex items-center justify-center mb-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <Lock className="w-6 h-6 text-primary" />
          </div>
        </div>
        <h2 className="text-lg font-bold text-center text-foreground mb-1">Password Required</h2>
        <p className="text-sm text-muted-foreground text-center mb-6">
          Enter the portal password to continue.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(false); }}
            autoFocus
            className={error ? "border-destructive focus-visible:ring-destructive" : ""}
          />
          {error && (
            <p className="text-xs text-destructive text-center">Incorrect password. Please try again.</p>
          )}
          <Button type="submit" className="w-full" size="lg" disabled={busy}>
            {busy ? "Signing in…" : "Unlock Portal"}
          </Button>
        </form>
      </div>

      <p className="text-white/40 text-xs mt-8">A product of Idlelo Livestock</p>
    </div>
  );
}
