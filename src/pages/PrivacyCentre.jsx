import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { db } from "@/api/supabaseClient";
import { useMemberSession } from "@/lib/MemberSessionContext";
import { logPopiaAudit, getActivePrivacyPolicy } from "@/lib/popiaAudit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Shield, FileText, Download, FileDown, Trash2, MessageSquare,
  Clock, Loader2, CheckCircle2, X,
} from "lucide-react";

const formatDate = (d) => (d ? new Date(d).toLocaleString("en-ZA") : "—");

export default function PrivacyCentre() {
  const { memberProfile } = useMemberSession();
  const [policy, setPolicy] = useState(null);
  const [consents, setConsents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [prefs, setPrefs] = useState(null);
  const [prefsId, setPrefsId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");

  const loadData = async () => {
    if (!memberProfile) return;
    setLoading(true);
    try {
      const [pol, con, req, existingPrefs] = await Promise.all([
        getActivePrivacyPolicy(),
        db.entities.PopiaConsent.filter({ member_profile_id: memberProfile.id }),
        db.entities.PopiaRequest.filter({ member_profile_id: memberProfile.id }),
        db.entities.PopiaCommunicationPreference.filter({ member_profile_id: memberProfile.id }),
      ]);
      setPolicy(pol);
      setConsents(con);
      setRequests(req);
      if (existingPrefs.length > 0) {
        setPrefs(existingPrefs[0]);
        setPrefsId(existingPrefs[0].id);
      } else {
        setPrefs({ sms: true, whatsapp: true, email: true, telephone: true, no_marketing: false });
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [memberProfile?.id]);

  const requestInfo = async () => {
    await db.entities.PopiaRequest.create({
      type: "access",
      member_profile_id: memberProfile.id,
      member_name: memberProfile.full_name,
      member_phone: memberProfile.phone,
      branch: memberProfile.branch,
      details: "Member requested a copy of their personal information (Right to Access).",
      requested_at: new Date().toISOString(),
    });
    await logPopiaAudit({ action: "data_exported", entity_type: "PopiaRequest", user_email: memberProfile.phone });
    loadData();
    alert("Your information request has been submitted. An admin will compile and send your records.");
  };

  const requestDeletion = async () => {
    const reason = window.prompt("Please provide a reason for deleting your personal information:");
    if (!reason) return;
    await db.entities.PopiaRequest.create({
      type: "deletion",
      member_profile_id: memberProfile.id,
      member_name: memberProfile.full_name,
      member_phone: memberProfile.phone,
      branch: memberProfile.branch,
      details: reason,
      requested_at: new Date().toISOString(),
    });
    await logPopiaAudit({ action: "deletion_requested", entity_type: "PopiaRequest", user_email: memberProfile.phone });
    loadData();
    alert("Your deletion request has been submitted for admin review.");
  };

  const withdrawConsent = async (c) => {
    if (!window.confirm("Withdraw your POPIA consent? This may affect your membership.")) return;
    await db.entities.PopiaConsent.update(c.id, { status: "withdrawn", withdrawn_at: new Date().toISOString() });
    await logPopiaAudit({ action: "consent_withdrawn", entity_type: "PopiaConsent", entity_id: c.id, user_email: memberProfile.phone });
    loadData();
  };

  const savePrefs = async () => {
    const payload = { ...prefs, member_profile_id: memberProfile.id };
    if (prefsId) {
      await db.entities.PopiaCommunicationPreference.update(prefsId, payload);
    } else {
      const created = await db.entities.PopiaCommunicationPreference.create(payload);
      setPrefsId(created.id);
    }
    await logPopiaAudit({ action: "comm_preferences_updated", entity_type: "PopiaCommunicationPreference", user_email: memberProfile.phone, new_value: payload });
    alert("Communication preferences saved.");
  };

  const downloadPolicy = () => {
    const blob = new Blob([policy?.content || ""], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `privacy-policy-v${policy?.version || "1.0"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  const TABS = [
    { id: "overview", label: "Overview", icon: Shield },
    { id: "policy", label: "Privacy Policy", icon: FileText },
    { id: "consent", label: "Consent History", icon: Clock },
    { id: "requests", label: "My Requests", icon: FileDown },
    { id: "prefs", label: "Communication", icon: MessageSquare },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Shield className="w-5 h-5 text-primary" />
        <h1 className="text-xl font-bold">Privacy Centre</h1>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b pb-px">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-3">
          <Card>
            <CardContent className="p-4 space-y-3">
              <h2 className="font-semibold text-sm">Your POPIA Rights</h2>
              <p className="text-xs text-muted-foreground">
                Under the Protection of Personal Information Act (POPIA) you have the right to access, correct and request deletion of your personal information.
              </p>
              <div className="grid grid-cols-1 gap-2 pt-1">
                <Button variant="outline" className="justify-start gap-2" onClick={requestInfo}>
                  <FileDown className="w-4 h-4" /> Request My Information
                </Button>
                <Button variant="outline" className="justify-start gap-2 text-destructive" onClick={requestDeletion}>
                  <Trash2 className="w-4 h-4" /> Request Deletion of My Information
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">
                Active consents: <strong>{consents.filter((c) => c.status === "active").length}</strong> ·
                Requests submitted: <strong>{requests.length}</strong>
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "policy" && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Privacy Policy {policy?.version && `(v${policy.version})`}</CardTitle>
              <Button variant="outline" size="sm" onClick={downloadPolicy}><Download className="w-4 h-4" /> Download</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm max-w-none">
              <ReactMarkdown>{policy?.content || "No policy available."}</ReactMarkdown>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === "consent" && (
        <Card>
          <CardHeader><CardTitle className="text-base">Consent History</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {consents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No consent records.</p>
            ) : consents.map((c) => (
              <div key={c.id} className="rounded-lg border p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Policy v{c.policy_version || "1.0"}</span>
                  <Badge variant="outline" className={c.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}>
                    {c.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">Accepted: {formatDate(c.accepted_at || c.created_date)}</p>
                <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                  <span>Read: {c.read_privacy_policy ? "✓" : "✗"}</span>
                  <span>Processing: {c.consent_processing ? "✓" : "✗"}</span>
                  <span>Communication: {c.consent_communication ? "✓" : "✗"}</span>
                </div>
                {c.status === "active" && (
                  <Button variant="ghost" size="sm" className="text-destructive h-7 text-xs" onClick={() => withdrawConsent(c)}>
                    <X className="w-3 h-3" /> Withdraw Consent
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "requests" && (
        <Card>
          <CardHeader><CardTitle className="text-base">My Requests</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {requests.length === 0 ? (
              <p className="text-sm text-muted-foreground">No requests submitted.</p>
            ) : requests.map((r) => (
              <div key={r.id} className="rounded-lg border p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium capitalize">{r.type} Request</span>
                  <Badge variant="outline" className="capitalize">{r.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">Requested: {formatDate(r.requested_at)}</p>
                <p className="text-xs">{r.details}</p>
                {r.legal_blockers && (
                  <p className="text-xs text-destructive">Blocker: {r.legal_blockers}</p>
                )}
                {r.admin_notes && <p className="text-xs text-muted-foreground">Admin: {r.admin_notes}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === "prefs" && prefs && (
        <Card>
          <CardHeader><CardTitle className="text-base">Communication Preferences</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">Choose how you'd like us to contact you.</p>
            {[
              { key: "sms", label: "SMS" },
              { key: "whatsapp", label: "WhatsApp" },
              { key: "email", label: "Email" },
              { key: "telephone", label: "Telephone" },
              { key: "no_marketing", label: "No Marketing Messages" },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                <Checkbox checked={!!prefs[key]} onCheckedChange={(v) => setPrefs({ ...prefs, [key]: !!v })} />
                <span className="text-sm">{label}</span>
              </label>
            ))}
            <Button onClick={savePrefs} className="w-full"><CheckCircle2 className="w-4 h-4" /> Save Preferences</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}