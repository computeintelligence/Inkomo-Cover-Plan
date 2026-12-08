import React from "react";
import { db } from "@/api/supabaseClient";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Shield, Banknote, FileText, TrendingUp, AlertCircle, Link2, Copy, CheckCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency, PLANS, getPlanPrice } from "@/lib/plans";
import StatCard from "@/components/admin/StatCard";
import CattleMapWidget from "@/components/admin/CattleMapWidget";
import PendingApprovals from "@/components/admin/PendingApprovals";
import { useState } from "react";

export default function AdminDashboard() {
  const [copied, setCopied] = useState(false);
  const memberPortalUrl = `${window.location.origin}/member`;

  const copyLink = () => {
    navigator.clipboard.writeText(memberPortalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const { data: members = [] } = useQuery({
    queryKey: ["all-members"],
    queryFn: () => db.entities.MemberProfile.list("-created_date"),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["all-payments"],
    queryFn: () => db.entities.Payment.list("-created_date", 5000),
  });

  const { data: claims = [] } = useQuery({
    queryKey: ["all-claims"],
    queryFn: () => db.entities.Claim.list("-created_date", 50),
  });

  const { data: cows = [] } = useQuery({
    queryKey: ["all-cows"],
    queryFn: () => db.entities.Cow.list("-created_date", 500),
  });

  const activeMembers = members.filter((m) => m.status === "active");
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyPayments = payments.filter((p) => p.month === currentMonth);
  const pendingClaims = claims.filter((c) => c.status === "submitted" || c.status === "under_review");

  // Plan premium payments this month (exclude cow savings — they go to Capitec, not FNB)
  const planPayments = monthlyPayments.filter((p) => p.type === "monthly" && p.cow_proof_status !== "verified");
  const paidCount = planPayments.filter((p) => p.status === "paid" || p.proof_status === "verified").length;
  const planCollected = planPayments
    .filter((p) => p.status === "paid" || p.proof_status === "verified")
    .reduce((s, p) => s + (p.amount || 0), 0);
  const expectedTotal = activeMembers.reduce((sum, m) => {
    return sum + getPlanPrice(m.plan, m.grocery_addon, m.goat_addon);
  }, 0);
  const planOutstanding = Math.max(0, expectedTotal - planCollected);

  // Cow savings this month (actual payment amounts received into Capitec)
  const cowPayments = monthlyPayments.filter((p) => p.type === "cow_savings" || p.cow_proof_status === "verified");
  const cowCollected = cowPayments
    .filter((p) => p.status === "paid" || p.cow_proof_status === "verified")
    .reduce((s, p) => s + (p.amount || 0), 0);
  const cowPaidCount = cowPayments.filter((p) => p.status === "paid" || p.cow_proof_status === "verified").length;
  const cowSavers = activeMembers.filter((m) => m.cow_savings && m.cow_savings_amount > 0);
  const cowExpected = cowSavers.reduce((s, m) => s + (m.cow_savings_amount || 0), 0);
  const cowOutstanding = Math.max(0, cowExpected - cowCollected);

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Member Portal Share Link */}
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Link2 className="w-4 h-4 text-primary" />
            <p className="text-sm font-semibold text-primary">Member Portal Link</p>
            <Badge className="text-xs">Share with clients</Badge>
          </div>
          <p className="text-xs text-muted-foreground mb-3">Send this link to new or existing members so they can register and access their cover plan.</p>
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-white border rounded-lg px-3 py-2 text-sm font-mono text-muted-foreground truncate">
              {memberPortalUrl}
            </div>
            <Button size="sm" onClick={copyLink} className="shrink-0 gap-1.5">
              {copied ? <><CheckCheck className="w-3.5 h-3.5" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Link</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      <PendingApprovals />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard title="Total Members" value={members.length} icon={Users} />
        <StatCard title="Active Policies" value={activeMembers.length} icon={Shield} color="primary" />
        <StatCard title="Plan Income" value={formatCurrency(planCollected)} icon={Banknote} color="accent" />
        <StatCard title="Cow Savings" value={formatCurrency(cowCollected)} icon={Banknote} color="primary" />
        <StatCard title="Cow Savers" value={cowSavers.length} icon={Shield} />
        <StatCard title="Pending Claims" value={pendingClaims.length} icon={FileText} color="destructive" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Plan Premium Payments */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Plan Premiums ({currentMonth})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-muted/60 rounded-lg p-3 text-center">
                <p className="text-lg font-bold">{formatCurrency(expectedTotal)}</p>
                <p className="text-xs text-muted-foreground">Expected</p>
              </div>
              <div className="flex-1 bg-primary/10 rounded-lg p-3 text-center">
                <p className="text-lg font-bold text-primary">{formatCurrency(planCollected)}</p>
                <p className="text-xs text-muted-foreground">Collected</p>
              </div>
              <div className="flex-1 bg-destructive/10 rounded-lg p-3 text-center">
                <p className="text-lg font-bold text-destructive">{formatCurrency(planOutstanding)}</p>
                <p className="text-xs text-muted-foreground">Outstanding</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground border-t pt-2">
              <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-primary/60"></span>{paidCount} paid</span>
              <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-destructive/60"></span>{activeMembers.length - paidCount} unpaid</span>
              <span className="ml-auto">{activeMembers.length} active members</span>
            </div>
          </CardContent>
        </Card>

        {/* Cow Savings Payments */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Cow Savings ({currentMonth})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-muted/60 rounded-lg p-3 text-center">
                <p className="text-lg font-bold">{formatCurrency(cowExpected)}</p>
                <p className="text-xs text-muted-foreground">Expected</p>
              </div>
              <div className="flex-1 bg-primary/10 rounded-lg p-3 text-center">
                <p className="text-lg font-bold text-primary">{formatCurrency(cowCollected)}</p>
                <p className="text-xs text-muted-foreground">Collected</p>
              </div>
              <div className="flex-1 bg-destructive/10 rounded-lg p-3 text-center">
                <p className="text-lg font-bold text-destructive">{formatCurrency(cowOutstanding)}</p>
                <p className="text-xs text-muted-foreground">Outstanding</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground border-t pt-2">
              <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-primary/60"></span>{cowPaidCount} paid</span>
              <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-destructive/60"></span>{cowSavers.length - cowPaidCount} unpaid</span>
              <span className="ml-auto">{cowSavers.length} savers</span>
            </div>
          </CardContent>
        </Card>

        {/* Recent Claims */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> Recent Claims
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pendingClaims.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3 text-center">No pending claims</p>
            ) : (
              <div className="space-y-2">
                {pendingClaims.slice(0, 5).map((claim) => (
                  <div key={claim.id} className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50">
                    <div>
                      <p className="text-sm font-medium">{claim.deceased_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(claim.date_of_death).toLocaleDateString("en-ZA")}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs capitalize">{claim.status.replace("_", " ")}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cattle Map */}
      <CattleMapWidget cows={cows} />

      {/* Plan Distribution */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Plan Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            {Object.values(PLANS).map((plan) => {
              const count = members.filter((m) => m.plan === plan.id).length;
              return (
                <div key={plan.id} className="bg-muted/50 rounded-lg p-3 text-center">
                  <p className="text-xl font-bold">{count}</p>
                  <p className="text-xs text-muted-foreground mt-1">{plan.name.split("–")[0].trim()}</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}