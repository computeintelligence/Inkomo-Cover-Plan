import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Loader2, Crown, CheckCircle2, XCircle, Clock, Pencil, X, Check } from "lucide-react";
import { formatCurrency } from "@/lib/plans";
import { format, addMonths, startOfMonth } from "date-fns";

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

function ContributionRow({ month, contribution, memberId, stokveltId, expectedAmount, queryKey }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    status: contribution?.status || "paid",
    amount: contribution?.amount || expectedAmount,
    payment_date: contribution?.payment_date || new Date().toISOString().split("T")[0],
    reference: contribution?.reference || "",
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (contribution?.id) {
        return db.entities.StokveltContribution.update(contribution.id, { ...form, amount: Number(form.amount) });
      } else {
        return db.entities.StokveltContribution.create({
          stokvel_id: stokveltId,
          stokvel_member_id: memberId,
          month,
          ...form,
          amount: Number(form.amount),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setEditing(false);
    },
  });

  const paid = contribution?.status === "paid";
  const missed = contribution?.status === "missed";

  if (editing) {
    return (
      <div className="border rounded-lg p-3 bg-card space-y-2">
        <p className="text-sm font-semibold">{format(new Date(month + "-01"), "MMMM yyyy")}</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label className="text-xs">Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="missed">Missed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Amount (R)</Label>
            <Input className="h-8 text-xs" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Payment Date</Label>
            <Input className="h-8 text-xs" type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} />
          </div>
          <div>
            <Label className="text-xs">Reference</Label>
            <Input className="h-8 text-xs" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Ref #" />
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}><X className="w-3 h-3 mr-1" />Cancel</Button>
          <Button size="sm" className="h-7 text-xs" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Check className="w-3 h-3 mr-1" />}Save
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center justify-between px-3 py-2 rounded-lg border text-sm ${paid ? "bg-primary/5 border-primary/20" : "bg-destructive/5 border-destructive/20"}`}>
      <div className="flex items-center gap-2">
        {paid ? <CheckCircle2 className="w-4 h-4 text-primary flex-shrink-0" /> : missed ? <XCircle className="w-4 h-4 text-destructive flex-shrink-0" /> : <Clock className="w-4 h-4 text-accent flex-shrink-0" />}
        <div>
          <p className="font-medium">{format(new Date(month + "-01"), "MMMM yyyy")}</p>
          {contribution?.payment_date && <p className="text-xs text-muted-foreground">{new Date(contribution.payment_date).toLocaleDateString("en-ZA")}{contribution.reference ? ` · ${contribution.reference}` : ""}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          <p className="font-semibold">{formatCurrency(contribution?.amount || expectedAmount)}</p>
          <Badge variant="secondary" className={`text-xs ${paid ? "bg-primary/10 text-primary" : missed ? "bg-destructive/10 text-destructive" : "bg-accent/20 text-accent-foreground"}`}>
            {contribution?.status || "Missed"}
          </Badge>
        </div>
        <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => { setForm({ status: contribution?.status || "paid", amount: contribution?.amount || expectedAmount, payment_date: contribution?.payment_date || new Date().toISOString().split("T")[0], reference: contribution?.reference || "" }); setEditing(true); }}>
          <Pencil className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

function MemberDetail({ member, stokvel, onClose }) {
  const queryKey = ["stokvel-contributions", member.id];
  const { data: contributions = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => db.entities.StokveltContribution.filter({ stokvel_member_id: member.id }),
  });

  const months = getExpectedMonths(member.join_date || stokvel.start_date);
  const byMonth = {};
  contributions.forEach((c) => { if (c.month) byMonth[c.month] = c; });

  const paidTotal = contributions.filter((c) => c.status === "paid").reduce((s, c) => s + (c.amount || 0), 0);
  const paidMonths = months.filter((m) => byMonth[m]?.status === "paid").length;
  const totalExpected = months.length * (stokvel.monthly_contribution || 0);
  const outstanding = Math.max(0, totalExpected - paidTotal);

  return (
    <div className="space-y-3">
      <Button variant="ghost" size="sm" className="h-7 text-xs mb-1" onClick={onClose}>← Back to members</Button>

      {/* Member Info */}
      <div className="bg-muted/40 rounded-lg p-3 space-y-1 text-sm">
        <div className="flex items-center gap-2">
          {member.is_main_member && <Crown className="w-4 h-4 text-accent" />}
          <p className="font-semibold text-base">{member.full_name} {member.surname}</p>
        </div>
        <p className="text-muted-foreground">ID: {member.id_number || "—"} · {member.phone || "—"}</p>
        <p className="text-muted-foreground">Joined: {member.join_date ? new Date(member.join_date).toLocaleDateString("en-ZA") : "—"}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-primary/10 rounded-lg p-2">
          <p className="text-lg font-bold text-primary">{formatCurrency(paidTotal)}</p>
          <p className="text-xs text-muted-foreground">Contributed</p>
        </div>
        <div className="bg-muted rounded-lg p-2">
          <p className="text-lg font-bold">{paidMonths}</p>
          <p className="text-xs text-muted-foreground">Paid Months</p>
        </div>
        <div className="bg-destructive/10 rounded-lg p-2">
          <p className="text-lg font-bold text-destructive">{formatCurrency(outstanding)}</p>
          <p className="text-xs text-muted-foreground">Outstanding</p>
        </div>
      </div>

      {/* Month History */}
      <div className="overflow-y-auto max-h-64 space-y-1.5">
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : months.length === 0 ? (
          <p className="text-sm text-center text-muted-foreground py-4">No start date — cannot generate history.</p>
        ) : (
          [...months].reverse().map((month) => (
            <ContributionRow
              key={month}
              month={month}
              contribution={byMonth[month]}
              memberId={member.id}
              stokveltId={stokvel.id}
              expectedAmount={stokvel.monthly_contribution}
              queryKey={queryKey}
            />
          ))
        )}
      </div>
    </div>
  );
}

function AddMemberForm({ stokveltId, onSuccess, onCancel }) {
  const [form, setForm] = useState({ full_name: "", surname: "", id_number: "", phone: "", join_date: new Date().toISOString().split("T")[0] });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await db.entities.StokveltMember.create({ ...form, stokvel_id: stokveltId, is_main_member: false, status: "active" });
    setLoading(false);
    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="border rounded-lg p-3 space-y-2 bg-muted/30">
      <p className="text-sm font-semibold">Add New Member</p>
      <div className="grid grid-cols-2 gap-2">
        <div><Label className="text-xs">First Name</Label><Input required className="h-8 text-xs" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
        <div><Label className="text-xs">Surname</Label><Input required className="h-8 text-xs" value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} /></div>
        <div><Label className="text-xs">ID Number</Label><Input className="h-8 text-xs" value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} /></div>
        <div><Label className="text-xs">Phone</Label><Input className="h-8 text-xs" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div className="col-span-2"><Label className="text-xs">Join Date</Label><Input type="date" className="h-8 text-xs" value={form.join_date} onChange={(e) => setForm({ ...form, join_date: e.target.value })} /></div>
      </div>
      <div className="flex gap-2 justify-end">
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" className="h-7 text-xs" disabled={loading}>
          {loading ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Plus className="w-3 h-3 mr-1" />}Add
        </Button>
      </div>
    </form>
  );
}

export default function StokveltMembersDialog({ stokvel, open, onOpenChange }) {
  const queryClient = useQueryClient();
  const [selectedMember, setSelectedMember] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["stokvel-members", stokvel?.id],
    queryFn: () => db.entities.StokveltMember.filter({ stokvel_id: stokvel.id, status: "active" }),
    enabled: open && !!stokvel?.id,
  });

  const removeMember = useMutation({
    mutationFn: (id) => db.entities.StokveltMember.update(id, { status: "removed" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["stokvel-members", stokvel?.id] }),
  });

  if (!stokvel) return null;

  const handleClose = (v) => {
    if (!v) { setSelectedMember(null); setShowAddForm(false); }
    onOpenChange(v);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base">{stokvel.name} — Members</DialogTitle>
          <p className="text-xs text-muted-foreground">{formatCurrency(stokvel.monthly_contribution)}/month · {stokvel.combo_name || "No combo set"}</p>
        </DialogHeader>

        {selectedMember ? (
          <MemberDetail member={selectedMember} stokvel={stokvel} onClose={() => setSelectedMember(null)} />
        ) : (
          <div className="flex flex-col gap-3 overflow-y-auto flex-1">
            <div className="flex justify-between items-center">
              <p className="text-sm text-muted-foreground">{members.length} active member{members.length !== 1 ? "s" : ""}</p>
              <Button size="sm" className="h-7 text-xs" onClick={() => setShowAddForm(true)}><Plus className="w-3 h-3 mr-1" />Add Member</Button>
            </div>

            {showAddForm && (
              <AddMemberForm
                stokveltId={stokvel.id}
                onSuccess={() => { setShowAddForm(false); queryClient.invalidateQueries({ queryKey: ["stokvel-members", stokvel.id] }); }}
                onCancel={() => setShowAddForm(false)}
              />
            )}

            {isLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : members.length === 0 ? (
              <p className="text-sm text-center text-muted-foreground py-6">No members yet. Add the first member above.</p>
            ) : (
              members.map((m) => (
                <div key={m.id} className="flex items-center justify-between border rounded-lg px-3 py-2.5 hover:bg-muted/30 cursor-pointer" onClick={() => setSelectedMember(m)}>
                  <div className="flex items-center gap-2">
                    {m.is_main_member && <Crown className="w-4 h-4 text-accent flex-shrink-0" />}
                    <div>
                      <p className="text-sm font-medium">{m.full_name} {m.surname}</p>
                      <p className="text-xs text-muted-foreground">ID: {m.id_number || "—"} · Joined {m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "—"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {m.is_main_member && <Badge variant="secondary" className="text-xs bg-accent/20 text-accent-foreground">Main</Badge>}
                    {!m.is_main_member && (
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => removeMember.mutate(m.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}