import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Clock, CheckCircle2 } from "lucide-react";

export default function PaymentStatusBadge({ member }) {
  const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ["payment-status", member.id, currentMonth],
    queryFn: () =>
      db.entities.Payment.filter({ member_profile_id: member.id, month: currentMonth }),
    enabled: member.status === "active",
  });

  if (member.status !== "active") return null;

  if (isLoading) {
    return (
      <Badge className="bg-muted text-muted-foreground border-border gap-1 text-xs" variant="outline">
        Loading…
      </Badge>
    );
  }

  const thisMonth = payments.find((p) => p.month === currentMonth && p.type === "monthly") || payments.find((p) => p.month === currentMonth && p.type !== "admin_fee") || payments.find((p) => p.month === currentMonth);

  // Treat verified proof-of-payment as paid (per FSCA reconciliation flow)
  if (thisMonth?.status === "paid" || thisMonth?.proof_status === "verified") {
    return (
      <Badge className="bg-green-100 text-green-800 border-green-300 gap-1 text-xs" variant="outline">
        <CheckCircle2 className="w-3 h-3" />
        Paid
      </Badge>
    );
  }

  if (thisMonth?.proof_status === "pending_review") {
    return (
      <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300 gap-1 text-xs" variant="outline">
        <Clock className="w-3 h-3" />
        Review POP
      </Badge>
    );
  }

  return (
    <Badge className="bg-red-100 text-red-800 border-red-300 gap-1 text-xs" variant="outline">
      <AlertCircle className="w-3 h-3" />
      Overdue
    </Badge>
  );
}