import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { X, Check, User, Beef, ShoppingCart } from "lucide-react";
import {
  PLANS, EXTENDED_FAMILY_FEE, ADDONS, COW_ADDON_FEE,
  GROCERY_ADDON_FEE, GOAT_ADDON_FEE, formatCurrency,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

const ADDON_FEES = {
  cow_addon: COW_ADDON_FEE,
  grocery_addon: GROCERY_ADDON_FEE,
  goat_addon: GOAT_ADDON_FEE,
};

const emptyForm = {
  full_name: "",
  id_number: "",
  date_of_birth: "",
  relationship: "spouse",
  is_extended: false,
  plan: "none",
  cow_addon: false,
  grocery_addon: false,
  goat_addon: false,
};

const ADDON_ICONS = {
  cow_addon: Beef,
  grocery_addon: ShoppingCart,
  goat_addon: Beef,
};

function CheckCircle({ checked }) {
  return (
    <div className={cn(
      "w-5 h-5 rounded-full flex items-center justify-center border-2 shrink-0",
      checked ? "bg-primary border-primary text-primary-foreground" : "border-border bg-background"
    )}>
      {checked && <Check className="w-3 h-3" />}
    </div>
  );
}

export default function AddFamilyDialog({ open, onOpenChange, profileId, editMember, onSuccess }) {
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1); // 1 = details, 2 = benefits
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    if (open) {
      setStep(1);
      if (editMember) {
        setForm({
          full_name: editMember.full_name || "",
          id_number: editMember.id_number || "",
          date_of_birth: editMember.date_of_birth || "",
          relationship: editMember.relationship || "spouse",
          is_extended: editMember.is_extended || false,
          plan: editMember.plan || "none",
          cow_addon: editMember.cow_addon || false,
          grocery_addon: editMember.grocery_addon || false,
          goat_addon: editMember.goat_addon || false,
        });
      } else {
        setForm(emptyForm);
      }
    }
  }, [open, editMember]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const data = {
      ...form,
      member_profile_id: profileId,
      extra_fee: form.is_extended ? EXTENDED_FAMILY_FEE : 0,
    };
    if (editMember) {
      await db.entities.FamilyMember.update(editMember.id, data);
    } else {
      await db.entities.FamilyMember.create(data);
    }
    setLoading(false);
    onOpenChange(false);
    onSuccess?.();
  };

  const selectedPlan = PLANS[form.plan];
  const hasAddons = form.cow_addon || form.grocery_addon || form.goat_addon;

  const addonTotal = ADDONS.reduce(
    (sum, a) => sum + (form[a.id] ? ADDON_FEES[a.id] : 0),
    0
  );

  const totalMonthly =
    (selectedPlan ? selectedPlan.price : 0) +
    addonTotal +
    (form.is_extended ? EXTENDED_FAMILY_FEE : 0);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3">
      <div
        className="absolute inset-0 bg-black/80"
        onClick={() => onOpenChange(false)}
      />
      <div className="relative bg-background rounded-lg shadow-xl w-full max-w-sm max-h-[90vh] overflow-y-auto p-5">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 flex items-center justify-center"
        >
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </button>

        <div className="mb-3 pr-6">
          <h2 className="text-lg font-semibold leading-none tracking-tight">{editMember ? "Edit Beneficiary" : "Add Beneficiary"}</h2>
          <div className="flex items-center gap-2 pt-2">
            <div className={cn("flex items-center gap-1 text-xs font-medium", step === 1 ? "text-primary" : "text-muted-foreground")}>
              <div className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px]", step === 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                {step > 1 ? <Check className="w-3 h-3" /> : "1"}
              </div>
              Details
            </div>
            <div className="flex-1 h-px bg-border" />
            <div className={cn("flex items-center gap-1 text-xs font-medium", step === 2 ? "text-primary" : "text-muted-foreground")}>
              <div className={cn("w-5 h-5 rounded-full flex items-center justify-center text-[10px]", step === 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                2
              </div>
              Benefits
            </div>
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <div>
              <Label>Full Name *</Label>
              <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name" />
            </div>
            <div>
              <Label>ID Number</Label>
              <Input value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} placeholder="SA ID number" />
            </div>
            <div>
              <Label>Date of Birth</Label>
              <Input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
            </div>
            <div>
              <Label>Relationship</Label>
              <Select value={form.relationship} onValueChange={(v) => setForm({ ...form, relationship: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="spouse">Spouse</SelectItem>
                  <SelectItem value="child">Child</SelectItem>
                  <SelectItem value="parent">Parent</SelectItem>
                  <SelectItem value="sibling">Sibling</SelectItem>
                  <SelectItem value="extended">Extended Family</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div
              className="flex items-center gap-2 py-2 px-3 rounded-lg bg-muted cursor-pointer"
              onClick={() => setForm({ ...form, is_extended: !form.is_extended })}
            >
              <CheckCircle checked={form.is_extended} />
              <div>
                <p className="text-sm font-medium">Extended Family</p>
                <p className="text-xs text-muted-foreground">Extra {formatCurrency(EXTENDED_FAMILY_FEE)}/month</p>
              </div>
            </div>

            <Button
              className="w-full bg-primary"
              disabled={!form.full_name.trim()}
              onClick={() => setStep(2)}
            >
              Next: Choose Benefits
            </Button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Select a plan and any add-on benefits for <span className="font-semibold text-foreground">{form.full_name}</span>.
            </p>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase">Choose a Plan</p>
              <div className="space-y-1.5">
                {Object.values(PLANS).map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setForm({ ...form, plan: plan.id })}
                    className={cn(
                      "w-full flex items-center justify-between p-2.5 rounded-lg border text-left transition-all",
                      form.plan === plan.id
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/50"
                    )}
                  >
                    <div>
                      <p className="text-sm font-medium">{plan.name}</p>
                      <p className="text-xs text-muted-foreground">{plan.ageRange} yrs · {plan.benefit}</p>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <p className="text-sm font-semibold text-primary">{formatCurrency(plan.price)}/mo</p>
                      {form.plan === plan.id && <Check className="w-3.5 h-3.5 text-primary ml-auto mt-0.5" />}
                    </div>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setForm({ ...form, plan: "none" })}
                  className={cn(
                    "w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all",
                    form.plan === "none"
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                    form.plan === "none" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}>
                    <User className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">No Plan</p>
                    <p className="text-xs text-muted-foreground">Register as beneficiary only</p>
                  </div>
                  {form.plan === "none" && <Check className="w-4 h-4 text-primary flex-shrink-0" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase">Add-on Benefits (optional)</p>
              <p className="text-xs text-muted-foreground mb-1">Boost your cover with extra benefits on top of your plan.</p>
              {ADDONS.map((addon) => {
                const Icon = ADDON_ICONS[addon.id] || Beef;
                const isSelected = form[addon.id];
                return (
                  <div
                    key={addon.id}
                    onClick={() => setForm({ ...form, [addon.id]: !form[addon.id] })}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-lg border-2 text-left transition-all w-full cursor-pointer",
                      isSelected
                        ? "border-accent bg-accent/10"
                        : "border-border hover:border-accent/40 hover:bg-muted/50"
                    )}
                  >
                    <CheckCircle checked={isSelected} />
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                      isSelected ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                    )}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{addon.label}</p>
                      <p className="text-xs text-muted-foreground">{addon.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-accent-foreground">+{formatCurrency(addon.fee)}</p>
                      <p className="text-[10px] text-muted-foreground">/month</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {(selectedPlan || hasAddons) && (
              <div className="flex items-center justify-between rounded-lg bg-primary/5 border border-primary/20 px-3 py-2">
                <span className="text-sm font-medium">Monthly Total</span>
                <Badge className="bg-primary text-primary-foreground">
                  {formatCurrency(totalMonthly)}/mo
                </Badge>
              </div>
            )}

            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="submit" className="flex-1 bg-primary" disabled={loading}>
                {loading ? "Saving…" : (editMember ? "Update" : "Add Beneficiary")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}