import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, XCircle, Clock, Upload, Loader2, FileText, ShieldCheck, ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export default function AdminFeeIndicator({ member, payments = [] }) {
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();

  const adminFeePayment = payments.find((p) => p.type === "admin_fee");
  const isPaid = member.admin_fee_paid
    || member.admin_fee_proof_status === "verified"
    || adminFeePayment?.status === "paid";
  const hasPendingProof = member.admin_fee_proof_status === "pending_review" && !isPaid;
  const hasProof = !!member.admin_fee_proof_url;

  const updateMember = useMutation({
    mutationFn: (data) => db.entities.MemberProfile.update(member.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-members"] });
      queryClient.invalidateQueries({ queryKey: ["member-payments", member.id] });
    },
  });

  const handleProofUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
    updateMember.mutate({ admin_fee_proof_url: file_url, admin_fee_proof_status: "pending_review" });
    setUploading(false);
  };

  const approve = () => updateMember.mutate({
    admin_fee_paid: true,
    admin_fee_proof_status: "verified",
  });

  const reject = () => updateMember.mutate({
    admin_fee_proof_status: "rejected",
    admin_fee_paid: false,
  });

  const Icon = isPaid ? CheckCircle2 : hasPendingProof ? Clock : XCircle;
  const iconColor = isPaid ? "text-green-600" : hasPendingProof ? "text-amber-500" : "text-destructive";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button title="R50 Registration Fee Status" className="flex items-center gap-1 group">
          <Icon className={`w-4 h-4 ${iconColor}`} />
          <span className={`text-[10px] font-medium ${iconColor} hidden group-hover:inline`}>R50</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 space-y-3" side="left">
        <p className="text-sm font-semibold">R50 Registration Fee</p>

        <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border
          ${isPaid ? "bg-green-50 border-green-200 text-green-700" :
            hasPendingProof ? "bg-amber-50 border-amber-200 text-amber-700" :
            "bg-destructive/5 border-destructive/20 text-destructive"}`}>
          <Icon className="w-3.5 h-3.5 flex-shrink-0" />
          {isPaid ? "Paid & Verified" : hasPendingProof ? "Proof Submitted — Awaiting Review" : "Not Paid / No Proof"}
        </div>

        {hasProof && (
          <a href={member.admin_fee_proof_url} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="outline" className="w-full h-8 text-xs">
              <FileText className="w-3 h-3 mr-1" /> View Proof
            </Button>
          </a>
        )}

        {hasPendingProof && !isPaid && (
          <div className="flex gap-2">
            <Button size="sm" className="flex-1 h-8 text-xs bg-primary" onClick={approve} disabled={updateMember.isPending}>
              <ShieldCheck className="w-3 h-3 mr-1" /> Approve
            </Button>
            <Button size="sm" variant="destructive" className="flex-1 h-8 text-xs" onClick={reject} disabled={updateMember.isPending}>
              <ShieldX className="w-3 h-3 mr-1" /> Reject
            </Button>
          </div>
        )}

        {!isPaid && (
          <label className="flex items-center gap-2 cursor-pointer text-xs border rounded-lg px-3 py-2 hover:bg-muted transition-colors">
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            {uploading ? "Uploading…" : hasProof ? "Replace Proof" : "Upload Proof"}
            <input type="file" className="hidden" accept="image/*,.pdf" onChange={handleProofUpload} disabled={uploading} />
          </label>
        )}

        {!isPaid && !hasPendingProof && (
          <Button size="sm" className="w-full h-8 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={approve} disabled={updateMember.isPending}>
            <CheckCircle2 className="w-3 h-3 mr-1" /> Mark as Paid (Override)
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}