import React from "react";
import { db } from "@/api/supabaseClient";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Beef, ShoppingCart, CheckCircle, Clock } from "lucide-react";
import { formatCurrency } from "@/lib/plans";

export default function AdminBenefits() {
  const { data: claims = [] } = useQuery({
    queryKey: ["all-claims"],
    queryFn: () => db.entities.Claim.list("-created_date"),
  });

  const approvedClaims = claims.filter((c) => c.status === "approved" || c.status === "paid_out");
  const cowClaims = approvedClaims.filter((c) => c.benefit_type === "cow" || c.benefit_type === "both");
  const groceryClaims = approvedClaims.filter((c) => c.benefit_type === "grocery" || c.benefit_type === "both");
  const paidOut = approvedClaims.filter((c) => c.status === "paid_out");

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 text-center">
            <Beef className="w-6 h-6 mx-auto text-primary mb-1" />
            <p className="text-2xl font-bold">{cowClaims.length}</p>
            <p className="text-xs text-muted-foreground">Cow Deliveries</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <ShoppingCart className="w-6 h-6 mx-auto text-accent-foreground mb-1" />
            <p className="text-2xl font-bold">{groceryClaims.length}</p>
            <p className="text-xs text-muted-foreground">Grocery Payouts</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <CheckCircle className="w-6 h-6 mx-auto text-primary mb-1" />
            <p className="text-2xl font-bold">{paidOut.length}</p>
            <p className="text-xs text-muted-foreground">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <Clock className="w-6 h-6 mx-auto text-accent-foreground mb-1" />
            <p className="text-2xl font-bold">{approvedClaims.length - paidOut.length}</p>
            <p className="text-xs text-muted-foreground">Pending Delivery</p>
          </CardContent>
        </Card>
      </div>

      {/* Benefit Tracking */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Benefit Tracking</CardTitle>
        </CardHeader>
        <CardContent>
          {approvedClaims.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No approved benefits to track yet.</p>
          ) : (
            <div className="space-y-3">
              {approvedClaims.map((claim) => (
                <div key={claim.id} className="flex items-center justify-between py-3 px-4 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      claim.benefit_type === "cow" ? "bg-primary/10" : "bg-accent/20"
                    }`}>
                      {claim.benefit_type === "cow" || claim.benefit_type === "both" ? (
                        <Beef className="w-4 h-4 text-primary" />
                      ) : (
                        <ShoppingCart className="w-4 h-4 text-accent-foreground" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{claim.deceased_name}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {claim.benefit_type === "cow" ? "Cow Delivery" : claim.benefit_type === "grocery" ? `Grocery ${formatCurrency(5000)}` : "Cow + Grocery"}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant="secondary"
                    className={claim.status === "paid_out" ? "bg-primary/10 text-primary" : "bg-accent/20 text-accent-foreground"}
                  >
                    {claim.status === "paid_out" ? "Completed" : "Pending"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}