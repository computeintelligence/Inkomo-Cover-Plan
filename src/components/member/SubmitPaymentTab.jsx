import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Camera, CheckCircle, Loader2, Building2, PiggyBank } from "lucide-react";
import { getTotalMonthlyPremium } from "@/lib/plans";
import useSubmitGuard from "@/lib/useSubmitGuard";

const FNB = { bank: "FNB", accountName: "Tulnat Livestock", accountNumber: "63139202864", accountType: "Cheque" };
const CAPITEC = { bank: "Capitec Business", accountName: "Tulnat Livestock", accountNumber: "1054980055", accountType: "Cheque" };

const ALLOCATION_OPTIONS = [
  {
    id: "plan",
    label: "Insurance Plan Payment",
    description: "Monthly plan premium — pay to FNB account",
    icon: Building2,
    bank: FNB,
    color: "border-primary/40 bg-primary/5",
    activeColor: "border-primary bg-primary/10",
    badgeColor: "bg-primary/10 text-primary",
  },
  {
    id: "cow_savings",
    label: "Cow Savings",
    description: "Monthly savings contribution — pay to Capitec account",
    icon: PiggyBank,
    bank: CAPITEC,
    color: "border-accent/40 bg-accent/5",
    activeColor: "border-accent bg-accent/10",
    badgeColor: "bg-accent/10 text-accent-foreground",
  },
];

export default function SubmitPaymentTab({ profile }) {
  const queryClient = useQueryClient();
  const [allocation, setAllocation] = useState(null);
  const [form, setForm] = useState({
    month: new Date().toISOString().slice(0, 7),
    amount: "",
    reference: "",
  });
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const guard = useSubmitGuard();

  const planAmount = profile ? getTotalMonthlyPremium(profile) : 0;
  const selectedOption = ALLOCATION_OPTIONS.find((o) => o.id === allocation);

  const createPayment = useMutation({
    mutationFn: (data) => db.entities.Payment.create(data),
    onError: () => guard.release(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] });
      setSubmitted(true);
    },
  });

  const handleAllocSelect = (id) => {
    setAllocation(id);
    if (id === "plan" && planAmount) {
      setForm((f) => ({ ...f, amount: String(planAmount) }));
    } else {
      setForm((f) => ({ ...f, amount: "" }));
    }
    setProofUrl("");
    setSubmitted(false);
  };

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
    if (!allocation || !form.amount) return;
    if (!guard.start()) return;

    const isPlan = allocation === "plan";
    createPayment.mutate({
      member_profile_id: profile.id,
      month: form.month,
      amount: parseFloat(form.amount),
      reference: form.reference,
      type: isPlan ? "monthly" : "cow_savings",
      status: "pending",
      // Plan proof
      proof_url: isPlan ? proofUrl : "",
      proof_status: isPlan && proofUrl ? "pending_review" : "not_submitted",
      // Cow savings proof
      cow_proof_url: !isPlan ? proofUrl : "",
      cow_proof_status: !isPlan && proofUrl ? "pending_review" : "not_submitted",
    });
  };

  const handleReset = () => {
    setAllocation(null);
    setForm({ month: new Date().toISOString().slice(0, 7), amount: "", reference: "" });
    setProofUrl("");
    setSubmitted(false);
  };

  if (submitted) {
    return (
      <Card className="border-green-300 bg-green-50">
        <CardContent className="p-6 text-center space-y-3">
          <CheckCircle className="w-10 h-10 text-green-600 mx-auto" />
          <p className="font-semibold text-green-800">Payment Submitted!</p>
          <p className="text-sm text-green-700">
            Your {selectedOption?.label} payment is now <strong>pending admin approval</strong>. 
            Your balance will update once verified.
          </p>
          <Button variant="outline" size="sm" onClick={handleReset}>Submit Another Payment</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Select what you are paying for, fill in the details and upload your proof of payment.</p>

      {/* Step 1: Choose allocation */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Step 1 — Allocate Payment To</p>
        <div className="grid gap-2 sm:grid-cols-2">
        {ALLOCATION_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isSelected = allocation === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleAllocSelect(opt.id)}
              className={`w-full text-left rounded-xl border-2 p-4 transition-all ${isSelected ? opt.activeColor : opt.color} hover:opacity-90`}
            >
              <div className="flex items-center gap-3">
                <Icon className="w-5 h-5 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-semibold">{opt.label}</p>
                  <p className="text-xs text-muted-foreground">{opt.description}</p>
                </div>
                {isSelected && <CheckCircle className="w-5 h-5 text-primary flex-shrink-0" />}
              </div>
            </button>
          );
        })}
        </div>
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">

      {/* Step 2: Banking details */}
      {selectedOption && (
        <div className="rounded-lg border bg-muted/30 px-4 py-3 text-xs space-y-1">
          <p className="font-semibold text-xs uppercase tracking-wide mb-2">Pay to — {selectedOption.bank.bank}</p>
          <div className="flex justify-between"><span className="text-muted-foreground">Account Name</span><span className="font-medium">{selectedOption.bank.accountName}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Account No.</span><span className="font-bold">{selectedOption.bank.accountNumber}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Account Type</span><span className="font-medium">{selectedOption.bank.accountType}</span></div>
          <p className="text-[11px] text-amber-700 mt-2">⚠️ Use your full name as reference</p>
        </div>
      )}

      {/* Step 3: Payment form */}
      {selectedOption && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Step 2 — Payment Details</p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Payment Month *</Label>
              <Input type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} className="h-9 text-sm" />
            </div>
            <div>
              <Label className="text-xs">Amount (R) *</Label>
              <Input
                type="number"
                required
                placeholder={allocation === "plan" && planAmount ? String(planAmount) : "e.g. 200"}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="h-9 text-sm"
              />
            </div>
          </div>

          <div>
            <Label className="text-xs">Your Full Name (as reference)</Label>
            <Input
              placeholder={profile?.full_name || "Full name used as reference"}
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              className="h-9 text-sm"
            />
          </div>

          {/* Proof upload */}
          <div>
            <Label className="text-xs">Proof of Payment (optional)</Label>
            <label className={`mt-1 flex items-center gap-3 px-4 py-4 rounded-xl border-2 border-dashed cursor-pointer transition-colors
              ${proofUrl ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:bg-muted"}`}>
              {uploading
                ? <Loader2 className="w-5 h-5 animate-spin text-primary" />
                : proofUrl
                  ? <CheckCircle className="w-5 h-5 text-primary" />
                  : <Camera className="w-5 h-5 text-muted-foreground" />}
              <span className={`text-sm ${proofUrl ? "text-primary font-medium" : "text-muted-foreground"}`}>
                {uploading ? "Uploading…" : proofUrl ? "Proof uploaded ✓ (tap to replace)" : "Take a photo or choose file"}
              </span>
              <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" onChange={handleFileUpload} />
            </label>
          </div>

          {!proofUrl && (
            <Badge variant="outline" className="text-xs text-muted-foreground border-dashed">
              💡 You can still submit without proof — admin will confirm manually
            </Badge>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={createPayment.isPending || uploading}
          >
            {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {createPayment.isPending ? "Submitting…" : "Submit Payment for Approval"}
          </Button>
        </form>
      )}
      </div>
    </div>
  );
}