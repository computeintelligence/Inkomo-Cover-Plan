import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PiggyBank, TrendingUp, Plus, ArrowRight, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

export default function SavingsAccountCard({ profile }) {
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();

  const { data: accounts = [], isLoading } = useQuery({
    queryKey: ["savings-account", profile?.id],
    queryFn: () => db.entities.SavingsAccount.filter({ member_profile_id: profile?.id }),
    enabled: !!profile?.id,
  });

  const account = accounts[0];

  const createAccount = useMutation({
    mutationFn: () =>
      db.entities.SavingsAccount.create({
        member_profile_id: profile.id,
        member_name: profile.full_name,
        member_phone: profile.phone,
        branch: profile.branch,
        balance: 0,
        status: "active",
        account_number: `SAV${Date.now()}`.slice(0, 12),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["savings-account", profile?.id] });
      setCreating(false);
    },
  });

  if (isLoading) return null;

  if (!account) {
    return (
      <Card className="border-dashed border-2 border-accent/50 bg-accent/5">
        <CardContent className="p-5 text-center">
          <PiggyBank className="w-8 h-8 text-accent-foreground mx-auto mb-2" />
          <h3 className="font-semibold text-sm">Open a Cow Savings Account</h3>
          <p className="text-xs text-muted-foreground mt-1 mb-3">
            Save monthly towards buying a cow. Members with savings can also request a cow on credit — approved by management.
          </p>
          <Button
            size="sm"
            className="bg-accent text-accent-foreground hover:bg-accent/90"
            disabled={createAccount.isPending}
            onClick={() => createAccount.mutate()}
          >
            {createAccount.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
            Open Savings Account
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-2 border-accent/30 bg-gradient-to-br from-accent/10 to-accent/5">
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-accent-foreground" />
            Cow Savings Account
          </span>
          <Badge className={account.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}>
            {account.status}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-3">
        <div className="flex items-end gap-1">
          <span className="text-3xl font-bold text-foreground">R{(account.balance || 0).toLocaleString("en-ZA")}</span>
          <span className="text-sm text-muted-foreground mb-1">saved</span>
        </div>
        <p className="text-xs text-muted-foreground">Account: {account.account_number}</p>
        <div className="flex gap-2">
          <Link to="/savings" className="flex-1">
            <Button size="sm" variant="outline" className="w-full text-xs">
              <TrendingUp className="w-3 h-3 mr-1" /> View History
            </Button>
          </Link>
          <Link to="/payments" className="flex-1">
            <Button size="sm" className="w-full text-xs bg-accent text-accent-foreground hover:bg-accent/90">
              <ArrowRight className="w-3 h-3 mr-1" /> Add Savings
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}