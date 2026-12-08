import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Search, Beef, Upload, X } from "lucide-react";
import { formatCurrency } from "@/lib/plans";

const statusColors = {
  available: "bg-green-100 text-green-700",
  sold: "bg-muted text-muted-foreground",
  reserved: "bg-amber-100 text-amber-700",
  deceased: "bg-red-100 text-red-700",
};

export default function CowInventory({ branch, readOnly = false }) {
  const [search, setSearch] = useState("");
  const [showDialog, setShowDialog] = useState(false);
  const [editCow, setEditCow] = useState(null);
  const queryClient = useQueryClient();

  const { data: cows = [], isLoading } = useQuery({
    queryKey: ["cows", branch],
    queryFn: () => branch
      ? db.entities.Cow.filter({ branch })
      : db.entities.Cow.list("-created_date"),
  });

  const deleteCow = useMutation({
    mutationFn: (id) => db.entities.Cow.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cows"], exact: false }),
  });

  const filtered = cows.filter((c) =>
    c.tag_number?.toLowerCase().includes(search.toLowerCase()) ||
    c.breed?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by tag or breed…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {!readOnly && (
          <Button size="sm" onClick={() => { setEditCow(null); setShowDialog(true); }}>
            <Plus className="w-4 h-4 mr-1" /> Add Cow
          </Button>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-2">
        {["available", "reserved", "sold"].map((s) => (
          <div key={s} className="bg-muted/50 rounded-lg p-3 text-center">
            <p className="text-xl font-bold">{cows.filter(c => c.status === s).length}</p>
            <p className="text-xs text-muted-foreground capitalize">{s}</p>
          </div>
        ))}
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead className="w-16">Photo</TableHead>
              <TableHead>Tag #</TableHead>
              <TableHead>Breed</TableHead>
              <TableHead>Age</TableHead>
              <TableHead>Weight</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Status</TableHead>
              {!readOnly && <TableHead className="w-20">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((cow) => (
              <TableRow key={cow.id}>
                <TableCell>
                  {cow.image_url ? (
                    <img src={cow.image_url} alt={cow.breed} className="w-12 h-10 object-cover rounded-md" />
                  ) : (
                    <div className="w-12 h-10 bg-amber-50 rounded-md flex items-center justify-center">
                      <Beef className="w-5 h-5 text-amber-300" />
                    </div>
                  )}
                </TableCell>
                <TableCell className="font-mono font-semibold">{cow.tag_number}</TableCell>
                <TableCell>{cow.breed || "—"}</TableCell>
                <TableCell>{cow.age_years ? `${cow.age_years}y` : "—"}</TableCell>
                <TableCell>{cow.weight_kg ? `${cow.weight_kg}kg` : "—"}</TableCell>
                <TableCell className="font-semibold text-primary">{formatCurrency(cow.price)}</TableCell>
                <TableCell>
                  <Badge className={statusColors[cow.status]} variant="secondary">{cow.status}</Badge>
                </TableCell>
                {!readOnly && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditCow(cow); setShowDialog(true); }}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => deleteCow.mutate(cow.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No cattle found</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Mobile */}
      <div className="md:hidden space-y-3">
        {filtered.map((cow) => (
          <Card key={cow.id}>
            <CardContent className="p-0 overflow-hidden">
              {cow.image_url ? (
                <img src={cow.image_url} alt={cow.breed} className="w-full h-36 object-cover" />
              ) : (
                <div className="w-full h-28 bg-amber-50 flex items-center justify-center">
                  <Beef className="w-10 h-10 text-amber-300" />
                </div>
              )}
            <div className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-mono font-bold text-sm">{cow.tag_number}</p>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{cow.breed || "Unknown breed"} · {cow.age_years ? `${cow.age_years}y` : ""} · {cow.weight_kg ? `${cow.weight_kg}kg` : ""}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-primary">{formatCurrency(cow.price)}</p>
                  <Badge className={`${statusColors[cow.status]} text-xs mt-1`} variant="secondary">{cow.status}</Badge>
                </div>
              </div>
              {!readOnly && (
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => { setEditCow(cow); setShowDialog(true); }}>
                    <Pencil className="w-3 h-3 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1 h-7 text-xs text-destructive" onClick={() => deleteCow.mutate(cow.id)}>
                    <Trash2 className="w-3 h-3 mr-1" /> Delete
                  </Button>
                </div>
              )}
            </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <CowDialog
        open={showDialog}
        onOpenChange={setShowDialog}
        cow={editCow}
        branch={branch}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["cows"], exact: false })}
      />
    </div>
  );
}

const PLACEHOLDER_IMAGES = [
  "https://images.unsplash.com/photo-1570042225831-d98fa7577f1e?w=400&q=80",
  "https://images.unsplash.com/photo-1546445317-29f4545e9d53?w=400&q=80",
  "https://images.unsplash.com/photo-1527153907772-59e71b701d57?w=400&q=80",
  "https://images.unsplash.com/photo-1500595046743-cd271d694d30?w=400&q=80",
  "https://images.unsplash.com/photo-1607532941433-304659e8198a?w=400&q=80",
];

const emptyForm = { tag_number: "", breed: "", age_years: "", weight_kg: "", price: "", status: "available", description: "", image_url: "", branch: "" };

function CowDialog({ open, onOpenChange, cow, branch, onSuccess }) {
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    if (open) {
      if (cow) {
        setForm({ tag_number: cow.tag_number || "", breed: cow.breed || "", age_years: cow.age_years || "", weight_kg: cow.weight_kg || "", price: cow.price || "", status: cow.status || "available", description: cow.description || "", image_url: cow.image_url || "", branch: cow.branch || "" });
      } else {
        setForm({ ...emptyForm });
      }
    }
  }, [cow, open]);

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "cow-images" });
      setForm((f) => ({ ...f, image_url: file_url }));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = {
        ...form,
        age_years: Number(form.age_years) || undefined,
        weight_kg: Number(form.weight_kg) || undefined,
        price: Number(form.price),
        // Use the branch prop if set (branch portal), otherwise keep existing cow branch from form
        branch: branch || form.branch || undefined,
      };
      if (cow) {
        await db.entities.Cow.update(cow.id, data);
      } else {
        await db.entities.Cow.create(data);
      }
      onSuccess?.();
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{cow ? "Edit Cow" : "Add Cow to Inventory"}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Image Upload */}
          <div>
            <Label>Photo</Label>
            <div className="mt-1 space-y-2">
              {form.image_url ? (
                <div className="relative">
                  <img src={form.image_url} alt="Cow" className="w-full h-40 object-cover rounded-lg" />
                  <Button type="button" size="icon" variant="destructive" className="absolute top-2 right-2 h-6 w-6" onClick={() => setForm((f) => ({ ...f, image_url: "" }))}>
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()} className="w-full h-32 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-2 hover:bg-muted/50 transition-colors text-muted-foreground">
                  {uploading ? <span className="text-sm">Uploading…</span> : <><Upload className="w-6 h-6" /><span className="text-sm">Click to upload photo</span></>}
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              {/* Placeholder suggestions */}
              {!form.image_url && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1.5">Or use a placeholder:</p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {PLACEHOLDER_IMAGES.map((url, i) => (
                      <img key={i} src={url} alt={`Placeholder ${i + 1}`} className="w-14 h-10 object-cover rounded cursor-pointer border-2 border-transparent hover:border-primary shrink-0" onClick={() => setForm((f) => ({ ...f, image_url: url }))} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div><Label>Ear Tag Number *</Label><Input required value={form.tag_number} onChange={(e) => setForm({ ...form, tag_number: e.target.value })} placeholder="e.g. T-001" /></div>
          <div><Label>Breed</Label><Input value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} placeholder="e.g. Nguni, Hereford" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>Age (years)</Label><Input type="number" value={form.age_years} onChange={(e) => setForm({ ...form, age_years: e.target.value })} /></div>
            <div><Label>Weight (kg)</Label><Input type="number" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} /></div>
          </div>
          <div><Label>Price (ZAR) *</Label><Input required type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="0.00" /></div>
          <div>
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="reserved">Reserved</SelectItem>
                <SelectItem value="sold">Sold</SelectItem>
                <SelectItem value="deceased">Deceased</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {!branch && (
            <div>
              <Label>Branch</Label>
              <Select value={form.branch} onValueChange={(v) => setForm({ ...form, branch: v })}>
                <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ladysmith">Ladysmith</SelectItem>
                  <SelectItem value="port_shepstone">Port Shepstone</SelectItem>
                  <SelectItem value="nongoma">Nongoma</SelectItem>
                  <SelectItem value="durban">Durban</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div><Label>Notes</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <Button type="submit" className="w-full" disabled={loading || uploading}>
            {loading ? "Saving…" : (cow ? "Update" : "Add Cow")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}