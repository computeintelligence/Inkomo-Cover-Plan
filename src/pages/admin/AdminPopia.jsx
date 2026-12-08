import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Users, CheckCircle2, AlertCircle, FileDown, Trash2, ScrollText } from "lucide-react";
import ConsentRegister from "@/components/popia/ConsentRegister";
import DataRequests from "@/components/popia/DataRequests";
import PrivacyPolicyEditor from "@/components/popia/PrivacyPolicyEditor";
import AuditLogViewer from "@/components/popia/AuditLogViewer";

export default function AdminPopia() {
  const [tab, setTab] = useState("overview");

  const { data: stats = {} } = useQuery({
    queryKey: ["popia-stats"],
    queryFn: async () => {
      const [members, consents, requests] = await Promise.all([
        db.entities.MemberProfile.list("-created_date", 500),
        db.entities.PopiaConsent.list("-created_date", 500),
        db.entities.PopiaRequest.list("-created_date", 500),
      ]);
      const memberIds = new Set(members.map((m) => m.id));
      const consentMemberIds = new Set(consents.filter((c) => c.status === "active").map((c) => c.member_profile_id));
      const missing = members.filter((m) => !consentMemberIds.has(m.id)).length;
      return {
        totalMembers: members.length,
        acceptedConsent: consentMemberIds.size,
        missingConsent: missing,
        withdrawn: consents.filter((c) => c.status === "withdrawn").length,
        accessRequests: requests.filter((r) => r.type === "access").length,
        deletionRequests: requests.filter((r) => r.type === "deletion").length,
        pendingActions: requests.filter((r) => r.status === "submitted" || r.status === "under_review").length,
      };
    },
  });

  const TABS = [
    { id: "overview", label: "Overview", icon: Shield },
    { id: "consent", label: "Consent Register", icon: CheckCircle2 },
    { id: "requests", label: "Data Requests", icon: FileDown },
    { id: "policy", label: "Privacy Policy", icon: ScrollText },
    { id: "audit", label: "Audit Trail", icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Shield className="w-6 h-6 text-primary" /> POPIA Compliance
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage consent, data subject requests, privacy policy and audit trail under the Protection of Personal Information Act.
        </p>
      </div>

      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Users} label="Total Members" value={stats.totalMembers ?? "—"} color="primary" />
          <StatCard icon={CheckCircle2} label="Accepted POPIA" value={stats.acceptedConsent ?? "—"} color="green" />
          <StatCard icon={AlertCircle} label="Missing Consent" value={stats.missingConsent ?? "—"} color="amber" />
          <StatCard icon={Shield} label="Consent Withdrawn" value={stats.withdrawn ?? "—"} color="muted" />
          <StatCard icon={FileDown} label="Access Requests" value={stats.accessRequests ?? "—"} color="primary" />
          <StatCard icon={Trash2} label="Deletion Requests" value={stats.deletionRequests ?? "—"} color="red" />
          <StatCard icon={AlertCircle} label="Pending Actions" value={stats.pendingActions ?? "—"} color="amber" />
          <StatCard icon={ScrollText} label="Policy Versions" value="—" color="muted" />
        </div>
      )}

      {tab === "consent" && <ConsentRegister />}
      {tab === "requests" && <DataRequests />}
      {tab === "policy" && <PrivacyPolicyEditor />}
      {tab === "audit" && <AuditLogViewer />}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  const colors = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-100 text-green-700",
    amber: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <Card>
      <CardContent className="p-4">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${colors[color]}`}>
          <Icon className="w-5 h-5" />
        </div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}