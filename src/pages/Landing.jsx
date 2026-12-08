import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Users, Leaf, ShoppingCart, Crown, Check, ArrowRight, MapPin, Beef, User } from "lucide-react";
import { PLANS, PACKS, formatCurrency, ADMIN_FEE } from "@/lib/plans";
import { BRANCH_LIST } from "@/lib/branches";
import FlyerAdvert from "@/components/shared/FlyerAdvert";
import { brandAsset } from "@/lib/brandAssets";

const planIcons = { plan_1: Leaf, plan_2: ShoppingCart, plan_3: Crown, plan_4: Crown, plan_5: User, pack_pensioner: Crown, pack_family: Users };

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-primary via-primary to-primary/80 text-primary-foreground">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 left-10 w-40 h-40 rounded-full bg-accent" />
          <div className="absolute bottom-10 right-10 w-60 h-60 rounded-full bg-accent" />
        </div>
        <div className="relative max-w-lg mx-auto px-4 py-6 text-center">
          {/* Scrolling flyer advert */}
          <div className="mb-6">
            <FlyerAdvert />
          </div>

          {/* Portal Links */}
          <div className="flex flex-col gap-3 justify-center mb-6">
            <Link to="/admin">
              <Button size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 w-full font-semibold px-8">
                <Shield className="w-4 h-4 mr-2" /> Admin Portal <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link to="/member-login">
              <Button size="lg" variant="outline" className="w-full font-semibold px-8 bg-white/15 border-white/30 text-primary-foreground hover:bg-white/25">
                <User className="w-4 h-4 mr-2" /> Member Portal <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>

          {/* Branch Quick Access */}
          <div className="bg-white/10 rounded-2xl p-4">
            <p className="text-xs text-primary-foreground/70 mb-3 font-medium uppercase tracking-wider">Branch Portals</p>
            <div className="grid grid-cols-2 gap-2">
              {BRANCH_LIST.map((branch) => (
                <Link
                  key={branch.id}
                  to={`/branch/${branch.id}`}
                >
                  <div className="bg-white/10 hover:bg-white/20 rounded-xl px-3 py-2.5 flex items-center gap-2 transition-colors cursor-pointer">
                    <MapPin className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                    <span className="text-sm font-medium">{branch.label}</span>
                    {branch.isHeadOffice && <Crown className="w-3 h-3 text-accent ml-auto flex-shrink-0" />}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Features */}
      <div className="max-w-lg mx-auto px-6 py-12">
        <h2 className="font-display text-2xl font-bold text-center mb-8">Why Inkomo Cover Plan?</h2>
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: Shield, title: "Full Coverage", desc: "Up to 4 family members covered" },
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
            {Object.values(PLANS).filter((p) => !p.isPack).map((plan) => {
              const Icon = planIcons[plan.id] || Shield;
              return (
                <Card key={plan.id} className="overflow-hidden">
                  <div className="flex">
                    <div className="w-28 flex-shrink-0 bg-primary/5">
                      <img src={plan.image} alt={plan.name} className="h-full w-full object-cover" />
                    </div>
                    <CardContent className="p-4 flex-1">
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
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Packs */}
          {PACKS.length > 0 && (
            <div className="mt-8">
              <h3 className="font-display text-xl font-bold text-center mb-1">Packs</h3>
              <p className="text-sm text-muted-foreground text-center mb-4">Bundles that save you more</p>
              <div className="space-y-3">
                {PACKS.map((plan) => {
                  const Icon = planIcons[plan.id] || Shield;
                  return (
                    <Card key={plan.id} className="overflow-hidden border-primary/30">
                      <div className="flex">
                        <div className="w-28 flex-shrink-0 bg-primary/5">
                          <img src={plan.image} alt={plan.name} className="h-full w-full object-cover" />
                        </div>
                        <CardContent className="p-4 flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="flex-1">
                              <span className="inline-block bg-accent/20 text-accent-foreground text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded mb-0.5">Pack</span>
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
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="bg-primary text-primary-foreground py-8">
        <div className="max-w-lg mx-auto px-6 text-center">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-white rounded-lg p-1.5">
              <img
                src={brandAsset("520458a02_BlackWhiteMinimalistProfessionalInitialLogo.png")}
                alt="Inkomo Cover Plan"
                className="h-12 w-auto object-contain"
              />
            </div>
          </div>
          <p className="text-sm font-semibold text-primary-foreground/90 mb-1">Inkomo Cover Plan</p>
          <p className="text-xs text-primary-foreground/60 mb-1">A product of Idlelo Livestock</p>
          <p className="text-xs text-primary-foreground/40">Protecting families with dignity since 2024</p>
          <div className="flex items-center justify-center gap-4 mt-4 text-xs">
            <Link to="/terms" className="text-primary-foreground/80 hover:text-primary-foreground underline">
              Terms &amp; Conditions
            </Link>
            <Link to="/privacy-policy" className="text-primary-foreground/80 hover:text-primary-foreground underline">
              Privacy Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}