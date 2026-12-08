import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, CheckCircle2, XCircle, AlertCircle, Users, TrendingUp, ScrollText } from "lucide-react";
import { formatCurrency, getTotalMonthlyPremium, getMemberPlans } from "@/lib/plans";
import { BRANCH_LIST } from "@/lib/branches";
import PaymentAuditList from "@/components/admin/PaymentAuditList";

function getLastNMonths(n) {
  const months = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(d.toISOString().slice(0, 7));
  }
  return months;
}

function monthLabel(ym) {
  const [y, m] = ym.split("-");
  const d = new Date(parseInt(y), parseInt(m) - 1, 1);
  return d.toLocaleDateString("en-ZA", { month: "short", year: "2-digit" });
}

export default function AdminAudit() {
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");

  const { data: members = [], isLoading } = useQuery({
    queryKey: ["all-members"],
    queryFn: () => db.entities.MemberProfile.list("-created_date", 500),
  });

  const { data: allPayments = [] } = useQuery({
    queryKey: ["all-payments-audit"],
    queryFn: () => db.entities.Payment.list("-created_date", 5000),
  });

  const months = useMemo(() => getLastNMonths(6), []);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);

  const paymentLookup = useMemo(() => {
    const map = {};
    const isPaid = (pay) => pay.status === "paid" || pay.proof_status === "verified";
    const rank = (pay) => {
      if (pay.type === "monthly" && isPaid(pay)) return 4;
      if (pay.type === "monthly") return 3;
      if (isPaid(pay)) return 2;
      return 1;
    };
    allPayments.forEach((p) => {
      if (!p.member_profile_id || !p.month) return;
      if (!map[p.member_profile_id]) map[p.member_profile_id] = {};
      const existing = map[p.member_profile_id][p.month];
      if (!existing || rank(p) > rank(existing)) {
        map[p.member_profile_id][p.month] = p;
      }
    });
    return map;
  }, [allPayments]);

  const filtered = useMemo(() => activeMembers.filter((m) => {
    const matchSearch = m.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      m.phone?.includes(search) || m.account_number?.includes(search);
    const matchBranch = branchFilter === "all" || m.branch === branchFilter;
    return matchSearch && matchBranch;
  }), [activeMembers, search, branchFilter]);

  const monthlySummary = useMemo(() => months.map((ym) => {
    let expected = 0, collected = 0;
    const nonPayers = [];
    filtered.forEach((m) => {
      const joinMonth = m.join_date ? m.join_date.slice(0, 7) : null;
      if (joinMonth && ym < joinMonth) return;
      const expectedAmount = getTotalMonthlyPremium(m);
      expected += expectedAmount;
      const pay = paymentLookup[m.id]?.[ym];
      const isPaid = pay && pay.type === "monthly" && (pay.status === "paid" || pay.proof_status === "verified");
      if (isPaid) {
        collected += pay.amount;
      } else {
        nonPayers.push(m.full_name);
      }
    });
    return { month: ym, expected, collected, outstanding: expected - collected, nonPayers };
  }), [months, filtered, paymentLookup]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentSummary = monthlySummary.find((s) => s.month === currentMonth) || { expected: 0, collected: 0, nonPayers: [] };

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Users className="w-4 h-4" /> Active Members</div>
          <p className="text-2xl font-bold">{filtered.length}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><TrendingUp className="w-4 h-4" /> Expected (This Month)</div>
          <p className="text-2xl font-bold text-primary">{formatCurrency(currentSummary.expected)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><CheckCircle2 className="w-4 h-4" /> Collected (This Month)</div>
          <p className="text-2xl font-bold text-green-600">{formatCurrency(currentSummary.collected)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><AlertCircle className="w-4 h-4" /> Non-Payers (This Month)</div>
          <p className="text-2xl font-bold text-destructive">{currentSummary.nonPayers.length}</p>
        </CardContent></Card>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search members…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            {BRANCH_LIST.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Monthly Summary Table */}
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><ScrollText className="w-4 h-4" /> Monthly Collection Summary (Last 6 Months)</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="min-w-[700px]">
              <TableHeader>
                <TableRow className="bg-muted">
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Expected</TableHead>
                  <TableHead className="text-right">Collected</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="text-center">Non-Payers</TableHead>
                  <TableHead className="min-w-[250px]">Non-Payer Names</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlySummary.map((s) => (
                  <TableRow key={s.month}>
                    <TableCell className="font-medium">{monthLabel(s.month)}</TableCell>
                    <TableCell className="text-right">{formatCurrency(s.expected)}</TableCell>
                    <TableCell className="text-right text-green-600 font-medium">{formatCurrency(s.collected)}</TableCell>
                    <TableCell className="text-right text-destructive font-medium">{formatCurrency(s.outstanding)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={s.nonPayers.length === 0 ? "secondary" : "destructive"}>{s.nonPayers.length}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.nonPayers.length > 0 ? s.nonPayers.join(", ") : "—"}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/50 border-t-2 font-bold">
                  <TableCell>TOTAL (6 Months)</TableCell>
                  <TableCell className="text-right">{formatCurrency(monthlySummary.reduce((s, m) => s + m.expected, 0))}</TableCell>
                  <TableCell className="text-right text-green-600">{formatCurrency(monthlySummary.reduce((s, m) => s + m.collected, 0))}</TableCell>
                  <TableCell className="text-right text-destructive">{formatCurrency(monthlySummary.reduce((s, m) => s + m.outstanding, 0))}</TableCell>
                  <TableCell className="text-center">—</TableCell>
                  <TableCell className="text-xs text-muted-foreground">—</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Member Audit Table */}
      <Card>
        <CardHeader><CardTitle className="text-base">Active Member Payment Audit</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table className="min-w-[1100px]">
              <TableHeader>
                <TableRow className="bg-muted">
                  <TableHead>Name</TableHead>
                  <TableHead>Account #</TableHead>
                  <TableHead>Join Date</TableHead>
                  <TableHead>Plan(s)</TableHead>
                  <TableHead className="text-right">Monthly Expected</TableHead>
                  {months.map((ym) => (
                    <TableHead key={ym} className="text-center">{monthLabel(ym)}</TableHead>
                  ))}
                  <TableHead className="text-right">Total Paid (6mo)</TableHead>
                  <TableHead className="text-right">Outstanding (6mo)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m) => {
                  const joinMonth = m.join_date ? m.join_date.slice(0, 7) : null;
                  const monthlyExpected = getTotalMonthlyPremium(m);
                  let totalPaid6mo = 0, totalExpected6mo = 0;
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.full_name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{m.account_number || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {m.join_date ? new Date(m.join_date).toLocaleDateString("en-ZA") : "—"}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {getMemberPlans(m).map((p) => p.name.split("–")[0].trim()).join(", ") || "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium text-primary whitespace-nowrap">{formatCurrency(monthlyExpected)}</TableCell>
                      {months.map((ym) => {
                        const eligible = !joinMonth || ym >= joinMonth;
                        if (eligible) totalExpected6mo += monthlyExpected;
                        const pay = paymentLookup[m.id]?.[ym];
                        const isPaid = pay && pay.type === "monthly" && (pay.status === "paid" || pay.proof_status === "verified");
                        if (isPaid) {
                          totalPaid6mo += pay.amount;
                          return <TableCell key={ym} className="text-center text-green-600 font-medium text-xs whitespace-nowrap">{formatCurrency(pay.amount)}</TableCell>;
                        }
                        if (!eligible) return <TableCell key={ym} className="text-center text-muted-foreground/40 text-xs">—</TableCell>;
                        return <TableCell key={ym} className="text-center"><XCircle className="w-4 h-4 text-destructive mx-auto" /></TableCell>;
                      })}
                      <TableCell className="text-right font-medium text-green-600 whitespace-nowrap">{formatCurrency(totalPaid6mo)}</TableCell>
                      <TableCell className="text-right font-medium text-destructive whitespace-nowrap">{formatCurrency(Math.max(0, totalExpected6mo - totalPaid6mo))}</TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={8 + months.length} className="text-center text-muted-foreground py-8">No active members found</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <PaymentAuditList />
    </div>
  );
}