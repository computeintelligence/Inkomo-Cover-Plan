import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PLANS, formatCurrency } from "@/lib/plans";
import { Shield, Users, Calendar } from "lucide-react";

export default function PlanCard({ planId, status, waitingPeriodEnd }) {
  const plan = PLANS[planId];
  if (!plan) return null;

  const inWaiting = waitingPeriodEnd && new Date(waitingPeriodEnd) > new Date();

  return (
    <Card className="overflow-hidden border-2 border-primary/20 bg-gradient-to-br from-primary/5 to-accent/5">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">{plan.name}</h3>
              <p className="text-xs text-muted-foreground">{formatCurrency(plan.price)}/month</p>
            </div>
          </div>
          <Badge
            variant={status === "active" ? "default" : "secondary"}
            className={status === "active" ? "bg-primary" : ""}
          >
            {status === "active" ? "Active" : status}
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="bg-card rounded-lg p-2 text-center">
            <Users className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
            <p className="text-xs font-medium">{plan.members} Members</p>
          </div>
          <div className="bg-card rounded-lg p-2 text-center">
            <Calendar className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
            <p className="text-xs font-medium">Age {plan.ageRange}</p>
          </div>
          <div className="bg-card rounded-lg p-2 text-center">
            <Shield className="w-4 h-4 mx-auto text-muted-foreground mb-1" />
            <p className="text-xs font-medium">{plan.benefit.split(" ")[0]}</p>
          </div>
        </div>

        {inWaiting && (
          <div className="mt-3 bg-accent/20 rounded-lg p-2 text-center">
            <p className="text-xs text-accent-foreground font-medium">
              ⏳ Waiting period until {new Date(waitingPeriodEnd).toLocaleDateString("en-ZA")}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}