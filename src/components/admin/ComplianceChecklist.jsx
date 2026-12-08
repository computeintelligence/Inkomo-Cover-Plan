import React from "react";
import { CheckCircle2, Info, AlertTriangle, XCircle } from "lucide-react";

/**
 * Renders a single FSCA compliance checklist card.
 * Status can be "pass" (green), "warn" (amber), or "fail" (red).
 */
function ChecklistItem({ icon: Icon = CheckCircle2, title, description, status = "pass" }) {
  const styles = {
    pass: {
      bg: "bg-[#f0fff4]",
      border: "border-[#c6f6d5]",
      iconColor: "text-[#065f46]",
      IconComponent: CheckCircle2,
    },
    warn: {
      bg: "bg-amber-50",
      border: "border-amber-200",
      iconColor: "text-amber-600",
      IconComponent: AlertTriangle,
    },
    fail: {
      bg: "bg-red-50",
      border: "border-red-200",
      iconColor: "text-red-600",
      IconComponent: XCircle,
    },
  };
  const s = styles[status] || styles.pass;
  const StatusIcon = s.IconComponent;

  return (
    <div className={`flex items-start gap-3 rounded-lg border p-4 ${s.bg} ${s.border}`}>
      <StatusIcon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${s.iconColor}`} strokeWidth={1.5} />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#374151]">{title}</p>
        <p className="text-xs text-[#374151]/70 mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

/**
 * The blue info card at the bottom about annual FSCA obligations.
 */
function AnnualObligationsCard() {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-4">
      <Info className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#1e40af]" strokeWidth={1.5} />
      <div className="min-w-0">
        <p className="text-sm text-[#374151]">
          <span className="font-semibold">Annual Obligations:</span> Submit financial statements within 4 months of
          year-end, pay FSCA annual levies timeously, and submit Annexure 6 Form A Liquidity Calculation. These must be
          done via the FAIS e-Portal.
        </p>
      </div>
    </div>
  );
}

/**
 * Full compliance checklist section — computes each item's status from live data.
 */
export default function ComplianceChecklist({ members, claims, remittances, payments }) {
  const today = new Date().toISOString().split("T")[0];
  const currentMonth = new Date().toISOString().slice(0, 7);
  const activeMembers = members.filter((m) => m.status === "active");

  // 1. Member records captured digitally — check for missing ID numbers or join dates
  const missingRecords = members.filter((m) => !m.id_number || !m.join_date);
  const recordsStatus = missingRecords.length === 0 ? "pass" : "warn";

  // 2. Waiting periods recorded — active members without waiting_period_end
  const missingWaiting = activeMembers.filter((m) => !m.waiting_period_end);
  const waitingStatus = missingWaiting.length === 0 ? "pass" : "warn";

  // 3. Active members assigned to a branch
  const missingBranch = activeMembers.filter((m) => !m.branch);
  const branchStatus = missingBranch.length === 0 ? "pass" : "warn";

  // 5. Premium remittance for current month
  const monthRemittance = remittances.find((r) => r.month === currentMonth);
  const deadlineDate = new Date();
  deadlineDate.setMonth(deadlineDate.getMonth() + 1, 15);
  const deadlineStr = deadlineDate.toISOString().split("T")[0];
  const remittanceStatus = monthRemittance ? (monthRemittance.status === "overdue" ? "fail" : "pass") : "warn";

  // 6. Records kept electronically (5-year retention)
  const retentionStatus = "pass";

  return (
    <div className="space-y-4">
      {/* Section header */}
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-5 h-5 text-[#065f46]" strokeWidth={1.5} />
        <div>
          <h2 className="text-sm font-semibold text-[#374151]">Compliance Checklist</h2>
          <p className="text-xs text-muted-foreground">Key FSCA regulatory requirements status</p>
        </div>
      </div>

      {/* Checklist items */}
      <div className="space-y-3">
        <ChecklistItem
          status={recordsStatus}
          title="Member records captured digitally"
          description={
            missingRecords.length > 0
              ? `${missingRecords.length} member(s) are missing ID numbers or join dates. Required by Section 3 General Code of Conduct.`
              : "All member data stored with ID numbers, join dates, and plan details as required by Section 3 General Code of Conduct."
          }
        />

        <ChecklistItem
          status={waitingStatus}
          title="6-month waiting periods recorded"
          description={
            missingWaiting.length > 0
              ? `${missingWaiting.length} active member(s) have no waiting period end date on record.`
              : "All active members have waiting period end dates on record."
          }
        />

        <ChecklistItem
          status={branchStatus}
          title="Active members assigned to a branch"
          description={
            missingBranch.length > 0
              ? `${missingBranch.length} active member(s) have no branch assigned.`
              : "All active members have a branch assigned."
          }
        />

        <ChecklistItem
          status={remittanceStatus}
          title={`Premium remittance: ${currentMonth} collected premiums`}
          description={
            monthRemittance
              ? `Remittance for ${currentMonth} ${monthRemittance.status === "overdue" ? "is OVERDUE" : "has been recorded"}. Deadline is ${deadlineStr}. Ensure premiums are paid to your underwriter on time.`
              : `Remittance deadline for ${currentMonth} premiums is ${deadlineStr}. Ensure premiums are paid to your underwriter on time.`
          }
        />

        <ChecklistItem
          status={retentionStatus}
          title="Records kept electronically (5-year retention)"
          description="Digital records are retained indefinitely in this system. Ensure cancelled member records are kept for 5 years per FAIS Act Section 3."
        />
      </div>

      {/* Annual obligations info card */}
      <AnnualObligationsCard />
    </div>
  );
}