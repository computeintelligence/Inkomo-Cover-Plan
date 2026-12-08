import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { PLANS, getMemberPlans, getTotalMonthlyPremium, calculateBeneficiariesPremium, formatCurrency } from "@/lib/plans";
import { BRANCH_LIST } from "@/lib/branches";
import { User, Phone, MapPin, CreditCard, Calendar, Users, Leaf, ShoppingCart } from "lucide-react";
import MemberPaymentsSummary from "@/components/admin/MemberPaymentsSummary";

const statusColors = {
  active: "bg-primary/10 text-primary",
  pending: "bg-accent/20 text-accent-foreground",
  lapsed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

export default function AdminMemberView({ member, open, onClose }) {
  const { data: payments = [] } = useQuery({
    queryKey: ["member-payments", member?.id],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: member.id }),
    enabled: !!member?.id,
  });

  const [familyMembers, setFamilyMembers] = useState([]);
  useEffect(() => {
    if (!member?.id) { setFamilyMembers([]); return; }
    db.functions.invoke("getMemberBeneficiaries", { memberId: member.id })
      .then((res) => setFamilyMembers(Array.isArray(res.data?.beneficiaries) ? res.data.beneficiaries : []))
      .catch(() => setFamilyMembers([]));
  }, [member?.id]);

  const { data: savingsAccounts = [] } = useQuery({
    queryKey: ["member-savings", member?.id],
    queryFn: () => db.entities.SavingsAccount.filter({ member_profile_id: member.id }),
    enabled: !!member?.id,
  });

  if (!member) return null;

  const plans = getMemberPlans(member);
  const memberPremium = getTotalMonthlyPremium(member);
  const beneficiariesTotal = calculateBeneficiariesPremium(familyMembers);
  const grandTotal = memberPremium;
  const branch = BRANCH_LIST.find((b) => b.id === member.branch);
  const savings = savingsAccounts[0];



  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="w-5 h-5 text-primary" />
            {member.full_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* Status & Account */}
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={statusColors[member.status] || ""} variant="secondary">
              {member.status}
            </Badge>
            {member.account_number && (
              <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded">
                Acc# {member.account_number}
              </span>
            )}
          </div>

          {/* Personal Details */}
          <div className="bg-muted/40 rounded-lg p-3 space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Personal Details</p>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span>{member.phone}</span>
            </div>
            {member.id_number && (
              <div className="flex items-center gap-2">
                <CreditCard className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="font-mono">{member.id_number}</span>
              </div>
            )}
            {member.address && (
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span>{member.address}</span>
              </div>
            )}
            {branch && (
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span>{branch.label}</span>
              </div>
            )}
            {member.join_date && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span>Joined {new Date(member.join_date).toLocaleDateString("en-ZA")}</span>
              </div>
            )}
          </div>

          {/* Plans */}
          <div className="bg-muted/40 rounded-lg p-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Cover Plans</p>
            {plans.length === 0 ? (
              <p className="text-muted-foreground text-xs">No plan selected</p>
            ) : (
              <div className="space-y-1.5">
                {plans.map((p) => (
                  <div key={p.id} className="flex justify-between items-center">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-primary font-semibold">{formatCurrency(p.price)}/mo</span>
                  </div>
                ))}
                {member.grocery_addon && (
                  <div className="flex justify-between items-center text-muted-foreground">
                    <div className="flex items-center gap-1"><ShoppingCart className="w-3 h-3" /> Grocery Add-on</div>
                    <span>R45/mo</span>
                  </div>
                )}
                {member.goat_addon && (
                  <div className="flex justify-between items-center text-muted-foreground">
                    <div className="flex items-center gap-1"><Leaf className="w-3 h-3" /> Goat Benefit</div>
                    <span>R35/mo</span>
                  </div>
                )}
                <div className="border-t pt-1.5 flex justify-between font-semibold">
                  <span>Member Plans Total</span>
                  <span className="text-primary">{formatCurrency(memberPremium)}/mo</span>
                </div>
                {beneficiariesTotal > 0 && (
                  <div className="flex justify-between text-muted-foreground text-xs">
                    <span>Beneficiaries ({familyMembers.length}) — billed separately</span>
                    <span>{formatCurrency(beneficiariesTotal)}/mo</span>
                  </div>
                )}
                <div className="border-t pt-1.5 flex justify-between font-bold">
                  <span>Grand Total</span>
                  <span className="text-primary">{formatCurrency(grandTotal)}/mo</span>
                </div>
              </div>
            )}
          </div>

          {/* Savings */}
          {savings && (
            <div className="bg-muted/40 rounded-lg p-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Cow Savings</p>
              <div className="flex justify-between items-center">
                <span>Balance</span>
                <span className="font-semibold text-primary">{formatCurrency(savings.balance || 0)}</span>
              </div>
              <div className="flex justify-between items-center text-muted-foreground text-xs mt-1">
                <span>Status</span>
                <span className="capitalize">{savings.status}</span>
              </div>
            </div>
          )}

          {/* Beneficiaries */}
          {familyMembers.length > 0 && (
            <div className="bg-muted/40 rounded-lg p-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-2 flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Beneficiaries ({familyMembers.length})
              </p>
              <div className="space-y-1">
                {familyMembers.map((f) => (
                  <div key={f.id} className="flex justify-between items-center">
                    <span>{f.full_name}</span>
                    <span className="text-xs text-muted-foreground capitalize">{f.relationship}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* All Payments */}
          <MemberPaymentsSummary payments={payments} />

          {/* Agent */}
          <div className="bg-muted/40 rounded-lg p-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Enrolling Agent</p>
            {member.agent_name ? (
              <div className="space-y-0.5">
                <p className="font-medium">{member.agent_name}</p>
                {member.agent_phone && <p className="text-xs text-muted-foreground">{member.agent_phone}</p>}
                {member.agent_email && <p className="text-xs text-muted-foreground">{member.agent_email}</p>}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No agent assigned</p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}