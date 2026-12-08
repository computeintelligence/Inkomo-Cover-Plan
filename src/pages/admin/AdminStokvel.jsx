import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Users, Pencil, Trash2, Loader2, Crown } from "lucide-react";
import { formatCurrency } from "@/lib/plans";
import { BRANCH_LIST } from "@/lib/branches";
import StokveltMembersDialog from "@/components/stokvel/StokveltMembersDialog";

const statusColors = {
  active: "bg-primary/10 text-primary",
  completed: "bg-accent/20 text-accent-foreground",
  cancelled: "bg-destructive/10 text-destructive",
};

export default function AdminStokvel() {
  const [branchFilter, setBranchFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editStokvel, setEditStokvel] = useState(null);
  const [viewMembers, setViewMembers] = useState(null);
  const queryClient = useQueryClient();

  const { data: stokvels = [], isLoading } = useQuery({
    queryKey: ["stokvels"],
    queryFn: () => db.entities.Stokvel.list("-created_date"),
  });

  const { data: combos = [] } = useQuery({
    queryKey: ["cow-combos"],
    queryFn: () => db.entities.CowCombo.filter({ is_active: true }),
  });

  const { data: memberCounts = {} } = useQuery({
    queryKey: ["stokvel-member-counts"],
    queryFn: async () => {
      const all = await db.entities.StokveltMember.filter({ status: "active" });
      return all.reduce((acc, m) => { acc[m.stokvel_id] = (acc[m.stokvel_id] || 0) + 1; return acc; }, {});
    },
  });

  const deleteStokvel = useMutation({
    mutationFn: (id) => db.entities.Stokvel.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["stokvels"] }),
  });

  const filtered = branchFilter === "all" ? stokvels : stokvels.filter((s) => s.branch === branchFilter);

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold">Stokvel Groups</h1>
          <p className="text-sm text-muted-foreground">Manage member savings groups per branch</p>
        </div>
        <div className="flex gap-2">
          <Select value={branchFilter} onValueChange={setBranchFilter}>
            <SelectTrigger className="w-44 h-9 text-sm">
              <SelectValue placeholder="All branches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Branches</SelectItem>
              {BRANCH_LIST.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => { setEditStokvel(null); setShowForm(true); }}>
            <Plus className="w-4 h-4 mr-1" />New Stokvel
          </Button>
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No stokvels yet</p>
          <p className="text-sm">Create your first stokvel group above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => (
            <Card key={s.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-base">{s.name}</CardTitle>
                    <p className="text-xs text-muted-foreground capitalize mt-0.5">
                      {BRANCH_LIST.find((b) => b.id === s.branch)?.label || s.branch}
                      {s.start_date ? ` · Started ${new Date(s.start_date).toLocaleDateString("en-ZA")}` : ""}
                    </p>
                  </div>
                  <Badge variant="secondary" className={statusColors[s.status]}>{s.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Combo target */}
                {s.combo_name && (
                  <div className="bg-accent/10 rounded-lg px-3 py-2 text-sm">
                    <p className="font-medium text-accent-foreground">Target: {s.combo_name}</p>
                    {s.combo_price && <p className="text-xs text-muted-foreground">Combo Price: {formatCurrency(s.combo_price)}</p>}
                  </div>
                )}

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="bg-muted/50 rounded-lg p-2">
                    <p className="font-bold text-lg">{memberCounts[s.id] || 0}</p>
                    <p className="text-xs text-muted-foreground">Members</p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-2">
                    <p className="font-bold text-lg">{formatCurrency(s.monthly_contribution)}</p>
                    <p className="text-xs text-muted-foreground">/month</p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-2">
                    <p className="font-bold text-lg">{s.main_member_name ? s.main_member_name.split(" ")[0] : "—"}</p>
                    <p className="text-xs text-muted-foreground">Lead</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1 h-8 text-xs" onClick={() => setViewMembers(s)}>
                    <Users className="w-3.5 h-3.5 mr-1" />Members
                  </Button>
                  <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => { setEditStokvel(s); setShowForm(true); }}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="outline" className="h-8 w-8 text-destructive border-destructive/30" onClick={() => deleteStokvel.mutate(s.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <StokvelFormDialog
        open={showForm}
        onOpenChange={setShowForm}
        stokvel={editStokvel}
        combos={combos}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["stokvels"] })}
      />

      {/* Members Dialog */}
      <StokveltMembersDialog
        stokvel={viewMembers}
        open={!!viewMembers}
        onOpenChange={(v) => { if (!v) setViewMembers(null); }}
      />
    </div>
  );
}

function StokvelFormDialog({ open, onOpenChange, stokvel, combos, onSuccess }) {
  const [form, setForm] = useState({
    name: "",
    branch: "",
    combo_id: "",
    combo_name: "",
    combo_price: "",
    monthly_contribution: "",
    main_member_name: "",
    start_date: new Date().toISOString().split("T")[0],
    status: "active",
    notes: "",
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (stokvel) {
      setForm({
        name: stokvel.name || "",
        branch: stokvel.branch || "",
        combo_id: stokvel.combo_id || "",
        combo_name: stokvel.combo_name || "",
        combo_price: stokvel.combo_price || "",
        monthly_contribution: stokvel.monthly_contribution || "",
        main_member_name: stokvel.main_member_name || "",
        start_date: stokvel.start_date || new Date().toISOString().split("T")[0],
        status: stokvel.status || "active",
        notes: stokvel.notes || "",
      });
    } else {
      setForm({ name: "", branch: "", combo_id: "", combo_name: "", combo_price: "", monthly_contribution: "", main_member_name: "", start_date: new Date().toISOString().split("T")[0], status: "active", notes: "" });
    }
  }, [stokvel, open]);

  const handleComboSelect = (comboId) => {
    if (comboId === "none") {
      setForm((prev) => ({ ...prev, combo_id: "", combo_name: "", combo_price: "" }));
      return;
    }
    const combo = combos.find((c) => c.id === comboId);
    if (combo) {
      setForm((prev) => ({ ...prev, combo_id: combo.id, combo_name: combo.name, combo_price: combo.combo_price }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const data = {
      ...form,
      monthly_contribution: Number(form.monthly_contribution),
      combo_price: form.combo_price !== "" ? Number(form.combo_price) : null,
    };
    if (stokvel) {
      await db.entities.Stokvel.update(stokvel.id, data);
    } else {
      await db.entities.Stokvel.create(data);
    }
    setLoading(false);
    onOpenChange(false);
    onSuccess?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{stokvel ? "Edit Stokvel" : "New Stokvel Group"}</DialogTitle>
        </DialogHeader>
        <div className="overflow-y-auto flex-1 pr-1">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div><Label>Group Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ladysmith Group A" /></div>
            <div>
              <Label>Branch</Label>
              <Select value={form.branch || "none"} onValueChange={(v) => setForm({ ...form, branch: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue placeholder="Select branch…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Select Branch —</SelectItem>
                  {BRANCH_LIST.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Target Combo (optional)</Label>
              <Select value={form.combo_id || "none"} onValueChange={handleComboSelect}>
                <SelectTrigger><SelectValue placeholder="Select combo…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— No Combo —</SelectItem>
                  {combos.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} — {formatCurrency(c.combo_price)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Monthly Contribution per Member (R)</Label><Input required type="number" value={form.monthly_contribution} onChange={(e) => setForm({ ...form, monthly_contribution: e.target.value })} placeholder="e.g. 500" /></div>
            <div><Label>Main Member / Lead Name</Label><Input value={form.main_member_name} onChange={(e) => setForm({ ...form, main_member_name: e.target.value })} placeholder="Full name of lead member" /></div>
            <div><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes…" /></div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              {stokvel ? "Update" : "Create"} Stokvel
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}