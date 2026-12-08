import React from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, Beef, ShoppingCart, TrendingUp, Banknote, CheckCircle2, AlertCircle } from "lucide-react";
import { formatCurrency, getTotalMonthlyPremium } from "@/lib/plans";
import { BRANCHES } from "@/lib/branches";

export default function BranchDashboard({ branch }) {
  const { data: members = [] } = useQuery({
    queryKey: ["branch-members", branch],
    queryFn: () => db.entities.MemberProfile.filter({ branch }),
  });

  const { data: cows = [] } = useQuery({
    queryKey: ["branch-cows", branch],
    queryFn: () => db.entities.Cow.filter({ branch }),
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["branch-sales", branch],
    queryFn: () => db.entities.Sale.filter({ branch }),
  });

  const thisMonth = new Date().toISOString().slice(0, 7);

  const { data: payments = [] } = useQuery({
    queryKey: ["branch-payments-month", branch, thisMonth],
    queryFn: () => db.entities.Payment.filter({ month: thisMonth }),
  });

  const availableCows = cows.filter((c) => c.status === "available");
  const monthlySales = sales.filter((s) => s.created_date?.slice(0, 7) === thisMonth);
  const monthlyRevenue = monthlySales.reduce((sum, s) => sum + (s.amount || 0), 0);
  const activeMembers = members.filter((m) => m.status === "active");

  // Branch payments this month — only payments belonging to this branch's members
  const memberIds = new Set(members.map((m) => m.id));
  const branchPayments = payments.filter((p) => memberIds.has(p.member_profile_id));

  // Plan premiums (monthly type) collected this month
  const planPaid = (p) => p.type === "monthly" && (p.status === "paid" || p.proof_status === "verified");
  const planPayments = branchPayments.filter(planPaid);
  const planCollected = planPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const paidMemberIds = new Set(planPayments.map((p) => p.member_profile_id));
  const expectedTotal = activeMembers.reduce((s, m) => s + getTotalMonthlyPremium(m), 0);
  const unpaidCount = activeMembers.length - paidMemberIds.size;

  // Cow savings collected this month
  const cowPaid = (p) => p.type === "cow_savings" && (p.status === "paid" || p.cow_proof_status === "verified");
  const cowCollected = branchPayments.filter(cowPaid).reduce((s, p) => s + (p.amount || 0), 0);

  // R50 admin fees collected this month
  const adminFees = branchPayments.filter((p) => p.type === "admin_fee" && (p.status === "paid" || p.proof_status === "verified"));
  const adminCollected = adminFees.reduce((s, p) => s + (p.amount || 0), 0);

  const branchInfo = BRANCHES[branch];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">{branchInfo?.label} Branch Dashboard</h1>
        {branchInfo?.isHeadOffice && <p className="text-xs text-accent font-medium">Head Office</p>}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Total Members", value: members.length, icon: Users, color: "text-primary" },
          { label: "Active Policies", value: activeMembers.length, icon: Users, color: "text-green-600" },
          { label: "Cattle Available", value: availableCows.length, icon: Beef, color: "text-amber-600" },
          { label: "This Month Sales", value: formatCurrency(monthlyRevenue), icon: ShoppingCart, color: "text-blue-600" },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className={`w-8 h-8 rounded-lg bg-muted flex items-center justify-center mb-2`}>
                <stat.icon className={`w-4 h-4 ${stat.color}`} />
              </div>
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Payments Collected This Month */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Banknote className="w-4 h-4 text-primary" /> Payments Collected — {thisMonth}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-muted/60 rounded-lg p-3 text-center">
              <p className="text-lg font-bold">{formatCurrency(expectedTotal)}</p>
              <p className="text-xs text-muted-foreground">Expected Premium</p>
            </div>
            <div className="bg-primary/10 rounded-lg p-3 text-center">
              <p className="text-lg font-bold text-primary">{formatCurrency(planCollected)}</p>
              <p className="text-xs text-muted-foreground">Plan Premiums Paid</p>
            </div>
            <div className="bg-destructive/10 rounded-lg p-3 text-center">
              <p className="text-lg font-bold text-destructive">{formatCurrency(Math.max(0, expectedTotal - planCollected))}</p>
              <p className="text-xs text-muted-foreground">Outstanding</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground border-t pt-2 flex-wrap">
            <span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> {paidMemberIds.size} paid</span>
            <span className="flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 text-destructive" /> {unpaidCount} unpaid</span>
            <span className="flex items-center gap-1"><Banknote className="w-3.5 h-3.5 text-accent" /> Cow savings: {formatCurrency(cowCollected)}</span>
            <span className="flex items-center gap-1"><Banknote className="w-3.5 h-3.5 text-primary" /> Admin fees: {formatCurrency(adminCollected)}</span>
            <span className="ml-auto">{activeMembers.length} active members</span>
          </div>

          {/* Recent branch payments */}
          {planPayments.length > 0 && (
            <div className="border-t pt-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Recent Premium Payments</p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {planPayments
                  .slice()
                  .sort((a, b) => (b.payment_date || "").localeCompare(a.payment_date || ""))
                  .slice(0, 8)
                  .map((p) => {
                    const mem = members.find((m) => m.id === p.member_profile_id);
                    return (
                      <div key={p.id} className="flex items-center justify-between py-1.5 border-b last:border-0">
                        <div>
                          <p className="text-sm font-medium">{mem?.full_name || "Unknown"}</p>
                          <p className="text-xs text-muted-foreground">{p.payment_date ? new Date(p.payment_date).toLocaleDateString("en-ZA") : "—"}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-green-100 text-green-700 text-xs">Paid</Badge>
                          <p className="font-semibold text-primary text-sm">{formatCurrency(p.amount)}</p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
          {planPayments.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-2 border-t">No premium payments recorded for {thisMonth} yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Recent Sales</CardTitle></CardHeader>
          <CardContent>
            {monthlySales.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No sales this month</p>
            ) : (
              <div className="space-y-2">
                {monthlySales.slice(0, 5).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <p className="text-sm font-medium">{s.client_name}</p>
                      <p className="text-xs text-muted-foreground">Tag: {s.cow_tag}</p>
                    </div>
                    <p className="font-semibold text-primary">{formatCurrency(s.amount)}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Beef className="w-4 h-4" /> Stock Overview</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {[
                { label: "Available", value: cows.filter(c => c.status === "available").length, color: "text-green-600" },
                { label: "Sold", value: cows.filter(c => c.status === "sold").length, color: "text-muted-foreground" },
                { label: "Reserved", value: cows.filter(c => c.status === "reserved").length, color: "text-amber-600" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-1.5 border-b last:border-0">
                  <p className="text-sm">{row.label}</p>
                  <p className={`font-bold ${row.color}`}>{row.value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}