import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Users, Beef, ShoppingCart, ArrowRight, Crown } from "lucide-react";
import { BRANCHES, BRANCH_LIST } from "@/lib/branches";
import { formatCurrency } from "@/lib/plans";

export default function AdminBranches() {
  const { data: members = [] } = useQuery({ queryKey: ["all-members"], queryFn: () => db.entities.MemberProfile.list() });
  const { data: cows = [] } = useQuery({ queryKey: ["all-cows"], queryFn: () => db.entities.Cow.list() });
  const { data: sales = [] } = useQuery({ queryKey: ["all-sales"], queryFn: () => db.entities.Sale.list() });

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold">Branch Management</h1>
        <p className="text-sm text-muted-foreground mt-1">Overview of all 4 branches. Click to manage each branch.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {BRANCH_LIST.map((branch) => {
          const branchMembers = members.filter((m) => m.branch === branch.id);
          const branchCows = cows.filter((c) => c.branch === branch.id);
          const branchSales = sales.filter((s) => s.branch === branch.id);
          const revenue = branchSales.reduce((sum, s) => sum + (s.amount || 0), 0);

          return (
            <Card key={branch.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                      <MapPin className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-base">{branch.label}</CardTitle>
                      {branch.isHeadOffice && (
                        <div className="flex items-center gap-1">
                          <Crown className="w-3 h-3 text-accent" />
                          <span className="text-xs text-accent font-medium">Head Office</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <Badge variant={branch.isHeadOffice ? "default" : "secondary"} className="text-xs">
                    {branch.isHeadOffice ? "HQ" : "Branch"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-muted/50 rounded-lg p-2 text-center">
                    <Users className="w-3.5 h-3.5 text-primary mx-auto mb-1" />
                    <p className="font-bold text-sm">{branchMembers.length}</p>
                    <p className="text-xs text-muted-foreground">Members</p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-2 text-center">
                    <Beef className="w-3.5 h-3.5 text-amber-600 mx-auto mb-1" />
                    <p className="font-bold text-sm">{branchCows.filter(c => c.status === "available").length}</p>
                    <p className="text-xs text-muted-foreground">Cattle</p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-2 text-center">
                    <ShoppingCart className="w-3.5 h-3.5 text-blue-600 mx-auto mb-1" />
                    <p className="font-bold text-sm">{branchSales.length}</p>
                    <p className="text-xs text-muted-foreground">Sales</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <p className="text-sm font-semibold text-primary">Revenue: {formatCurrency(revenue)}</p>
                  <Link to={`/branch-portal/${branch.id}/dashboard`}>
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                      Manage <ArrowRight className="w-3 h-3 ml-1" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* All cattle across branches */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">All Cattle Stock — Network Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {BRANCH_LIST.map((branch) => {
              const available = cows.filter((c) => c.branch === branch.id && c.status === "available").length;
              return (
                <div key={branch.id} className="bg-muted/50 rounded-lg p-3">
                  <p className="text-xs font-medium mb-1">{branch.label}</p>
                  <p className="text-2xl font-bold text-primary">{available}</p>
                  <p className="text-xs text-muted-foreground">available</p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}