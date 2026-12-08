import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  PiggyBank, CheckCircle, X, Clock, Eye, TrendingUp, Users, Loader2, CheckCircle2, XCircle
} from "lucide-react";
import AdminFeeIndicator from "@/components/admin/AdminFeeIndicator";
import { notifyMemberWhatsApp } from "@/lib/whatsappNotify";

const statusConfig = {
  pending: { label: "Pending", color: "bg-accent/20 text-accent-foreground", icon: Clock },
  approved: { label: "Approved", color: "bg-green-100 text-green-700", icon: CheckCircle },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive", icon: X },
  collected: { label: "Collected", color: "bg-primary/10 text-primary", icon: CheckCircle },
  completed: { label: "Completed", color: "bg-green-100 text-green-700", icon: CheckCircle },
};

function ReviewDialog({ request, open, onClose, onSuccess }) {
  const [form, setForm] = useState({ admin_notes: "", monthly_installment: String(request?.monthly_installment || ""), status: "" });
  const queryClient = useQueryClient();

  const updateRequest = useMutation({
    mutationFn: (data) => db.entities.CowCreditRequest.update(request.id, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["all-credit-requests"] });
      if (request?.member_profile_id && (variables.status === "approved" || variables.status === "rejected")) {
        notifyMemberWhatsApp(
          request.member_profile_id,
          "credit_request_update",
          { item_name: request.item_name || "", status: variables.status },
          `credit:${request.id}:${variables.status}`,
        );
      }
      onSuccess();
      onClose();
    },
  });

  const handleDecision = (status) => {
    updateRequest.mutate({
      status,
      admin_notes: form.admin_notes,
      monthly_installment: parseFloat(form.monthly_installment || 0),
      approved_date: new Date().toISOString().slice(0, 10),
    });
  };

  if (!request) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Cow Credit Request</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="bg-muted/50 rounded-lg p-3 space-y-1">
            <p><strong>Member:</strong> {request.member_name}</p>
            <p><strong>Phone:</strong> {request.member_phone}</p>
            <p><strong>Cow/Combo:</strong> {request.item_name}</p>
            <p><strong>Price:</strong> R{request.item_price?.toLocaleString("en-ZA")}</p>
            <p><strong>Savings Balance:</strong> R{request.savings_balance_at_request?.toLocaleString("en-ZA")}</p>
            <p className="font-semibold text-destructive"><strong>Shortfall:</strong> R{request.shortfall?.toLocaleString("en-ZA")}</p>
          </div>
          {request.reason && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Member's Reason</p>
              <p className="text-sm bg-muted/30 rounded p-2">{request.reason}</p>
            </div>
          )}
          <div>
            <Label>Monthly Installment (R)</Label>
            <Input type="number" value={form.monthly_installment} onChange={(e) => setForm({ ...form, monthly_installment: e.target.value })} />
          </div>
          <div>
            <Label>Management Notes</Label>
            <Textarea className="h-20" placeholder="Reason for approval or rejection…" value={form.admin_notes} onChange={(e) => setForm({ ...form, admin_notes: e.target.value })} />
          </div>
          <div className="flex gap-2 pt-2">
            <Button
              className="flex-1 bg-green-600 hover:bg-green-700 text-white"
              disabled={updateRequest.isPending}
              onClick={() => handleDecision("approved")}
            >
              {updateRequest.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <CheckCircle className="w-4 h-4 mr-1" />}
              Approve
            </Button>
            <Button
              className="flex-1"
              variant="destructive"
              disabled={updateRequest.isPending}
              onClick={() => handleDecision("rejected")}
            >
              <X className="w-4 h-4 mr-1" /> Reject
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function UpdateBalanceDialog({ account, open, onClose, onSuccess }) {
  const [adjustment, setAdjustment] = useState("");
  const [notes, setNotes] = useState("");
  const queryClient = useQueryClient();

  // Reset fields when dialog opens for a different account
  useEffect(() => {
    if (open) {
      setAdjustment("");
      setNotes("");
    }
  }, [open, account?.id]);

  const updateAccount = useMutation({
    mutationFn: async (data) => {
      const amount = parseFloat(adjustment || 0);
      const current = await db.entities.SavingsAccount.get(account.id);
      const newBalance = (current.balance || 0) + amount;
      await db.entities.SavingsAccount.update(account.id, { balance: newBalance, notes: data.notes });
      // Record it as a real payment so the member's app and the admin reports show the same thing
      if (amount > 0) {
        const today = new Date().toISOString().slice(0, 10);
        await db.entities.Payment.create({
          member_profile_id: account.member_profile_id,
          amount,
          month: today.slice(0, 7),
          type: "cow_savings",
          status: "paid",
          payment_date: today,
          reference: data.notes || "Office entry",
          cow_proof_status: "verified",
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["savings-account", account?.member_profile_id] });
      queryClient.invalidateQueries({ queryKey: ["savings-payments", account?.member_profile_id] });
      queryClient.invalidateQueries({ queryKey: ["all-payments-fees"] });
      onSuccess();
      onClose();
    },
  });

  if (!account) return null;

  const newBalance = (account.balance || 0) + parseFloat(adjustment || 0);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Office Payment Entry</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">Member: <strong>{account.member_name}</strong></p>
          <p className="text-xs text-muted-foreground">
            Recorded as a payment, so it appears in the member's app and on the admin payment reports.
          </p>
          <div className="bg-muted/50 rounded-lg p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current Balance</span>
              <span className="font-semibold">R{(account.balance || 0).toLocaleString("en-ZA")}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">New Balance</span>
              <span className="font-bold text-primary">R{newBalance.toLocaleString("en-ZA")}</span>
            </div>
          </div>
          <div>
            <Label>Amount Received (R)</Label>
            <Input type="number" placeholder="e.g. 200" value={adjustment} onChange={(e) => setAdjustment(e.target.value)} />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea className="h-16" placeholder="Optional note about balance update…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <Button
            className="w-full"
            disabled={updateAccount.isPending || !adjustment}
            onClick={() => updateAccount.mutate({ notes })}
          >
            {updateAccount.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <TrendingUp className="w-4 h-4 mr-1" />}
            Record Payment
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminSavings() {
  const [reviewRequest, setReviewRequest] = useState(null);
  const [updateAccount, setUpdateAccount] = useState(null);
  const [tab, setTab] = useState("requests");

  const { data: creditRequests = [], isLoading: loadingReq } = useQuery({
    queryKey: ["all-credit-requests"],
    queryFn: () => db.entities.CowCreditRequest.list("-created_date", 100),
  });

  const { data: savingsAccounts = [], isLoading: loadingAcc } = useQuery({
    queryKey: ["all-savings-accounts"],
    queryFn: () => db.entities.SavingsAccount.list("-created_date", 200),
  });

  const { data: allMembers = [] } = useQuery({
    queryKey: ["all-members-fees"],
    queryFn: () => db.entities.MemberProfile.list("-created_date", 500),
  });

  const { data: allPayments = [] } = useQuery({
    queryKey: ["all-payments-fees"],
    queryFn: () => db.entities.Payment.filter({ type: "admin_fee" }, "-created_date", 500),
  });

  const pendingRequests = creditRequests.filter((r) => r.status === "pending");
  const totalSavings = savingsAccounts.reduce((s, a) => s + (a.balance || 0), 0);
  const feesPaid = allMembers.filter((m) => m.admin_fee_paid || m.admin_fee_proof_status === "verified" || allPayments.some((p) => p.member_profile_id === m.id && p.status === "paid")).length;
  const feesUnpaid = allMembers.length - feesPaid;

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center gap-2">
        <PiggyBank className="w-5 h-5 text-accent-foreground" />
        <h2 className="text-xl font-bold">Savings & Cow Credit</h2>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold">{savingsAccounts.length}</p>
            <p className="text-xs text-muted-foreground mt-1">Savings Accounts</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-accent-foreground">R{totalSavings.toLocaleString("en-ZA")}</p>
            <p className="text-xs text-muted-foreground mt-1">Total Savings</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-destructive">{pendingRequests.length}</p>
            <p className="text-xs text-muted-foreground mt-1">Pending Requests</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b pb-0 flex-wrap">
        {[
          { key: "requests", label: `Credit Requests (${pendingRequests.length} pending)` },
          { key: "accounts", label: `Savings Accounts (${savingsAccounts.length})` },
          { key: "fees", label: `R50 Fees (${feesUnpaid} unpaid)` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Credit Requests */}
      {tab === "requests" && (
        <div className="space-y-3">
          {loadingReq ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : creditRequests.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No credit requests yet.</CardContent></Card>
          ) : (
            creditRequests.map((req) => {
              const s = statusConfig[req.status] || statusConfig.pending;
              const Icon = s.icon;
              return (
                <Card key={req.id} className={req.status === "pending" ? "border-accent/40" : ""}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-sm">{req.member_name}</p>
                        <p className="text-xs text-muted-foreground">{req.member_phone} · {req.branch}</p>
                      </div>
                      <Badge className={s.color} variant="outline">
                        <Icon className="w-3 h-3 mr-1" />{s.label}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                      <div className="bg-muted/50 rounded p-2 text-center">
                        <p className="font-semibold">{req.item_name}</p>
                        <p className="text-muted-foreground">Requested</p>
                      </div>
                      <div className="bg-muted/50 rounded p-2 text-center">
                        <p className="font-semibold">R{req.item_price?.toLocaleString("en-ZA")}</p>
                        <p className="text-muted-foreground">Price</p>
                      </div>
                      <div className="bg-destructive/10 rounded p-2 text-center">
                        <p className="font-semibold text-destructive">R{req.shortfall?.toLocaleString("en-ZA")}</p>
                        <p className="text-muted-foreground">Shortfall</p>
                      </div>
                    </div>
                    {req.reason && (
                      <p className="text-xs text-muted-foreground bg-muted/30 rounded p-2 mb-2 italic">"{req.reason}"</p>
                    )}
                    {req.admin_notes && (
                      <p className="text-xs bg-green-50 border border-green-200 rounded p-2 mb-2">
                        <strong>Decision note:</strong> {req.admin_notes}
                      </p>
                    )}
                    {req.status === "pending" && (
                      <Button size="sm" onClick={() => setReviewRequest(req)} className="w-full mt-1">
                        <Eye className="w-3 h-3 mr-1" /> Review Request
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Savings Accounts */}
      {tab === "accounts" && (
        <div className="space-y-3">
          {loadingAcc ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : savingsAccounts.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No savings accounts yet.</CardContent></Card>
          ) : (
            savingsAccounts.map((acc) => (
              <Card key={acc.id}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm">{acc.member_name || "Unknown"}</p>
                    <p className="text-xs text-muted-foreground">{acc.account_number} · {acc.branch}</p>
                    <p className="text-lg font-bold mt-1">R{(acc.balance || 0).toLocaleString("en-ZA")}</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge className={acc.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}>
                      {acc.status}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => setUpdateAccount(acc)}>
                      <TrendingUp className="w-3 h-3 mr-1" /> Record Payment
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* R50 Registration Fees */}
      {tab === "fees" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 mb-2">
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{feesPaid}</p>
                <p className="text-xs text-green-700 mt-0.5">Paid</p>
              </CardContent>
            </Card>
            <Card className="border-destructive/30 bg-destructive/5">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-destructive">{feesUnpaid}</p>
                <p className="text-xs text-destructive mt-0.5">Unpaid</p>
              </CardContent>
            </Card>
          </div>
          {allMembers.map((m) => {
            const memberPayments = allPayments.filter((p) => p.member_profile_id === m.id);
            const isPaid = m.admin_fee_paid || m.admin_fee_proof_status === "verified" || memberPayments.some((p) => p.status === "paid");
            const hasPendingProof = m.admin_fee_proof_status === "pending_review" && !isPaid;
            return (
              <Card key={m.id} className={isPaid ? "border-green-200" : hasPendingProof ? "border-amber-300" : "border-destructive/30"}>
                <CardContent className="p-3 flex items-center gap-3">
                  {isPaid
                    ? <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                    : hasPendingProof
                    ? <Clock className="w-5 h-5 text-amber-500 flex-shrink-0" />
                    : <XCircle className="w-5 h-5 text-destructive flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{m.full_name}</p>
                    <p className="text-xs text-muted-foreground">{m.phone} · {m.account_number}</p>
                  </div>
                  <AdminFeeIndicator member={m} payments={memberPayments} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ReviewDialog
        request={reviewRequest}
        open={!!reviewRequest}
        onClose={() => setReviewRequest(null)}
        onSuccess={() => {}}
      />
      <UpdateBalanceDialog
        account={updateAccount}
        open={!!updateAccount}
        onClose={() => setUpdateAccount(null)}
        onSuccess={() => {}}
      />
    </div>
  );
}