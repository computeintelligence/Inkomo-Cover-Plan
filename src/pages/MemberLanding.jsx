import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Users, Leaf, ShoppingCart, Crown, Check, ArrowRight, Beef } from "lucide-react";
import { PLANS, formatCurrency, ADMIN_FEE } from "@/lib/plans";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { brandAsset } from "@/lib/brandAssets";

const planIcons = { plan_1: Leaf, plan_2: ShoppingCart, plan_3: Crown, plan_4: ShoppingCart, plan_5: Beef, pack_pensioner: Crown, pack_family: Users };

export default function MemberLanding() {
  const { memberProfile } = useMemberSession();

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-primary via-primary to-primary/80 text-primary-foreground">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-40 h-40 rounded-full bg-accent" />
          <div className="absolute bottom-10 right-10 w-60 h-60 rounded-full bg-accent" />
        </div>
        <div className="relative max-w-lg mx-auto px-6 py-14 text-center">
          <div className="bg-white rounded-2xl p-4 inline-block mb-6 shadow-xl">
            <img
              src={brandAsset("a868ecff3_WhatsAppImage2026-04-15at085044.jpg")}
              alt="Inkomo Cover Plan"
              className="h-28 w-auto object-contain mx-auto"
            />
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold mb-3 leading-tight">
            Inkomo Cover Plan
          </h1>
          <p className="text-primary-foreground/80 text-base mb-8 max-w-sm mx-auto">
            Protecting families with dignity. Livestock-based funeral cover for our communities.
          </p>

          <Button
              size="lg"
              className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold px-10"
              onClick={() => {
                if (memberProfile) {
                  window.location.href = "/dashboard";
                } else {
                  window.location.href = "/member-login";
                }
              }}
            >
              <Users className="w-4 h-4 mr-2" /> Member Portal <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
        </div>
      </div>

      {/* Features */}
      <div className="max-w-lg mx-auto px-6 py-12">
        <h2 className="font-display text-2xl font-bold text-center mb-8">Why Inkomo Cover Plan?</h2>
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: Shield, title: "Full Coverage", desc: "Up to 5 family members covered" },
            { icon: Leaf, title: "Cow Benefit", desc: "Livestock delivery for funerals" },
            { icon: ShoppingCart, title: "Grocery Option", desc: "R5,000 grocery payout available" },
            { icon: Users, title: "Family First", desc: "Extend cover to more family" },
          ].map((f, i) => (
            <Card key={i} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-3">
                  <f.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold text-sm">{f.title}</h3>
                <p className="text-xs text-muted-foreground mt-1">{f.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Plans */}
      <div className="bg-muted/50 py-12">
        <div className="max-w-lg mx-auto px-6">
          <h2 className="font-display text-2xl font-bold text-center mb-2">Our Plans</h2>
          <p className="text-sm text-muted-foreground text-center mb-6">
            Once-off admin fee of {formatCurrency(ADMIN_FEE)}
          </p>
          <div className="space-y-3">
            {Object.values(PLANS).map((plan) => {
              const Icon = planIcons[plan.id] || Shield;
              return (
                <Card key={plan.id} className="overflow-hidden">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-sm">{plan.name}</h3>
                        <p className="text-lg font-bold text-primary">
                          {formatCurrency(plan.price)}<span className="text-xs font-normal text-muted-foreground">/month</span>
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs flex items-center gap-1.5"><Check className="w-3 h-3 text-primary" /> {plan.members} members covered</p>
                      <p className="text-xs flex items-center gap-1.5"><Check className="w-3 h-3 text-primary" /> Age range: {plan.ageRange}</p>
                      <p className="text-xs flex items-center gap-1.5"><Check className="w-3 h-3 text-primary" /> {plan.benefit}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-primary text-primary-foreground py-8">
        <div className="max-w-lg mx-auto px-6 text-center">
          <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center mx-auto mb-3">
            <span className="text-accent-foreground font-bold text-sm">IC</span>
          </div>
          <p className="text-sm text-primary-foreground/70 mb-2">Inkomo Cover Plan Management</p>
          <p className="text-xs text-primary-foreground/50">Protecting families with dignity since 2024</p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 mt-4 text-xs text-primary-foreground/70 hover:text-primary-foreground underline underline-offset-2"
          >
            <Shield className="w-3.5 h-3.5" /> Staff / Admin Portal
          </Link>
        </div>
      </footer>
    </div>
  );
}