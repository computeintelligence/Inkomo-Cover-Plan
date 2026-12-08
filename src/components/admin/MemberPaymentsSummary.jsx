import React, { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/plans";

const TYPE_LABELS = {
  monthly: "Plan",
  cow_savings: "Cow Savings",
  admin_fee: "R50 Fee",
  addon: "Add-on",
};

const ALLOCATION_ORDER = { monthly: 0, addon: 1, cow_savings: 2, admin_fee: 3 };

function statusClass(status) {
  if (status === "paid") return "bg-primary/10 text-primary";
  if (status === "pending") return "bg-accent/20 text-accent-foreground";
  return "bg-destructive/10 text-destructive";
}

export default function MemberPaymentsSummary({ payments = [] }) {
  const sorted = useMemo(
    () =>
      [...payments].sort((a, b) => {
        const byMonth = (b.month || b.payment_date || "").localeCompare(a.month || a.payment_date || "");
        if (byMonth !== 0) return byMonth;
        return (ALLOCATION_ORDER[a.type] ?? 9) - (ALLOCATION_ORDER[b.type] ?? 9);
      }),
    [payments]
  );

  const paidTotal = (type) =>
    payments
      .filter((p) => p.type === type && p.status === "paid")
      .reduce((sum, p) => sum + (p.amount || 0), 0);

  const planTotal = paidTotal("monthly") + paidTotal("addon");
  const cowTotal = paidTotal("cow_savings");
  const feeTotal = paidTotal("admin_fee");
  const grandTotal = planTotal + cowTotal + feeTotal;

  if (payments.length === 0) {
    return (
      <div className="bg-muted/40 rounded-lg p-3">
        <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Payments</p>
        <p className="text-xs text-muted-foreground">No payments recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="bg-muted/40 rounded-lg p-3">
      <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">
        All Payments Recorded ({payments.length})
      </p>

      {/* Totals */}
      <div className="space-y-1 text-xs mb-2">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Plan premiums</span>
          <span className="font-medium">{formatCurrency(planTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Cow savings</span>
          <span className="font-medium">{formatCurrency(cowTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Registration fee</span>
          <span className="font-medium">{formatCurrency(feeTotal)}</span>
        </div>
        <div className="flex justify-between border-t pt-1 font-semibold">
          <span>Total paid</span>
          <span className="text-primary">{formatCurrency(grandTotal)}</span>
        </div>
      </div>

      {/* Full history */}
      <div className="max-h-64 overflow-y-auto divide-y divide-border/60 border-t">
        {sorted.map((p) => (
          <div key={p.id} className="flex items-center gap-2 py-1.5 text-xs">
            <span className="w-24 shrink-0 text-muted-foreground">{p.month || p.payment_date || "—"}</span>
            <span className="flex-1 font-medium">{TYPE_LABELS[p.type] || p.type || "Payment"}</span>
            <span className="w-20 text-right font-medium">{formatCurrency(p.amount)}</span>
            <Badge variant="secondary" className={`${statusClass(p.status)} text-[10px] px-1.5 py-0`}>
              {p.status}
            </Badge>
          </div>
        ))}
      </div>
    </div>
  );
}