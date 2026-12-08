import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, Plus, Pencil, Trash2, CreditCard, CheckCircle2, AlertCircle, Clock, Eye, Check, Loader2 } from "lucide-react";
import { PLANS } from "@/lib/plans";
import QtySelector from "@/components/shared/QtySelector";
import MemberPaymentHistory from "@/components/admin/MemberPaymentHistory";
import AdminMemberView from "@/components/admin/AdminMemberView";
import MemberBeneficiaries from "@/components/admin/MemberBeneficiaries";
import AdminFeeIndicator from "@/components/admin/AdminFeeIndicator";
import { generateUniqueAccountNumber } from "@/lib/accountNumber";
import { useToast } from "@/components/ui/use-toast";

const statusColors = {
  active: "bg-primary/10 text-primary",
  pending: "bg-accent/20 text-accent-foreground",
  lapsed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

function planLabel(m) {
  const plans = Array.isArray(m.plans) && m.plans.length > 0
    ? m.plans
    : m.plan && m.plan !== "none" ? [m.plan] : [];
  if (plans.length === 0) return "No Plan";
  if (plans.length === 1) return PLANS[plans[0]]?.name?.split("–")[0] || "Plan";
  const total = plans.reduce((s, id) => s + (PLANS[id]?.price || 0), 0);
  return `${plans.length} plans · R${total}/mo`;
}

function PaymentBadge({ member, paymentsMap }) {
  if (member.status !== "active") return null;
  const p = paymentsMap[member.id];
  if (!p) return (
    <Badge className="bg-red-100 text-red-800 border-red-300 gap-1 text-xs" variant="outline">
      <AlertCircle className="w-3 h-3" /> Overdue
    </Badge>
  );
  // Treat verified proof-of-payment as paid (per FSCA reconciliation flow)
  if (p.status === "paid" || p.proof_status === "verified") return (
    <Badge className="bg-green-100 text-green-800 border-green-300 gap-1 text-xs" variant="outline">
      <CheckCircle2 className="w-3 h-3" /> Paid
    </Badge>
  );
  if (p.proof_status === "pending_review") return (
    <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300 gap-1 text-xs" variant="outline">
      <Clock className="w-3 h-3" /> Review POP
    </Badge>
  );
  return (
    <Badge className="bg-red-100 text-red-800 border-red-300 gap-1 text-xs" variant="outline">
      <AlertCircle className="w-3 h-3" /> Overdue
    </Badge>
  );
}

export default function BranchMembers({ branch }) {
  const [search, setSearch] = useState("");
  const [showDialog, setShowDialog] = useState(false);
  const [editMember, setEditMember] = useState(null);
  const [historyMember, setHistoryMember] = useState(null);
  const [viewMember, setViewMember] = useState(null);
  const queryClient = useQueryClient();

  const currentMonth = new Date().toISOString().slice(0, 7);

  const { data: members = [] } = useQuery({
    queryKey: ["branch-members", branch],
    queryFn: () => branch
      ? db.entities.MemberProfile.filter({ branch })
      : db.entities.MemberProfile.list("-created_date"),
  });

  const { data: allPayments = [] } = useQuery({
    queryKey: ["branch-payments-month", branch, currentMonth],
    queryFn: () => db.entities.Payment.filter({ month: currentMonth }),
  });

  const { data: currentUser } = useQuery({
    queryKey: ["me"],
    queryFn: () => db.auth.me(),
  });

  const rank = (p) => {
    const isPaid = p.status === "paid" || p.proof_status === "verified";
    if (p.type === "monthly" && isPaid) return 4;
    if (p.type === "monthly") return 3;
    if (isPaid) return 2;
    return 1;
  };
  const paymentsMap = {};
  allPayments.forEach((p) => {
    const existing = paymentsMap[p.member_profile_id];
    if (!existing || rank(p) > rank(existing)) {
      paymentsMap[p.member_profile_id] = p;
    }
  });

  const deleteMember = useMutation({
    mutationFn: (id) => db.entities.MemberProfile.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["branch-members", branch] }),
  });

  const filtered = members.filter((m) =>
    m.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    m.phone?.includes(search) ||
    m.account_number?.includes(search) ||
    m.id_number?.includes(search)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search members…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Button size="sm" onClick={() => { setEditMember(null); setShowDialog(true); }}>
          <Plus className="w-4 h-4 mr-1" /> Add Member
        </Button>
      </div>

      {/* Desktop table */}
      <Card className="hidden md:block overflow-x-auto">
        <Table className="min-w-[850px]">
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead>Name</TableHead>
              <TableHead>Account No.</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Member Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="w-10 text-center">R50</TableHead>
              <TableHead className="w-24">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((m) => (
              <TableRow key={m.id}>
                <TableCell className="font-medium">
                  <button className="text-left hover:text-primary hover:underline" onClick={() => setViewMember(m)} title="View member">
                    {m.full_name}
                  </button>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground font-mono">{m.account_number || "—"}</TableCell>
                <TableCell>{m.phone}</TableCell>
                <TableCell className="text-xs">
                  {m.agent_name ? (
                    <div>
                      <span className="text-foreground font-medium">{m.agent_name}</span>
                      {m.agent_phone && <span className="block text-muted-foreground">{m.agent_phone}</span>}
                    </div>
                  ) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>{planLabel(m)}</TableCell>
                <TableCell><Badge className={statusColors[m.status]} variant="secondary">{m.status}</Badge></TableCell>
                <TableCell className="text-sm text-muted-foreground">{m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "—"}</TableCell>
                <TableCell><PaymentBadge member={m} paymentsMap={paymentsMap} /></TableCell>
                <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                  <AdminFeeIndicator member={m} payments={allPayments.filter((p) => p.member_profile_id === m.id)} />
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="View" onClick={() => setViewMember(m)}>
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Payment History" onClick={() => setHistoryMember(m)}>
                      <CreditCard className="w-3.5 h-3.5 text-primary" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditMember(m); setShowDialog(true); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteMember.mutate(m.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={10} className="text-center text-muted-foreground py-8">No members found</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {filtered.map((m) => (
          <Card key={m.id}>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <button className="text-left font-semibold text-sm hover:text-primary" onClick={() => setViewMember(m)}>
                    {m.full_name}
                  </button>
                  <p className="text-xs text-muted-foreground">{m.phone}</p>
                  {m.account_number && (
                    <p className="text-xs font-mono text-muted-foreground">Acc: {m.account_number}</p>
                  )}
                  {m.agent_name && (
                    <p className="text-xs text-muted-foreground">Agent: {m.agent_name}{m.agent_phone ? ` · ${m.agent_phone}` : ""}</p>
                  )}
                </div>
                <Badge className={statusColors[m.status]} variant="secondary">{m.status}</Badge>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{planLabel(m)}</span>
                <span>{m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "No join date"}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PaymentBadge member={m} paymentsMap={paymentsMap} />
                  <AdminFeeIndicator member={m} payments={allPayments.filter((p) => p.member_profile_id === m.id)} />
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" title="View" onClick={() => setViewMember(m)}>
                    <Eye className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setHistoryMember(m)}>
                    <CreditCard className="w-3.5 h-3.5 text-primary" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditMember(m); setShowDialog(true); }}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteMember.mutate(m.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <BranchMemberDialog
        key={editMember?.id || 'new'}
        open={showDialog}
        onOpenChange={setShowDialog}
        member={editMember}
        branch={branch}
        currentUser={currentUser}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["branch-members", branch] })}
      />

      {historyMember && (
        <MemberPaymentHistory
          member={historyMember}
          open={!!historyMember}
          onOpenChange={(v) => { if (!v) setHistoryMember(null); }}
        />
      )}

      <AdminMemberView member={viewMember} open={!!viewMember} onClose={() => setViewMember(null)} />
    </div>
  );
}

function BranchMemberDialog({ open, onOpenChange, member, branch, onSuccess, currentUser }) {
  const { toast } = useToast();
  const [form, setForm] = useState(() => member ? {
    full_name: member.full_name || "",
    phone: member.phone || "",
    id_number: member.id_number || "",
    address: member.address || "",
    plan: member.plan || "none",
    plans: Array.isArray(member.plans) && member.plans.length > 0
      ? member.plans
      : member.plan && member.plan !== "none" ? [member.plan] : [],
    status: member.status || "pending",
    grocery_addon: !!member.grocery_addon,
    goat_addon: !!member.goat_addon,
    grocery_addon_qty: member.grocery_addon_qty || (member.grocery_addon ? 1 : 0),
    goat_addon_qty: member.goat_addon_qty || (member.goat_addon ? 1 : 0),
    cow_savings: !!member.cow_savings,
    cow_savings_amount: member.cow_savings_amount || 0,
    agent_name: member.agent_name || "",
    agent_email: member.agent_email || "",
    agent_phone: member.agent_phone || "",
  } : { full_name: "", phone: "", id_number: "", address: "", plan: "none", plans: [], status: "pending", grocery_addon: false, goat_addon: false, grocery_addon_qty: 0, goat_addon_qty: 0, cow_savings: false, cow_savings_amount: 0, agent_name: currentUser?.full_name || "", agent_email: currentUser?.email || "", agent_phone: currentUser?.phone || "" });
  const [loading, setLoading] = useState(false);
  const [beneficiariesTotal, setBeneficiariesTotal] = useState(0);

  const setPlanQty = (planId, qty) => {
    setForm((prev) => {
      const others = (prev.plans || []).filter((p) => p !== planId);
      const next = [...others, ...Array(Math.max(0, qty)).fill(planId)];
      return { ...prev, plans: next, plan: next[0] || "none" };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = { ...form, branch };
      if (member) {
        const updates = { ...data };
        if (!member.account_number) {
          updates.account_number = await generateUniqueAccountNumber(member.join_date || new Date().toISOString().split("T")[0]);
        }
        await db.entities.MemberProfile.update(member.id, updates);
      } else {
        const joinDate = new Date().toISOString().split("T")[0];
        const waitEnd = new Date();
        waitEnd.setMonth(waitEnd.getMonth() + 6);
        const account_number = await generateUniqueAccountNumber(joinDate);
        await db.entities.MemberProfile.create({
          ...data, join_date: joinDate, waiting_period_end: waitEnd.toISOString().split("T")[0], account_number,
        });
      }
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      console.error("Save member failed:", err);
      toast({ title: "Failed to save member", description: err?.message || "Please check the details and try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const plansTotal = (form.plans || []).reduce((s, id) => s + (PLANS[id]?.price || 0), 0)
    + (form.grocery_addon_qty || 0) * 45 + (form.goat_addon_qty || 0) * 35;
  const grandTotal = plansTotal;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] flex flex-col bg-background text-foreground border-border">
        <DialogHeader><DialogTitle className="text-foreground">{member ? "Edit Member" : "Add Member"}</DialogTitle></DialogHeader>
        <div className="overflow-y-auto flex-1 pr-1">
          <form onSubmit={handleSubmit} className="space-y-3">
            {member?.account_number && (
              <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-2">
                <span className="text-xs text-muted-foreground">Account #</span>
                <span className="font-mono font-semibold text-sm tracking-widest text-foreground">{member.account_number}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-foreground">Enrolling Agent</Label><Input value={form.agent_name || ""} onChange={(e) => setForm({ ...form, agent_name: e.target.value })} placeholder="Who enrolled this member" className="text-foreground border-border" /></div>
              <div><Label className="text-foreground">Agent Phone</Label><Input value={form.agent_phone || ""} onChange={(e) => setForm({ ...form, agent_phone: e.target.value })} placeholder="Agent contact number" className="text-foreground border-border" /></div>
            </div>
            <div><Label className="text-foreground">Agent Email</Label><Input value={form.agent_email || ""} onChange={(e) => setForm({ ...form, agent_email: e.target.value })} placeholder="Agent email" className="text-foreground border-border" /></div>
            <div><Label className="text-foreground">Full Name</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="text-foreground border-border" /></div>
            <div><Label className="text-foreground">Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="text-foreground border-border" /></div>
            <div><Label className="text-foreground">ID Number</Label><Input value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} className="text-foreground border-border" /></div>
            <div><Label className="text-foreground">Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="text-foreground border-border" /></div>

            <div className="border rounded-lg p-3 space-y-2 bg-muted/30">
              <p className="text-xs font-semibold text-muted-foreground uppercase">Plans (select quantity per plan)</p>
              {Object.values(PLANS).map((p) => {
                const qty = (form.plans || []).filter((id) => id === p.id).length;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm">{p.name} <span className="text-muted-foreground">R{p.price}/mo · {p.ageRange}</span></span>
                    <QtySelector value={qty} onChange={(q) => setPlanQty(p.id, q)} />
                  </div>
                );
              })}
              {(form.plans || []).length > 0 && (
                <div className="border-t pt-2 text-sm font-semibold flex justify-between">
                  <span>Member Plans Total</span>
                  <span className="text-primary">R{plansTotal}/mo</span>
                </div>
              )}
            </div>

            {(form.plans || []).length > 0 && (
              <div className="border rounded-lg p-3 space-y-2 bg-muted/30">
                <p className="text-xs font-semibold text-muted-foreground uppercase">Optional Add-ons (select quantity)</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm">Grocery Add-on <span className="text-muted-foreground">+R45/mo each → R5,000 payout</span></span>
                  <QtySelector value={form.grocery_addon_qty || 0} onChange={(q) => setForm((prev) => ({ ...prev, grocery_addon_qty: q, grocery_addon: q > 0 }))} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm">Goat Benefit <span className="text-muted-foreground">+R35/mo each → 1 Goat per member</span></span>
                  <QtySelector value={form.goat_addon_qty || 0} onChange={(q) => setForm((prev) => ({ ...prev, goat_addon_qty: q, goat_addon: q > 0 }))} />
                </div>
              </div>
            )}

            <div className="border rounded-lg p-3 space-y-2 bg-muted/30">
              <div className="flex items-center gap-2 cursor-pointer select-none" onClick={(e) => { e.preventDefault(); setForm((prev) => ({ ...prev, cow_savings: !prev.cow_savings })); }}>
                <div className={"h-4 w-4 shrink-0 rounded-sm border flex items-center justify-center " + (form.cow_savings ? "bg-primary border-primary" : "border-input")}>
                  {form.cow_savings && <Check className="h-3 w-3 text-primary-foreground" />}
                </div>
                <span className="text-sm font-semibold">Cow Savings Plan</span>
              </div>
              {form.cow_savings && (
                <div className="pl-6">
                  <Label className="text-foreground">Monthly Savings Amount (R)</Label>
                  <Input type="number" min={0} value={form.cow_savings_amount || ""} onChange={(e) => setForm({ ...form, cow_savings_amount: parseFloat(e.target.value) || 0 })} placeholder="e.g. 500" className="text-foreground border-border" />
                  <p className="text-[11px] text-muted-foreground mt-1">Member commits to save this amount monthly towards cow purchase (paid to Capitec account).</p>
                </div>
              )}
            </div>

            <div>
              <Label className="text-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger className="text-foreground border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="lapsed">Lapsed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full bg-primary" disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              {member ? "Update" : "Add"} Member
            </Button>
          </form>

          {member && (
            <div className="border-t pt-3">
              <MemberBeneficiaries memberId={member.id} onTotalChange={setBeneficiariesTotal} />
            </div>
          )}

          {(plansTotal > 0 || beneficiariesTotal > 0) && (
            <div className="border-t pt-3">
              <div className="rounded-lg bg-primary/10 border border-primary/20 px-3 py-2.5 space-y-1">
                {plansTotal > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Member plans & add-ons</span>
                    <span className="font-medium text-foreground">R{plansTotal}/mo</span>
                  </div>
                )}
                {beneficiariesTotal > 0 && (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Beneficiaries (billed separately)</span>
                    <span className="font-medium text-foreground">R{beneficiariesTotal}/mo</span>
                  </div>
                )}
                <div className="border-t border-primary/20 pt-1 flex justify-between items-center">
                  <span className="text-sm font-semibold text-primary">Total Monthly Premium</span>
                  <span className="text-base font-bold text-primary">R{grandTotal}/mo</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}