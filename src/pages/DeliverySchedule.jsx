import { Truck, MapPin } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DELIVERY_DESTINATIONS } from "@/lib/deliveryCharges";
import { formatCurrency } from "@/lib/plans";

export default function DeliverySchedule({ isAdmin = false }) {
  const tiers = [
    { label: "Local", range: "Up to ~60 km", charge: 1200, color: "bg-green-100 text-green-700 border-green-200" },
    { label: "Regional", range: "60–150 km", charge: 2500, color: "bg-blue-100 text-blue-700 border-blue-200" },
    { label: "Provincial", range: "150–250 km", charge: 3000, color: "bg-amber-100 text-amber-700 border-amber-200" },
    { label: "Extended", range: "250–350 km", charge: 3500, color: "bg-orange-100 text-orange-700 border-orange-200" },
    { label: "Long Haul", range: "350+ km", charge: 4500, color: "bg-purple-100 text-purple-700 border-purple-200" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
          <Truck className="w-6 h-6 text-primary" /> Delivery Schedule
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Cow delivery charges from our <strong>Ladysmith, KZN</strong> depot.
        </p>
      </div>

      {/* Rate tier summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {tiers.map((t) => (
          <Card key={t.label} className={`border-2 ${t.color}`}>
            <CardContent className="p-3 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide">{t.label}</p>
              <p className="text-lg font-bold mt-1">{formatCurrency(t.charge)}</p>
              <p className="text-[10px] mt-0.5 opacity-80">{t.range}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Full destination table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary" /> Destination Rates
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8">
            {DELIVERY_DESTINATIONS.map((d) => (
              <div key={d.name} className="flex items-center justify-between border-b px-4 py-2.5 text-sm last:border-b-0">
                <span className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                  {d.name}
                </span>
                <span className="font-semibold text-primary">{formatCurrency(d.charge)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-800 space-y-1">
        <p className="font-semibold flex items-center gap-1.5"><Truck className="w-3.5 h-3.5" /> Important notes</p>
        <p>• Charges are per cow/combo delivered from the Ladysmith depot.</p>
        <p>• Self-collection from our Ladysmith branch is <strong>free of charge</strong>.</p>
        {!isAdmin && (
          <p>• Delivery charges are added to your order total when you select a destination at checkout.</p>
        )}
        {isAdmin && (
          <p>• Delivery charges are quoted to members at order placement and recorded with each cow order.</p>
        )}
      </div>
    </div>
  );
}