import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { notifyMemberWhatsApp } from "@/lib/whatsappNotify";
import {
  ShieldCheck, ShieldX, FileText, Loader2, CheckCircle2, Building2, PiggyBank, CreditCard, Clock
} from "lucide-react";

const formatCurrency = (val) => typeof val === "number" ? `R${val.toLocaleString("en-ZA", { minimumFractionDigits: 2 })}` : "R0.00";
const formatDate = (d) => d ? new Date(d).toLocaleDateString("en-ZA") : "—";

function PopReviewCard({ payment, memberName, memberPhone, onAction }) {
  const hasPlanPop = payment.proof_url && payment.proof_url !== "" && payment.proof_status === "pending_review";
  const hasCowPop = payment.cow_proof_url && payment.cow_proof_url !== "" && payment.cow_proof_status === "pending_review";

  const isCow = hasCowPop && !hasPlanPop;
  const isAdminFee = payment.type === "admin_fee";
  const AllocIcon = isAdminFee ? CreditCard : isCow ? PiggyBank : Building2;
  const allocLabel = isAdminFee ? "Reg Fee" : isCow ? "Cow Savings" : "Insurance Plan";
  const popUrl = hasCowPop ? payment.cow_proof_url : payment.proof_url;

  return (
    <Card className="border-amber-200 bg-amber-50/40 dark:bg-amber-950/10">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-sm">{memberName || "Unknown Member"}</p>
            <p className="text-xs text-muted-foreground">{memberPhone}</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <AllocIcon className="w-3 h-3" /> {allocLabel}
              </span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs font-medium">{formatCurrency(payment.amount)}</span>
              <span className="text-xs text-muted-foreground">·</span>
              <span className="text-xs text-muted-foreground">{payment.month || "—"}</span>
            </div>
            {payment.payment_date && (
              <p className="text-xs text-muted-foreground mt-0.5">Submitted: {formatDate(payment.payment_date)}</p>
            )}
            {payment.reference && (
              <p className="text-xs text-muted-foreground">Ref: {payment.reference}</p>
            )}
          </div>
          <Badge className="bg-amber-100 text-amber-700 border-amber-300 shrink-0" variant="outline">
            <Clock className="w-3 h-3 mr-1" /> Pending Review
          </Badge>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a href={popUrl} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5">
              <FileText className="w-3.5 h-3.5" /> View POP
            </Button>
          </a>
          <Button
            size="sm"
            className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90"
            onClick={() => onAction(payment, "approve", isCow)}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="h-8 text-xs gap-1.5"
            onClick={() => onAction(payment, "reject", isCow)}
          >
            <ShieldX className="w-3.5 h-3.5" /> Reject
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PopReview() {
  const queryClient = useQueryClient();
  const [actioningId, setActioningId] = useState(null);

  // Fetch all payments with pending proof review
  const { data: pendingPayments = [], isLoading } = useQuery({
    queryKey: ["pop-review"],
    queryFn: async () => {
      const [planPending, cowPending] = await Promise.all([
        db.entities.Payment.filter({ proof_status: "pending_review" }),
        db.entities.Payment.filter({ cow_proof_status: "pending_review" }),
      ]);
      // Merge deduped by id
      const map = {};
      [...planPending, ...cowPending].forEach((p) => { map[p.id] = p; });
      const payments = Object.values(map);

      // Enrich with member names
      const memberIds = [...new Set(payments.map((p) => p.member_profile_id).filter(Boolean))];
      const memberMap = {};
      await Promise.all(
        memberIds.map(async (id) => {
          try {
            const res = await db.entities.MemberProfile.filter({ id });
            if (res.length) memberMap[id] = res[0];
          } catch { /* ignore */ }
        })
      );

      return payments.map((p) => ({
        ...p,
        memberName: memberMap[p.member_profile_id]?.full_name || "",
        memberPhone: memberMap[p.member_profile_id]?.phone || "",
      }));
    },
  });

  const actionMutation = useMutation({
    mutationFn: async ({ payment, action, isCow }) => {
      if (action === "approve") {
        if (isCow) {
          // Only add to balance if not already verified (prevent double-counting)
          if (payment.cow_proof_status !== "verified") {
            const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: payment.member_profile_id });
            if (accounts.length > 0) {
              const acc = accounts[0];
              await db.entities.SavingsAccount.update(acc.id, { balance: (acc.balance || 0) + (payment.amount || 0) });
            } else {
              const members = await db.entities.MemberProfile.filter({ id: payment.member_profile_id });
              const m = members[0];
              await db.entities.SavingsAccount.create({
                member_profile_id: payment.member_profile_id,
                member_name: m?.full_name || "",
                member_phone: m?.phone || "",
                branch: m?.branch,
                balance: payment.amount || 0,
                status: "active",
                account_number: `SAV${Date.now()}`.slice(0, 12),
              });
            }
          }
          const result = await db.entities.Payment.update(payment.id, { cow_proof_status: "verified" });
          notifyMemberWhatsApp(payment.member_profile_id, "proof_verified", {
            amount: payment.amount ?? "",
            month: payment.month || "",
          }, `proof:${payment.id}:verified`);
          return result;
        } else {
          const result = await db.entities.Payment.update(payment.id, {
            proof_status: "verified",
            status: "paid",
            payment_date: payment.payment_date || new Date().toISOString().split("T")[0],
          });
          notifyMemberWhatsApp(payment.member_profile_id, "proof_verified", {
            amount: payment.amount ?? "",
            month: payment.month || "",
          }, `proof:${payment.id}:verified`);
          return result;
        }
      } else {
        const update = isCow
          ? { cow_proof_status: "rejected" }
          : { proof_status: "rejected" };
        const result = await db.entities.Payment.update(payment.id, update);
        notifyMemberWhatsApp(payment.member_profile_id, "proof_rejected", {
          month: payment.month || "",
        }, `proof:${payment.id}:rejected`);
        return result;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pop-review"] });
      queryClient.invalidateQueries({ queryKey: ["admin-recent-payments"] });
      queryClient.invalidateQueries({ queryKey: ["member-payments"] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["savings-account"] });
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      setActioningId(null);
    },
    onError: () => setActioningId(null),
  });

  const handleAction = (payment, action, isCow) => {
    setActioningId(payment.id + action);
    actionMutation.mutate({ payment, action, isCow });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            Review proof of payments submitted by members and approve or reject them.
          </p>
        </div>
        {!isLoading && (
          <Badge className="bg-amber-100 text-amber-700 border-amber-300" variant="outline">
            {pendingPayments.length} Pending
          </Badge>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : pendingPayments.length === 0 ? (
        <div className="text-center py-16 space-y-2">
          <CheckCircle2 className="w-10 h-10 text-primary mx-auto" />
          <p className="text-sm font-medium">All clear!</p>
          <p className="text-xs text-muted-foreground">No proof of payments pending review.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pendingPayments.map((p) => (
            <div key={p.id} className={actioningId?.startsWith(p.id) ? "opacity-50 pointer-events-none" : ""}>
              <PopReviewCard
                payment={p}
                memberName={p.memberName}
                memberPhone={p.memberPhone}
                onAction={handleAction}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}