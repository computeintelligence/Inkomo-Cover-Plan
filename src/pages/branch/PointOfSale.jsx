import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShoppingCart, Receipt, MessageCircle, Search, Check } from "lucide-react";
import { formatCurrency } from "@/lib/plans";

export default function PointOfSale({ branch }) {
  const [selectedCow, setSelectedCow] = useState(null);
  const [showSaleDialog, setShowSaleDialog] = useState(false);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("sell"); // sell | history
  const queryClient = useQueryClient();

  const { data: cows = [] } = useQuery({
    queryKey: ["cows-available", branch],
    queryFn: () => db.entities.Cow.filter({ branch, status: "available" }),
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["sales", branch],
    queryFn: () => branch
      ? db.entities.Sale.filter({ branch })
      : db.entities.Sale.list("-created_date"),
  });

  const filtered = cows.filter((c) =>
    c.tag_number?.toLowerCase().includes(search.toLowerCase()) ||
    c.breed?.toLowerCase().includes(search.toLowerCase())
  );

  const handleSell = (cow) => {
    setSelectedCow(cow);
    setShowSaleDialog(true);
  };

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex gap-2">
        <Button size="sm" variant={tab === "sell" ? "default" : "outline"} onClick={() => setTab("sell")}>
          <ShoppingCart className="w-3.5 h-3.5 mr-1" /> Sell Cattle
        </Button>
        <Button size="sm" variant={tab === "history" ? "default" : "outline"} onClick={() => setTab("history")}>
          <Receipt className="w-3.5 h-3.5 mr-1" /> Sales History
        </Button>
      </div>

      {tab === "sell" && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search available cattle…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <ShoppingCart className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p>No cattle available for sale</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((cow) => (
                <Card key={cow.id} className="cursor-pointer hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <p className="font-bold font-mono text-lg">{cow.tag_number}</p>
                        <p className="text-sm text-muted-foreground">{cow.breed || "Unknown breed"}</p>
                        {cow.age_years && <p className="text-xs text-muted-foreground">{cow.age_years} years · {cow.weight_kg}kg</p>}
                      </div>
                      <p className="text-xl font-bold text-primary">{formatCurrency(cow.price)}</p>
                    </div>
                    <Button className="w-full" size="sm" onClick={() => handleSell(cow)}>
                      <ShoppingCart className="w-3.5 h-3.5 mr-2" /> Sell This Cow
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="bg-primary/5 rounded-lg p-3 text-center">
              <p className="text-xl font-bold">{sales.length}</p>
              <p className="text-xs text-muted-foreground">Total Sales</p>
            </div>
            <div className="bg-green-50 rounded-lg p-3 text-center">
              <p className="text-xl font-bold text-green-700">{formatCurrency(sales.reduce((s, r) => s + (r.amount || 0), 0))}</p>
              <p className="text-xs text-muted-foreground">Revenue</p>
            </div>
            <div className="bg-blue-50 rounded-lg p-3 text-center">
              <p className="text-xl font-bold text-blue-700">{sales.filter(s => s.receipt_sent).length}</p>
              <p className="text-xs text-muted-foreground">Receipts Sent</p>
            </div>
          </div>

          {/* Desktop */}
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted">
                  <TableHead>Client</TableHead>
                  <TableHead>Tag</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Receipt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <p className="font-medium">{s.client_name}</p>
                      <p className="text-xs text-muted-foreground">{s.client_phone}</p>
                    </TableCell>
                    <TableCell className="font-mono">{s.cow_tag}</TableCell>
                    <TableCell className="font-bold text-primary">{formatCurrency(s.amount)}</TableCell>
                    <TableCell className="capitalize">{s.payment_method}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{s.created_date ? new Date(s.created_date).toLocaleDateString("en-ZA") : "—"}</TableCell>
                    <TableCell>
                      {s.receipt_sent ? (
                        <Badge className="bg-green-100 text-green-700" variant="secondary"><Check className="w-3 h-3 mr-1" />Sent</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs">Pending</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {sales.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No sales yet</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile */}
          <div className="md:hidden space-y-3">
            {sales.map((s) => (
              <Card key={s.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold">{s.client_name}</p>
                      <p className="text-xs text-muted-foreground">{s.client_phone} · Tag: {s.cow_tag}</p>
                    </div>
                    <p className="font-bold text-primary">{formatCurrency(s.amount)}</p>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs capitalize text-muted-foreground">{s.payment_method} · {s.created_date ? new Date(s.created_date).toLocaleDateString("en-ZA") : "—"}</p>
                    {s.receipt_sent
                      ? <Badge className="bg-green-100 text-green-700 text-xs" variant="secondary">Receipt Sent</Badge>
                      : <Badge variant="outline" className="text-xs">No Receipt</Badge>
                    }
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <SaleDialog
        open={showSaleDialog}
        onOpenChange={setShowSaleDialog}
        cow={selectedCow}
        branch={branch}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["cows-available", branch] });
          queryClient.invalidateQueries({ queryKey: ["sales", branch] });
          queryClient.invalidateQueries({ queryKey: ["cows", branch] });
          setTab("history");
        }}
      />
    </div>
  );
}

function SaleDialog({ open, onOpenChange, cow, branch, onSuccess }) {
  const [form, setForm] = useState({ client_name: "", client_phone: "", client_id_number: "", payment_method: "cash", notes: "" });
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  React.useEffect(() => {
    if (open) { setForm({ client_name: "", client_phone: "", client_id_number: "", payment_method: "cash", notes: "" }); setDone(false); }
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    // Create sale record
    await db.entities.Sale.create({
      cow_id: cow.id,
      cow_tag: cow.tag_number,
      client_name: form.client_name,
      client_phone: form.client_phone,
      client_id_number: form.client_id_number,
      amount: cow.price,
      branch,
      payment_method: form.payment_method,
      notes: form.notes,
      receipt_sent: false,
    });

    // Mark cow as sold
    await db.entities.Cow.update(cow.id, { status: "sold" });

    setLoading(false);
    setDone(true);
    onSuccess?.();
  };

  const sendWhatsApp = () => {
    const phone = form.client_phone.replace(/\D/g, "");
    const intlPhone = phone.startsWith("0") ? "27" + phone.slice(1) : phone;
    const date = new Date().toLocaleDateString("en-ZA");
    const message = encodeURIComponent(
      `🐄 *INKOMO COVER PLAN - LIVESTOCK RECEIPT*\n\n` +
      `📅 Date: ${date}\n` +
      `👤 Client: ${form.client_name}\n` +
      `🏷️ Cattle Tag: ${cow?.tag_number}\n` +
      `🐮 Breed: ${cow?.breed || "N/A"}\n` +
      `💰 Amount Paid: R${cow?.price?.toLocaleString()}\n` +
      `💳 Payment: ${form.payment_method?.toUpperCase()}\n\n` +
      `Thank you for your purchase!\nInkomo Cover Plan`
    );
    window.open(`https://wa.me/${intlPhone}?text=${message}`, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{done ? "Sale Complete!" : `Sell Cow ${cow?.tag_number}`}</DialogTitle>
        </DialogHeader>

        {!done ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="bg-amber-50 rounded-lg p-3 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Selling</p>
                <p className="font-bold">{cow?.tag_number} · {cow?.breed}</p>
              </div>
              <p className="text-xl font-bold text-primary">{formatCurrency(cow?.price)}</p>
            </div>

            <div><Label>Client Name *</Label><Input required value={form.client_name} onChange={(e) => setForm({ ...form, client_name: e.target.value })} /></div>
            <div><Label>Client WhatsApp Number *</Label><Input required value={form.client_phone} onChange={(e) => setForm({ ...form, client_phone: e.target.value })} placeholder="e.g. 0812345678" /></div>
            <div><Label>ID Number</Label><Input value={form.client_id_number} onChange={(e) => setForm({ ...form, client_id_number: e.target.value })} /></div>
            <div>
              <Label>Payment Method</Label>
              <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="eft">EFT</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Processing…" : "Complete Sale"}
            </Button>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <p className="font-bold text-lg">Sale Recorded!</p>
              <p className="text-sm text-muted-foreground">Stock has been updated automatically.</p>
            </div>
            <div className="bg-muted/50 rounded-lg p-3 text-left text-sm space-y-1">
              <p><span className="text-muted-foreground">Client:</span> {form.client_name}</p>
              <p><span className="text-muted-foreground">Tag:</span> {cow?.tag_number}</p>
              <p><span className="text-muted-foreground">Amount:</span> {formatCurrency(cow?.price)}</p>
              <p><span className="text-muted-foreground">Payment:</span> {form.payment_method}</p>
            </div>
            <Button className="w-full bg-green-600 hover:bg-green-700" onClick={sendWhatsApp}>
              <MessageCircle className="w-4 h-4 mr-2" /> Send WhatsApp Receipt
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}