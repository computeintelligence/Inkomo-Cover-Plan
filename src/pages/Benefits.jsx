import React from "react";
import { db } from "@/api/supabaseClient";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PLANS, formatCurrency, ADMIN_FEE, getMemberPlans } from "@/lib/plans";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { Check, Crown, Leaf, ShoppingCart, Loader2, Carrot, Beef, X, PiggyBank, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const planIcons = {
  plan_1: Leaf,
  plan_2: Crown,
  plan_3: ShoppingCart,
  plan_4: Carrot,
  plan_5: Beef,
  pack_pensioner: Crown,
  pack_family: Users,
};

export default function Benefits() {
  const queryClient = useQueryClient();
  const { memberProfile: sessionProfile, updateProfile } = useMemberSession();
  const { profile: authProfile } = useMemberProfile();
  const profile = sessionProfile || authProfile;

  // The profile we save against (session for phone login, linked entity for platform-auth members)
  const linkedProfile = profile;

  // Active plan ids from plans array (falls back to legacy single plan)
  const activePlanIds = getMemberPlans(profile).map((p) => p.id);

  const savePlans = useMutation({
    mutationFn: async ({ planId, action }) => {
      if (!linkedProfile) {
        throw new Error("Please create your profile first via the Profile page.");
      }

      // Compute new plans array
      let currentPlans = Array.isArray(linkedProfile.plans) && linkedProfile.plans.length > 0
        ? [...linkedProfile.plans]
        : linkedProfile.plan && linkedProfile.plan !== "none"
          ? [linkedProfile.plan]
          : [];

      if (action === "add" && !currentPlans.includes(planId)) {
        currentPlans.push(planId);
      } else if (action === "remove") {
        currentPlans = currentPlans.filter((id) => id !== planId);
      }

      // Keep legacy `plan` field in sync with the first selected plan (or none)
      const legacyPlan = currentPlans.length > 0 ? currentPlans[0] : "none";

      // First-time joining: set join date + waiting period
      const wasEmpty = !linkedProfile.plan || linkedProfile.plan === "none";
      const joinDate = wasEmpty && currentPlans.length > 0
        ? new Date().toISOString().split("T")[0]
        : linkedProfile.join_date;
      const waitingEnd = wasEmpty && currentPlans.length > 0
        ? (() => { const d = new Date(); d.setMonth(d.getMonth() + 6); return d.toISOString().split("T")[0]; })()
        : linkedProfile.waiting_period_end;

      const updated = await db.entities.MemberProfile.update(linkedProfile.id, {
        plans: currentPlans,
        plan: legacyPlan,
        status: currentPlans.length > 0 ? "active" : "pending",
        join_date: joinDate,
        waiting_period_end: waitingEnd,
      });

      // Keep phone-login session in sync so the dashboard reflects changes immediately
      if (sessionProfile) {
        updateProfile({ ...sessionProfile, ...updated });
      }
      return updated;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
    },
  });

  const [cowAmount, setCowAmount] = React.useState(
    profile?.cow_savings_amount && profile.cow_savings_amount > 0 ? String(profile.cow_savings_amount) : ""
  );

  const saveCowSavings = useMutation({
    mutationFn: async ({ action }) => {
      if (!linkedProfile) {
        throw new Error("Please create your profile first via the Profile page.");
      }
      const payload = action === "remove"
        ? { cow_savings: false, cow_savings_amount: 0 }
        : {
            cow_savings: true,
            cow_savings_amount: parseFloat(cowAmount) || 0,
          };
      return db.entities.MemberProfile.update(linkedProfile.id, payload);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-profile"] }),
  });

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Plans & Benefits</h2>
        <p className="text-sm text-muted-foreground">Select, switch, or cancel your cover plans</p>
      </div>

      {/* Admin Fee Notice */}
      <Card className="bg-accent/10 border-accent/30">
        <CardContent className="p-3 flex items-center gap-2">
          <Crown className="w-4 h-4 text-accent-foreground flex-shrink-0" />
          <p className="text-xs text-accent-foreground">
            Once-off admin fee of <strong>{formatCurrency(ADMIN_FEE)}</strong> applies on first joining.
          </p>
        </CardContent>
      </Card>

      {/* Plans */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {Object.values(PLANS).map((plan) => {
        const Icon = planIcons[plan.id] || Crown;
        const isActive = activePlanIds.includes(plan.id);
        const isPending = savePlans.isPending && savePlans.variables?.planId === plan.id;

        return (
          <Card
            key={plan.id}
            className={`overflow-hidden transition-all ${
              isActive ? "ring-2 ring-primary shadow-lg" : "hover:shadow-md"
            }`}
          >
            <CardContent className="p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                    isActive ? "bg-primary text-primary-foreground" : "bg-muted"
                  }`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">{plan.name}</h3>
                    <p className="text-lg font-bold text-primary">{formatCurrency(plan.price)}<span className="text-xs font-normal text-muted-foreground">/month</span></p>
                  </div>
                </div>
                {isActive && <Badge className="bg-primary text-primary-foreground">Active</Badge>}
              </div>

              <p className="text-sm text-muted-foreground mb-3">{plan.description}</p>

              <div className="space-y-1.5 mb-4">
                <div className="flex items-center gap-2 text-sm">
                  <Check className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>Up to {plan.members} covered members</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>Age range: {plan.ageRange}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Check className="w-4 h-4 text-primary flex-shrink-0" />
                  <span>{plan.benefit}</span>
                </div>
              </div>

              {!isActive ? (
                <Button
                  className="w-full bg-primary"
                  onClick={() => savePlans.mutate({ planId: plan.id, action: "add" })}
                  disabled={isPending || !linkedProfile}
                >
                  {isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-1" />
                  ) : null}
                  {linkedProfile ? "Add Plan" : "Set up profile first"}
                </Button>
              ) : (
                <div className="flex gap-2">
                  <div className="flex-1 text-center py-2 text-sm text-primary font-medium border border-primary/20 rounded-md bg-primary/5 flex items-center justify-center gap-1">
                    <Check className="w-4 h-4" /> Active on your membership
                  </div>
                  <Button
                    variant="outline"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={() => savePlans.mutate({ planId: plan.id, action: "remove" })}
                    disabled={isPending}
                  >
                    {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4 mr-1" />}
                    Cancel Plan
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      </div>

      {/* Cow Savings Plan */}
      <Card className={`overflow-hidden transition-all ${profile?.cow_savings ? "ring-2 ring-primary shadow-lg" : "hover:shadow-md"}`}>
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                profile?.cow_savings ? "bg-primary text-primary-foreground" : "bg-muted"
              }`}>
                <PiggyBank className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm">Cow Savings Plan</h3>
                <p className="text-xs text-muted-foreground">Save monthly towards owning a cow</p>
              </div>
            </div>
            {profile?.cow_savings && <Badge className="bg-primary text-primary-foreground">Active</Badge>}
          </div>

          <p className="text-sm text-muted-foreground mb-3">
            Commit to saving a fixed amount every month into the Capitec cow account. Track your balance in the Savings page and request a cow once you've saved enough.
          </p>

          {!profile?.cow_savings ? (
            <div className="space-y-3">
              <div>
                <Label>Monthly Savings Amount (R)</Label>
                <Input
                  type="number"
                  min={0}
                  value={cowAmount}
                  onChange={(e) => setCowAmount(e.target.value)}
                  placeholder="e.g. 500"
                />
              </div>
              <Button
                className="w-full bg-primary"
                onClick={() => saveCowSavings.mutate({ action: "add" })}
                disabled={saveCowSavings.isPending || !linkedProfile || !cowAmount || parseFloat(cowAmount) <= 0}
              >
                {saveCowSavings.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                {linkedProfile ? "Start Cow Savings" : "Set up profile first"}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <div className="flex-1 text-center py-2 text-sm text-primary font-medium border border-primary/20 rounded-md bg-primary/5 flex items-center justify-center gap-1">
                <Check className="w-4 h-4" /> R{profile.cow_savings_amount}/mo to Capitec
              </div>
              <Button
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => saveCowSavings.mutate({ action: "remove" })}
                disabled={saveCowSavings.isPending}
              >
                {saveCowSavings.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4 mr-1" />}
                Stop Savings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}