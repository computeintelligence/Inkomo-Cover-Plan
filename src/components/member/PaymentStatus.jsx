import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle, AlertCircle, Clock, TrendingUp } from "lucide-react";
import { formatCurrency } from "@/lib/plans";

function getMonthsSinceJoin(joinDate) {
  if (!joinDate) return 0;
  const start = new Date(joinDate);
  const now = new Date();
  const months =
    (now.getFullYear() - start.getFullYear()) * 12 +
    (now.getMonth() - start.getMonth());
  return Math.max(1, months + 1); // include current month
}

export default function PaymentStatus({ payments, profile }) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyPayments = (payments || []).filter((p) => p.type !== "admin_fee");
  const thisMonthPayment = monthlyPayments.find((p) => p.month === currentMonth && p.type === "monthly") || monthlyPayments.find((p) => p.month === currentMonth);

  const statusConfig = {
    paid: { icon: CheckCircle, color: "text-primary", bg: "bg-primary/10", label: "Paid" },
    pending: { icon: Clock, color: "text-accent-foreground", bg: "bg-accent/10", label: "Pending" },
    overdue: { icon: AlertCircle, color: "text-destructive", bg: "bg-destructive/10", label: "Overdue" },
  };

  const status = thisMonthPayment?.status || "pending";
  const config = statusConfig[status] || statusConfig.pending;
  const Icon = config.icon;

  // Calculate months paid vs outstanding
  const totalExpected = getMonthsSinceJoin(profile?.join_date);
  const monthsPaid = monthlyPayments.filter((p) => p.status === "paid").length;
  const monthsOutstanding = Math.max(0, totalExpected - monthsPaid);

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        {/* This month status */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">This Month</p>
            <p className="text-lg font-bold mt-0.5">
              {thisMonthPayment ? formatCurrency(thisMonthPayment.amount) : "—"}
            </p>
          </div>
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full ${config.bg}`}>
            <Icon className={`w-4 h-4 ${config.color}`} />
            <span className={`text-xs font-semibold ${config.color}`}>{config.label}</span>
          </div>
        </div>

        {/* Months summary */}
        {profile?.join_date && (
          <div className="grid grid-cols-3 gap-2 border-t pt-3">
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Expected</p>
              <p className="text-base font-bold text-foreground">{totalExpected}</p>
              <p className="text-[10px] text-muted-foreground">months</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Paid</p>
              <p className="text-base font-bold text-primary">{monthsPaid}</p>
              <p className="text-[10px] text-muted-foreground">months</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Outstanding</p>
              <p className={`text-base font-bold ${monthsOutstanding > 0 ? "text-destructive" : "text-primary"}`}>
                {monthsOutstanding}
              </p>
              <p className="text-[10px] text-muted-foreground">months</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}