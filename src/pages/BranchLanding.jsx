import React from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Users, ShoppingCart, ArrowRight, MapPin, Building2 } from "lucide-react";
import { BRANCHES } from "@/lib/branches";
import { PLANS, formatCurrency, ADMIN_FEE } from "@/lib/plans";
import { brandAsset } from "@/lib/brandAssets";

export default function BranchLanding() {
  const { branchId } = useParams();
  const branch = BRANCHES[branchId];

  if (!branch) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Branch not found.</p>
      </div>
    );
  }

  const handlePortalLink = () => {};

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <div className="bg-gradient-to-br from-primary via-primary to-primary/80 text-primary-foreground">
        <div className="max-w-lg mx-auto px-6 py-12 text-center">
          <div className="bg-white rounded-2xl p-4 inline-block mb-5 shadow-xl">
            <img
              src={brandAsset("a868ecff3_WhatsAppImage2026-04-15at085044.jpg")}
              alt="Inkomo Cover Plan"
              className="h-20 w-auto object-contain mx-auto"
            />
          </div>
          <div className="flex items-center justify-center gap-2 mb-2">
            <MapPin className="w-4 h-4 text-accent" />
            <span className="text-accent font-semibold text-sm uppercase tracking-widest">
              {branch.label} Branch {branch.isHeadOffice ? "· Head Office" : ""}
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold mb-2">Inkomo Cover Plan</h1>
          <p className="text-primary-foreground/80 text-sm mb-8 max-w-sm mx-auto">
            Livestock sales & funeral cover for our community.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link to={`/branch-portal/${branchId}/dashboard`} onClick={(e) => handlePortalLink(e, `/branch-portal/${branchId}/dashboard`)}>
              <Button size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 w-full sm:w-auto font-semibold px-6">
                <Shield className="w-4 h-4 mr-2" /> Admin Portal <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
            <Link to={`/branch-portal/${branchId}/members`} onClick={(e) => handlePortalLink(e, `/branch-portal/${branchId}/members`)}>
              <Button size="lg" variant="outline" className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 w-full sm:w-auto font-semibold px-6">
                <Users className="w-4 h-4 mr-2" /> Member Portal <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
            <Link to={`/branch-portal/${branchId}/pos`} onClick={(e) => handlePortalLink(e, `/branch-portal/${branchId}/pos`)}>
              <Button size="lg" variant="outline" className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 w-full sm:w-auto font-semibold px-6">
                <ShoppingCart className="w-4 h-4 mr-2" /> Livestock Sales <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Branch info */}
      <div className="max-w-lg mx-auto px-6 py-10 space-y-6">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="font-semibold">{branch.label} Branch</h2>
                {branch.isHeadOffice && <p className="text-xs text-accent font-medium">Head Office</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-primary/5 rounded-lg p-3 text-center">
                <Shield className="w-5 h-5 text-primary mx-auto mb-1" />
                <p className="text-xs font-medium">Cover Plans</p>
                <p className="text-xs text-muted-foreground">Starting R{PLANS.plan_1?.price}/mo</p>
              </div>
              <div className="bg-accent/10 rounded-lg p-3 text-center">
                <ShoppingCart className="w-5 h-5 text-accent mx-auto mb-1" />
                <p className="text-xs font-medium">Livestock Sales</p>
                <p className="text-xs text-muted-foreground">Quality cattle</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div>
          <h2 className="font-display text-xl font-bold mb-4">Our Plans</h2>
          <p className="text-xs text-muted-foreground mb-3">Once-off admin fee of {formatCurrency(ADMIN_FEE)}</p>
          <div className="space-y-3">
            {Object.values(PLANS).map((plan) => (
              <Card key={plan.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-sm">{plan.name}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">{plan.benefit}</p>
                    </div>
                    <p className="text-lg font-bold text-primary">{formatCurrency(plan.price)}<span className="text-xs font-normal text-muted-foreground">/mo</span></p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      <footer className="bg-primary text-primary-foreground py-6 text-center text-sm">
        <p className="text-primary-foreground/70">Inkomo Cover Plan · {branch.label} Branch</p>
      </footer>
    </div>
  );
}