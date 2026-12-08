import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  PiggyBank, TrendingUp, AlertCircle, CheckCircle, Clock,
  ArrowDownLeft, Loader2, ShoppingCart, X, Plus, Camera, Upload, CopyIcon
} from "lucide-react";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { useMemberSession } from "@/lib/MemberSessionContext";

const statusConfig = {
  pending: { label: "Pending Review", color: "bg-accent/20 text-accent-foreground", icon: Clock },
  approved: { label: "Approved", color: "bg-green-100 text-green-700", icon: CheckCircle },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive", icon: X },
  collected: { label: "Cow Collected", color: "bg-primary/10 text-primary", icon: CheckCircle },
  completed: { label: "Completed", color: "bg-green-100 text-green-700", icon: CheckCircle },
};

function CowCreditRequestDialog({ account, profile, open, onClose, onSuccess }) {
  const [form, setForm] = useState({ item_name: "", item_price: "", reason: "", monthly_installment: "" });
  const queryClient = useQueryClient();

  const createRequest = useMutation({
    mutationFn: (data) => db.entities.CowCreditRequest.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["credit-requests", profile?.id] });
      onSuccess();
      onClose();
    },
  });

  const shortfall = Math.max(0, parseFloat(form.item_price || 0) - (account?.balance || 0));

  const handleSubmit = (e) => {
    e.preventDefault();
    createRequest.mutate({
      member_profile_id: profile.id,
      savings_account_id: account.id,
      member_name: profile.full_name,
      member_phone: profile.phone,
      branch: profile.branch,
      item_name: form.item_name,
      item_price: parseFloat(form.item_price),
      savings_balance_at_request: account.balance || 0,
      shortfall,
      monthly_installment: parseFloat(form.monthly_installment || 0),
      reason: form.reason,
      status: "pending",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Request Cow on Credit</DialogTitle>
        </DialogHeader>
        <div className="bg-accent/10 border border-accent/30 rounded-lg px-3 py-2 text-xs">
          <p className="font-semibold text-accent-foreground">Current Savings Balance</p>
          <p className="text-2xl font-bold mt-0.5">R{(account?.balance || 0).toLocaleString("en-ZA")}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          If you don't have enough savings, management can approve a cow on credit. You'll continue paying the balance in monthly installments.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Cow / Combo Name *</Label>
            <Input required placeholder="e.g. Nguni Bull or Starter Pack" value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
          </div>
          <div>
            <Label>Cow / Combo Price (R) *</Label>
            <Input required type="number" placeholder="e.g. 8000" value={form.item_price} onChange={(e) => setForm({ ...form, item_price: e.target.value })} />
          </div>
          {form.item_price && (
            <div className={`rounded-lg px-3 py-2 text-xs ${shortfall > 0 ? "bg-destructive/10 border border-destructive/20" : "bg-green-50 border border-green-200"}`}>
              {shortfall > 0 ? (
                <>
                  <p className="font-semibold text-destructive">Shortfall: R{shortfall.toLocaleString("en-ZA")}</p>
                  <p className="text-muted-foreground mt-0.5">This amount will require management approval for credit.</p>
                </>
              ) : (
                <p className="font-semibold text-green-700">✓ Your savings cover the full amount!</p>
              )}
            </div>
          )}
          {shortfall > 0 && (
            <div>
              <Label>Proposed Monthly Installment (R)</Label>
              <Input type="number" placeholder="e.g. 500" value={form.monthly_installment} onChange={(e) => setForm({ ...form, monthly_installment: e.target.value })} />
            </div>
          )}
          <div>
            <Label>Reason for Request *</Label>
            <Textarea required placeholder="Explain why you need this cow and why urgently…" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="h-20" />
          </div>
          <Button type="submit" className="w-full" disabled={createRequest.isPending}>
            {createRequest.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <ShoppingCart className="w-4 h-4 mr-1" />}
            Submit Request to Management
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SavingsPOPDialog({ profile, open, onClose, onSuccess }) {
  const [form, setForm] = useState({ month: new Date().toISOString().slice(0, 7), amount: "", reference: "", cow_proof_url: "" });
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();

  const createPayment = useMutation({
    mutationFn: (data) => db.entities.Payment.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-payments", profile?.id] });
      onSuccess();
      onClose();
    },
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
    setForm((f) => ({ ...f, cow_proof_url: file_url }));
    setUploading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    createPayment.mutate({
      member_profile_id: profile.id,
      month: form.month,
      amount: parseFloat(form.amount),
      reference: form.reference,
      cow_proof_url: form.cow_proof_url,
      cow_proof_status: form.cow_proof_url ? "pending_review" : "not_submitted",
      proof_status: "not_submitted",
      status: "pending",
      type: "monthly",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Submit Cow Savings Payment</DialogTitle>
        </DialogHeader>
        <div className="bg-accent/10 border border-accent/30 rounded-lg px-3 py-2 text-xs">
          <p className="font-semibold text-accent-foreground mb-0.5">Pay to Capitec Business Account</p>
          <p className="text-muted-foreground">Account Name: <strong>Tulnat Livestock</strong></p>
          <p className="text-muted-foreground">Account No: <strong>1054980055</strong></p>
          <p className="text-muted-foreground">Reference: <strong>Your Full Name</strong></p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Payment Month *</Label>
            <Input type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
          </div>
          <div>
            <Label>Amount Saved (R) *</Label>
            <Input type="number" required placeholder="e.g. 200" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <Label>Your Full Name (reference used)</Label>
            <Input placeholder="e.g. John Dlamini" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <div>
            <Label>Proof of Payment (Capitec)</Label>
            <label className={`flex items-center gap-2 px-3 py-3 rounded-lg border border-dashed cursor-pointer transition-colors mt-1 ${form.cow_proof_url ? "border-accent bg-accent/5" : "hover:bg-muted"}`}>
              {uploading ? <Loader2 className="w-4 h-4 animate-spin text-accent-foreground" />
                : form.cow_proof_url ? <CheckCircle className="w-4 h-4 text-accent-foreground" />
                : <Camera className="w-4 h-4 text-muted-foreground" />}
              <span className={`text-sm ${form.cow_proof_url ? "text-accent-foreground font-medium" : "text-muted-foreground"}`}>
                {uploading ? "Uploading…" : form.cow_proof_url ? "Uploaded ✓ (tap to replace)" : "Take photo or choose file"}
              </span>
              <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" onChange={handleFileUpload} />
            </label>
          </div>
          <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90" disabled={createPayment.isPending || uploading}>
            {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Upload className="w-4 h-4 mr-1" />}
            {uploading ? "Uploading…" : createPayment.isPending ? "Submitting…" : "Submit Savings Payment"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Savings() {
  const [showCreditRequest, setShowCreditRequest] = useState(false);
  const [showPOP, setShowPOP] = useState(false);
  const queryClient = useQueryClient();

  const { memberProfile: sessionProfile } = useMemberSession();
  const { profile: authProfile, isLoading: profileLoadingHook } = useMemberProfile();
  const profile = sessionProfile || authProfile;

  const { data: accounts = [], isLoading: accountsLoading } = useQuery({
    queryKey: ["savings-account", profile?.id],
    queryFn: () => db.entities.SavingsAccount.filter({ member_profile_id: profile?.id }),
    enabled: !!profile?.id,
  });
  const account = accounts[0];

  const createAccount = useMutation({
    mutationFn: () =>
      db.entities.SavingsAccount.create({
        member_profile_id: profile.id,
        member_name: profile.full_name,
        member_phone: profile.phone,
        branch: profile.branch,
        balance: 0,
        status: "active",
        account_number: `SAV${Date.now()}`.slice(0, 12),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["savings-account", profile?.id] }),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["savings-payments", profile?.id],
    queryFn: () =>
      db.entities.Payment.filter({ member_profile_id: profile?.id }, "-created_date", 36),
    enabled: !!profile?.id,
  });

  const { data: creditRequests = [] } = useQuery({
    queryKey: ["credit-requests", profile?.id],
    queryFn: () => db.entities.CowCreditRequest.filter({ member_profile_id: profile?.id }, "-created_date", 20),
    enabled: !!profile?.id,
  });

  // Only this member's own cow savings entries that carry evidence:
  // recorded by the office (type cow_savings) or sent by the member with a POP
  const savingsPayments = payments.filter(
    (p) => p.type === "cow_savings" || (p.cow_proof_status && p.cow_proof_status !== "not_submitted") || p.cow_proof_url
  );

  // Recorded total = office-recorded (paid) + member POPs awaiting/verified
  const savingsTotal = savingsPayments
    .filter((p) => p.status === "paid" || p.cow_proof_status === "verified" || p.cow_proof_status === "pending_review" || p.cow_proof_url)
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  // Auto-create savings account for all members if they don't have one yet
  React.useEffect(() => {
    if (!profile || accountsLoading || accounts.length > 0 || createAccount.isPending) return;
    createAccount.mutate();
  }, [profile, accountsLoading, accounts.length]);

  if (!profile) {
    return profileLoadingHook ? (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    ) : (
      <div className="text-center py-16 space-y-2">
        <p className="text-sm text-muted-foreground">We couldn't find your member profile.</p>
        <Button size="sm" variant="outline" onClick={() => (window.location.href = "/member-login")}>
          Sign in again
        </Button>
      </div>
    );
  }

  if (accountsLoading || (accounts.length === 0 && createAccount.isPending)) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Cow Savings Account</h2>
        <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => setShowPOP(true)}>
          <Upload className="w-4 h-4 mr-1" /> Submit POP
        </Button>
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-5 lg:items-start lg:gap-5 lg:space-y-0">
      <div className="space-y-4 lg:col-span-3">

      {/* Balance card */}
      <Card className="border-2 border-accent/30 bg-gradient-to-br from-accent/10 to-accent/5">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Recorded Cow Savings</p>
              <p className="text-4xl font-bold mt-1">
                R{savingsTotal.toLocaleString("en-ZA", { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-accent/30 flex items-center justify-center">
              <PiggyBank className="w-5 h-5 text-accent-foreground" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Savings Acc: <strong>{account?.account_number}</strong> · {account?.status}</p>

          {/* Banking details — always shown so member knows where to pay */}
          <div className="mt-4 p-3 rounded-lg bg-white/60 border border-accent/30 text-xs space-y-1">
            <p className="font-semibold text-accent-foreground mb-1.5">📲 Pay to Capitec Business Account</p>
            <div className="flex justify-between"><span className="text-muted-foreground">Account Name</span><span className="font-semibold">Tulnat Livestock</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Account No</span><span className="font-semibold">1054980055</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Reference</span><span className="font-semibold">Your Full Name</span></div>
          </div>

          {savingsTotal === 0 && (
            <p className="text-xs text-muted-foreground mt-3 text-center">
              Make your first payment above, then tap <strong>Submit POP</strong> to confirm your savings.
            </p>
          )}

          <div className="mt-4 p-3 rounded-lg bg-accent/20 border border-accent/30 text-xs">
            <p className="font-semibold text-accent-foreground mb-1">💡 Emergency Cow Credit</p>
            <p className="text-muted-foreground">
              If you need a cow urgently but don't have enough savings, you can request one on credit. 
              Management will review and approve. You pay the balance in monthly installments.
            </p>
          </div>
          <Button
            className="w-full mt-3 bg-accent text-accent-foreground hover:bg-accent/90"
            size="sm"
            onClick={() => setShowCreditRequest(true)}
          >
            <ShoppingCart className="w-4 h-4 mr-1" /> Request Cow (Credit / Savings)
          </Button>
        </CardContent>
      </Card>

      {/* Credit Requests */}
      {creditRequests.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Cow Credit Requests</h3>
          {creditRequests.map((req) => {
            const s = statusConfig[req.status] || statusConfig.pending;
            const Icon = s.icon;
            return (
              <Card key={req.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-1">
                    <p className="font-semibold text-sm">{req.item_name}</p>
                    <Badge className={s.color} variant="outline">
                      <Icon className="w-3 h-3 mr-1" />{s.label}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Price: R{req.item_price?.toLocaleString("en-ZA")} · 
                    Savings at time: R{req.savings_balance_at_request?.toLocaleString("en-ZA")} · 
                    Shortfall: R{req.shortfall?.toLocaleString("en-ZA")}
                  </p>
                  {req.admin_notes && (
                    <p className="text-xs mt-2 bg-muted rounded p-2">
                      <strong>Management note:</strong> {req.admin_notes}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      </div>

      {/* Savings contribution history */}
      <div className="space-y-2 lg:col-span-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Savings Contributions</h3>
          <span className="text-xs text-muted-foreground">
            Total <strong className="text-foreground">R{savingsTotal.toLocaleString("en-ZA")}</strong>
          </span>
        </div>
        {savingsPayments.length === 0 ? (
          <Card>
            <CardContent className="p-5 text-center text-sm text-muted-foreground">
              No savings contributions yet. Submit a cow savings payment from the Payments page.
            </CardContent>
          </Card>
        ) : (
          savingsPayments.map((p) => {
            const statusLabel = p.cow_proof_status === "verified" ? "Verified" : p.cow_proof_status === "pending_review" ? "Awaiting Review" : p.cow_proof_status === "rejected" ? "Rejected" : "Submitted";
            const statusColor = p.cow_proof_status === "verified" ? "bg-green-100 text-green-700" : p.cow_proof_status === "rejected" ? "bg-destructive/10 text-destructive" : "bg-accent/20 text-accent-foreground";
            return (
              <Card key={p.id}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                      <ArrowDownLeft className="w-4 h-4 text-accent-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">R{p.amount?.toLocaleString("en-ZA")}</p>
                      <p className="text-xs text-muted-foreground">{p.month || "—"}</p>
                    </div>
                  </div>
                  <Badge className={statusColor} variant="outline">{statusLabel}</Badge>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      </div>

      <CowCreditRequestDialog
        account={account}
        profile={profile}
        open={showCreditRequest}
        onClose={() => setShowCreditRequest(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["credit-requests", profile?.id] })}
      />

      {profile && (
        <SavingsPOPDialog
          profile={profile}
          open={showPOP}
          onClose={() => setShowPOP(false)}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["savings-payments", profile?.id] })}
        />
      )}
    </div>
  );
}