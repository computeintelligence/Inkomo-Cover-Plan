import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { notifyMemberWhatsApp } from "@/lib/whatsappNotify";
import {
  CheckCircle, XCircle, Clock, Eye, ExternalLink, FileText,
  Search, Receipt, CheckCheck, Image, MessageCircle, Mail, Loader2, Send
} from "lucide-react";

const statusConfig = {
  submitted: { label: "Submitted", color: "bg-accent/20 text-accent-foreground" },
  under_review: { label: "Under Review", color: "bg-blue-100 text-blue-700" },
  approved: { label: "Approved", color: "bg-primary/20 text-primary" },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive" },
  paid_out: { label: "Paid Out", color: "bg-green-100 text-green-700" },
};

const proofStatusConfig = {
  not_submitted: { label: "No Proof", color: "bg-muted text-muted-foreground" },
  pending_review: { label: "Awaiting Review", color: "bg-accent/20 text-accent-foreground" },
  verified: { label: "Verified", color: "bg-green-100 text-green-700" },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive" },
};

export default function AdminClaims() {
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  const { data: claims = [] } = useQuery({
    queryKey: ["all-claims"],
    queryFn: () => db.entities.Claim.list("-created_date"),
  });

  const { data: members = [] } = useQuery({
    queryKey: ["all-members"],
    queryFn: () => db.entities.MemberProfile.list(),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["all-payments-proofs"],
    queryFn: () => db.entities.Payment.list("-created_date", 5000),
  });

  const updatePayment = useMutation({
    mutationFn: ({ id, data }) => db.entities.Payment.update(id, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["all-payments-proofs"] });
      const payment = payments.find((p) => p.id === variables.id);
      if (!payment) return;
      const month = payment.month || "";
      if (variables.data.proof_status === "verified") {
        notifyMemberWhatsApp(payment.member_profile_id, "proof_verified", {
          amount: payment.amount ?? "",
          month,
        }, `proof:${payment.id}:verified`);
      } else if (variables.data.proof_status === "rejected") {
        notifyMemberWhatsApp(payment.member_profile_id, "proof_rejected", { month },
          `proof:${payment.id}:rejected`);
      }
    },
  });

  const getMember = (id) => members.find((m) => m.id === id);
  const getMemberName = (id) => getMember(id)?.full_name || "Unknown Member";

  const filteredClaims = claims
    .filter((c) => filter === "all" || c.status === filter)
    .filter((c) => !search || getMemberName(c.member_profile_id).toLowerCase().includes(search.toLowerCase()) || c.deceased_name?.toLowerCase().includes(search.toLowerCase()));

  const pendingProofs = payments.filter((p) => p.proof_status === "pending_review");

  return (
    <div className="space-y-4 max-w-4xl">
      <Tabs defaultValue="claims">
        <TabsList>
          <TabsTrigger value="claims" className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" /> Claims
            {claims.filter((c) => c.status === "submitted").length > 0 && (
              <Badge className="bg-destructive text-destructive-foreground text-[10px] px-1.5 py-0 h-4 ml-1">
                {claims.filter((c) => c.status === "submitted").length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="proofs" className="flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5" /> Payment Proofs
            {pendingProofs.length > 0 && (
              <Badge className="bg-accent text-accent-foreground text-[10px] px-1.5 py-0 h-4 ml-1">
                {pendingProofs.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* === CLAIMS TAB === */}
        <TabsContent value="claims" className="space-y-3 mt-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search by member or deceased…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="under_review">Under Review</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="paid_out">Paid Out</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {filteredClaims.length === 0 && (
            <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No claims found</CardContent></Card>
          )}

          {filteredClaims.map((claim) => {
            const st = statusConfig[claim.status] || statusConfig.submitted;
            const member = getMember(claim.member_profile_id);
            const docCount = [claim.death_certificate_url, claim.id_document_url, ...(claim.additional_docs_urls || [])].filter(Boolean).length;
            return (
              <Card key={claim.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2 gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{claim.deceased_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Member: {member?.full_name || "Unknown"} • {member?.phone || ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Died: {new Date(claim.date_of_death).toLocaleDateString("en-ZA")}
                        {claim.relationship_to_member && ` • ${claim.relationship_to_member}`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge className={st.color} variant="secondary">{st.label}</Badge>
                      {docCount > 0 && (
                        <span className="text-[11px] text-muted-foreground">{docCount} doc{docCount > 1 ? "s" : ""}</span>
                      )}
                    </div>
                  </div>

                  {/* Document links */}
                  {docCount > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {claim.death_certificate_url && (
                        <a href={claim.death_certificate_url} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2">
                            <ExternalLink className="w-3 h-3 mr-1" /> Death Cert
                          </Button>
                        </a>
                      )}
                      {claim.id_document_url && (
                        <a href={claim.id_document_url} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2">
                            <ExternalLink className="w-3 h-3 mr-1" /> ID Doc
                          </Button>
                        </a>
                      )}
                      {(claim.additional_docs_urls || []).map((url, i) => (
                        <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2">
                            <ExternalLink className="w-3 h-3 mr-1" /> Doc {i + 1}
                          </Button>
                        </a>
                      ))}
                    </div>
                  )}

                  {claim.admin_notes && (
                    <p className="text-xs text-muted-foreground bg-muted rounded-md px-2 py-1.5 mb-2 italic">{claim.admin_notes}</p>
                  )}

                  <Button size="sm" variant="outline" onClick={() => setSelected(claim)}>
                    <Eye className="w-3 h-3 mr-1" /> Review & Update
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        {/* === PAYMENT PROOFS TAB === */}
        <TabsContent value="proofs" className="space-y-3 mt-3">
          {payments.filter((p) => p.proof_url).length === 0 && (
            <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No payment proofs submitted yet.</CardContent></Card>
          )}

          {payments.filter((p) => p.proof_url).map((payment) => {
            const ps = proofStatusConfig[payment.proof_status || "not_submitted"];
            const member = getMember(payment.member_profile_id);
            return (
              <Card key={payment.id} className={`hover:shadow-md transition-shadow ${payment.proof_status === "pending_review" ? "border-accent/50" : ""}`}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-semibold text-sm">{member?.full_name || "Unknown Member"}</p>
                      <p className="text-xs text-muted-foreground">
                        {payment.month} • R{payment.amount?.toLocaleString("en-ZA")} • {payment.status}
                      </p>
                      {member?.phone && <p className="text-xs text-muted-foreground">{member.phone}</p>}
                    </div>
                    <Badge className={ps.color} variant="outline">{ps.label}</Badge>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <a href={payment.proof_url} target="_blank" rel="noopener noreferrer">
                      <Button size="sm" variant="outline" className="h-7 text-xs">
                        <Image className="w-3 h-3 mr-1" /> View Proof
                      </Button>
                    </a>
                    {payment.proof_status === "pending_review" && (
                      <>
                        <Button
                          size="sm"
                          className="h-7 text-xs bg-green-600 hover:bg-green-700"
                          onClick={() => updatePayment.mutate({ id: payment.id, data: { proof_status: "verified", status: "paid", payment_date: new Date().toISOString().split("T")[0] } })}
                        >
                          <CheckCheck className="w-3 h-3 mr-1" /> Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs text-destructive border-destructive/30"
                          onClick={() => updatePayment.mutate({ id: payment.id, data: { proof_status: "rejected" } })}
                        >
                          <XCircle className="w-3 h-3 mr-1" /> Reject
                        </Button>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      {/* Review Dialog */}
      {selected && (
        <ClaimReviewDialog
          claim={selected}
          open={!!selected}
          onOpenChange={() => setSelected(null)}
          member={getMember(selected.member_profile_id)}
        />
      )}
    </div>
  );
}

function ClaimReviewDialog({ claim, open, onOpenChange, member }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(claim.status);
  const [notes, setNotes] = useState(claim.admin_notes || "");
  const [benefitType, setBenefitType] = useState(claim.benefit_type || "cow");
  const [payoutDate, setPayoutDate] = useState(claim.payout_date || "");
  const [whatsappMessages, setWhatsappMessages] = useState(null);
  const [notifSending, setNotifSending] = useState(false);

  // Regular update (no notification)
  const updateClaim = useMutation({
    mutationFn: ({ id, data }) => db.entities.Claim.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-claims"] });
      toast.success("Claim updated");
    },
  });

  // Approve/Reject with notifications
  const handleDecision = async (decidedStatus) => {
    setNotifSending(true);
    try {
      const res = await db.functions.invoke("claimNotification", {
        claim_id: claim.id,
        status: decidedStatus,
        admin_notes: notes,
        benefit_type: benefitType,
        payout_date: payoutDate || undefined,
      });
      const data = res.data;
      queryClient.invalidateQueries({ queryKey: ["all-claims"] });
      notifyMemberWhatsApp(
        claim.member_profile_id,
        "claim_status_update",
        { deceased_name: claim.deceased_name || "", status: decidedStatus },
        `claim:${claim.id}:${decidedStatus}`,
      );

      const waMessages = data?.notifications?.whatsapp_sent || [];
      if (waMessages.length > 0) {
        setWhatsappMessages(waMessages);
        toast.success(`Claim ${decidedStatus}. Emails sent. Open WhatsApp links below.`);
      } else {
        toast.success(`Claim ${decidedStatus} and notifications sent.`);
        onOpenChange(false);
      }
    } catch (e) {
      toast.error("Error: " + e.message);
    }
    setNotifSending(false);
  };

  const handleSimpleUpdate = () => {
    updateClaim.mutate({ id: claim.id, data: { status, admin_notes: notes, benefit_type: benefitType, payout_date: payoutDate || undefined } });
    onOpenChange(false);
  };

  const buildWaLink = (phone, message) => {
    const clean = phone.replace(/\D/g, "").replace(/^0/, "27");
    return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
  };

  if (whatsappMessages) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Send WhatsApp Notifications</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Emails have been sent automatically. Click below to open WhatsApp and send the message to each recipient.</p>
          <div className="space-y-3 mt-2">
            {whatsappMessages.map((wa, i) => {
              const phone = wa.to.split(":")[1];
              const label = wa.to.startsWith("member") ? `Member: ${member?.full_name || phone}` : `Agent: ${member?.agent_name || phone}`;
              return (
                <div key={i} className="border rounded-lg p-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  <p className="text-xs bg-muted rounded p-2 whitespace-pre-wrap line-clamp-4">{wa.message}</p>
                  <a href={buildWaLink(phone, wa.message)} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" className="w-full bg-green-600 hover:bg-green-700 text-white">
                      <MessageCircle className="w-4 h-4 mr-2" /> Open WhatsApp
                    </Button>
                  </a>
                </div>
              );
            })}
          </div>
          <Button variant="outline" className="w-full mt-2" onClick={() => onOpenChange(false)}>Done</Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review Claim</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-3 space-y-1.5">
            <p className="text-sm"><strong>Deceased:</strong> {claim.deceased_name}</p>
            <p className="text-sm"><strong>ID:</strong> {claim.deceased_id_number || "—"}</p>
            <p className="text-sm"><strong>Date of Death:</strong> {new Date(claim.date_of_death).toLocaleDateString("en-ZA")}</p>
            <p className="text-sm"><strong>Relationship:</strong> {claim.relationship_to_member || "—"}</p>
          </div>

          {/* Member & Agent info */}
          {member && (
            <div className="bg-primary/5 rounded-lg p-3 space-y-1 text-xs">
              <p className="font-medium text-sm mb-1">Notification Recipients</p>
              <div className="flex items-center gap-2">
                <Mail className="w-3 h-3 text-muted-foreground" />
                <span>Member: {member.user_email || <span className="text-destructive">No email</span>}</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageCircle className="w-3 h-3 text-muted-foreground" />
                <span>Member WA: {member.phone || <span className="text-muted-foreground">No phone</span>}</span>
              </div>
              {member.agent_email && (
                <div className="flex items-center gap-2">
                  <Mail className="w-3 h-3 text-muted-foreground" />
                  <span>Agent: {member.agent_name || ""} ({member.agent_email})</span>
                </div>
              )}
              {member.agent_phone && (
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-3 h-3 text-muted-foreground" />
                  <span>Agent WA: {member.agent_phone}</span>
                </div>
              )}
            </div>
          )}

          {/* Benefit settlement: livestock, groceries or goats only */}
          <div className="bg-primary/5 rounded-lg p-3 space-y-1.5 border border-primary/20">
            <p className="text-sm font-medium flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-primary" /> Benefit Settlement
            </p>
            <div className="text-xs space-y-1">
              <p>
                <span className="text-muted-foreground">Benefit:</span>{" "}
                {claim.benefit_type === "grocery"
                  ? "Groceries (R5,000)"
                  : claim.benefit_type === "both"
                    ? "Cow delivery + groceries (R5,000)"
                    : "Cow delivery"}
              </p>
              <p className="text-muted-foreground">Livestock, groceries or goats only. No cash payouts.</p>
            </div>
            {claim.waiting_period_flag && (
              <p className="text-xs text-destructive font-medium mt-1">⚠ Submitted within 6-month waiting period</p>
            )}
          </div>

          {/* Documents */}
          <div>
            <p className="text-sm font-medium mb-2">Submitted Documents</p>
            <div className="flex flex-wrap gap-2">
              {claim.death_certificate_url && (
                <a href={claim.death_certificate_url} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline" className="h-7 text-xs"><ExternalLink className="w-3 h-3 mr-1" /> Death Certificate</Button>
                </a>
              )}
              {claim.id_document_url && (
                <a href={claim.id_document_url} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline" className="h-7 text-xs"><ExternalLink className="w-3 h-3 mr-1" /> ID Document</Button>
                </a>
              )}
              {(claim.additional_docs_urls || []).map((url, i) => (
                <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline" className="h-7 text-xs"><ExternalLink className="w-3 h-3 mr-1" /> Doc {i + 1}</Button>
                </a>
              ))}
              {![claim.death_certificate_url, claim.id_document_url, ...(claim.additional_docs_urls || [])].filter(Boolean).length && (
                <p className="text-xs text-muted-foreground">No documents uploaded</p>
              )}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Status</label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="under_review">Under Review</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="paid_out">Paid Out</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium">Benefit Type</label>
            <Select value={benefitType} onValueChange={setBenefitType}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cow">Cow Delivery</SelectItem>
                <SelectItem value="grocery">Grocery Payout (R5,000)</SelectItem>
                <SelectItem value="both">Both</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(status === "approved" || status === "paid_out") && (
            <div>
              <label className="text-sm font-medium">Payout Date</label>
              <input
                type="date"
                className="mt-1 w-full rounded-md border border-input px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                value={payoutDate}
                onChange={(e) => setPayoutDate(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="text-sm font-medium">Admin Notes</label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add notes visible to member…" rows={3} className="mt-1" />
          </div>

          {/* Decision buttons with notifications */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <Button
                className="flex-1 border-destructive/50 text-destructive hover:bg-destructive/10"
                variant="outline"
                onClick={() => handleDecision("rejected")}
                disabled={notifSending}
              >
                {notifSending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <XCircle className="w-4 h-4 mr-1" />}
                Reject + Notify
              </Button>
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                onClick={() => handleDecision("approved")}
                disabled={notifSending}
              >
                {notifSending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
                Approve + Notify
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={handleSimpleUpdate} disabled={updateClaim.isPending}>
              Save status change only (no notification)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}