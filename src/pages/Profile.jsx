import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Loader2, Save, LogOut, Shield, Trash2, Building2, TrendingUp } from "lucide-react";
import { PLANS, formatCurrency } from "@/lib/plans";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRANCH_LIST } from "@/lib/branches";
import { Switch } from "@/components/ui/switch";
import { generateUniqueAccountNumber } from "@/lib/accountNumber";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { createMemberProfile } from "@/lib/phoneLookup";

export default function Profile() {
  const queryClient = useQueryClient();

  const { profile } = useMemberProfile();
  const { login, logout } = useMemberSession();

  const [form, setForm] = useState({
    full_name: "",
    id_number: "",
    phone: "",
    address: "",
    branch: "",
    cow_savings: false,
    cow_savings_amount: 0,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || "",
        id_number: profile.id_number || "",
        phone: profile.phone || "",
        address: profile.address || "",
        branch: profile.branch || "",
        cow_savings: profile.cow_savings || false,
        cow_savings_amount: profile.cow_savings_amount || 0,
      });
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async (data) => {
      if (profile) {
        await db.entities.MemberProfile.update(profile.id, {
          ...data,
          cow_savings: data.cow_savings || false,
          cow_savings_amount: data.cow_savings_amount || 0,
        });
      } else {
        const joinDate = new Date().toISOString().split("T")[0];
        const waitEnd = new Date();
        waitEnd.setMonth(waitEnd.getMonth() + 6);
        const account_number = await generateUniqueAccountNumber(joinDate);
        const created = await createMemberProfile({
          ...data,
          plan: "none",
          status: "pending",
          join_date: joinDate,
          waiting_period_end: waitEnd.toISOString().split("T")[0],
          account_number,
        });
        login(created);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-profile"] }),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    saveMutation.mutate(form);
  };

  const plan = profile?.plan && PLANS[profile.plan];

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">My Profile</h2>

      {/* Plan Badge */}
      {plan && (
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-3">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <p className="text-sm font-semibold">{plan.name}</p>
              <p className="text-xs text-muted-foreground">{formatCurrency(plan.price)}/month • {profile.status}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bank accounts info for new registrations */}
      {!profile && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold text-primary flex items-center gap-2">
              <Building2 className="w-4 h-4" /> Payment Accounts
            </p>
            <div className="space-y-2 text-xs">
              <div className="border rounded p-2 bg-card">
                <p className="font-semibold">FNB — Monthly Plan Payments</p>
                <p className="text-muted-foreground">Tulnat Livestock · Acc: 63139202864 · Cheque</p>
              </div>
              <div className="border rounded p-2 bg-card border-accent/30">
                <p className="font-semibold text-accent-foreground">Capitec Business — Cow Savings</p>
                <p className="text-muted-foreground">Tulnat Livestock · Acc: 1054980055 · Cheque</p>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">Always use your <strong>full name</strong> as payment reference.</p>
          </CardContent>
        </Card>
      )}

      {/* Form + account actions — side by side on desktop */}
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Personal Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Full Name</Label>
                <Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div>
                <Label>ID Number</Label>
                <Input value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} placeholder="SA ID number" />
              </div>
              <div>
                <Label>Phone Number</Label>
                <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="083 000 0000" />
              </div>
              <div>
                <Label>Address</Label>
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Physical address" />
              </div>
            </div>
            <div>
              <Label>Branch</Label>
              <Select value={form.branch || ""} onValueChange={(v) => setForm({ ...form, branch: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select your branch…" />
                </SelectTrigger>
                <SelectContent>
                  {BRANCH_LIST.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.label}{b.isHeadOffice ? " (Head Office)" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Cow Savings Opt-in */}
            <div className="space-y-3 border rounded-lg p-3 bg-accent/5 border-accent/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <TrendingUp className="w-4 h-4 text-accent-foreground mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Cow Savings Plan</p>
                    <p className="text-xs text-muted-foreground">Save monthly towards a cow purchase via Capitec Business Account.</p>
                  </div>
                </div>
                <Switch
                  checked={form.cow_savings}
                  onCheckedChange={(v) => setForm({ ...form, cow_savings: v, cow_savings_amount: v ? (form.cow_savings_amount || 100) : 0 })}
                />
              </div>
              {form.cow_savings && (
                <div className="space-y-2">
                  <div className="bg-accent/10 border border-accent/30 rounded p-2 text-xs">
                    <p className="font-semibold text-accent-foreground flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Capitec Business Account
                    </p>
                    <p className="text-muted-foreground mt-0.5">Account Name: <strong>Tulnat Livestock</strong></p>
                    <p className="text-muted-foreground">Account No: <strong>1054980055</strong></p>
                    <p className="text-muted-foreground">Reference: <strong>Your Full Name</strong></p>
                  </div>
                  <div>
                    <Label>Monthly Savings Amount (R)</Label>
                    <Input
                      type="number"
                      min="50"
                      placeholder="e.g. 200"
                      value={form.cow_savings_amount || ""}
                      onChange={(e) => setForm({ ...form, cow_savings_amount: parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                </div>
              )}
            </div>

            <Button type="submit" className="w-full bg-primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
              {profile ? "Update Profile" : "Create Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Account actions — right column on desktop */}
      <div className="space-y-4">
      {/* Email display */}
      <Card>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground">Signed in as</p>
          <p className="text-sm font-medium">{profile?.phone}</p>
        </CardContent>
      </Card>

      <Button variant="outline" className="w-full" onClick={() => logout()}>
        <LogOut className="w-4 h-4 mr-2" />
        Sign Out
      </Button>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="w-full text-destructive border-destructive/30 hover:bg-destructive/10">
            <Trash2 className="w-4 h-4 mr-2" />
            Delete Account
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove your membership profile and all associated data. This action cannot be undone. Please contact support if you wish to proceed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              onClick={async () => {
                if (profile) await db.member.deleteAccount();
                logout();
              }}
            >
              Delete My Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
      </div>
    </div>
  );
}