import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Beef, Package, ShoppingCart, Search, MapPin, CheckCircle2, Truck } from "lucide-react";
import { formatCurrency } from "@/lib/plans";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { toast } from "sonner";
import { DELIVERY_DESTINATIONS } from "@/lib/deliveryCharges";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const BRANCH_LABELS = {
  ladysmith: "Ladysmith",
  port_shepstone: "Port Shepstone",
  nongoma: "Nongoma",
  durban: "Durban",
};

export default function Livestock() {
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState(null); // { type: "single"|"combo", data }
  const [orderSuccess, setOrderSuccess] = useState(false);
  const queryClient = useQueryClient();

  const { profile } = useMemberProfile();

  const { data: cows = [] } = useQuery({
    queryKey: ["cows-available"],
    queryFn: () => db.entities.Cow.filter({ status: "available" }),
  });

  const { data: combos = [] } = useQuery({
    queryKey: ["cow-combos"],
    queryFn: () => db.entities.CowCombo.filter({ is_active: true }),
  });

  const placeOrder = useMutation({
    mutationFn: (orderData) => db.entities.CowOrder.create(orderData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cows-available"] });
      setOrderSuccess(true);
    },
    onError: () => toast.error("Failed to place order. Please try again."),
  });

  const filteredCows = cows.filter(
    (c) =>
      c.tag_number?.toLowerCase().includes(search.toLowerCase()) ||
      c.breed?.toLowerCase().includes(search.toLowerCase()) ||
      c.branch?.toLowerCase().includes(search.toLowerCase())
  );

  const filteredCombos = combos.filter(
    (c) =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.description?.toLowerCase().includes(search.toLowerCase())
  );

  const handleOrder = async (notes, destination, deliveryCharge) => {
    if (!profile) return;
    const item = selectedItem;
    const isCombo = item.type === "combo";
    const basePrice = isCombo ? item.data.combo_price : item.data.price;
    await placeOrder.mutateAsync({
      member_profile_id: profile.id,
      order_type: isCombo ? "combo" : "single",
      cow_id: isCombo ? undefined : item.data.id,
      combo_id: isCombo ? item.data.id : undefined,
      item_name: isCombo ? item.data.name : `${item.data.breed || "Cow"} (Tag: ${item.data.tag_number})`,
      amount: basePrice + (deliveryCharge || 0),
      delivery_charge: deliveryCharge || 0,
      delivery_destination: destination || "",
      branch: item.data.branch,
      member_name: profile.full_name,
      member_phone: profile.phone,
      status: "pending",
      notes: [notes, destination ? `Delivery to ${destination}: R${deliveryCharge?.toLocaleString("en-ZA")}` : ""].filter(Boolean).join(" | "),
    });
  };

  return (
    <div className="space-y-5 pb-4">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground">Livestock Market</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Browse and purchase cattle from Idlelo Livestock</p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search by breed, tag, branch…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <Tabs defaultValue="cows">
        <TabsList className="w-full">
          <TabsTrigger value="cows" className="flex-1 gap-1.5">
            <Beef className="w-4 h-4" /> Individual Cows ({filteredCows.length})
          </TabsTrigger>
          <TabsTrigger value="combos" className="flex-1 gap-1.5">
            <Package className="w-4 h-4" /> Combo Deals ({filteredCombos.length})
          </TabsTrigger>
        </TabsList>

        {/* Individual Cows */}
        <TabsContent value="cows" className="mt-4">
          {filteredCows.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Beef className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No cattle available right now</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCows.map((cow) => (
                <CowCard key={cow.id} cow={cow} onSelect={() => setSelectedItem({ type: "single", data: cow })} />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Combos */}
        <TabsContent value="combos" className="mt-4">
          {filteredCombos.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No combo deals available right now</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredCombos.map((combo) => (
                <ComboCard
                  key={combo.id}
                  combo={combo}
                  cows={cows}
                  onSelect={() => setSelectedItem({ type: "combo", data: combo })}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Order Dialog */}
      {selectedItem && !orderSuccess && (
        <OrderDialog
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onConfirm={handleOrder}
          loading={placeOrder.isPending}
          profile={profile}
        />
      )}

      {/* Success Dialog */}
      {orderSuccess && (
        <Dialog open onOpenChange={() => { setOrderSuccess(false); setSelectedItem(null); }}>
          <DialogContent className="max-w-sm text-center">
            <div className="flex flex-col items-center gap-4 py-4">
              <CheckCircle2 className="w-16 h-16 text-green-500" />
              <h2 className="text-xl font-bold">Order Placed!</h2>
              <p className="text-muted-foreground text-sm">
                Your order has been submitted. Our team will contact you at <strong>{profile?.phone}</strong> to confirm payment and arrange delivery.
              </p>
              <Button className="w-full" onClick={() => { setOrderSuccess(false); setSelectedItem(null); }}>
                Continue Browsing
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function CowCard({ cow, onSelect }) {
  return (
    <Card className="overflow-hidden hover:shadow-md transition-shadow">
      {cow.image_url ? (
        <img src={cow.image_url} alt={cow.breed} className="w-full h-44 object-cover" />
      ) : (
        <div className="w-full h-44 bg-amber-50 flex items-center justify-center">
          <Beef className="w-16 h-16 text-amber-300" />
        </div>
      )}
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-bold text-base">{cow.breed || "Cattle"}</p>
            <p className="text-xs text-muted-foreground font-mono">Tag: {cow.tag_number}</p>
          </div>
          <p className="text-lg font-bold text-primary">{formatCurrency(cow.price)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {cow.age_years && <Badge variant="outline">{cow.age_years} yrs</Badge>}
          {cow.weight_kg && <Badge variant="outline">{cow.weight_kg} kg</Badge>}
          {cow.branch && (
            <Badge variant="secondary" className="gap-1">
              <MapPin className="w-2.5 h-2.5" />{BRANCH_LABELS[cow.branch] || cow.branch}
            </Badge>
          )}
        </div>
        {cow.description && <p className="text-xs text-muted-foreground">{cow.description}</p>}
        <Button className="w-full gap-2" onClick={onSelect}>
          <ShoppingCart className="w-4 h-4" /> Buy Now
        </Button>
      </CardContent>
    </Card>
  );
}

function ComboCard({ combo, cows, onSelect }) {
  const comboCows = combo.cow_ids?.map((id) => cows.find((c) => c.id === id)).filter(Boolean) || [];
  const originalTotal = comboCows.reduce((sum, c) => sum + (c.price || 0), 0);
  const savings = originalTotal > combo.combo_price ? originalTotal - combo.combo_price : 0;

  return (
    <Card className="overflow-hidden hover:shadow-md transition-shadow">
      {combo.image_url ? (
        <img src={combo.image_url} alt={combo.name} className="w-full h-48 object-cover" />
      ) : (
        <div className="w-full h-48 bg-gradient-to-br from-amber-50 to-primary/10 flex items-center justify-center gap-3">
          <Package className="w-16 h-16 text-primary/40" />
        </div>
      )}
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-bold text-base">{combo.name}</p>
            {combo.branch && (
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3" />{BRANCH_LABELS[combo.branch] || combo.branch}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-primary">{formatCurrency(combo.combo_price)}</p>
            {savings > 0 && (
              <p className="text-xs text-green-600 font-semibold">Save {formatCurrency(savings)}</p>
            )}
          </div>
        </div>
        {combo.description && <p className="text-sm text-muted-foreground">{combo.description}</p>}
        {comboCows.length > 0 && (
          <div className="bg-muted/50 rounded-lg p-3 space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Includes ({comboCows.length} cows)</p>
            {comboCows.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <Beef className="w-3 h-3 text-amber-600" />
                  {c.breed || "Cow"} · {c.tag_number}
                </span>
                <span className="text-muted-foreground">{formatCurrency(c.price)}</span>
              </div>
            ))}
          </div>
        )}
        <Button className="w-full gap-2" onClick={onSelect}>
          <ShoppingCart className="w-4 h-4" /> Order Combo
        </Button>
      </CardContent>
    </Card>
  );
}

function OrderDialog({ item, onClose, onConfirm, loading, profile }) {
  const [notes, setNotes] = useState("");
  const [destination, setDestination] = useState("");
  const isCombo = item.type === "combo";
  const data = item.data;
  const price = isCombo ? data.combo_price : data.price;

  const selectedDest = DELIVERY_DESTINATIONS.find((d) => d.name === destination);
  const deliveryCharge = selectedDest ? selectedDest.charge : 0;
  const grandTotal = price + deliveryCharge;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Confirm Order</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Item</span>
              <span className="font-semibold text-right max-w-[60%]">
                {isCombo ? data.name : `${data.breed || "Cow"} (${data.tag_number})`}
              </span>
            </div>
            {data.branch && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Pickup Branch</span>
                <span>{BRANCH_LABELS[data.branch] || data.branch}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Cow Price</span>
              <span className="font-semibold">{formatCurrency(price)}</span>
            </div>
            {deliveryCharge > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" /> Delivery to {destination}
                </span>
                <span className="font-semibold text-amber-700">{formatCurrency(deliveryCharge)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold border-t pt-2 mt-2">
              <span>Total{deliveryCharge > 0 ? " (incl. delivery)" : ""}</span>
              <span className="text-primary text-base">{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          {/* Delivery destination selector */}
          <div>
            <Label className="flex items-center gap-1.5 mb-1.5">
              <Truck className="w-4 h-4" /> Delivery Destination
            </Label>
            <Select value={destination} onValueChange={setDestination}>
              <SelectTrigger>
                <SelectValue placeholder="Select destination (from Ladysmith)" />
              </SelectTrigger>
              <SelectContent>
                {DELIVERY_DESTINATIONS.map((d) => (
                  <SelectItem key={d.name} value={d.name}>
                    <span className="flex items-center justify-between w-full gap-4">
                      <span>{d.name}</span>
                      <span className="text-muted-foreground text-xs font-medium">{formatCurrency(d.charge)}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!destination && (
              <p className="text-xs text-muted-foreground mt-1">Select your delivery destination to see the charge.</p>
            )}
          </div>

          {/* Delivery schedule reference card */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <p className="text-xs font-semibold text-amber-800 mb-2 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" /> Delivery Rate Schedule (from Ladysmith)
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
              {DELIVERY_DESTINATIONS.map((d) => (
                <div key={d.name} className={`flex justify-between py-0.5 ${destination === d.name ? "font-bold text-amber-900" : "text-amber-700"}`}>
                  <span>{d.name}</span>
                  <span>{formatCurrency(d.charge)}</span>
                </div>
              ))}
            </div>
          </div>

          {profile && (
            <div className="text-sm text-muted-foreground bg-blue-50 border border-blue-100 rounded-lg p-3">
              <p>Order for <strong>{profile.full_name}</strong>.</p>
              <p className="mt-1">We'll contact <strong>{profile.phone}</strong> to arrange delivery & payment.</p>
            </div>
          )}

          <div>
            <Label>Notes (optional)</Label>
            <Input
              placeholder="Any special requests or delivery notes…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1"
            />
          </div>

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button
              className="flex-1 gap-2"
              onClick={() => onConfirm(notes, destination, deliveryCharge)}
              disabled={loading || !profile || !destination}
            >
              <ShoppingCart className="w-4 h-4" />
              {loading ? "Placing…" : "Place Order"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}