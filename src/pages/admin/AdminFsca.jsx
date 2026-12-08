import React, { useState } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Shield, AlertTriangle, CheckCircle2, Clock, TrendingUp,
  FileText, Banknote, Users, Calendar, Loader2, Plus, ExternalLink, Camera, Upload,
  Download, Archive, Trash2
} from "lucide-react";
import { downloadMemberRegister, downloadClaimsRegister, downloadRemittanceReport } from "@/lib/fscaReportPDF";
import ComplianceChecklist from "@/components/admin/ComplianceChecklist";

const formatCurrency = (val) =>
  typeof val === "number" ? `R${val.toLocaleString("en-ZA", { minimumFractionDigits: 2 })}` : "R0.00";

const formatDate = (d) => (d ? new Date(d).toLocaleDateString("en-ZA") : "—");

function getDeadlineForMonth(month) {
  // 15th of the following month
  const [y, m] = month.split("-").map(Number);
  const next = new Date(y, m, 15); // month is 0-indexed, so m is already next month
  return next.toISOString().split("T")[0];
}

function RemittanceDialog({ open, onOpenChange, onSave }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [totalCollected, setTotalCollected] = useState("");
  const [totalRemitted, setTotalRemitted] = useState("");
  const [remittanceDate, setRemittanceDate] = useState(new Date().toISOString().split("T")[0]);
  const [insurerReference, setInsurerReference] = useState("");
  const [branch, setBranch] = useState("ladysmith");
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState("");

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "policy-documents" });
    setProofUrl(file_url);
    setUploading(false);
  };

  const handleSave = () => {
    const deadline = getDeadlineForMonth(month);
    const isOverdue = remittanceDate > deadline;
    onSave({
      month,
      total_collected: parseFloat(totalCollected) || 0,
      total_remitted: parseFloat(totalRemitted) || 0,
      remittance_date: remittanceDate,
      deadline_date: deadline,
      insurer_reference: insurerReference,
      proof_url: proofUrl,
      branch,
      notes,
      status: isOverdue ? "overdue" : "remitted",
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Record Premium Remittance</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-xs text-muted-foreground bg-amber-50 border border-amber-200 rounded-lg p-2">
            FSCA requires premiums to be remitted to the insurer within <strong>15 days</strong> after month-end.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Month *</Label>
              <Input type="month" className="h-9 mt-1" value={month} onChange={(e) => setMonth(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Branch</Label>
              <Select value={branch} onValueChange={setBranch}>
                <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ladysmith">Ladysmith</SelectItem>
                  <SelectItem value="port_shepstone">Port Shepstone</SelectItem>
                  <SelectItem value="nongoma">Nongoma</SelectItem>
                  <SelectItem value="durban">Durban</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Total Collected (R) *</Label>
              <Input type="number" className="h-9 mt-1" value={totalCollected} onChange={(e) => setTotalCollected(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Amount Remitted (R) *</Label>
              <Input type="number" className="h-9 mt-1" value={totalRemitted} onChange={(e) => setTotalRemitted(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Date Remitted</Label>
              <Input type="date" className="h-9 mt-1" value={remittanceDate} onChange={(e) => setRemittanceDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Insurer Ref</Label>
              <Input className="h-9 mt-1" value={insurerReference} onChange={(e) => setInsurerReference(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Proof of Remittance (optional)</Label>
            <label className={`mt-1 flex items-center gap-3 px-4 py-3 rounded-lg border border-dashed cursor-pointer transition-colors
              ${proofUrl ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:bg-muted"}`}>
              {uploading ? (
                <><Loader2 className="w-4 h-4 animate-spin text-primary" /><span className="text-xs">Uploading…</span></>
              ) : proofUrl ? (
                <><CheckCircle2 className="w-4 h-4 text-primary" /><span className="text-xs text-primary">Uploaded ✓</span></>
              ) : (
                <><Camera className="w-4 h-4 text-muted-foreground" /><span className="text-xs text-muted-foreground">Upload bank proof</span></>
              )}
              <input type="file" className="hidden" accept="image/*,.pdf" onChange={handleUpload} />
            </label>
          </div>
          <div>
            <Label className="text-xs">Notes</Label>
            <Input className="h-9 mt-1" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1 h-9" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-1 h-9" onClick={handleSave} disabled={!totalCollected || !totalRemitted}>
              Save Remittance
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminFsca() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("checklist");
  const [showRemittanceDialog, setShowRemittanceDialog] = useState(false);

  const { data: remittances = [], isLoading: remLoading } = useQuery({
    queryKey: ["premium-remittances"],
    queryFn: () => db.entities.PremiumRemittance.list("-created_date", 100),
  });

  const { data: members = [] } = useQuery({
    queryKey: ["all-members-fsca"],
    queryFn: () => db.entities.MemberProfile.list("-created_date", 500),
  });

  const { data: claims = [] } = useQuery({
    queryKey: ["all-claims-fsca"],
    queryFn: () => db.entities.Claim.list("-created_date", 200),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["all-payments-fsca"],
    queryFn: () => db.entities.Payment.list("-created_date", 5000),
  });

  const createRemittance = useMutation({
    mutationFn: (data) => db.entities.PremiumRemittance.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["premium-remittances"] }),
  });

  // --- Computed compliance stats ---
  const today = new Date().toISOString().split("T")[0];
  const currentMonth = new Date().toISOString().slice(0, 7);

  // Members in waiting period
  const inWaiting = members.filter((m) => m.waiting_period_end && m.waiting_period_end > today);

  // Lapsed/cancelled members — subject to 5-year record retention
  const lapsedMembers = members.filter((m) => m.status === "lapsed" || m.status === "cancelled");
  const retentionMembers = lapsedMembers.map((m) => {
    const cancelDate = m.cancelled_date || m.updated_date?.slice(0, 10);
    const retentionEnd = m.retention_until || (cancelDate ? new Date(new Date(cancelDate).setFullYear(new Date(cancelDate).getFullYear() + 5)).toISOString().split("T")[0] : null);
    const daysLeft = retentionEnd ? Math.ceil((new Date(retentionEnd) - new Date()) / (1000 * 60 * 60 * 24)) : null;
    return { ...m, _cancelDate: cancelDate, _retentionEnd: retentionEnd, _daysLeft: daysLeft };
  });
  const retentionExpired = retentionMembers.filter((m) => m._daysLeft !== null && m._daysLeft < 0);

  // Claims submitted during waiting period
  const claimsInWaiting = claims.filter((c) => c.waiting_period_flag);

  // Members missing ID number (required for record-keeping)
  const missingId = members.filter((m) => !m.id_number);

  // Members with no payments this month
  const paidThisMonth = new Set(
    payments.filter((p) => p.month === currentMonth && p.status === "paid").map((p) => p.member_profile_id)
  );
  const activeMembers = members.filter((m) => m.status === "active");
  const unpaidActive = activeMembers.filter((m) => !paidThisMonth.has(m.id));

  // Overdue remittances
  const overdueRemittances = remittances.filter((r) => r.status === "overdue" || (r.status === "pending" && r.deadline_date < today));

  const TABS = [
    { id: "checklist", label: "Compliance Checklist" },
    { id: "remittance", label: "Premium Remittances" },
    { id: "waiting", label: "Waiting Periods" },
    { id: "records", label: "Record Compliance" },
    { id: "claims", label: "Claims Flags" },
    { id: "retention", label: "Record Retention" },
    { id: "exports", label: "FSCA Reports" },
  ];

  const statusColor = (status) => {
    if (status === "remitted") return "bg-green-100 text-green-700";
    if (status === "overdue") return "bg-red-100 text-red-700";
    if (status === "partial") return "bg-amber-100 text-amber-700";
    return "bg-muted text-muted-foreground";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Shield className="w-6 h-6 text-primary" /> FSCA Compliance
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Monitor regulatory obligations — premium remittances, waiting periods, record-keeping and claims compliance.
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryCard
          icon={AlertTriangle}
          label="Overdue Remittances"
          value={overdueRemittances.length}
          color={overdueRemittances.length > 0 ? "red" : "green"}
        />
        <SummaryCard icon={Clock} label="In Waiting Period" value={inWaiting.length} color="amber" />
        <SummaryCard icon={Users} label="Missing ID Number" value={missingId.length} color={missingId.length > 0 ? "amber" : "green"} />
        <SummaryCard icon={Banknote} label="Unpaid (This Month)" value={unpaidActive.length} color={unpaidActive.length > 0 ? "amber" : "green"} />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* === COMPLIANCE CHECKLIST TAB === */}
      {tab === "checklist" && (
        <ComplianceChecklist members={members} claims={claims} remittances={remittances} payments={payments} />
      )}

      {/* === REMITTANCE TAB === */}
      {tab === "remittance" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-sm font-medium">Premium Remittance Log</p>
              <p className="text-xs text-muted-foreground">FSCA requires premiums to be remitted to the insurer within 15 days after month-end (reg 8.2).</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => downloadRemittanceReport(remittances)} disabled={remittances.length === 0}>
                <Download className="w-4 h-4" /> Export Report
              </Button>
              <Button size="sm" className="gap-1.5" onClick={() => setShowRemittanceDialog(true)}>
                <Plus className="w-4 h-4" /> Record Remittance
              </Button>
            </div>
          </div>

          {remLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : remittances.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                No remittances recorded yet. Click "Record Remittance" to log your first one.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Month</th>
                        <th className="px-4 py-3 font-medium">Branch</th>
                        <th className="px-4 py-3 font-medium">Collected</th>
                        <th className="px-4 py-3 font-medium">Remitted</th>
                        <th className="px-4 py-3 font-medium">Deadline</th>
                        <th className="px-4 py-3 font-medium">Date Sent</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Proof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {remittances.map((r) => (
                        <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="px-4 py-3 font-medium">{r.month}</td>
                          <td className="px-4 py-3 text-xs capitalize">{r.branch?.replace("_", " ") || "—"}</td>
                          <td className="px-4 py-3">{formatCurrency(r.total_collected)}</td>
                          <td className="px-4 py-3">{formatCurrency(r.total_remitted)}</td>
                          <td className="px-4 py-3 text-xs">{r.deadline_date ? formatDate(r.deadline_date) : "—"}</td>
                          <td className="px-4 py-3 text-xs">{r.remittance_date ? formatDate(r.remittance_date) : "—"}</td>
                          <td className="px-4 py-3">
                            <Badge className={statusColor(r.status)} variant="outline">
                              {r.status === "remitted" ? "Remitted" : r.status === "overdue" ? "Overdue" : r.status === "partial" ? "Partial" : "Pending"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            {r.proof_url ? (
                              <a href={r.proof_url} target="_blank" rel="noopener noreferrer">
                                <Button size="sm" variant="outline" className="h-6 text-[11px] px-2">
                                  <ExternalLink className="w-3 h-3 mr-1" /> View
                                </Button>
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          <RemittanceDialog
            open={showRemittanceDialog}
            onOpenChange={setShowRemittanceDialog}
            onSave={(data) => createRemittance.mutate(data)}
          />
        </div>
      )}

      {/* === WAITING PERIOD TAB === */}
      {tab === "waiting" && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Members in Waiting Period</p>
            <p className="text-xs text-muted-foreground">Claims submitted within the 6-month waiting period must be flagged and may be declined.</p>
          </div>
          {inWaiting.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
                All members have completed their waiting period.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Member</th>
                        <th className="px-4 py-3 font-medium">Phone</th>
                        <th className="px-4 py-3 font-medium">Branch</th>
                        <th className="px-4 py-3 font-medium">Join Date</th>
                        <th className="px-4 py-3 font-medium">Waiting Period Ends</th>
                        <th className="px-4 py-3 font-medium">Days Left</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inWaiting.map((m) => {
                        const daysLeft = Math.ceil((new Date(m.waiting_period_end) - new Date()) / (1000 * 60 * 60 * 24));
                        return (
                          <tr key={m.id} className="border-b last:border-0 hover:bg-muted/30">
                            <td className="px-4 py-3 font-medium">{m.full_name}</td>
                            <td className="px-4 py-3 text-xs">{m.phone}</td>
                            <td className="px-4 py-3 text-xs capitalize">{m.branch?.replace("_", " ") || "—"}</td>
                            <td className="px-4 py-3 text-xs">{m.join_date ? formatDate(m.join_date) : "—"}</td>
                            <td className="px-4 py-3 text-xs">{formatDate(m.waiting_period_end)}</td>
                            <td className="px-4 py-3">
                              <Badge className="bg-amber-100 text-amber-700" variant="outline">{daysLeft}d</Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* === RECORD COMPLIANCE TAB === */}
      {tab === "records" && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Record-Keeping Compliance</p>
            <p className="text-xs text-muted-foreground">FAIS requires complete member records. Members missing key data are listed below.</p>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" /> Members Missing ID Number ({missingId.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {missingId.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" /> All members have ID numbers captured.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground text-left">
                        <th className="pb-2 font-medium">Name</th>
                        <th className="pb-2 font-medium">Phone</th>
                        <th className="pb-2 font-medium">Branch</th>
                        <th className="pb-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {missingId.map((m) => (
                        <tr key={m.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5">{m.full_name}</td>
                          <td className="py-2.5 text-xs">{m.phone}</td>
                          <td className="py-2.5 text-xs capitalize">{m.branch?.replace("_", " ") || "—"}</td>
                          <td className="py-2.5">
                            <Badge className="bg-amber-100 text-amber-700" variant="outline">{m.status}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Banknote className="w-4 h-4 text-amber-500" /> Active Members Not Paid This Month ({unpaidActive.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {unpaidActive.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" /> All active members have paid for {currentMonth}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground text-left">
                        <th className="pb-2 font-medium">Name</th>
                        <th className="pb-2 font-medium">Phone</th>
                        <th className="pb-2 font-medium">Branch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unpaidActive.slice(0, 50).map((m) => (
                        <tr key={m.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5">{m.full_name}</td>
                          <td className="py-2.5 text-xs">{m.phone}</td>
                          <td className="py-2.5 text-xs capitalize">{m.branch?.replace("_", " ") || "—"}</td>
                        </tr>
                      ))}
                      {unpaidActive.length > 50 && (
                        <tr><td colSpan={3} className="py-2 text-xs text-muted-foreground text-center">… and {unpaidActive.length - 50} more</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* === CLAIMS FLAGS TAB === */}
      {tab === "claims" && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Claims During Waiting Period</p>
            <p className="text-xs text-muted-foreground">Claims flagged as submitted within the 6-month waiting period — these require special handling per FSCA rules.</p>
          </div>
          {claimsInWaiting.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
                No claims flagged for waiting period issues.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground text-left">
                        <th className="px-4 py-3 font-medium">Deceased</th>
                        <th className="px-4 py-3 font-medium">Date of Death</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Payout Preference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {claimsInWaiting.map((c) => (
                        <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="px-4 py-3 font-medium">{c.deceased_name}</td>
                          <td className="px-4 py-3 text-xs">{formatDate(c.date_of_death)}</td>
                          <td className="px-4 py-3">
                            <Badge className="bg-red-100 text-red-700" variant="outline">{c.status}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs capitalize">{c.payment_preference?.replace("_", " ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* === RECORD RETENTION TAB === */}
      {tab === "retention" && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Record Retention — Cancelled/Lapsed Members</p>
            <p className="text-xs text-muted-foreground">FSCA requires member records to be retained for <strong>5 years</strong> after cancellation. Members past the retention period can be safely archived.</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <SummaryCard icon={Archive} label="In Retention" value={retentionMembers.filter((m) => m._daysLeft >= 0).length} color="amber" />
            <SummaryCard icon={Trash2} label="Past Retention" value={retentionExpired.length} color={retentionExpired.length > 0 ? "red" : "green"} />
            <SummaryCard icon={Users} label="Total Cancelled" value={retentionMembers.length} color="primary" />
          </div>

          {retentionMembers.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
                No cancelled or lapsed members on record.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium">Member</th>
                        <th className="px-4 py-3 font-medium">Phone</th>
                        <th className="px-4 py-3 font-medium">Branch</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium">Cancelled</th>
                        <th className="px-4 py-3 font-medium">Retention Until</th>
                        <th className="px-4 py-3 font-medium">Days Left</th>
                      </tr>
                    </thead>
                    <tbody>
                      {retentionMembers.map((m) => (
                        <tr key={m.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="px-4 py-3 font-medium">{m.full_name}</td>
                          <td className="px-4 py-3 text-xs">{m.phone}</td>
                          <td className="px-4 py-3 text-xs capitalize">{m.branch?.replace("_", " ") || "—"}</td>
                          <td className="px-4 py-3">
                            <Badge className="bg-gray-100 text-gray-700" variant="outline">{m.status}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs">{m._cancelDate ? formatDate(m._cancelDate) : "—"}</td>
                          <td className="px-4 py-3 text-xs">{m._retentionEnd ? formatDate(m._retentionEnd) : "—"}</td>
                          <td className="px-4 py-3">
                            {m._daysLeft === null ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : m._daysLeft < 0 ? (
                              <Badge className="bg-red-100 text-red-700" variant="outline">Expired</Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-700" variant="outline">{m._daysLeft}d</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* === FSCA REPORTS / EXPORTS TAB === */}
      {tab === "exports" && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium">Monthly FSCA Compliance Reports</p>
            <p className="text-xs text-muted-foreground">Export regulatory reports for auditing, compliance reviews, and insurer reconciliation.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadMemberRegister(members, payments)}>
              <CardContent className="p-5">
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <p className="font-semibold text-sm">Member Register</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Full list of all {members.length} members with plan details, premiums, status and branch.
                </p>
                <Button size="sm" variant="outline" className="mt-3 gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </Button>
              </CardContent>
            </Card>

            <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadClaimsRegister(claims, members)}>
              <CardContent className="p-5">
                <div className="w-10 h-10 rounded-lg bg-accent/20 flex items-center justify-center mb-3">
                  <FileText className="w-5 h-5 text-accent-foreground" />
                </div>
                <p className="font-semibold text-sm">Claims Register</p>
                <p className="text-xs text-muted-foreground mt-1">
                  All {claims.length} claims with deceased info, status, payout preference and waiting period flags.
                </p>
                <Button size="sm" variant="outline" className="mt-3 gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </Button>
              </CardContent>
            </Card>

            <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadRemittanceReport(remittances)}>
              <CardContent className="p-5">
                <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center mb-3">
                  <Banknote className="w-5 h-5 text-green-700" />
                </div>
                <p className="font-semibold text-sm">Remittance Report</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {remittances.length} remittance records with collected amounts, deadlines and 15-day compliance status.
                </p>
                <Button size="sm" variant="outline" className="mt-3 gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </Button>
              </CardContent>
            </Card>

            <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => downloadMemberRegister(members, payments)}>
              <CardContent className="p-5">
                <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center mb-3">
                  <Archive className="w-5 h-5 text-amber-700" />
                </div>
                <p className="font-semibold text-sm">Retention Register</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Cancelled/lapsed members subject to 5-year record retention ({retentionMembers.length} members, {retentionExpired.length} past retention).
                </p>
                <Button size="sm" variant="outline" className="mt-3 gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, color }) {
  const colors = {
    red: "bg-red-100 text-red-700",
    green: "bg-green-100 text-green-700",
    amber: "bg-amber-100 text-amber-700",
    primary: "bg-primary/10 text-primary",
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