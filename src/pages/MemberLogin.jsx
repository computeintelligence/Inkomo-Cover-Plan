import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Leaf, ShoppingCart, Users, Phone, UserPlus, LogIn, Loader2, AlertCircle, FileText } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRANCH_LIST } from "@/lib/branches";
import ConsentGate from "@/components/popia/ConsentGate";
import { getActivePrivacyPolicy, logPopiaAudit } from "@/lib/popiaAudit";
import { createMemberProfile, loginWithPhone, phoneIsRegistered } from "@/lib/phoneLookup";
import { brandAsset } from "@/lib/brandAssets";

export default function MemberLogin() {
  const { login } = useMemberSession();
  const navigate = useNavigate();
  const [tab, setTab] = useState("login"); // "login" | "signup"

  // Login state
  const [phone, setPhone] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Sign up state
  const [signupForm, setSignupForm] = useState({ full_name: "", phone: "", branch: "" });
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [consent, setConsent] = useState({ allAccepted: false, readPolicy: false, consentProcessing: false, consentCommunication: false });

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const profile = await loginWithPhone(phone);
      if (profile) {
        login(profile);
        navigate("/dashboard");
      } else {
        setLoginError("No account found with this phone number. Please sign up or contact your branch.");
      }
    } catch (err) {
      setLoginError("We couldn't check that number right now. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    if (!signupForm.full_name.trim() || !signupForm.phone.trim() || !signupForm.branch) {
      setSignupError("Please fill in all fields.");
      return;
    }
    setSignupLoading(true);
    setSignupError("");
    try {
      // Check if phone already registered
      const existing = await phoneIsRegistered(signupForm.phone);
      if (existing) {
        setSignupError("This phone number is already registered. Please log in.");
        setSignupLoading(false);
        return;
      }

      // Create new member profile
      const profile = await createMemberProfile({
        full_name: signupForm.full_name.trim(),
        phone: signupForm.phone.trim(),
        branch: signupForm.branch,
        status: "pending",
        plan: "none",
        plans: [],
      });

      // Record POPIA consent
      try {
        const policy = await getActivePrivacyPolicy();
        await db.entities.PopiaConsent.create({
          member_profile_id: profile.id,
          member_name: profile.full_name,
          member_phone: profile.phone,
          branch: profile.branch,
          read_privacy_policy: consent.readPolicy,
          consent_processing: consent.consentProcessing,
          consent_communication: consent.consentCommunication,
          accepted_at: new Date().toISOString(),
          ip_address: "client",
          device: navigator.userAgent || "unknown",
          policy_version: policy?.version || "1.0",
          status: "active",
        });
        await logPopiaAudit({
          action: "consent_given",
          entity_type: "PopiaConsent",
          entity_id: profile.id,
          user_email: profile.phone,
          user_role: "member",
          new_value: { policy_version: policy?.version || "1.0" },
        });
      } catch { /* consent recording must not block registration */ }

      login(profile);
      navigate("/dashboard");
    } catch (err) {
      setSignupError("Failed to create account. Please try again.");
    } finally {
      setSignupLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary via-primary to-primary/80 flex flex-col items-center justify-center px-6 py-10">
      {/* Logo */}
      <div className="mb-6 text-center">
        <div className="flex items-center justify-center mb-4">
          <div className="bg-white rounded-2xl p-3 shadow-xl">
            <img
              src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
              alt="Inkomo Cover Plan"
              className="h-20 w-auto object-contain"
            />
          </div>
        </div>
        <h1 className="text-white font-display text-2xl font-bold mb-0.5">Inkomo Cover Plan</h1>
        <p className="text-white/60 text-xs uppercase tracking-wider font-medium">Member Portal</p>
      </div>

      {/* Tab switcher */}
      <div className="flex bg-white/15 rounded-xl p-1 mb-4 w-full max-w-sm">
        <button
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 ${tab === "login" ? "bg-white text-primary shadow" : "text-white/80 hover:text-white"}`}
          onClick={() => { setTab("login"); setLoginError(""); }}
        >
          <LogIn className="w-3.5 h-3.5" /> Login
        </button>
        <button
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 ${tab === "signup" ? "bg-white text-primary shadow" : "text-white/80 hover:text-white"}`}
          onClick={() => { setTab("signup"); setSignupError(""); }}
        >
          <UserPlus className="w-3.5 h-3.5" /> Sign Up
        </button>
      </div>

      <Card className="w-full max-w-sm shadow-2xl">
        <CardContent className="p-6">
          {tab === "login" ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold mb-0.5">Welcome back</h2>
                <p className="text-xs text-muted-foreground">Enter your registered phone number to sign in.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type="tel"
                    placeholder="e.g. 0821234567"
                    className="pl-9"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>
              {loginError && (
                <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}
              <Button type="submit" className="w-full bg-primary" disabled={loginLoading || !phone.trim()}>
                {loginLoading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <LogIn className="w-4 h-4 mr-1" />}
                Sign In
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                No account yet?{" "}
                <button type="button" className="text-primary font-semibold underline" onClick={() => setTab("signup")}>
                  Sign up here
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold mb-0.5">Create Account</h2>
                <p className="text-xs text-muted-foreground">Register to access your member portal.</p>
              </div>
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  placeholder="Your full name"
                  value={signupForm.full_name}
                  onChange={(e) => setSignupForm({ ...signupForm, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type="tel"
                    placeholder="e.g. 0821234567"
                    className="pl-9"
                    value={signupForm.phone}
                    onChange={(e) => setSignupForm({ ...signupForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Select value={signupForm.branch} onValueChange={(v) => setSignupForm({ ...signupForm, branch: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select your branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {BRANCH_LIST.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {signupError && (
                <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span>{signupError}</span>
                </div>
              )}
              <ConsentGate onConsentChange={setConsent} />
              <Button type="submit" className="w-full bg-primary" disabled={signupLoading || !consent.allAccepted}>
                {signupLoading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <UserPlus className="w-4 h-4 mr-1" />}
                Create Account
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Already have an account?{" "}
                <button type="button" className="text-primary font-semibold underline" onClick={() => setTab("login")}>
                  Login here
                </button>
              </p>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Feature pills */}
      <div className="grid grid-cols-2 gap-2 w-full max-w-sm mt-5">
        {[
          { icon: Shield, label: "Funeral Cover" },
          { icon: Leaf, label: "Cow Benefit" },
          { icon: ShoppingCart, label: "Grocery Payout" },
          { icon: Users, label: "Family Cover" },
        ].map(({ icon: Icon, label }) => (
          <div key={label} className="flex items-center gap-2 bg-white/10 rounded-xl px-3 py-2">
            <Icon className="w-3.5 h-3.5 text-white/70 flex-shrink-0" />
            <span className="text-white/80 text-xs font-medium">{label}</span>
          </div>
        ))}
      </div>

      <p className="text-white/40 text-xs mt-6">A product of Idlelo Livestock</p>
      <a href="/privacy-policy" target="_blank" className="text-white/60 text-xs mt-1 flex items-center gap-1 hover:text-white">
        <FileText className="w-3 h-3" /> Privacy Policy
      </a>
    </div>
  );
}