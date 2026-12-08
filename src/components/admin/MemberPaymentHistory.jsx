import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, CheckCircle2, XCircle, Clock, Pencil, X, Check, FileText, ShieldCheck, ShieldX, Plus, Camera, Building2, PiggyBank } from "lucide-react";
import { PLANS, getPlanPrice, getTotalMonthlyPremium, getMemberPlans, formatCurrency } from "@/lib/plans";
import { format, addMonths, startOfMonth } from "date-fns";
import useSubmitGuard from "@/lib/useSubmitGuard";

const TYPE_LABELS = {
  monthly: "Plan",
  cow_savings: "Cow Savings",
  admin_fee: "R50 Fee",
  addon: "Add-on",
};
const TYPE_ORDER = { monthly: 0, addon: 1, cow_savings: 2, admin_fee: 3 };

function getExpectedMonths(joinDate) {
  if (!joinDate) return [];
  const start = startOfMonth(new Date(joinDate));
  const now = startOfMonth(new Date());
  const months = [];
  let current = start;
  while (current <= now) {
    months.push(format(current, "yyyy-MM"));
    current = addMonths(current, 1);
  }
  return months;
}

function MonthRow({ month, payment, memberId, expectedAmount, queryKey }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    status: payment?.status || "paid",
    amount: payment?.amount || expectedAmount,
    payment_date: payment?.payment_date || new Date().toISOString().split("T")[0],
    reference: payment?.reference || "",
  });

  const saveMutation = useMutation({
    mutationFn: async ({ override } = {}) => {
      if (override) {
        // If approving cow savings POP, update SavingsAccount balance (prevent double-counting)
        if (override.cow_proof_status === "verified" && payment?.cow_proof_status !== "verified") {
          const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: memberId });
          if (accounts.length > 0) {
            const acc = accounts[0];
            await db.entities.SavingsAccount.update(acc.id, { balance: (acc.balance || 0) + (payment?.amount || 0) });
          }
        }
        return db.entities.Payment.update(payment.id, override);
      }
      const data = {
        ...form,
        amount: Number(form.amount),
        // When admin marks as paid, auto-verify proof status
        proof_status: form.status === "paid" ? "verified" : (payment?.proof_status || "not_submitted"),
      };
      if (payment?.id) {
        return db.entities.Payment.update(payment.id, data);
      } else {
        return db.entities.Payment.create({
          member_profile_id: memberId,
          month,
          type: "monthly",
          ...data,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["savings-account", memberId] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["payments", memberId] });
      setEditing(false);
    },
  });

  const paid = payment?.status === "paid";
  const pending = payment && payment.status !== "paid";

  if (editing) {
    return (
      <div className="border rounded-lg p-3 bg-card space-y-2">
        <p className="text-sm font-semibold">{format(new Date(month + "-01"), "MMMM yyyy")}</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs">Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Amount (R)</Label>
            <Input
              className="h-8 text-xs"
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </div>
          <div>
            <Label className="text-xs">Payment Date</Label>
            <Input
              className="h-8 text-xs"
              type="date"
              value={form.payment_date}
              onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
            />
          </div>
          <div>
            <Label className="text-xs">Reference</Label>
            <Input
              className="h-8 text-xs"
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              placeholder="Ref #"
            />
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}>
            <X className="w-3 h-3 mr-1" /> Cancel
          </Button>
          <Button size="sm" className="h-7 text-xs" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Check className="w-3 h-3 mr-1" />}
            Save
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-lg border ${paid ? "bg-primary/5 border-primary/20" : "bg-destructive/5 border-destructive/20"}`}>
    <div className="flex items-center justify-between px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        {paid ? (
          <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" />
        ) : pending ? (
          <Clock className="w-4 h-4 text-accent flex-shrink-0" />
        ) : (
          <XCircle className="w-4 h-4 text-destructive flex-shrink-0" />
        )}
        <div>
          <p className="text-sm font-medium">
            {format(new Date(month + "-01"), "MMMM yyyy")}
            {payment?.type && (
              <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                {TYPE_LABELS[payment.type] || payment.type}
              </span>
            )}
          </p>
          {payment?.payment_date && (
            <p className="text-xs text-muted-foreground">
              Paid: {new Date(payment.payment_date).toLocaleDateString("en-ZA")}
              {payment.reference ? ` · Ref: ${payment.reference}` : ""}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          <p className="text-sm font-semibold">
            {payment?.amount ? formatCurrency(payment.amount) : formatCurrency(expectedAmount)}
          </p>
          <Badge
            variant="secondary"
            className={`text-xs mt-0.5 ${
              paid ? "bg-primary/10 text-primary" : pending ? "bg-accent/20 text-accent-foreground" : "bg-destructive/10 text-destructive"
            }`}
          >
            {paid ? "Paid" : pending ? payment.status : "Missed"}
          </Badge>
        </div>
        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => {
          setForm({
            status: payment?.status || "paid",
            amount: payment?.amount || expectedAmount,
            payment_date: payment?.payment_date || new Date().toISOString().split("T")[0],
            reference: payment?.reference || "",
          });
          setEditing(true);
        }}>
          <Pencil className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>

    {/* Plan POP Review (FNB) */}
    {payment?.proof_url && (
      <div className={`mt-2 pt-2 border-t flex items-center gap-2 flex-wrap ${
        payment.proof_status === "pending_review" ? "border-accent/40" : "border-border"
      }`}>
        <span className="text-xs font-semibold text-primary">Plan POP (FNB):</span>
        {payment.proof_status === "pending_review" && (
          <span className="text-xs font-semibold text-accent-foreground bg-accent/20 px-2 py-0.5 rounded-full">⏳ Awaiting</span>
        )}
        {payment.proof_status === "verified" && (
          <span className="text-xs font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">✓ Verified</span>
        )}
        {payment.proof_status === "rejected" && (
          <span className="text-xs font-semibold text-destructive bg-destructive/10 px-2 py-0.5 rounded-full">✗ Rejected</span>
        )}
        <a href={payment.proof_url} target="_blank" rel="noopener noreferrer">
          <Button size="sm" variant="outline" className="h-7 text-xs">
            <FileText className="w-3 h-3 mr-1" /> View
          </Button>
        </a>
        {payment.proof_status !== "verified" && (
          <Button size="sm" className="h-7 text-xs bg-primary" onClick={() =>
            saveMutation.mutate({ override: { proof_status: "verified", status: "paid", payment_date: new Date().toISOString().split("T")[0] } })
          } disabled={saveMutation.isPending}>
            <ShieldCheck className="w-3 h-3 mr-1" /> Approve
          </Button>
        )}
        {payment.proof_status !== "rejected" && payment.proof_status !== "not_submitted" && (
          <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() =>
            saveMutation.mutate({ override: { proof_status: "rejected" } })
          } disabled={saveMutation.isPending}>
            <ShieldX className="w-3 h-3 mr-1" /> Reject
          </Button>
        )}
      </div>
    )}

    {/* Cow Savings POP Review (Capitec) */}
    {payment?.cow_proof_url && (
      <div className={`mt-2 pt-2 border-t flex items-center gap-2 flex-wrap ${
        payment.cow_proof_status === "pending_review" ? "border-accent/40" : "border-border"
      }`}>
        <span className="text-xs font-semibold text-accent-foreground">Cow POP (Capitec):</span>
        {payment.cow_proof_status === "pending_review" && (
          <span className="text-xs font-semibold text-accent-foreground bg-accent/20 px-2 py-0.5 rounded-full">⏳ Awaiting</span>
        )}
        {payment.cow_proof_status === "verified" && (
          <span className="text-xs font-semibold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">✓ Verified</span>
        )}
        {payment.cow_proof_status === "rejected" && (
          <span className="text-xs font-semibold text-destructive bg-destructive/10 px-2 py-0.5 rounded-full">✗ Rejected</span>
        )}
        <a href={payment.cow_proof_url} target="_blank" rel="noopener noreferrer">
          <Button size="sm" variant="outline" className="h-7 text-xs">
            <FileText className="w-3 h-3 mr-1" /> View
          </Button>
        </a>
        {payment.cow_proof_status !== "verified" && (
          <Button size="sm" className="h-7 text-xs bg-accent text-accent-foreground" onClick={() =>
            saveMutation.mutate({ override: { cow_proof_status: "verified" } })
          } disabled={saveMutation.isPending}>
            <ShieldCheck className="w-3 h-3 mr-1" /> Approve
          </Button>
        )}
        {payment.cow_proof_status !== "rejected" && payment.cow_proof_status !== "not_submitted" && (
          <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() =>
            saveMutation.mutate({ override: { cow_proof_status: "rejected" } })
          } disabled={saveMutation.isPending}>
            <ShieldX className="w-3 h-3 mr-1" /> Reject
          </Button>
        )}
      </div>
    )}
    </div>
  );
}

function AdminAddPaymentForm({ member, queryKey, onDone }) {
  const queryClient = useQueryClient();
  const expectedMonthly = getTotalMonthlyPremium(member);

  const [form, setForm] = useState({
    allocation: "plan",
    month: new Date().toISOString().slice(0, 7),
    amount: String(expectedMonthly || ""),
    reference: member?.full_name || "",
    payment_date: new Date().toISOString().split("T")[0],
    status: "paid",
  });
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const guard = useSubmitGuard();

  const createPayment = useMutation({
    mutationFn: async (data) => {
      const payment = await db.entities.Payment.create(data);
      // If cow savings payment marked as paid, update the SavingsAccount balance
      if (form.allocation === "cow_savings" && data.status === "paid") {
        try {
          const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: member.id });
          if (accounts.length > 0) {
            const acc = accounts[0];
            await db.entities.SavingsAccount.update(acc.id, { balance: (acc.balance || 0) + data.amount });
          } else {
            await db.entities.SavingsAccount.create({
              member_profile_id: member.id,
              member_name: member.full_name || "",
              member_phone: member.phone || "",
              branch: member.branch,
              balance: data.amount,
              status: "active",
              account_number: `SAV${Date.now()}`.slice(0, 12),
            });
          }
        } catch (err) {
          // The payment is already saved; never make the form look failed (that caused duplicate saves)
          console.error("Cow savings balance update failed", err);
        }
      }
      return payment;
    },
    onError: () => guard.release(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      queryClient.invalidateQueries({ queryKey: ["savings-account", member?.id] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["payments", member?.id] });
      onDone();
    },
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
      setProofUrl(file_url);
    } catch (err) {
      alert("Upload failed: " + (err?.message || "Please try again."));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!guard.start()) return;
    const isPlan = form.allocation === "plan";
    const isAdminFee = form.allocation === "admin_fee";
    createPayment.mutate({
      member_profile_id: member.id,
      month: form.month,
      amount: parseFloat(form.amount),
      reference: form.reference,
      payment_date: form.payment_date,
      status: form.status,
      type: isAdminFee ? "admin_fee" : (form.allocation === "cow_savings" ? "cow_savings" : "monthly"),
      // Plan proof
      proof_url: isPlan ? proofUrl : "",
      proof_status: isPlan ? (proofUrl ? "pending_review" : "not_submitted") : "not_submitted",
      // Cow savings proof
      cow_proof_url: !isPlan && !isAdminFee ? proofUrl : "",
      cow_proof_status: (!isPlan && !isAdminFee && proofUrl) ? "pending_review" : "not_submitted",
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 border rounded-xl p-4 bg-muted/30">
      <p className="text-sm font-semibold flex items-center gap-2"><Plus className="w-4 h-4" /> Record Office Payment</p>

      <div>
        <Label className="text-xs">Allocate to *</Label>
        <Select value={form.allocation} onValueChange={(v) => {
          const amt = v === "plan" ? String(expectedMonthly || "") : v === "admin_fee" ? "50" : "";
          setForm({ ...form, allocation: v, amount: amt });
        }}>
          <SelectTrigger className="h-9 text-xs mt-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="plan"><span className="flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5" /> Insurance Plan (FNB)</span></SelectItem>
            <SelectItem value="cow_savings"><span className="flex items-center gap-1.5"><PiggyBank className="w-3.5 h-3.5" /> Cow Savings (Capitec)</span></SelectItem>
            <SelectItem value="admin_fee">R50 Registration Fee</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">Month *</Label>
          <Input type="month" className="h-8 text-xs" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Amount (R) *</Label>
          <Input type="number" className="h-8 text-xs" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Payment Date</Label>
          <Input type="date" className="h-8 text-xs" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label className="text-xs">Reference</Label>
        <Input className="h-8 text-xs" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="e.g. member name" />
      </div>

      {/* Proof upload (optional for admin) */}
      <div>
        <Label className="text-xs">Proof of Payment (optional)</Label>
        <label className={`mt-1 flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed cursor-pointer transition-colors text-xs
          ${proofUrl ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:bg-muted"}`}>
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
            : proofUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
            : <Camera className="w-3.5 h-3.5 text-muted-foreground" />}
          <span className={proofUrl ? "text-primary font-medium" : "text-muted-foreground"}>
            {uploading ? "Uploading…" : proofUrl ? "Proof uploaded ✓" : "Upload proof (optional)"}
          </span>
          <input type="file" className="hidden" accept="image/*,.pdf" onChange={handleFileUpload} />
        </label>
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="ghost" size="sm" className="flex-1 h-8 text-xs" onClick={onDone}>Cancel</Button>
        <Button type="submit" size="sm" className="flex-1 h-8 text-xs" disabled={createPayment.isPending || uploading}>
          {createPayment.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
          Save Payment
        </Button>
      </div>
    </form>
  );
}

export default function MemberPaymentHistory({ member, open, onOpenChange }) {
  const queryKey = ["member-payments", member?.id];
  const [showAddForm, setShowAddForm] = useState(false);

  const { data: payments = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => db.entities.Payment.filter({ member_profile_id: member.id }),
    enabled: open && !!member?.id,
  });

  if (!member) return null;

  const activePlans = getMemberPlans(member);
  const expectedMonthly = getTotalMonthlyPremium(member);
  const months = getExpectedMonths(member.join_date);

  // Every single payment record, oldest first
  const paymentRows = payments
    .map((p) => ({ ...p, month: p.month || (p.payment_date ? String(p.payment_date).slice(0, 7) : "") }))
    .filter((p) => p.month)
    .sort((a, b) => a.month.localeCompare(b.month) || (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9));

  const paidMonths = new Set(paymentRows.filter((p) => p.status === "paid").map((p) => p.month));
  const paidCount = months.filter((m) => paidMonths.has(m)).length;
  const missedCount = months.filter((m) => !paidMonths.has(m)).length;

  // Months with no payment recorded at all still show as "Missed"
  const missingMonths = months.filter((m) => !paymentRows.some((p) => p.month === m));
  const timeline = [
    ...paymentRows.map((p) => ({ key: p.id, month: p.month, payment: p })),
    ...missingMonths.map((m) => ({ key: `missed-${m}`, month: m, payment: undefined })),
  ].sort((a, b) => a.month.localeCompare(b.month) || (TYPE_ORDER[a.payment?.type] ?? 9) - (TYPE_ORDER[b.payment?.type] ?? 9));

  // Cow savings total (verified — proof_url NOT required for admin-recorded payments)
  const cowSavingsTotal = payments
    .filter((p) => p.cow_proof_status === "verified")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md w-[95vw] max-h-[92vh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-base pr-6">Payment History — {member.full_name}</DialogTitle>
        </DialogHeader>

        <div className="overflow-y-auto min-h-0 space-y-2 pr-1">

        {/* Admin fee status */}
        {!member.admin_fee_paid && !payments.some((p) => p.type === "admin_fee" && p.status === "paid") && (
          <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 text-xs text-destructive mb-1">
            <span className="font-semibold">⚠️ R50 Registration Fee: Outstanding</span>
          </div>
        )}
        {(member.admin_fee_paid || payments.some((p) => p.type === "admin_fee" && p.status === "paid")) && (
          <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-xs text-green-700 mb-1">
            <span className="font-semibold">✓ R50 Registration Fee: Paid</span>
          </div>
        )}

        {/* Summary stats */}
        <div className="grid grid-cols-3 gap-2 text-sm mb-1">
          <div className="bg-primary/10 rounded-lg p-2.5 text-center">
            <p className="text-lg font-bold text-primary">{paidCount}</p>
            <p className="text-[10px] text-muted-foreground">Plan Paid</p>
          </div>
          <div className="bg-destructive/10 rounded-lg p-2.5 text-center">
            <p className="text-lg font-bold text-destructive">{missedCount}</p>
            <p className="text-[10px] text-muted-foreground">Missed</p>
          </div>
          <div className="bg-accent/10 rounded-lg p-2.5 text-center">
            <p className="text-lg font-bold text-accent-foreground">{formatCurrency(cowSavingsTotal)}</p>
            <p className="text-[10px] text-muted-foreground">Cow Savings</p>
          </div>
        </div>

        {activePlans.length > 0 && (
          <p className="text-xs text-muted-foreground px-1">
            {activePlans.map((p) => p.name.split("–")[0].trim()).join(" + ")}
            {member.grocery_addon ? " · Grocery add-on" : ""}{member.goat_addon ? " · Goat add-on" : ""}
            {" · "}<strong>{formatCurrency(expectedMonthly)}/mo</strong>
          </p>
        )}

        {/* Add payment button */}
        {!showAddForm && (
          <Button size="sm" variant="outline" className="h-8 text-xs w-full gap-1.5" onClick={() => setShowAddForm(true)}>
            <Plus className="w-3.5 h-3.5" /> Record Office Payment
          </Button>
        )}

        {showAddForm && (
          <AdminAddPaymentForm member={member} queryKey={queryKey} onDone={() => setShowAddForm(false)} />
        )}

        <div className="space-y-1.5">
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              {/* Full history: first payment through to the last, plus any missed months */}
              {timeline.map(({ key, month, payment }) => (
                <MonthRow
                  key={key}
                  month={month}
                  payment={payment}
                  memberId={member.id}
                  expectedAmount={expectedMonthly}
                  queryKey={queryKey}
                />
              ))}
              {timeline.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-6">No payment history yet.</p>
              )}
            </>
          )}
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}