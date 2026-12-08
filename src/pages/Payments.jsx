import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Building2, Copy, CheckCheck, Camera, FileText,
  Loader2, Receipt, CheckCircle, Upload, Plus, AlertCircle, Download, Printer,
} from "lucide-react";
import { downloadPaymentReceipt } from "@/lib/paymentReceiptPDF";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLANS, getTotalMonthlyPremium } from "@/lib/plans";
import AccountStatusTab from "@/components/member/AccountStatusTab";
import SubmitPaymentTab from "@/components/member/SubmitPaymentTab";

const FNB_DETAILS = {
  bank: "FNB",
  accountName: "Tulnat Livestock",
  accountNumber: "63139202864",
  accountType: "Cheque Account",
  purpose: "Monthly Plan Payments",
  reference: "Your Full Name",
};

const CAPITEC_DETAILS = {
  bank: "Capitec Business",
  accountName: "Tulnat Livestock",
  accountNumber: "1054980055",
  accountType: "Cheque Account",
  purpose: "Cow Savings",
  reference: "Your Full Name",
};

const proofStatusConfig = {
  not_submitted: { label: "No Proof", color: "bg-muted text-muted-foreground" },
  pending_review: { label: "Awaiting Review", color: "bg-accent/20 text-accent-foreground" },
  verified: { label: "Verified ✓", color: "bg-green-100 text-green-700" },
  rejected: { label: "Proof Rejected", color: "bg-destructive/10 text-destructive" },
};

const paymentStatusConfig = {
  paid: { label: "Paid", color: "bg-green-100 text-green-700" },
  pending: { label: "Pending", color: "bg-accent/20 text-accent-foreground" },
  overdue: { label: "Overdue", color: "bg-destructive/10 text-destructive" },
  failed: { label: "Failed", color: "bg-destructive/10 text-destructive" },
};

function BankingCard({ details, accent }) {
  const [copied, setCopied] = useState(null);
  const copy = (val, key) => {
    navigator.clipboard.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };
  const borderColor = accent ? "border-accent/40 bg-accent/5" : "border-primary/20 bg-primary/5";
  const iconColor = accent ? "text-accent-foreground" : "text-primary";
  return (
    <Card className={`border-2 ${borderColor}`}>
      <CardHeader className="pb-2 pt-3 px-4">
        <CardTitle className="text-sm flex items-center gap-2">
          <Building2 className={`w-4 h-4 ${iconColor}`} />
          <span>{details.bank} — <span className="font-normal text-muted-foreground">{details.purpose}</span></span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-3 space-y-0">
        {[
          ["Bank", details.bank],
          ["Account Name", details.accountName],
          ["Account No.", details.accountNumber],
          ["Account Type", details.accountType],
          ["Use as Ref.", details.reference],
        ].map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-1.5 border-b border-primary/10 last:border-0">
            <span className="text-xs text-muted-foreground w-28 flex-shrink-0">{label}</span>
            <div className="flex items-center gap-1 flex-1 justify-end">
              <span className="text-xs font-semibold text-right">{value}</span>
              <button onClick={() => copy(value, label)} className="ml-1 p-1 rounded hover:bg-primary/10 transition-colors">
                {copied === label
                  ? <CheckCheck className="w-3 h-3 text-green-600" />
                  : <Copy className="w-3 h-3 text-muted-foreground" />}
              </button>
            </div>
          </div>
        ))}
        <p className="text-[11px] text-muted-foreground mt-2 pt-2 border-t border-primary/10">
          ⚠️ Always use your <strong>full name</strong> as the payment reference.
        </p>
      </CardContent>
    </Card>
  );
}

function AdminFeeAlert({ profile, payments, onSubmitAdminFee }) {
  if (!profile || profile.admin_fee_paid) return null;
  const adminFeePaid = payments.some((p) => p.type === "admin_fee" && p.status === "paid");
  if (adminFeePaid) return null;
  return (
    <Card className="border-2 border-destructive/40 bg-destructive/5">
      <CardContent className="p-4 flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-destructive">R50 Registration Fee Outstanding</p>
          <p className="text-xs text-muted-foreground mt-1">
            A once-off <strong>R50 admin registration fee</strong> is required to activate your cover. 
            Please pay it to the <strong>FNB account</strong> and submit proof below.
          </p>
          <Button size="sm" className="mt-2 bg-destructive hover:bg-destructive/90 text-white" onClick={onSubmitAdminFee}>
            <Upload className="w-3 h-3 mr-1" /> Submit R50 Fee Proof
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function NewPaymentDialog({ profile, open, onClose, onSuccess, isFirstPayment, isAdminFee }) {
  const planPrice = profile ? getTotalMonthlyPremium(profile) : 0;
  const defaultAmount = isAdminFee ? "50" : String(planPrice || "");
  const [allocation, setAllocation] = useState(isAdminFee ? "admin_fee" : "plan");
  const [form, setForm] = useState({ month: new Date().toISOString().slice(0, 7), amount: defaultAmount, reference: "", proof_url: "" });
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();

  const isCow = allocation === "cow_savings";

  useEffect(() => {
    if (open) {
      const price = profile ? getTotalMonthlyPremium(profile) : 0;
      setAllocation(isAdminFee ? "admin_fee" : "plan");
      setForm({ month: new Date().toISOString().slice(0, 7), amount: isAdminFee ? "50" : String(price || ""), reference: "", proof_url: "" });
    }
  }, [open, isAdminFee, profile]);

  const createPayment = useMutation({
    mutationFn: (data) => db.entities.Payment.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] });
      onSuccess();
      onClose();
    },
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
    setForm((f) => ({ ...f, proof_url: file_url }));
    setUploading(false);
  };

  const handleAllocationChange = (val) => {
    setAllocation(val);
    if (val === "plan") {
      setForm((f) => ({ ...f, amount: String(planPrice || "") }));
    } else if (val === "admin_fee") {
      setForm((f) => ({ ...f, amount: "50" }));
    } else {
      setForm((f) => ({ ...f, amount: "" }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cow = allocation === "cow_savings";
    createPayment.mutate({
      member_profile_id: profile.id,
      month: form.month,
      amount: parseFloat(form.amount),
      reference: form.reference,
      proof_url: !cow ? form.proof_url : "",
      proof_status: !cow && form.proof_url ? "pending_review" : "not_submitted",
      cow_proof_url: cow ? form.proof_url : "",
      cow_proof_status: cow && form.proof_url ? "pending_review" : "not_submitted",
      status: "pending",
      type: allocation === "admin_fee" ? "admin_fee" : "monthly",
    });
  };

  const bankInfo = isCow
    ? { label: "Pay to Capitec Business", acc: "1054980055", color: "bg-accent/10 border-accent/30" }
    : { label: "Pay to FNB Account", acc: "63139202864", color: "bg-primary/10 border-primary/20" };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isAdminFee ? "Submit R50 Registration Fee" : "Submit Payment"}</DialogTitle>
        </DialogHeader>
        <div className={`${bankInfo.color} border rounded-lg px-3 py-2 text-xs`}>
          <p className="font-semibold mb-0.5">{bankInfo.label}</p>
          <p className="text-muted-foreground">Acc: <strong>{bankInfo.acc}</strong> · Tulnat Livestock</p>
        </div>
        {isAdminFee && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2 text-xs text-destructive">
            💡 This is the once-off <strong>R50 registration fee</strong> required to activate your cover.
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isAdminFee && (
            <div>
              <Label>Allocate Payment To *</Label>
              <Select value={allocation} onValueChange={handleAllocationChange}>
                <SelectTrigger className="h-10 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="plan">Insurance Plan (FNB)</SelectItem>
                  <SelectItem value="cow_savings">Cow Savings (Capitec)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div>
            <Label>Payment Month *</Label>
            <Input type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
          </div>
          <div>
            <Label>Amount Paid (R) *</Label>
            <Input type="number" required placeholder={isCow ? "e.g. 200" : "e.g. 350"} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} readOnly={isAdminFee} />
          </div>
          <div>
            <Label>Payment Reference (your full name)</Label>
            <Input placeholder="e.g. John Dlamini" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <div>
            <Label>Proof of Payment ({isCow ? "Capitec" : "FNB"})</Label>
            <label className={`flex items-center gap-2 px-3 py-3 rounded-lg border border-dashed cursor-pointer transition-colors mt-1
              ${form.proof_url ? "border-primary bg-primary/5" : "hover:bg-muted"}`}>
              {uploading ? <Loader2 className="w-4 h-4 animate-spin text-primary" />
                : form.proof_url ? <CheckCircle className="w-4 h-4 text-primary" />
                : <Camera className="w-4 h-4 text-muted-foreground" />}
              <span className={`text-sm ${form.proof_url ? "text-primary font-medium" : "text-muted-foreground"}`}>
                {uploading ? "Uploading…" : form.proof_url ? "Uploaded ✓ (tap to replace)" : "Take photo or choose file"}
              </span>
              <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" onChange={handleFileUpload} />
            </label>
          </div>
          <Button type="submit" className={`w-full ${isCow ? "bg-accent text-accent-foreground hover:bg-accent/90" : "bg-primary"}`} disabled={createPayment.isPending || uploading}>
            {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            {uploading ? "Uploading…" : createPayment.isPending ? "Submitting…" : "Submit Payment"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CowSavingsDialog({ profile, open, onClose, onSuccess }) {
  const [form, setForm] = useState({ month: new Date().toISOString().slice(0, 7), amount: "", reference: "", cow_proof_url: "" });
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) setForm({ month: new Date().toISOString().slice(0, 7), amount: "", reference: "", cow_proof_url: "" });
  }, [open]);

  const createPayment = useMutation({
    mutationFn: (data) => db.entities.Payment.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] });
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
          <p className="text-muted-foreground">Acc: <strong>1054980055</strong> · Tulnat Livestock</p>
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
            <Label>Payment Reference (your full name)</Label>
            <Input placeholder="e.g. John Dlamini" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <div>
            <Label>Proof of Payment — Capitec (Cow Savings)</Label>
            <label className={`flex items-center gap-2 px-3 py-3 rounded-lg border border-dashed cursor-pointer transition-colors mt-1
              ${form.cow_proof_url ? "border-accent bg-accent/5" : "hover:bg-muted"}`}>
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
            {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            {uploading ? "Uploading…" : createPayment.isPending ? "Submitting…" : "Submit Cow Savings Payment"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Payments() {
  const [activeTab, setActiveTab] = useState("submit");
  const [showNew, setShowNew] = useState(false);
  const [showCowSavings, setShowCowSavings] = useState(false);
  const [showAdminFee, setShowAdminFee] = useState(false);
  const [uploadingPlan, setUploadingPlan] = useState(null);
  const [uploadingCow, setUploadingCow] = useState(null);
  const queryClient = useQueryClient();

  const { profile } = useMemberProfile();

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ["payments", profile?.id],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: profile?.id }, "-created_date", 24),
    enabled: !!profile?.id,
  });

  const updatePayment = useMutation({
    mutationFn: ({ id, data }) => db.entities.Payment.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] }),
  });

  const handlePlanProofUpload = async (e, paymentId) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingPlan(paymentId);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
      updatePayment.mutate({ id: paymentId, data: { proof_url: file_url, proof_status: "pending_review" } });
    } catch (err) {
      alert("Upload failed: " + (err?.message || "Please try again."));
    } finally {
      setUploadingPlan(null);
    }
  };

  const handleCowProofUpload = async (e, paymentId) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingCow(paymentId);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
      updatePayment.mutate({ id: paymentId, data: { cow_proof_url: file_url, cow_proof_status: "pending_review" } });
    } catch (err) {
      alert("Upload failed: " + (err?.message || "Please try again."));
    } finally {
      setUploadingCow(null);
    }
  };

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyPayments = payments.filter((p) => p.type !== "admin_fee");
  const hasCurrentMonth = monthlyPayments.some((p) => p.month === currentMonth);
  const adminFeePaid = profile?.admin_fee_paid || payments.some((p) => p.type === "admin_fee" && p.status === "paid");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Payments</h2>
        {profile && activeTab === "payments" && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowCowSavings(true)}>
              🐄 Cow Savings
            </Button>
            <Button size="sm" onClick={() => setShowNew(true)}>
              <Plus className="w-4 h-4 mr-1" /> Plan Payment
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted rounded-lg p-1">
        {[{ id: "payments", label: "History" }, { id: "submit", label: "Submit Payment" }, { id: "status", label: "Status" }].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === t.id ? "bg-card shadow text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "status" && <AccountStatusTab profile={profile} />}

      {activeTab === "submit" && <SubmitPaymentTab profile={profile} />}

      {activeTab === "payments" && <>

      {/* Admin fee alert */}
      <AdminFeeAlert profile={profile} payments={payments} onSubmitAdminFee={() => setShowAdminFee(true)} />

      {/* Banking Cards */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <BankingCard details={FNB_DETAILS} accent={false} />
        <BankingCard details={CAPITEC_DETAILS} accent={true} />
      </div>

      {profile && !hasCurrentMonth && (
        <Card className="border-dashed border-2 border-accent/50 bg-accent/5 cursor-pointer" onClick={() => setShowNew(true)}>
          <CardContent className="p-4 text-center">
            <Receipt className="w-8 h-8 text-accent-foreground mx-auto mb-2" />
            <p className="text-sm font-semibold">Submit This Month's Payment</p>
            <p className="text-xs text-muted-foreground mt-1">
              Upload proof of payment for <strong>{currentMonth}</strong> to keep your policy active.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Payment Summary: months paid vs outstanding */}
      {profile?.join_date && (
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Payment Summary</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-base font-bold text-foreground">{(() => {
                  const start = new Date(profile.join_date);
                  const now = new Date();
                  const m = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
                  return Math.max(1, m + 1);
                })()}</p>
                <p className="text-[10px] text-muted-foreground">Months Expected</p>
              </div>
              <div>
                <p className="text-base font-bold text-primary">{monthlyPayments.filter((p) => p.status === "paid").length}</p>
                <p className="text-[10px] text-muted-foreground">Months Paid</p>
              </div>
              <div>
                <p className={`text-base font-bold ${(() => {
                  const start = new Date(profile.join_date);
                  const now = new Date();
                  const total = Math.max(1, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1);
                  const paid = monthlyPayments.filter((p) => p.status === "paid").length;
                  return Math.max(0, total - paid) > 0 ? "text-destructive" : "text-primary";
                })()}`}>
                  {(() => {
                    const start = new Date(profile.join_date);
                    const now = new Date();
                    const total = Math.max(1, (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1);
                    const paid = monthlyPayments.filter((p) => p.status === "paid").length;
                    return Math.max(0, total - paid);
                  })()}
                </p>
                <p className="text-[10px] text-muted-foreground">Months Outstanding</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {profile && monthlyPayments.length === 0 && !isLoading && (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No payment records yet.</CardContent></Card>
      )}

      {monthlyPayments.map((payment) => {
        const ps = proofStatusConfig[payment.proof_status || "not_submitted"];
        const cowPs = proofStatusConfig[payment.cow_proof_status || "not_submitted"];
        const st = paymentStatusConfig[payment.status || "pending"];
        const isUploadingPlan = uploadingPlan === payment.id;
        const isUploadingCow = uploadingCow === payment.id;
        return (
          <Card key={payment.id}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-sm">{payment.month || "—"}</p>
                  <p className="text-xs text-muted-foreground">R{payment.amount?.toLocaleString("en-ZA")} • {st.label}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => downloadPaymentReceipt(payment, profile, false)}>
                    <Download className="w-3 h-3 mr-1" /> PDF
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => downloadPaymentReceipt(payment, profile, true)}>
                    <Printer className="w-3 h-3 mr-1" /> Print
                  </Button>
                  <Badge className={ps.color} variant="outline">{ps.label}</Badge>
                </div>
              </div>

              {payment.proof_status === "rejected" && (
                <p className="text-xs text-destructive bg-destructive/5 rounded p-2">Your plan proof was rejected. Please upload a clearer image.</p>
              )}

              {/* Plan POP — FNB */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-primary flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> Plan POP (FNB)
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  {payment.proof_url && (
                    <a href={payment.proof_url} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" variant="outline" className="text-xs h-8">
                        <FileText className="w-3 h-3 mr-1" /> View
                      </Button>
                    </a>
                  )}
                  {payment.proof_status !== "verified" && (
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer transition-colors border-input hover:bg-muted">
                      {isUploadingPlan
                        ? <><Loader2 className="w-3 h-3 animate-spin" /> Uploading…</>
                        : <><Camera className="w-3 h-3" /> {payment.proof_url ? "Replace" : "Upload Proof"}</>}
                      <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" disabled={isUploadingPlan} onChange={(e) => handlePlanProofUpload(e, payment.id)} />
                    </label>
                  )}
                  {payment.proof_status === "verified" && (
                    <span className="text-xs text-green-700 font-medium">✓ Verified</span>
                  )}
                </div>
              </div>

              {/* Cow Savings POP — Capitec */}
              <div className="space-y-1.5 border-t pt-3">
                <p className="text-xs font-semibold text-accent-foreground flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> Cow Savings POP (Capitec)
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  {payment.cow_proof_url && (
                    <a href={payment.cow_proof_url} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" variant="outline" className="text-xs h-8">
                        <FileText className="w-3 h-3 mr-1" /> View
                      </Button>
                    </a>
                  )}
                  {payment.cow_proof_status !== "verified" && (
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer transition-colors border-input hover:bg-muted">
                      {isUploadingCow
                        ? <><Loader2 className="w-3 h-3 animate-spin" /> Uploading…</>
                        : <><Camera className="w-3 h-3" /> {payment.cow_proof_url ? "Replace" : "Upload Cow POP"}</>}
                      <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" disabled={isUploadingCow} onChange={(e) => handleCowProofUpload(e, payment.id)} />
                    </label>
                  )}
                  {payment.cow_proof_status === "verified" && (
                    <span className="text-xs text-green-700 font-medium">✓ Verified</span>
                  )}
                  {!payment.cow_proof_url && (
                    <Badge className={cowPs.color} variant="outline">{cowPs.label}</Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <NewPaymentDialog
        profile={profile}
        open={showNew}
        onClose={() => setShowNew(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] })}
        isFirstPayment={monthlyPayments.length === 0}
        isAdminFee={false}
      />

      <CowSavingsDialog
        profile={profile}
        open={showCowSavings}
        onClose={() => setShowCowSavings(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] })}
      />

      <NewPaymentDialog
        profile={profile}
        open={showAdminFee}
        onClose={() => setShowAdminFee(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] })}
        isFirstPayment={false}
        isAdminFee={true}
      />
      </> }
    </div>
  );
}