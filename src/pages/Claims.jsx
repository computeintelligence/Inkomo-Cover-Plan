import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  FileText, Plus, Upload, Clock, CheckCircle, XCircle, Loader2,
  CreditCard, Building2, Copy, CheckCheck, Camera, Receipt,
} from "lucide-react";

const BANKING_DETAILS = {
  bank: "FNB",
  accountName: "Tulnat Livestock",
  accountNumber: "63139202864",
  accountType: "Cheque Account",
  reference: "Your ID Number",
};

const statusConfig = {
  submitted: { label: "Submitted", color: "bg-accent/20 text-accent-foreground border-accent/30", icon: Clock },
  under_review: { label: "Under Review", color: "bg-blue-100 text-blue-700 border-blue-200", icon: Clock },
  approved: { label: "Approved", color: "bg-primary/20 text-primary border-primary/30", icon: CheckCircle },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive border-destructive/20", icon: XCircle },
  paid_out: { label: "Paid Out", color: "bg-green-100 text-green-700 border-green-200", icon: CheckCircle },
};

const proofStatusConfig = {
  not_submitted: { label: "No Proof", color: "bg-muted text-muted-foreground" },
  pending_review: { label: "Awaiting Review", color: "bg-accent/20 text-accent-foreground" },
  verified: { label: "Verified", color: "bg-green-100 text-green-700" },
  rejected: { label: "Proof Rejected", color: "bg-destructive/10 text-destructive" },
};

function BankingCard() {
  const [copied, setCopied] = useState(null);
  const copy = (val, key) => {
    navigator.clipboard.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };
  return (
    <Card className="border-2 border-primary/20 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" /> Banking Details
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {Object.entries({
          Bank: BANKING_DETAILS.bank,
          "Account Name": BANKING_DETAILS.accountName,
          "Account No.": BANKING_DETAILS.accountNumber,
          "Account Type": BANKING_DETAILS.accountType,
          "Use as Ref.": BANKING_DETAILS.reference,
        }).map(([label, value]) => (
          <div key={label} className="flex items-center justify-between py-1.5 border-b border-primary/10 last:border-0">
            <span className="text-xs text-muted-foreground w-24 flex-shrink-0">{label}</span>
            <div className="flex items-center gap-1 flex-1 justify-end">
              <span className="text-xs font-semibold text-right">{value}</span>
              <button
                onClick={() => copy(value, label)}
                className="ml-1 p-1 rounded hover:bg-primary/10 transition-colors"
              >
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

function PaymentProofSection({ profile }) {
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(null);

  const { data: payments = [] } = useQuery({
    queryKey: ["payments", profile?.id],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: profile?.id }, "-created_date", 12),
    enabled: !!profile?.id,
  });

  const updatePayment = useMutation({
    mutationFn: ({ id, data }) => db.entities.Payment.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["payments", profile?.id] }),
  });

  const handleProofUpload = async (e, paymentId) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(paymentId);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
    updatePayment.mutate({ id: paymentId, data: { proof_url: file_url, proof_status: "pending_review" } });
    setUploading(null);
  };

  const currentMonth = new Date().toISOString().slice(0, 7);
  const hasCurrentMonth = payments.some((p) => p.month === currentMonth);

  return (
    <div className="space-y-3">
      {/* Prompt to submit current month if missing */}
      {!hasCurrentMonth && (
        <Card className="border-dashed border-2 border-accent/50 bg-accent/5">
          <CardContent className="p-4 text-center">
            <Receipt className="w-8 h-8 text-accent-foreground mx-auto mb-2" />
            <p className="text-sm font-semibold">Submit This Month's Proof</p>
            <p className="text-xs text-muted-foreground mt-1">Upload your payment proof for {currentMonth} to keep your policy active.</p>
          </CardContent>
        </Card>
      )}

      {payments.length === 0 && (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No payment records yet.</CardContent></Card>
      )}

      {payments.map((payment) => {
        const ps = proofStatusConfig[payment.proof_status || "not_submitted"];
        const isUploading = uploading === payment.id;
        return (
          <Card key={payment.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="font-semibold text-sm">{payment.month || "—"}</p>
                  <p className="text-xs text-muted-foreground">
                    R{payment.amount?.toLocaleString("en-ZA")} • {payment.status}
                  </p>
                </div>
                <Badge className={ps.color} variant="outline">{ps.label}</Badge>
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-2">
                {payment.proof_url && (
                  <a href={payment.proof_url} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="outline" className="text-xs h-7">
                      <FileText className="w-3 h-3 mr-1" /> View Proof
                    </Button>
                  </a>
                )}
                <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer transition-colors
                  ${payment.proof_status === "verified" ? "opacity-50 pointer-events-none border-green-300 text-green-700" : "border-input hover:bg-muted"}`}>
                  {isUploading
                    ? <><Loader2 className="w-3 h-3 animate-spin" /> Uploading…</>
                    : <><Camera className="w-3 h-3" /> {payment.proof_url ? "Replace" : "Upload Proof"}</>}
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*,.pdf"
                    capture="environment"
                    disabled={isUploading || payment.proof_status === "verified"}
                    onChange={(e) => handleProofUpload(e, payment.id)}
                  />
                </label>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export default function Claims() {
  const [showNew, setShowNew] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    deceased_name: "",
    deceased_id_number: "",
    date_of_death: "",
    relationship_to_member: "",
    death_certificate_url: "",
    id_document_url: "",
    additional_docs_urls: [],
  });

  const queryClient = useQueryClient();

  const { profile } = useMemberProfile();

  const { data: claims = [], isLoading } = useQuery({
    queryKey: ["claims", profile?.id],
    queryFn: () => db.entities.Claim.filter({ member_profile_id: profile?.id }, "-created_date"),
    enabled: !!profile?.id,
  });

  const createClaim = useMutation({
    mutationFn: (data) => db.entities.Claim.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["claims"] });
      setShowNew(false);
      setForm({ deceased_name: "", deceased_id_number: "", date_of_death: "", relationship_to_member: "", death_certificate_url: "", id_document_url: "", additional_docs_urls: [] });
    },
  });

  const handleFileUpload = async (e, field) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(field);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: field === "id_document_url" ? "member-documents" : "claim-documents" });
    if (field === "additional_docs_urls") {
      setForm((f) => ({ ...f, additional_docs_urls: [...(f.additional_docs_urls || []), file_url] }));
    } else {
      setForm((f) => ({ ...f, [field]: file_url }));
    }
    setUploading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    // Auto-flag if submitted within 6-month waiting period
    const inWaiting = profile?.waiting_period_end && new Date() < new Date(profile.waiting_period_end);
    createClaim.mutate({
      ...form,
      member_profile_id: profile?.id,
      status: "submitted",
      waiting_period_flag: !!inWaiting,
    });
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Claims & Payments</h2>

      {/* FSCA: Waiting period notice */}
      {profile?.waiting_period_end && new Date(profile.waiting_period_end) > new Date() && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
          <Clock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-medium text-amber-800">Waiting Period Active</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Your 6-month waiting period ends on {new Date(profile.waiting_period_end).toLocaleDateString("en-ZA")}.
              Claims submitted before this date may be declined or require special approval.
            </p>
          </div>
        </div>
      )}

      <BankingCard />

      <Tabs defaultValue="claims">
        <TabsList className="w-full">
          <TabsTrigger value="claims" className="flex-1">
            <FileText className="w-3.5 h-3.5 mr-1.5" /> My Claims
          </TabsTrigger>
          <TabsTrigger value="payments" className="flex-1">
            <CreditCard className="w-3.5 h-3.5 mr-1.5" /> Payment Proofs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="claims" className="space-y-3 mt-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setShowNew(true)} disabled={!profile}>
              <Plus className="w-4 h-4 mr-1" /> New Claim
            </Button>
          </div>

          {!profile && (
            <Card><CardContent className="p-5 text-center text-sm text-muted-foreground">Please complete your profile first.</CardContent></Card>
          )}

          {claims.length === 0 && profile && (
            <Card>
              <CardContent className="p-8 text-center">
                <FileText className="w-10 h-10 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">No claims submitted yet</p>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
          {claims.map((claim) => {
            const st = statusConfig[claim.status] || statusConfig.submitted;
            const StatusIcon = st.icon;
            return (
              <Card key={claim.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-1">
                    <div>
                      <p className="font-semibold text-sm">{claim.deceased_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {claim.relationship_to_member && `${claim.relationship_to_member} • `}
                        Died: {new Date(claim.date_of_death).toLocaleDateString("en-ZA")}
                      </p>
                    </div>
                    <Badge className={`${st.color} border text-xs`} variant="outline">
                      <StatusIcon className="w-3 h-3 mr-1" />{st.label}
                    </Badge>
                  </div>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    {claim.death_certificate_url && (
                      <a href={claim.death_certificate_url} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline" className="h-7 text-xs"><FileText className="w-3 h-3 mr-1" /> Certificate</Button>
                      </a>
                    )}
                    {claim.id_document_url && (
                      <a href={claim.id_document_url} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline" className="h-7 text-xs"><FileText className="w-3 h-3 mr-1" /> ID Doc</Button>
                      </a>
                    )}
                  </div>
                  {claim.admin_notes && (
                    <p className="text-xs bg-muted rounded-lg p-2 mt-2 italic">Admin: {claim.admin_notes}</p>
                  )}
                  {claim.payout_date && (
                    <p className="text-xs text-green-600 mt-1">✓ Paid out: {new Date(claim.payout_date).toLocaleDateString("en-ZA")}</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
          </div>
        </TabsContent>

        <TabsContent value="payments" className="mt-3">
          {profile ? <PaymentProofSection profile={profile} /> : (
            <Card><CardContent className="p-5 text-center text-sm text-muted-foreground">Please complete your profile first.</CardContent></Card>
          )}
        </TabsContent>
      </Tabs>

      {/* New Claim Dialog */}
      <Dialog open={showNew} onOpenChange={setShowNew}>
        <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Submit a Claim</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Deceased Full Name *</Label>
              <Input required value={form.deceased_name} onChange={(e) => setForm({ ...form, deceased_name: e.target.value })} />
            </div>
            <div>
              <Label>Deceased ID Number</Label>
              <Input value={form.deceased_id_number} onChange={(e) => setForm({ ...form, deceased_id_number: e.target.value })} />
            </div>
            <div>
              <Label>Date of Death *</Label>
              <Input type="date" required value={form.date_of_death} onChange={(e) => setForm({ ...form, date_of_death: e.target.value })} />
            </div>
            <div>
              <Label>Relationship to Member</Label>
              <Input value={form.relationship_to_member} onChange={(e) => setForm({ ...form, relationship_to_member: e.target.value })} placeholder="e.g. Spouse, Parent, Child" />
            </div>

            {[
              { field: "death_certificate_url", label: "Death Certificate *", required: true },
              { field: "id_document_url", label: "ID Document of Deceased" },
            ].map(({ field, label, required }) => (
              <div key={field}>
                <Label>{label}</Label>
                <label className={`flex items-center gap-2 px-3 py-3 rounded-lg border border-dashed cursor-pointer transition-colors mt-1
                  ${form[field] ? "border-primary bg-primary/5" : "hover:bg-muted"}`}>
                  {uploading === field
                    ? <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    : form[field]
                      ? <CheckCircle className="w-4 h-4 text-primary" />
                      : <Upload className="w-4 h-4 text-muted-foreground" />}
                  <span className={`text-sm ${form[field] ? "text-primary font-medium" : "text-muted-foreground"}`}>
                    {uploading === field ? "Uploading…" : form[field] ? "Uploaded ✓ (tap to replace)" : "Photo or PDF"}
                  </span>
                  <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" onChange={(e) => handleFileUpload(e, field)} />
                </label>
              </div>
            ))}

            {/* Benefit settlement: livestock, groceries or goats only */}
            <div className="border rounded-lg p-3 space-y-1.5 bg-muted/30">
              <p className="text-sm font-medium">How your benefit is settled</p>
              <p className="text-xs text-muted-foreground">
                Benefits are settled as livestock, groceries or goats only. No cash or EFT payouts are made.
                Your benefit is handed over at your branch or delivery point.
              </p>
            </div>

            <div>
              <Label>Additional Documents</Label>
              <label className="flex items-center gap-2 px-3 py-3 rounded-lg border border-dashed cursor-pointer hover:bg-muted transition-colors mt-1">
                {uploading === "additional_docs_urls"
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Upload className="w-4 h-4 text-muted-foreground" />}
                <span className="text-sm text-muted-foreground">
                  {uploading === "additional_docs_urls" ? "Uploading…" : `Add more docs ${form.additional_docs_urls?.length ? `(${form.additional_docs_urls.length} added)` : ""}`}
                </span>
                <input type="file" className="hidden" accept="image/*,.pdf" capture="environment" onChange={(e) => handleFileUpload(e, "additional_docs_urls")} />
              </label>
            </div>

            <Button type="submit" className="w-full bg-primary" disabled={createClaim.isPending || !!uploading}>
              {createClaim.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              {uploading ? "Uploading file…" : createClaim.isPending ? "Submitting…" : "Submit Claim"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}