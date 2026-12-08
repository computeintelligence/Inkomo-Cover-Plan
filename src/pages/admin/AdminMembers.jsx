import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search, Plus, Pencil, Trash2, Loader2, Printer, History, MessageSquare, CheckCircle2, Check } from "lucide-react";
import { Dialog as SmsDialog, DialogContent as SmsDialogContent, DialogHeader as SmsDialogHeader, DialogTitle as SmsDialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { PLANS, formatCurrency, getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";
import QtySelector from "@/components/shared/QtySelector";
import AdminFeeIndicator from "@/components/admin/AdminFeeIndicator";
import { exportTablePDF } from "@/lib/pdfExport";
import { BRANCH_LIST } from "@/lib/branches";
import MemberPaymentHistory from "@/components/admin/MemberPaymentHistory";
import MemberBeneficiaries from "@/components/admin/MemberBeneficiaries";
import PaymentStatusBadge from "@/components/admin/PaymentStatusBadge";
import AdminMemberView from "@/components/admin/AdminMemberView";
import ErrorBoundary from "@/components/shared/ErrorBoundary";
import { useToast } from "@/components/ui/use-toast";
import { generateUniqueAccountNumber } from "@/lib/accountNumber";

const statusColors = {
  active: "bg-primary/10 text-primary",
  pending: "bg-accent/20 text-accent-foreground",
  lapsed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
};

export default function AdminMembers() {
  const [search, setSearch] = useState("");
  const [editMember, setEditMember] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [historyMember, setHistoryMember] = useState(null);
  const [viewMember, setViewMember] = useState(null);
  const [showSmsInfo, setShowSmsInfo] = useState(false);
  // Deep links from the dashboard's pending-approval queue land here already
  // filtered (e.g. ?status=pending&branch=all) so applications from every
  // branch are visible.
  const [searchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  // Default to every branch: applications approved from the WhatsApp queue are
  // registered under their own branch, so a branch-scoped default hid them.
  const [branchFilter, setBranchFilter] = useState(searchParams.get("branch") || "all");
  const queryClient = useQueryClient();

  const currentMonth = new Date().toISOString().slice(0, 7);

  const toggleSelect = (id) => setSelected((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const toggleAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((m) => m.id)));
    }
  };

  const exportSelected = () => {
    const toExport = selected.size > 0
      ? filtered.filter((m) => selected.has(m.id))
      : filtered;
    exportTablePDF({
      title: "Inkomo Cover Plan — Member Register",
      subtitle: `Records: ${toExport.length}`,
      filename: `members-${new Date().toISOString().slice(0, 10)}`,
      columns: ["Account #", "Full Name", "Phone", "ID Number", "Branch", "Plan", "Status", "Joined"],
      rows: toExport.map((m) => [
        m.account_number || "—",
        m.full_name,
        m.phone,
        m.id_number || "—",
        m.branch || "—",
        PLANS[m.plan]?.name?.split("–")[0]?.trim() || "No Plan",
        m.status,
        m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "—",
      ]),
    });
  };

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["all-members"],
    queryFn: () => db.entities.MemberProfile.list("-created_date"),
  });

  const { data: allPayments = [] } = useQuery({
    queryKey: ["payments-current-month", currentMonth],
    queryFn: () => db.entities.Payment.filter({ month: currentMonth }),
  });

  const { data: agents = [] } = useQuery({
    queryKey: ["agents"],
    queryFn: () => db.entities.Agent.list("-created_date"),
  });

  const deleteMember = useMutation({
    mutationFn: (id) => db.entities.MemberProfile.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["all-members"] }),
  });

  const approveMember = useMutation({
    mutationFn: async (member) => {
      const patch = { status: "active", updated_date: new Date().toISOString() };
      if (!member.account_number) {
        patch.account_number = await generateUniqueAccountNumber(member.join_date);
      }
      return db.entities.MemberProfile.update(member.id, patch);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-members"] });
      queryClient.invalidateQueries({ queryKey: ["pending-members"] });
      // An approved member is no longer pending, so a "Pending" view would drop
      // them from the list straight after approval. Show everyone instead.
      setStatusFilter((prev) => (prev === "pending" ? "all" : prev));
    },
  });

  // Payment status lookup map for current month — prefer paid monthly, then any monthly, then other
  const rank = (p) => {
    const isPaid = p.status === "paid" || p.proof_status === "verified";
    if (p.type === "monthly" && isPaid) return 4;
    if (p.type === "monthly") return 3;
    if (isPaid) return 2;
    return 1;
  };
  const paymentMap = {};
  allPayments.forEach((p) => {
    const existing = paymentMap[p.member_profile_id];
    if (!existing || rank(p) > rank(existing)) {
      paymentMap[p.member_profile_id] = p;
    }
  });

  const getPaymentStatus = (m) => {
    if (m.status !== "active") return m.status; // pending, lapsed, cancelled
    const p = paymentMap[m.id];
    if (!p) return "overdue";
    if (p.status === "paid" || p.proof_status === "verified") return "paid";
    if (p.proof_status === "pending_review") return "review";
    return "overdue";
  };

  const statusFilterOptions = [
    { value: "all", label: "All Members" },
    { value: "paid", label: "Paid" },
    { value: "overdue", label: "Overdue" },
    { value: "review", label: "Review POP" },
    { value: "pending", label: "Pending" },
    { value: "lapsed", label: "Lapsed" },
    { value: "cancelled", label: "Cancelled" },
  ];

  const filtered = members.filter((m) => {
    const matchSearch =
      m.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      m.phone?.includes(search) ||
      m.id_number?.includes(search);
    const matchStatus = statusFilter === "all" || getPaymentStatus(m) === statusFilter;
    const matchBranch = branchFilter === "all" || m.branch === branchFilter;
    return matchSearch && matchStatus && matchBranch;
  });

  return (
    <ErrorBoundary resetKey={members.length}>
    <div className="space-y-4 w-full">
      {/* Payment Status Filter Pills */}
      <div className="flex gap-2 flex-wrap">
        {statusFilterOptions.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setStatusFilter(opt.value)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              statusFilter === opt.value
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-muted text-muted-foreground border-border hover:bg-muted/70"
            }`}
          >
            {opt.label}
            {opt.value !== "all" && (
              <span className="ml-1 opacity-70">
                ({members.filter((m) => getPaymentStatus(m) === opt.value).length})
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search members…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Branch…" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            {BRANCH_LIST.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.label}{b.isHeadOffice ? " (Head Office)" : ""}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={exportSelected}>
          <Printer className="w-4 h-4 mr-1" />
          {selected.size > 0 ? `Export ${selected.size} Selected` : "Export PDF"}
        </Button>
        <Button size="sm" variant="outline" className="text-primary border-primary/40" onClick={() => setShowSmsInfo(true)}>
          <MessageSquare className="w-4 h-4 mr-1" /> Send SMS
        </Button>
        <Button size="sm" onClick={() => { setEditMember(null); setShowAdd(true); }}>
          <Plus className="w-4 h-4 mr-1" /> Add Member
        </Button>
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block overflow-x-auto">
        <Table className="min-w-[950px]">
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead className="w-10">
                <Checkbox
                  checked={filtered.length > 0 && selected.size === filtered.length}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <TableHead>Account #</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Agent</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead className="w-10 text-center">R50</TableHead>
              <TableHead className="w-20">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((m) => (
              <TableRow key={m.id} className={`${selected.has(m.id) ? "bg-primary/5" : ""} cursor-pointer hover:bg-muted/50`} onClick={() => setViewMember(m)}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(m.id)}
                    onCheckedChange={() => toggleSelect(m.id)}
                  />
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{m.account_number || "—"}</TableCell>
                <TableCell className="font-medium">{m.full_name}</TableCell>
                <TableCell>{m.phone}</TableCell>
                <TableCell>
                  <span className="text-xs text-muted-foreground capitalize">
                    {BRANCH_LIST.find((b) => b.id === m.branch)?.label || <span className="text-destructive/70">Unassigned</span>}
                  </span>
                </TableCell>
                <TableCell className="text-xs">
                  {m.agent_name ? (
                    <div>
                      <span className="text-foreground font-medium">{m.agent_name}</span>
                      {m.agent_phone && <span className="block text-muted-foreground">{m.agent_phone}</span>}
                    </div>
                  ) : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                 {getMemberPlans(m).length > 0
                   ? getMemberPlans(m).map((p) => p.name.split("–")[0].trim()).join(", ")
                   : "—"}
                 {getMemberPlans(m).length > 0 && (
                   <span className="block text-[10px] text-muted-foreground font-semibold">{formatCurrency(getTotalMonthlyPremium(m))}/mo</span>
                 )}
                </TableCell>
                <TableCell>
                  <Badge className={statusColors[m.status] || ""} variant="secondary">
                    {m.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "—"}
                </TableCell>
                <TableCell>
                  <PaymentStatusBadge member={m} />
                </TableCell>
                <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                  <AdminFeeIndicator member={m} payments={allPayments.filter((p) => p.member_profile_id === m.id)} />
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-1">
                    {m.status === "pending" && (
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" title="Approve member" onClick={() => approveMember.mutate(m)}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" title="Payment History" onClick={() => setHistoryMember(m)}>
                      <History className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditMember(m); setShowAdd(true); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteMember.mutate(m.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {filtered.map((m) => (
          <Card key={m.id} className={`${selected.has(m.id) ? "border-primary/40 bg-primary/5" : ""} cursor-pointer`} onClick={() => setViewMember(m)}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selected.has(m.id)}
                  onCheckedChange={() => toggleSelect(m.id)}
                  className="mt-0.5 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm truncate">{m.full_name}</p>
                    <Badge className={statusColors[m.status] || ""} variant="secondary">{m.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{m.phone}</p>
                  {m.agent_name && (
                    <p className="text-[11px] text-muted-foreground">Agent: {m.agent_name}{m.agent_phone ? ` · ${m.agent_phone}` : ""}</p>
                  )}
                  {m.account_number && <p className="text-[10px] font-mono text-muted-foreground">Acc# {m.account_number}</p>}
                </div>
              </div>
              {m.status === "active" && (
                <div className="mt-2 mb-1">
                  <PaymentStatusBadge member={m} />
                </div>
              )}
              <div className="flex items-center justify-between mt-1 gap-2">
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">
                    {BRANCH_LIST.find((b) => b.id === m.branch)?.label || "No Branch"} · {getMemberPlans(m).map((p) => p.name.split("–")[0].trim()).join(", ") || "No Plan"}
                  </p>
                  {getTotalMonthlyPremium(m) > 0 && (
                    <p className="text-[10px] font-semibold text-primary">{formatCurrency(getTotalMonthlyPremium(m))}/mo</p>
                  )}
                </div>
                <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1">
                  <AdminFeeIndicator member={m} payments={allPayments.filter((p) => p.member_profile_id === m.id)} />
                  {m.status === "pending" && (
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-primary" title="Approve member" onClick={() => approveMember.mutate(m)}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => setHistoryMember(m)}>
                    <History className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditMember(m); setShowAdd(true); }}>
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

      {/* SMS Info Dialog */}
      <SmsDialog open={showSmsInfo} onOpenChange={setShowSmsInfo}>
        <SmsDialogContent className="max-w-sm">
          <SmsDialogHeader>
            <SmsDialogTitle className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" /> SMS Factory Login
            </SmsDialogTitle>
          </SmsDialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground text-xs">Use these credentials to log in and send SMS messages manually:</p>
            <div className="bg-muted rounded-lg p-3 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Username</span>
                <span className="font-semibold">K&M Auto Valet</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Password</span>
                <span className="font-semibold font-mono">Nicoleen@2025</span>
              </div>
            </div>
            <Button
              className="w-full"
              onClick={() => { window.open("https://smsfactory.co.za/app/#/Sending/SendMessage", "_blank"); setShowSmsInfo(false); }}
            >
              <MessageSquare className="w-4 h-4 mr-2" /> Open SMS Factory
            </Button>
          </div>
        </SmsDialogContent>
      </SmsDialog>

      {/* Add/Edit Dialog */}
      <ErrorBoundary key="edit-dialog">
        <MemberDialog
          open={showAdd}
          onOpenChange={setShowAdd}
          member={editMember}
          agents={agents}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ["all-members"] })}
        />
      </ErrorBoundary>

      {/* Payment History Dialog */}
      <ErrorBoundary key="history-dialog">
        <MemberPaymentHistory
          member={historyMember}
          open={!!historyMember}
          onOpenChange={(v) => { if (!v) setHistoryMember(null); }}
        />
      </ErrorBoundary>

      {/* Member View Dialog */}
      <ErrorBoundary key="view-dialog">
        <AdminMemberView
          member={viewMember}
          open={!!viewMember}
          onClose={() => setViewMember(null)}
        />
      </ErrorBoundary>
    </div>
    </ErrorBoundary>
  );
}

function MemberDialog({ open, onOpenChange, member, agents, onSuccess }) {
  // The form lives in an inner body that mounts fresh every time the dialog
  // opens (Radix unmounts DialogContent when closed) and lazy-initialises from
  // `member` on the first render — avoiding a post-mount setState that reflows/
  // remeasures the dialog (the prior cause of infinite update loop #185).
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{member ? "Edit Member" : "Add Member"}</DialogTitle>
        </DialogHeader>
        {open && <MemberFormBody member={member} agents={agents} onOpenChange={onOpenChange} onSuccess={onSuccess} />}
      </DialogContent>
    </Dialog>
  );
}

function MemberFormBody({ member, agents, onOpenChange, onSuccess }) {
  const { toast } = useToast();
  const [form, setForm] = useState(() => member ? {
    full_name: member.full_name || "",
    phone: member.phone || "",
    id_number: member.id_number || "",
    address: member.address || "",
    branch: member.branch || "",
    plan: member.plan || "none",
    plans: Array.isArray(member.plans) && member.plans.length > 0
      ? member.plans
      : member.plan && member.plan !== "none" ? [member.plan] : [],
    status: member.status || "pending",
    agent_name: member.agent_name || "",
    agent_email: member.agent_email || "",
    agent_phone: member.agent_phone || "",
    grocery_addon: !!member.grocery_addon,
    goat_addon: !!member.goat_addon,
    grocery_addon_qty: member.grocery_addon_qty || (member.grocery_addon ? 1 : 0),
    goat_addon_qty: member.goat_addon_qty || (member.goat_addon ? 1 : 0),
    cow_savings: !!member.cow_savings,
    cow_savings_amount: member.cow_savings_amount || 0,
  } : { full_name: "", phone: "", id_number: "", address: "", branch: "", plan: "none", plans: [], status: "pending", agent_name: "", agent_email: "", agent_phone: "", grocery_addon: false, goat_addon: false, grocery_addon_qty: 0, goat_addon_qty: 0, cow_savings: false, cow_savings_amount: 0 });
  const [loading, setLoading] = useState(false);
  const [beneficiariesTotal, setBeneficiariesTotal] = useState(0);

  const plansTotal = (form.plans || []).reduce((s, id) => s + (PLANS[id]?.price || 0), 0)
    + (form.grocery_addon_qty || 0) * 45 + (form.goat_addon_qty || 0) * 35;
  const grandTotal = plansTotal;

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
      if (member) {
        const updates = { ...form };
        if (!member.account_number) {
          updates.account_number = await generateUniqueAccountNumber(
            member.join_date || new Date().toISOString().split("T")[0]
          );
        }
        await db.entities.MemberProfile.update(member.id, updates);
      } else {
        const joinDate = new Date().toISOString().split("T")[0];
        const waitEnd = new Date();
        waitEnd.setMonth(waitEnd.getMonth() + 6);
        const account_number = await generateUniqueAccountNumber(joinDate);
        await db.entities.MemberProfile.create({
          ...form,
          join_date: joinDate,
          waiting_period_end: waitEnd.toISOString().split("T")[0],
          account_number,
        });
      }
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      console.error("Save member failed:", err);
      toast({
        title: "Failed to save member",
        description: err?.message || "Please check the details and try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overflow-y-auto flex-1 pr-1">
      <form onSubmit={handleSubmit} className="space-y-3">
        {member?.account_number && (
          <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-2">
            <span className="text-xs text-muted-foreground">Account #</span>
            <span className="font-mono font-semibold text-sm tracking-widest">{member.account_number}</span>
          </div>
        )}
        <div><Label>Full Name</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
        <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><Label>ID Number</Label><Input value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} /></div>
        <div><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        <div>
          <Label>Branch</Label>
          <Select value={form.branch || "unassigned"} onValueChange={(v) => setForm({ ...form, branch: v === "unassigned" ? "" : v })}>
            <SelectTrigger><SelectValue placeholder="Select branch…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">— Unassigned —</SelectItem>
              {BRANCH_LIST.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.label}{b.isHeadOffice ? " (Head Office)" : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="border-t pt-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Enrolling Agent</p>
          <div className="space-y-2">
            {agents.length > 0 && (
              <Select
                value={form.agent_email || "none"}
                onValueChange={(v) => {
                  if (v === "none") {
                    setForm({ ...form, agent_name: "", agent_email: "", agent_phone: "" });
                  } else {
                    const a = agents.find((ag) => ag.email === v || ag.id === v);
                    setForm({ ...form, agent_name: a?.full_name || "", agent_email: a?.email || "", agent_phone: a?.phone || "" });
                  }
                }}
              >
                <SelectTrigger><SelectValue placeholder="Select registered agent…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Manual entry —</SelectItem>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.email || a.id}>
                      {a.full_name}{a.branch && a.branch !== "all" ? ` (${BRANCH_LIST.find((b) => b.id === a.branch)?.label || a.branch})` : ""}{a.status === "inactive" ? " — inactive" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div><Label>Agent Name</Label><Input value={form.agent_name || ""} onChange={(e) => setForm({ ...form, agent_name: e.target.value })} placeholder="Who enrolled this member" /></div>
            <div><Label>Agent Phone</Label><Input value={form.agent_phone || ""} onChange={(e) => setForm({ ...form, agent_phone: e.target.value })} placeholder="Agent contact number" /></div>
            <div><Label>Agent Email</Label><Input value={form.agent_email || ""} onChange={(e) => setForm({ ...form, agent_email: e.target.value })} placeholder="Agent email" /></div>
          </div>
        </div>
        <div className="border rounded-lg p-3 space-y-2 bg-muted/30">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Plans (select quantity per plan)</p>
          {Object.values(PLANS).map((p) => {
            const qty = (form.plans || []).filter((id) => id === p.id).length;
            return (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="text-sm">
                  {p.name} <span className="text-muted-foreground">R{p.price}/mo · {p.ageRange}</span>
                </span>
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
              <Label>Monthly Savings Amount (R)</Label>
              <Input
                type="number"
                min={0}
                value={form.cow_savings_amount || ""}
                onChange={(e) => setForm({ ...form, cow_savings_amount: parseFloat(e.target.value) || 0 })}
                placeholder="e.g. 500"
              />
              <p className="text-[11px] text-muted-foreground mt-1">Member commits to save this amount monthly towards cow purchase (paid to Capitec account).</p>
            </div>
          )}
        </div>
        <div>
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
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

      {/* Beneficiaries section - only when editing an existing member, isolated so it cannot break the dialog */}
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
  );
}