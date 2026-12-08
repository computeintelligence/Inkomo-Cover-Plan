import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Filter, ListChecks } from "lucide-react";
import { formatCurrency } from "@/lib/plans";
import { BRANCHES, BRANCH_LIST } from "@/lib/branches";

const PAYMENT_TYPES = [
  { value: "monthly", label: "Monthly Premium" },
  { value: "cow_savings", label: "Cow Savings" },
  { value: "admin_fee", label: "Admin Fee" },
  { value: "addon", label: "Add-on" },
];

const TYPE_LABELS = Object.fromEntries(PAYMENT_TYPES.map((t) => [t.value, t.label]));

const STATUS_STYLE = {
  paid: "bg-green-100 text-green-800 border-green-300",
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  overdue: "bg-orange-100 text-orange-800 border-orange-300",
  failed: "bg-red-100 text-red-800 border-red-300",
};

// SA ID first 6 digits = YYMMDD
function idToDob(idNumber) {
  if (!idNumber || idNumber.length < 6) return null;
  const yy = parseInt(idNumber.slice(0, 2), 10);
  const mm = idNumber.slice(2, 4);
  const dd = idNumber.slice(4, 6);
  if (isNaN(yy)) return null;
  const fullYear = yy <= 26 ? 2000 + yy : 1900 + yy;
  return `${fullYear}-${mm}-${dd}`;
}

export default function PaymentAuditList() {
  const [branchFilter, setBranchFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [policyNumber, setPolicyNumber] = useState("");
  const [memberName, setMemberName] = useState("");
  const [dobFilter, setDobFilter] = useState("");

  const { data: members = [] } = useQuery({
    queryKey: ["all-members", "audit-list"],
    queryFn: () => db.entities.MemberProfile.list("-created_date", 500),
  });

  const { data: allPayments = [], isLoading } = useQuery({
    queryKey: ["all-payments-audit-list"],
    queryFn: () => db.entities.Payment.list("-created_date", 5000),
  });

  const profileMap = useMemo(() => {
    const m = {};
    (members || []).forEach((p) => { m[p.id] = p; });
    return m;
  }, [members]);

  const policyTerm = policyNumber.trim().toLowerCase();
  const memberTerm = memberName.trim().toLowerCase();

  const rows = useMemo(() => {
    return (allPayments || []).filter((p) => {
      const prof = p.member_profile_id ? profileMap[p.member_profile_id] : null;
      if (branchFilter !== "all" && prof?.branch !== branchFilter) return false;
      if (methodFilter !== "all" && p.type !== methodFilter) return false;
      if (policyTerm && !(prof?.account_number || "").toLowerCase().includes(policyTerm)) return false;
      if (memberTerm && !(prof?.full_name || "").toLowerCase().includes(memberTerm)) return false;
      if (dobFilter) {
        const dob = idToDob(prof?.id_number);
        if (dob !== dobFilter) return false;
      }
      return true;
    });
  }, [allPayments, profileMap, branchFilter, methodFilter, policyTerm, memberTerm, dobFilter]);

  const totalCollected = useMemo(
    () => rows.reduce((sum, p) => (p.status === "paid" || p.proof_status === "verified" ? sum + (p.amount || 0) : sum), 0),
    [rows]
  );

  const hasFilters = branchFilter !== "all" || methodFilter !== "all" || policyNumber || memberName || dobFilter;
  const clearFilters = () => {
    setBranchFilter("all"); setMethodFilter("all"); setPolicyNumber(""); setMemberName(""); setDobFilter("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ListChecks className="w-4 h-4" /> All Payments
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Filter className="w-4 h-4" /> Filters
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Select value={branchFilter} onValueChange={setBranchFilter}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Branch" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All branches</SelectItem>
              {BRANCH_LIST.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={methodFilter} onValueChange={setMethodFilter}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Payment method" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All methods</SelectItem>
              {PAYMENT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input placeholder="Policy / account number" value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} />
          <Input placeholder="Member name" value={memberName} onChange={(e) => setMemberName(e.target.value)} />
          <Input type="date" value={dobFilter} onChange={(e) => setDobFilter(e.target.value)} />
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Badge variant="secondary">{rows.length} payments</Badge>
          {hasFilters && (
            <button onClick={clearFilters} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
              Clear filters
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table className="min-w-[1000px]">
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead>Member</TableHead>
                <TableHead>Policy No.</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>DOB</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Month</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Proof</TableHead>
                <TableHead>Date Paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">Loading payments…</TableCell></TableRow>
              )}
              {!isLoading && rows.length === 0 && (
                <TableRow><TableCell colSpan={11} className="text-center text-muted-foreground py-8">No payments found</TableCell></TableRow>
              )}
              {!isLoading && rows.map((p) => {
                const prof = p.member_profile_id ? profileMap[p.member_profile_id] : null;
                const dob = idToDob(prof?.id_number);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{prof?.full_name || "—"}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{prof?.account_number || "—"}</TableCell>
                    <TableCell className="text-sm">{BRANCHES[prof?.branch]?.label || prof?.branch || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{dob ? new Date(dob).toLocaleDateString("en-ZA") : "—"}</TableCell>
                    <TableCell className="text-sm">{TYPE_LABELS[p.type] || p.type || "—"}</TableCell>
                    <TableCell className="text-sm">{p.month || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{p.reference || "—"}</TableCell>
                    <TableCell className="text-right font-medium">{formatCurrency(p.amount || 0)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={STATUS_STYLE[p.status] || ""}>{p.status || "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{p.proof_status?.replace(/_/g, " ") || "—"}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p.payment_date ? new Date(p.payment_date).toLocaleDateString("en-ZA") : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
              {!isLoading && rows.length > 0 && (
                <TableRow className="bg-muted/50 border-t-2 font-bold">
                  <TableCell colSpan={7}>TOTAL COLLECTED</TableCell>
                  <TableCell className="text-right text-green-600">{formatCurrency(totalCollected)}</TableCell>
                  <TableCell colSpan={3} className="text-xs text-muted-foreground">paid / verified only</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}