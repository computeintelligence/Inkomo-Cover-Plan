import React from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, Clock, Wallet, Shield, PiggyBank } from "lucide-react";

import { getMemberPlans, getTotalMonthlyPremium, formatCurrency } from "@/lib/plans";
import { format } from "date-fns";

function StatusDot({ status }) {
  if (status === "verified" || status === "paid") return <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0" />;
  if (status === "pending_review" || status === "pending") return <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />;
  return <XCircle className="w-4 h-4 text-destructive flex-shrink-0" />;
}

function StatusBadge({ status, label }) {
  const config = {
    verified: "bg-green-100 text-green-700",
    paid: "bg-green-100 text-green-700",
    pending_review: "bg-amber-100 text-amber-700",
    pending: "bg-amber-100 text-amber-700",
    not_submitted: "bg-destructive/10 text-destructive",
    rejected: "bg-destructive/10 text-destructive",
    overdue: "bg-destructive/10 text-destructive",
  }[status] || "bg-muted text-muted-foreground";

  const labels = {
    verified: "Verified ✓",
    paid: "Paid ✓",
    pending_review: "Awaiting Review",
    pending: "Pending",
    not_submitted: "Not Submitted",
    rejected: "Rejected",
    overdue: "Overdue",
  };

  return <Badge className={config} variant="outline">{label || labels[status] || status}</Badge>;
}

export default function AccountStatusTab({ profile }) {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const { data: payments = [] } = useQuery({
    queryKey: ["payments", profile?.id],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: profile?.id }, "-created_date", 24),
    enabled: !!profile?.id,
  });

  const { data: savingsAccounts = [] } = useQuery({
    queryKey: ["savings-account", profile?.id],
    queryFn: () => db.entities.SavingsAccount.filter({ member_profile_id: profile?.id }),
    enabled: !!profile?.id,
  });

  const savings = savingsAccounts[0];

  const activePlans = getMemberPlans(profile);
  const totalPremium = getTotalMonthlyPremium(profile);
  const currentMonthPayment = payments.find((p) => p.month === currentMonth && p.type === "monthly") || payments.find((p) => p.month === currentMonth && p.type !== "admin_fee");
  const adminFeePayment = payments.find((p) => p.type === "admin_fee");
  const adminFeePaid = profile?.admin_fee_paid || profile?.admin_fee_proof_status === "verified" || adminFeePayment?.status === "paid";
  const adminFeeStatus = adminFeePaid ? "paid"
    : profile?.admin_fee_proof_status === "pending_review" ? "pending_review"
    : "not_submitted";

  const monthlyStatus = currentMonthPayment?.status === "paid" ? "paid"
    : currentMonthPayment?.proof_status === "pending_review" ? "pending_review"
    : currentMonthPayment ? "pending"
    : "overdue";

  // Last 6 months history
  const monthlyHistory = payments
    .filter((p) => p.type !== "admin_fee" && p.month)
    .slice(0, 6);

  // Cow savings: sum of cow_proof verified payments (proof_url NOT required — admin-recorded payments may not have one)
  const cowSavingsVerified = payments
    .filter((p) => p.cow_proof_status === "verified")
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const cowSavingsPending = payments
    .filter((p) => p.cow_proof_status === "pending_review")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return (
    <div className="space-y-4">
      {/* R50 Registration Fee */}
      <Card className={`border-2 ${adminFeePaid ? "border-green-300 bg-green-50" : "border-destructive/40 bg-destructive/5"}`}>
        <CardContent className="p-4 flex items-center gap-3">
          <StatusDot status={adminFeePaid ? "paid" : adminFeeStatus} />
          <div className="flex-1">
            <p className="text-sm font-semibold">R50 Once-off Registration Fee</p>
            <p className="text-xs text-muted-foreground mt-0.5">Required to activate your cover</p>
          </div>
          <StatusBadge status={adminFeePaid ? "paid" : adminFeeStatus} />
        </CardContent>
      </Card>

      {/* Cover Plan(s) */}
      <Card>
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" /> Inkomo Cover Plan
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-3">
          {activePlans.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active plan selected.</p>
          ) : (
            <>
              {activePlans.map((plan) => (
                <div key={plan.id} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{plan.name.split("–")[0].trim()}</span>
                  <span className="font-semibold">{formatCurrency(plan.price)}/mo</span>
                </div>
              ))}
              {profile?.grocery_addon && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Grocery Add-on</span>
                  <span className="font-semibold">R45/mo</span>
                </div>
              )}
              {profile?.goat_addon && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Goat Add-on</span>
                  <span className="font-semibold">R35/mo</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm font-bold border-t pt-2">
                <span>Total Monthly Premium</span>
                <span className="text-primary">{formatCurrency(totalPremium)}/mo</span>
              </div>
            </>
          )}

          {/* Current month payment status */}
          {activePlans.length > 0 && (
            <div className={`flex items-center gap-3 rounded-lg p-3 border ${monthlyStatus === "paid" ? "bg-green-50 border-green-200" : "bg-destructive/5 border-destructive/20"}`}>
              <StatusDot status={monthlyStatus} />
              <div className="flex-1">
                <p className="text-xs font-semibold">This Month ({currentMonth})</p>
                {currentMonthPayment?.amount && (
                  <p className="text-xs text-muted-foreground">R{currentMonthPayment.amount} paid</p>
                )}
              </div>
              <StatusBadge status={monthlyStatus} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cow Savings Account */}
      <Card>
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-accent-foreground" /> Cow Savings Account
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Verified Balance</span>
              <span className="text-lg font-bold text-accent-foreground">{formatCurrency(savings?.balance || cowSavingsVerified)}</span>
            </div>
            {cowSavingsPending > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3 text-amber-500" /> Pending Verification</span>
                <span className="text-sm font-medium text-amber-600">+{formatCurrency(cowSavingsPending)}</span>
              </div>
            )}
            {savings && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Account Status</span>
                <Badge className={savings.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"} variant="outline">
                  {savings.status}
                </Badge>
              </div>
            )}
            {!savings && cowSavingsVerified === 0 && cowSavingsPending === 0 && (
              <p className="text-xs text-muted-foreground">No savings contributions yet.</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Payment History */}
      {monthlyHistory.length > 0 && (
        <Card>
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm flex items-center gap-2">
              <Wallet className="w-4 h-4 text-muted-foreground" /> Recent Payment History
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-2">
            {monthlyHistory.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <StatusDot status={p.status === "paid" ? "paid" : p.proof_status === "pending_review" ? "pending_review" : "not_submitted"} />
                <span className="text-sm flex-1">{p.month}</span>
                <span className="text-sm font-medium">{formatCurrency(p.amount)}</span>
                <StatusBadge status={p.status === "paid" ? "paid" : p.proof_status === "pending_review" ? "pending_review" : "overdue"} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}