import React, { useState } from "react";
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
import { Plus, Pencil, Trash2, Loader2, Search, UserRound, Banknote, TrendingUp, Users } from "lucide-react";
import { BRANCH_LIST } from "@/lib/branches";
import { useToast } from "@/components/ui/use-toast";

const formatR = (n) => "R" + (n || 0).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function AdminAgents() {
  const [search, setSearch] = useState("");
  const [editAgent, setEditAgent] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const queryClient = useQueryClient();

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ["agents"],
    queryFn: () => db.entities.Agent.list("-created_date"),
  });

  const { data: members = [] } = useQuery({
    queryKey: ["all-members-agents"],
    queryFn: () => db.entities.MemberProfile.list("-created_date"),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["all-payments-agents"],
    queryFn: () => db.entities.Payment.list("-created_date"),
  });

  const deleteAgent = useMutation({
    mutationFn: (id) => db.entities.Agent.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["agents"] }),
  });

  // Commission calc per agent
  const getAgentStats = (agent) => {
    const agentMembers = members.filter(
      (m) => (m.agent_email && m.agent_email === agent.email) ||
             (m.agent_name && m.agent_name === agent.full_name)
    );
    const enrolledCount = agentMembers.length;
    const memberIds = new Set(agentMembers.map((m) => m.id));
    const agentPayments = payments.filter(
      (p) => memberIds.has(p.member_profile_id) &&
            (p.status === "paid" || p.proof_status === "verified")
    );
    const totalCollected = agentPayments.reduce((s, p) => s + (p.amount || 0), 0);

    const enrollmentCommission =
      agent.commission_type === "percentage" ? 0 :
      (enrolledCount * (agent.enrollment_fee || 0));

    const monthlyCommission =
      agent.commission_type === "flat_enrollment" ? 0 :
      (totalCollected * (agent.commission_rate || 0) / 100);

    return {
      enrolledCount,
      totalCollected,
      enrollmentCommission,
      monthlyCommission,
      totalCommission: enrollmentCommission + monthlyCommission,
    };
  };

  const filtered = agents.filter((a) =>
    a.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    a.email?.toLowerCase().includes(search.toLowerCase()) ||
    a.phone?.includes(search)
  );

  const totals = filtered.reduce((acc, a) => {
    const s = getAgentStats(a);
    acc.totalCommission += s.totalCommission;
    acc.totalCollected += s.totalCollected;
    acc.totalMembers += s.enrolledCount;
    return acc;
  }, { totalCommission: 0, totalCollected: 0, totalMembers: 0 });

  return (
    <div className="space-y-4 max-w-6xl">
      <div className="grid grid-cols-3 gap-3">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-lg"><Users className="w-5 h-5 text-primary" /></div>
          <div><p className="text-xs text-muted-foreground">Total Members</p><p className="text-lg font-bold">{totals.totalMembers}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="bg-accent/10 p-2 rounded-lg"><Banknote className="w-5 h-5 text-accent-foreground" /></div>
          <div><p className="text-xs text-muted-foreground">Premiums Collected</p><p className="text-lg font-bold">{formatR(totals.totalCollected)}</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-lg"><TrendingUp className="w-5 h-5 text-primary" /></div>
          <div><p className="text-xs text-muted-foreground">Commission Owed</p><p className="text-lg font-bold text-primary">{formatR(totals.totalCommission)}</p></div>
        </CardContent></Card>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search agents…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Button size="sm" onClick={() => { setEditAgent(null); setShowAdd(true); }}>
          <Plus className="w-4 h-4 mr-1" /> Add Agent
        </Button>
      </div>

      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead>Agent</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Members</TableHead>
              <TableHead>Collected</TableHead>
              <TableHead>Commission Structure</TableHead>
              <TableHead>Enrollment Comm.</TableHead>
              <TableHead>Monthly Comm.</TableHead>
              <TableHead>Total Owed</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-20">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">No agents yet. Add your first agent to start allocating members.</TableCell></TableRow>
            ) : filtered.map((a) => {
              const s = getAgentStats(a);
              return (
                <TableRow key={a.id} className="hover:bg-muted/50">
                  <TableCell>
                    <p className="font-medium">{a.full_name}</p>
                    {a.email && <p className="text-xs text-muted-foreground">{a.email}</p>}
                    {a.phone && <p className="text-xs text-muted-foreground">{a.phone}</p>}
                  </TableCell>
                  <TableCell><span className="text-xs text-muted-foreground capitalize">{a.branch === "all" ? "All Branches" : (BRANCH_LIST.find((b) => b.id === a.branch)?.label || a.branch)}</span></TableCell>
                  <TableCell className="font-semibold">{s.enrolledCount}</TableCell>
                  <TableCell>{formatR(s.totalCollected)}</TableCell>
                  <TableCell className="text-xs">
                    {a.commission_type === "percentage" && <span>{a.commission_rate}% of premiums</span>}
                    {a.commission_type === "flat_enrollment" && <span>R{a.enrollment_fee} per enroll</span>}
                    {a.commission_type === "both" && <span>{a.commission_rate}% + R{a.enrollment_fee}/enroll</span>}
                  </TableCell>
                  <TableCell>{formatR(s.enrollmentCommission)}</TableCell>
                  <TableCell>{formatR(s.monthlyCommission)}</TableCell>
                  <TableCell className="font-bold text-primary">{formatR(s.totalCommission)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={a.status === "active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}>{a.status}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditAgent(a); setShowAdd(true); }}><Pencil className="w-3.5 h-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteAgent.mutate(a.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <AgentDialog
        open={showAdd}
        onOpenChange={setShowAdd}
        agent={editAgent}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["agents"] })}
      />
    </div>
  );
}

function AgentDialog({ open, onOpenChange, agent, onSuccess }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{agent ? "Edit Agent" : "Add Agent"}</DialogTitle>
        </DialogHeader>
        {open && <AgentFormBody agent={agent} onOpenChange={onOpenChange} onSuccess={onSuccess} />}
      </DialogContent>
    </Dialog>
  );
}

function AgentFormBody({ agent, onOpenChange, onSuccess }) {
  const { toast } = useToast();
  const [form, setForm] = useState(() => agent ? {
    full_name: agent.full_name || "",
    email: agent.email || "",
    phone: agent.phone || "",
    branch: agent.branch || "all",
    status: agent.status || "active",
    commission_type: agent.commission_type || "both",
    commission_rate: agent.commission_rate ?? 10,
    enrollment_fee: agent.enrollment_fee ?? 50,
    notes: agent.notes || "",
  } : {
    full_name: "", email: "", phone: "", branch: "all", status: "active",
    commission_type: "both", commission_rate: 10, enrollment_fee: 50, notes: "",
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (agent) {
        await db.entities.Agent.update(agent.id, form);
      } else {
        await db.entities.Agent.create(form);
      }
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast({ title: "Failed to save agent", description: err?.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overflow-y-auto flex-1 pr-1">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div><Label>Full Name</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="e.g. Sipho Dlamini" /></div>
        <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="agent@example.com" /></div>
        <div><Label>Phone / WhatsApp</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="27821234567" /></div>
        <div>
          <Label>Branch</Label>
          <Select value={form.branch} onValueChange={(v) => setForm({ ...form, branch: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Branches</SelectItem>
              {BRANCH_LIST.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="border-t pt-3 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase">Commission Structure</p>
          <div>
            <Label>Commission Type</Label>
            <Select value={form.commission_type} onValueChange={(v) => setForm({ ...form, commission_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="both">Both (% + flat enrollment fee)</SelectItem>
                <SelectItem value="percentage">Percentage of premiums only</SelectItem>
                <SelectItem value="flat_enrollment">Flat enrollment fee only</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(form.commission_type === "percentage" || form.commission_type === "both") && (
            <div>
              <Label>Commission Rate (% of collected premiums)</Label>
              <Input type="number" min={0} max={100} step={0.5} value={form.commission_rate} onChange={(e) => setForm({ ...form, commission_rate: parseFloat(e.target.value) || 0 })} />
              <p className="text-[11px] text-muted-foreground mt-1">e.g. 10 = agent earns 10% of each premium collected from their members.</p>
            </div>
          )}
          {(form.commission_type === "flat_enrollment" || form.commission_type === "both") && (
            <div>
              <Label>Enrollment Fee (R per new member)</Label>
              <Input type="number" min={0} value={form.enrollment_fee} onChange={(e) => setForm({ ...form, enrollment_fee: parseFloat(e.target.value) || 0 })} />
              <p className="text-[11px] text-muted-foreground mt-1">Once-off fee paid to the agent for each member they enroll.</p>
            </div>
          )}
        </div>
        <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes" /></div>
        <Button type="submit" className="w-full bg-primary" disabled={loading}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <UserRound className="w-4 h-4 mr-1" />}
          {agent ? "Update" : "Add"} Agent
        </Button>
      </form>
    </div>
  );
}