import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Bell, FileText, Heart, CreditCard } from "lucide-react";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { useMemberProfile } from "@/hooks/useMemberProfile";

import PlanCard from "@/components/member/PlanCard";
import PaymentStatus from "@/components/member/PaymentStatus";
import FamilyList from "@/components/member/FamilyList";
import AddFamilyDialog from "@/components/member/AddFamilyDialog";
import SavingsAccountCard from "@/components/member/SavingsAccountCard";
import { getMemberPlans } from "@/lib/plans";

export default function MemberDashboard() {
  const [showAddFamily, setShowAddFamily] = useState(false);
  const [editBeneficiary, setEditBeneficiary] = useState(null);
  const queryClient = useQueryClient();
  const { memberProfile: sessionProfile } = useMemberSession();
  const { profile: authProfile, isLoading: authLoading } = useMemberProfile();

  // Use phone-login session profile if available, otherwise fall back to auth-linked profile
  const profile = sessionProfile || authProfile;

  const profileId = profile?.id;

  const { data: familyMembers = [], refetch: refetchFamily } = useQuery({
    queryKey: ["family", profileId],
    queryFn: () => db.entities.FamilyMember.filter({ member_profile_id: profileId }),
    enabled: !!profileId,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["payments", profileId],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: profileId }, "-created_date", 6),
    enabled: !!profileId,
  });

  if (!sessionProfile && authLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  const hasProfile = !!profile;
  const activePlans = getMemberPlans(profile);
  const hasPlan = activePlans.length > 0;

  return (
    <div className="space-y-4 lg:grid lg:grid-flow-row-dense lg:grid-cols-3 lg:items-start lg:gap-5 lg:space-y-0">
      {/* Greeting */}
      <div className="lg:col-span-3">
        <h2 className="text-xl font-bold">
          Hello, {(profile?.full_name || sessionProfile?.full_name)?.split(" ")[0] || "Member"} 👋
        </h2>
        <p className="text-sm text-muted-foreground">Welcome to your Inkomo Cover dashboard</p>
      </div>

      {/* No profile — show info but don't block the portal */}
      {!hasProfile && (
        <Card className="border-dashed border-2 border-accent lg:col-span-3">
          <CardContent className="p-5 text-center">
            <Bell className="w-8 h-8 text-accent mx-auto mb-2" />
            <h3 className="font-semibold">No Member Profile Linked</h3>
            <p className="text-sm text-muted-foreground mt-1 mb-3">
              Your account is not linked to a membership profile yet. Visit your profile to set one up, or contact the office to link your account.
            </p>
            <Link to="/profile">
              <Button size="sm" className="bg-primary">Set Up Profile</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {hasProfile && !hasPlan && (
        <Card className="border-dashed border-2 border-primary lg:col-span-3">
          <CardContent className="p-5 text-center">
            <Heart className="w-8 h-8 text-primary mx-auto mb-2" />
            <h3 className="font-semibold">Choose a Plan</h3>
            <p className="text-sm text-muted-foreground mt-1 mb-3">
              Select a cover plan to protect your family.
            </p>
            <Link to="/benefits">
              <Button size="sm" className="bg-primary">View Plans</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Active Plans — one card per selected plan */}
      {hasPlan && activePlans.map((plan) => (
        <div key={plan.id} className="lg:col-span-2">
          <PlanCard
            planId={plan.id}
            status={profile.status}
            waitingPeriodEnd={profile.waiting_period_end}
          />
        </div>
      ))}

      {/* Payment Status */}
      {hasPlan && (
        <div className="lg:col-span-2">
          <PaymentStatus payments={payments} profile={profile} />
        </div>
      )}

      {/* Cow Savings Account */}
      {hasProfile && (
        <div className="lg:col-span-1">
          <SavingsAccountCard profile={profile} />
        </div>
      )}

      {/* Beneficiaries */}
      {hasProfile && (
        <div className="lg:col-span-2">
          <FamilyList
            familyMembers={familyMembers}
            onAdd={() => { setEditBeneficiary(null); setShowAddFamily(true); }}
            onEdit={(m) => { setEditBeneficiary(m); setShowAddFamily(true); }}
            onDelete={async (id) => {
              await db.entities.FamilyMember.delete(id);
              queryClient.invalidateQueries({ queryKey: ["family", profile?.id] });
            }}
          />
        </div>
      )}

      {/* Quick Actions */}
      {hasProfile && (
        <div className="grid grid-cols-2 gap-3 lg:col-span-1">
          <Link to="/claims">
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-destructive/10 flex items-center justify-center">
                  <FileText className="w-4 h-4 text-destructive" />
                </div>
                <div>
                  <p className="text-sm font-medium">Claims</p>
                  <p className="text-[11px] text-muted-foreground">Submit a claim</p>
                </div>
              </CardContent>
            </Card>
          </Link>
          <Link to="/claims?tab=payments">
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-accent/20 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-accent-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium">Pay Proof</p>
                  <p className="text-[11px] text-muted-foreground">Upload payment</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      )}

      {/* Add/Edit Beneficiary Dialog */}
      {profile && (
        <AddFamilyDialog
          open={showAddFamily}
          onOpenChange={setShowAddFamily}
          profileId={profile.id}
          editMember={editBeneficiary}
          onSuccess={refetchFamily}
        />
      )}
    </div>
  );
}