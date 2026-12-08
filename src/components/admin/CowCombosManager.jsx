import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Pencil, Trash2, Package, Beef, X } from "lucide-react";
import { formatCurrency } from "@/lib/plans";
import { BRANCH_LIST } from "@/lib/branches";

export default function CowCombosManager() {
  const [showDialog, setShowDialog] = useState(false);
  const [editCombo, setEditCombo] = useState(null);
  const queryClient = useQueryClient();

  const { data: combos = [] } = useQuery({
    queryKey: ["cow-combos-admin"],
    queryFn: () => db.entities.CowCombo.list("-created_date"),
  });

  const deleteCombo = useMutation({
    mutationFn: (id) => db.entities.CowCombo.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cow-combos-admin"] }),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, is_active }) => db.entities.CowCombo.update(id, { is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cow-combos-admin"] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <Package className="w-4 h-4 text-primary" /> Cow Combos
        </h2>
        <Button size="sm" onClick={() => { setEditCombo(null); setShowDialog(true); }}>
          <Plus className="w-4 h-4 mr-1" /> New Combo
        </Button>
      </div>

      {combos.length === 0 ? (
        <div className="text-center py-10 text-muted-foreground border border-dashed rounded-xl">
          <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No combos yet. Create your first combo deal.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {combos.map((combo) => (
            <Card key={combo.id} className={`overflow-hidden ${!combo.is_active ? "opacity-60" : ""}`}>
              {combo.image_url && (
                <img src={combo.image_url} alt={combo.name} className="w-full h-36 object-cover" />
              )}
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold">{combo.name}</p>
                    <p className="text-xs text-muted-foreground">{combo.description}</p>
                  </div>
                  <p className="font-bold text-primary text-lg whitespace-nowrap">{formatCurrency(combo.combo_price)}</p>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Beef className="w-3.5 h-3.5" />
                    <span>{combo.cow_ids?.length || 0} cows</span>
                    {combo.branch && <Badge variant="outline" className="text-xs">{combo.branch}</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-muted-foreground">Active</span>
                    <Switch
                      checked={!!combo.is_active}
                      onCheckedChange={(v) => toggleActive.mutate({ id: combo.id, is_active: v })}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => { setEditCombo(combo); setShowDialog(true); }}>
                    <Pencil className="w-3 h-3 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1 h-7 text-xs text-destructive hover:bg-destructive/10" onClick={() => deleteCombo.mutate(combo.id)}>
                    <Trash2 className="w-3 h-3 mr-1" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ComboDialog
        open={showDialog}
        onOpenChange={setShowDialog}
        combo={editCombo}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["cow-combos-admin"] })}
      />
    </div>
  );
}

function ComboDialog({ open, onOpenChange, combo, onSuccess }) {
  const [form, setForm] = useState({
    name: "", description: "", combo_price: "", image_url: "", branch: "", is_active: true,
  });
  const [selectedCowIds, setSelectedCowIds] = useState([]);
  const [loading, setLoading] = useState(false);

  const { data: cows = [] } = useQuery({
    queryKey: ["cows-available-admin"],
    queryFn: () => db.entities.Cow.filter({ status: "available" }),
    enabled: open,
  });

  useState(() => {
    if (combo) {
      setForm({
        name: combo.name || "", description: combo.description || "",
        combo_price: combo.combo_price || "", image_url: combo.image_url || "",
        branch: combo.branch || "", is_active: combo.is_active !== false,
      });
      setSelectedCowIds(combo.cow_ids || []);
    } else {
      setForm({ name: "", description: "", combo_price: "", image_url: "", branch: "", is_active: true });
      setSelectedCowIds([]);
    }
  }, [combo, open]);

  const availableCows = form.branch
    ? cows.filter((c) => c.branch === form.branch)
    : cows;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const data = {
      ...form,
      combo_price: Number(form.combo_price),
      cow_ids: selectedCowIds,
    };
    if (!data.branch) delete data.branch;
    if (!data.image_url) delete data.image_url;

    if (combo) {
      await db.entities.CowCombo.update(combo.id, data);
    } else {
      await db.entities.CowCombo.create(data);
    }
    setLoading(false);
    onOpenChange(false);
    onSuccess?.();
  };

  const toggleCow = (id) => {
    setSelectedCowIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{combo ? "Edit Combo" : "Create Combo Deal"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label>Combo Name *</Label>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Starter Pack – 2 Ngunis" />
          </div>
          <div>
            <Label>Description</Label>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short description of the deal" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Combo Price (ZAR) *</Label>
              <Input required type="number" value={form.combo_price} onChange={(e) => setForm({ ...form, combo_price: e.target.value })} placeholder="0.00" />
            </div>
            <div>
              <Label>Branch</Label>
              <Select value={form.branch} onValueChange={(v) => { setForm({ ...form, branch: v }); setSelectedCowIds([]); }}>
                <SelectTrigger><SelectValue placeholder="Any branch" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={null}>Any branch</SelectItem>
                  {BRANCH_LIST.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Image URL (optional)</Label>
            <Input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" />
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
            <Label>Active (visible to members)</Label>
          </div>

          {/* Cow selection */}
          <div className="space-y-2">
            <Label>Select Cows to Include ({selectedCowIds.length} selected)</Label>
            {selectedCowIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {selectedCowIds.map((id) => {
                  const c = cows.find((x) => x.id === id);
                  return c ? (
                    <Badge key={id} variant="secondary" className="gap-1 text-xs">
                      {c.breed || "Cow"} · {c.tag_number}
                      <button type="button" onClick={() => toggleCow(id)}><X className="w-3 h-3" /></button>
                    </Badge>
                  ) : null;
                })}
              </div>
            )}
            <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
              {availableCows.length === 0 ? (
                <p className="text-xs text-muted-foreground p-3">No available cows{form.branch ? " in this branch" : ""}.</p>
              ) : (
                availableCows.map((cow) => (
                  <label key={cow.id} className={`flex items-center gap-3 p-2.5 cursor-pointer hover:bg-muted/40 transition-colors ${selectedCowIds.includes(cow.id) ? "bg-primary/5" : ""}`}>
                    <input type="checkbox" checked={selectedCowIds.includes(cow.id)} onChange={() => toggleCow(cow.id)} className="rounded" />
                    <Beef className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{cow.breed || "Cow"} · <span className="font-mono">{cow.tag_number}</span></p>
                      <p className="text-xs text-muted-foreground">{cow.age_years ? `${cow.age_years}y` : ""} {cow.weight_kg ? `· ${cow.weight_kg}kg` : ""}</p>
                    </div>
                    <span className="text-sm font-semibold text-primary shrink-0">{formatCurrency(cow.price)}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Saving…" : combo ? "Update Combo" : "Create Combo"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}