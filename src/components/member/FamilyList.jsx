import React, { useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UserPlus, User, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PLANS,
  calculateBeneficiariesPremium,
  getEffectivePlan,
  formatCurrency,
} from "@/lib/plans";

export default function FamilyList({ familyMembers, onAdd, onEdit, onDelete, onTotalChange }) {
  const beneficiariesTotal = useMemo(
    () => calculateBeneficiariesPremium(familyMembers),
    [familyMembers]
  );

  useEffect(() => {
    onTotalChange?.(beneficiariesTotal);
  }, [beneficiariesTotal, onTotalChange]);

  return (
    <Card>
      <CardHeader className="pb-2 px-4 pt-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold">Beneficiaries</CardTitle>
          <Button size="sm" variant="outline" onClick={onAdd} className="h-7 text-xs">
            <UserPlus className="w-3 h-3 mr-1" />
            Add
          </Button>
        </div>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {familyMembers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3 text-center">No beneficiaries added yet</p>
        ) : (
          <div className="space-y-2">
            {familyMembers.map((member) => {
              const effectivePlan = getEffectivePlan(member);
              const assignedPlan = PLANS[member.plan];
              const isReallocated = effectivePlan && assignedPlan && effectivePlan.id !== assignedPlan.id;
              const isGroupPlan = effectivePlan && effectivePlan.members > 1;

              return (
                <div key={member.id} className="flex items-start justify-between py-2 px-3 rounded-lg bg-muted/50 gap-2">
                  <div className="flex items-start gap-2 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{member.full_name}</p>
                      <p className="text-[11px] text-muted-foreground capitalize">{member.relationship}</p>
                      {effectivePlan && (
                        <p className="text-[11px] text-primary mt-0.5">
                          {effectivePlan.name.split("–")[0].trim()}
                          {member.grocery_addon && " · Grocery"}
                          {member.goat_addon && " · Goat"}
                          {member.cow_addon && " · Cow"}
                        </p>
                      )}
                      <div className="flex gap-1 flex-wrap mt-1">
                        {member.is_extended && <Badge variant="outline" className="text-[10px] px-1.5 py-0">Extended</Badge>}
                        {isReallocated && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-accent-foreground border-accent/40">
                            Auto: {effectivePlan.name.split("–")[0].trim()}
                          </Badge>
                        )}
                        {effectivePlan && !isGroupPlan && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            {formatCurrency(effectivePlan.price)}/mo
                          </Badge>
                        )}
                        {isGroupPlan && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Family plan
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  {(onEdit || onDelete) && (
                    <div className="flex gap-1 shrink-0">
                      {onEdit && (
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onEdit(member)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {onDelete && (
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => onDelete(member.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {beneficiariesTotal > 0 && (
              <div className="border-t pt-2 mt-1 flex items-center justify-between text-sm">
                <span className="font-semibold text-muted-foreground">Beneficiaries Total</span>
                <Badge className="bg-secondary text-secondary-foreground">{formatCurrency(beneficiariesTotal)}/mo</Badge>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}