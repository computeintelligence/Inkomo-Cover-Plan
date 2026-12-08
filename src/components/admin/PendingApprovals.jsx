import React from "react";
import { Link } from "react-router-dom";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, MessageCircle, UserRoundCheck } from "lucide-react";
import { BRANCH_LIST } from "@/lib/branches";
import { PLANS, getMemberPlans } from "@/lib/plans";
import { generateUniqueAccountNumber } from "@/lib/accountNumber";
import { useToast } from "@/components/ui/use-toast";

// Applications waiting for staff sign-off. Both the member portal and the
// WhatsApp bot create member_profiles with status "pending", so this queue is
// the one place staff see every new application regardless of branch or channel.
function displayPhone(phone) {
  const value = String(phone || "");
  if (/^27\d{9}$/.test(value)) return `0${value.slice(2)}`;
  return value || "—";
}

export default function PendingApprovals() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: pending = [], isLoading } = useQuery({
    queryKey: ["pending-members"],
    queryFn: () => db.entities.MemberProfile.filter({ status: "pending" }, "-created_date", 100),
  });

  const approve = useMutation({
    mutationFn: async (member) => {
      const patch = { status: "active", updated_date: new Date().toISOString() };
      if (!member.account_number) {
        patch.account_number = await generateUniqueAccountNumber(member.join_date);
      }
      return db.entities.MemberProfile.update(member.id, patch);
    },
    onSuccess: (_row, member) => {
      queryClient.invalidateQueries({ queryKey: ["pending-members"] });
      queryClient.invalidateQueries({ queryKey: ["all-members"] });
      toast({ title: `${member.full_name} approved`, description: "The member's cover is now active." });
    },
    onError: (error) => {
      toast({
        title: "Could not approve member",
        description: error?.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  return (
    <Card className="border-accent/40">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <UserRoundCheck className="w-4 h-4" /> Pending approvals
            {pending.length > 0 && <Badge className="text-xs">{pending.length}</Badge>}
          </CardTitle>
          <Link to="/admin/members?status=pending&branch=all" className="text-xs font-medium text-primary hover:underline">
            Open member register
          </Link>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-4 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : pending.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3 text-center">No applications waiting for approval</p>
        ) : (
          <div className="space-y-2">
            {pending.slice(0, 6).map((member) => {
              const branch = BRANCH_LIST.find((b) => b.id === member.branch);
              const planNames = getMemberPlans(member).map((p) => p.name.split("–")[0].trim()).join(", ");
              const busy = approve.isPending && approve.variables?.id === member.id;
              return (
                <div key={member.id} className="flex items-center justify-between gap-2 py-2 px-3 rounded-lg bg-muted/50">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">{member.full_name}</p>
                      {member.whatsapp_linked && (
                        <Badge variant="outline" className="text-[10px] gap-1 shrink-0">
                          <MessageCircle className="w-3 h-3" /> WhatsApp
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {displayPhone(member.phone)} · {branch?.label || "Unassigned"} · {planNames || (member.plan && member.plan !== "none" ? PLANS[member.plan]?.name : "No plan") || "No plan"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Applied {member.created_date ? new Date(member.created_date).toLocaleDateString("en-ZA") : "—"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="shrink-0 gap-1"
                    disabled={busy}
                    onClick={() => approve.mutate(member)}
                  >
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Approve
                  </Button>
                </div>
              );
            })}
            {pending.length > 6 && (
              <p className="text-xs text-muted-foreground text-center pt-1">
                +{pending.length - 6} more in the member register
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
