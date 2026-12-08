import React, { useState, useCallback, useMemo } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";
import PopReview from "@/components/admin/PopReview";
import useSubmitGuard from "@/lib/useSubmitGuard";
import {
  Search, Phone, MapPin, CreditCard, CheckCircle2,
  PiggyBank, Building2, ArrowRightLeft, Clock, Loader2,
  Camera, Banknote, X, Download, Printer, Trash2, Pencil
} from "lucide-react";
import { downloadTablePDF } from "@/lib/usePrintPDF";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

const formatCurrency = (val) => typeof val === "number" ? `R${val.toLocaleString("en-ZA", { minimumFractionDigits: 2 })}` : "R0.00";
const formatDate = (d) => d ? new Date(d).toLocaleDateString("en-ZA") : "—";

const ALLOCATIONS = [
  { id: "plan", label: "Insurance Plan (FNB)", icon: Building2, account: "FNB: 62854137502", defaultAmount: null },
  { id: "cow_savings", label: "Cow Savings (Capitec)", icon: PiggyBank, account: "Capitec: 1660289268", defaultAmount: null },
  { id: "admin_fee", label: "R50 Registration Fee", icon: CreditCard, account: "FNB: 62854137502", defaultAmount: 50 },
];

export default function AdminPayments() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("record");

  // Count pending POPs for badge
  const { data: popCount = 0 } = useQuery({
    queryKey: ["pop-pending-count"],
    queryFn: async () => {
      const [a, b] = await Promise.all([
        db.entities.Payment.filter({ proof_status: "pending_review" }),
        db.entities.Payment.filter({ cow_proof_status: "pending_review" }),
      ]);
      const ids = new Set([...a, ...b].map((p) => p.id));
      return ids.size;
    },
    refetchInterval: 30000,
  });

  // Search
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Selected member
  const [selectedMember, setSelectedMember] = useState(null);

  // Payment form
  const [allocation, setAllocation] = useState("plan");
  const [amount, setAmount] = useState("");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [reference, setReference] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const guard = useSubmitGuard();

  // Recent payments list
  const { data: recentPayments = [], isLoading: recentLoading } = useQuery({
    queryKey: ["admin-recent-payments"],
    queryFn: async () => {
      const [list, members] = await Promise.all([
        db.entities.Payment.list("-created_date", 5000),
        db.entities.MemberProfile.list("-created_date", 500),
      ]);
      const memberMap = {};
      members.forEach((m) => {
        memberMap[m.id] = { name: m.full_name || "", phone: m.phone || "" };
      });
      return list.map((p) => ({
        ...p,
        memberName: memberMap[p.member_profile_id]?.name || "",
        memberPhone: memberMap[p.member_profile_id]?.phone || "",
      }));
    },
  });

  const createPayment = useMutation({
    mutationFn: async (data) => {
      const payment = await db.entities.Payment.create(data);
      // If cow savings payment marked as paid, update the SavingsAccount balance
      if (allocation === "cow_savings" && data.status === "paid") {
        try {
          const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: data.member_profile_id });
          if (accounts.length > 0) {
            const acc = accounts[0];
            await db.entities.SavingsAccount.update(acc.id, { balance: (acc.balance || 0) + data.amount });
          } else if (selectedMember) {
            await db.entities.SavingsAccount.create({
              member_profile_id: data.member_profile_id,
              member_name: selectedMember.full_name || "",
              member_phone: selectedMember.phone || "",
              branch: selectedMember.branch,
              balance: data.amount,
              status: "active",
              account_number: `SAV${Date.now()}`.slice(0, 12),
            });
          }
        } catch (err) {
          // The payment is already saved; never make the form look failed (that caused duplicate saves)
          console.error("Cow savings balance update failed", err);
        }
      }
      return payment;
    },
    onError: () => guard.release(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-recent-payments"] });
      queryClient.invalidateQueries({ queryKey: ["member-payments", selectedMember?.id] });
      queryClient.invalidateQueries({ queryKey: ["savings-account", selectedMember?.id] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["payments", selectedMember?.id] });
      resetForm();
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 3000);
    },
  });

  const resetForm = () => {
    setAmount("");
    setProofUrl("");
    setReference("");
    setPaymentDate(new Date().toISOString().split("T")[0]);
  };

  const handleSearch = useCallback(async () => {
    if (!search.trim()) return;
    setSearching(true);
    try {
      const results = await db.entities.MemberProfile.filter({
        $or: [
          { full_name: { $regex: search, $options: "i" } },
          { phone: { $regex: search, $options: "i" } },
          { account_number: { $regex: search, $options: "i" } },
        ],
      });
      setSearchResults(results);
    } catch { /* ignore */ }
    setSearching(false);
  }, [search]);

  const selectMember = (member) => {
    setSelectedMember(member);
    setSearchResults([]);
    setSearch("");
    setReference(member.full_name || "");
    if (allocation === "plan") {
      const premium = getTotalMonthlyPremium(member);
      if (premium) setAmount(String(premium));
    }
    if (allocation === "admin_fee") setAmount("50");
  };

  const expectedMonthly = selectedMember ? getTotalMonthlyPremium(selectedMember) : 0;
  const activePlans = selectedMember ? getMemberPlans(selectedMember) : [];

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await db.integrations.Core.UploadFile({ file, bucket: "payment-proofs" });
      setProofUrl(file_url);
    } catch (err) {
      alert("Upload failed: " + (err?.message || "Please try again."));
    } finally {
      setUploading(false);
    }
  };

  const handleAllocationChange = (val) => {
    setAllocation(val);
    const alloc = ALLOCATIONS.find((a) => a.id === val);
    if (alloc?.defaultAmount) {
      setAmount(String(alloc.defaultAmount));
    } else if (val === "plan" && expectedMonthly) {
      setAmount(String(expectedMonthly));
    } else {
      setAmount("");
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedMember || !amount) return;
    if (!guard.start()) return;
    const isPlan = allocation === "plan";
    const isAdminFee = allocation === "admin_fee";
    const isCow = allocation === "cow_savings";
    createPayment.mutate({
      member_profile_id: selectedMember.id,
      month,
      amount: parseFloat(amount),
      reference: reference || selectedMember.full_name,
      payment_date: paymentDate,
      status: "paid",
      type: isAdminFee ? "admin_fee" : isCow ? "cow_savings" : "monthly",
      proof_url: isPlan ? (proofUrl || "") : "",
      proof_status: isPlan ? (proofUrl ? "verified" : "not_submitted") : "not_submitted",
      cow_proof_url: isCow ? (proofUrl || "") : "",
      cow_proof_status: isCow ? "verified" : "not_submitted",
    });
  };

  const clearMember = () => {
    setSelectedMember(null);
    resetForm();
  };

  const allocationInfo = ALLOCATIONS.find((a) => a.id === allocation);

  const reportMonthOptions = React.useMemo(() => {
    const months = [...new Set(recentPayments.map((p) => p.month).filter(Boolean))].sort().reverse();
    return [{ value: "all", label: "All Months" }, ...months.map((m) => ({ value: m, label: m }))];
  }, [recentPayments]);

  const [reportMonth, setReportMonth] = useState("all");
  const [showMonthSelect, setShowMonthSelect] = useState(false);

  // Edit / Delete transaction state
  const [editPayment, setEditPayment] = useState(null);
  const [editAmount, setEditAmount] = useState("");
  const [editMonth, setEditMonth] = useState("");
  const [editReference, setEditReference] = useState("");
  const [editPaymentDate, setEditPaymentDate] = useState("");
  const [editStatus, setEditStatus] = useState("paid");

  const deletePayment = useMutation({
    mutationFn: async (payment) => {
      // Reverse cow savings balance if it was a verified cow payment
      const isCow = payment.type === "cow_savings" || (payment.cow_proof_url && payment.cow_proof_url !== "") || payment.cow_proof_status === "verified";
      if (isCow && payment.cow_proof_status === "verified") {
        const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: payment.member_profile_id });
        if (accounts.length > 0) {
          const acc = accounts[0];
          await db.entities.SavingsAccount.update(acc.id, { balance: Math.max(0, (acc.balance || 0) - (payment.amount || 0)) });
        }
      }
      await db.entities.Payment.delete(payment.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-recent-payments"] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
    },
  });

  const saveEdit = useMutation({
    mutationFn: async (payment) => {
      const oldAmount = payment.amount || 0;
      const newAmount = parseFloat(editAmount) || 0;
      const isCow = payment.type === "cow_savings" || (payment.cow_proof_url && payment.cow_proof_url !== "") || payment.cow_proof_status === "verified";
      // If cow savings and amount changed, adjust balance by the difference
      if (isCow && payment.cow_proof_status === "verified" && newAmount !== oldAmount) {
        const accounts = await db.entities.SavingsAccount.filter({ member_profile_id: payment.member_profile_id });
        if (accounts.length > 0) {
          const acc = accounts[0];
          await db.entities.SavingsAccount.update(acc.id, { balance: Math.max(0, (acc.balance || 0) + (newAmount - oldAmount)) });
        }
      }
      return db.entities.Payment.update(payment.id, {
        amount: newAmount,
        month: editMonth,
        reference: editReference,
        payment_date: editPaymentDate,
        status: editStatus,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-recent-payments"] });
      queryClient.invalidateQueries({ queryKey: ["all-savings-accounts"] });
      setEditPayment(null);
    },
  });

  const openEditDialog = (p) => {
    setEditPayment(p);
    setEditAmount(String(p.amount || ""));
    setEditMonth(p.month || "");
    setEditReference(p.reference || "");
    setEditPaymentDate(p.payment_date || "");
    setEditStatus(p.status || "paid");
  };

  const filteredReportPayments = reportMonth === "all"
    ? recentPayments
    : recentPayments.filter((p) => p.month === reportMonth);

  const reportTotals = {
    totalAmount: filteredReportPayments.reduce((sum, p) => sum + (p.amount || 0), 0),
    payingClients: new Set(filteredReportPayments.map((p) => p.member_profile_id)).size,
  };

  const buildReportData = () => {
    const columns = ["Member", "Phone", "Allocation", "Amount", "Month", "Date", "Reference", "Status"];
    const rows = filteredReportPayments.map((p) => {
      const isCow = p.type === "cow_savings" || (p.cow_proof_url && p.cow_proof_url !== "") || p.cow_proof_status === "verified";
      const isAdminFee = p.type === "admin_fee";
      const allocLabel = isAdminFee ? "Reg Fee" : isCow ? "Cow Savings" : "Plan";
      return [
        p.memberName || "—",
        p.memberPhone || "—",
        allocLabel,
        formatCurrency(p.amount),
        p.month || "—",
        p.payment_date ? formatDate(p.payment_date) : "—",
        p.reference || "—",
        p.status === "paid" ? "Paid" : "Pending",
      ];
    });
    return { columns, rows };
  };

  const handleDownloadPDF = () => {
    const { columns, rows } = buildReportData();
    downloadTablePDF({
      title: "Office Payments Report",
      subtitle: reportMonth === "all"
        ? `${rows.length} payment(s) — All Months · Total: ${formatCurrency(reportTotals.totalAmount)} · Paying Clients: ${reportTotals.payingClients}`
        : `${rows.length} payment(s) — ${reportMonth} · Total: ${formatCurrency(reportTotals.totalAmount)} · Paying Clients: ${reportTotals.payingClients}`,
      filename: `office-payments-report-${reportMonth === "all" ? new Date().toISOString().slice(0, 10) : reportMonth}`,
      columns,
      rows,
    });
  };

  const handlePrint = () => {
    const { columns, rows } = buildReportData();
    const printWin = window.open("", "_blank");
    const html = `<html><head><title>Office Payments Report</title><style>
      body { font-family: Arial, sans-serif; margin: 24px; }
      h1 { color: #21553d; font-size: 18px; }
      .meta { color: #666; font-size: 12px; margin-bottom: 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { background: #21533d; color: #fff; padding: 6px 8px; text-align: left; }
      td { padding: 6px 8px; border-bottom: 1px solid #ddd; }
    </style></head><body>
      <h1>Inkomo Cover Plan — Office Payments Report</h1>
      <div class="meta">Generated: ${new Date().toLocaleString("en-ZA")} · ${rows.length} record(s)${reportMonth !== "all" ? ` · ${reportMonth}` : ""}</div>
      <table><thead><tr>${columns.map(c => `<th>${c}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <div style="margin-top:20px;display:flex;gap:40px;">
        <div style="border:1px solid #21553d;border-radius:8px;padding:12px 20px;background:#f0f5f1;">
          <div style="color:#666;font-size:12px;">Total Amount Received</div>
          <div style="color:#21553d;font-size:22px;font-weight:bold;">${formatCurrency(reportTotals.totalAmount)}</div>
        </div>
        <div style="border:1px solid #e0a82e;border-radius:8px;padding:12px 20px;background:#fdf6e8;">
          <div style="color:#666;font-size:12px;">Paying Clients</div>
          <div style="color:#b8860b;font-size:22px;font-weight:bold;">${reportTotals.payingClients}</div>
        </div>
      </div>
    </body></html>`;
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Payments</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Record office payments or review member-submitted proof of payments.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b">
        <button
          onClick={() => setActiveTab("record")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "record"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Record Office Payment
        </button>
        <button
          onClick={() => setActiveTab("review")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "review"
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Review Proof of Payment
          {popCount > 0 && (
            <span className="bg-amber-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
              {popCount}
            </span>
          )}
        </button>
      </div>

      {/* Review Tab */}
      {activeTab === "review" && <PopReview />}

      {/* Record Tab */}
      {activeTab === "record" && (
        <>
          {/* Step 1: Search Member */}
          {!selectedMember && (
            <Card>
              <CardHeader><CardTitle className="text-base">Find Member</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    placeholder="Search by name, phone or account number…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    className="h-10"
                  />
                  <Button onClick={handleSearch} disabled={searching}>
                    {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  </Button>
                </div>

                {searchResults.length > 0 && (
                  <div className="space-y-1 border rounded-lg divide-y max-h-72 overflow-y-auto">
                    {searchResults.map((m) => {
                      const plans = getMemberPlans(m);
                      const plansStr = plans.length ? plans.map((p) => p.name.split("–")[0].trim()).join(", ") : "No plan";
                      return (
                        <button
                          key={m.id}
                          onClick={() => selectMember(m)}
                          className="w-full text-left px-4 py-3 hover:bg-muted transition-colors"
                        >
                          <p className="font-medium text-sm">{m.full_name}</p>
                          <div className="flex gap-4 mt-0.5 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Phone className="w-3 h-3" /> {m.phone}</span>
                            <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {m.branch?.replace("_", " ")}</span>
                            <span>{plansStr}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchResults.length === 0 && search && !searching && (
                  <p className="text-sm text-muted-foreground text-center py-6">No members found for &ldquo;{search}&rdquo;</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Step 2: Payment Form */}
          {selectedMember && (
            <div className="grid gap-6 lg:grid-cols-5">
              <Card className="lg:col-span-2 h-fit">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-base">{selectedMember.full_name}</p>
                      <p className="text-sm text-muted-foreground">{selectedMember.phone}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        <MapPin className="w-3 h-3 inline mr-1" />
                        {selectedMember.branch?.replace(/_/g, " ")}
                        {selectedMember.account_number ? ` · Acc: ${selectedMember.account_number}` : ""}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={clearMember} className="h-8 w-8">
                      <X className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="border-t pt-2">
                    <p className="text-xs text-muted-foreground mb-1.5">Active Plans</p>
                    {activePlans.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No active plans</p>
                    ) : (
                      <div className="space-y-1">
                        {activePlans.map((p) => (
                          <div key={p.id} className="flex items-center justify-between text-sm">
                            <span>{p.name}</span>
                            <span className="font-medium">{formatCurrency(p.price)}</span>
                          </div>
                        ))}
                        {selectedMember.grocery_addon && (
                          <div className="flex items-center justify-between text-sm">
                            <span>Grocery Add-on</span><span className="font-medium">R45</span>
                          </div>
                        )}
                        {selectedMember.goat_addon && (
                          <div className="flex items-center justify-between text-sm">
                            <span>Goat Add-on</span><span className="font-medium">R35</span>
                          </div>
                        )}
                        <div className="border-t pt-1 mt-1 flex items-center justify-between font-semibold text-sm text-primary">
                          <span>Monthly Premium</span>
                          <span>{formatCurrency(expectedMonthly)}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedMember.cow_savings && (
                    <div className="border-t pt-2">
                      <p className="text-xs text-muted-foreground">Cow Savings</p>
                      <p className="text-sm font-medium">{formatCurrency(selectedMember.cow_savings_amount || 0)} / month</p>
                    </div>
                  )}

                  <div className="border-t pt-2">
                    <p className="text-xs text-muted-foreground">Account Status</p>
                    <Badge className={
                      selectedMember.status === "active" ? "bg-green-100 text-green-700" :
                      selectedMember.status === "pending" ? "bg-amber-100 text-amber-700" :
                      "bg-muted text-muted-foreground"
                    } variant="outline">
                      {selectedMember.status}
                    </Badge>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-3">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Banknote className="w-5 h-5 text-primary" />
                    Record Cash Payment
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <Label className="text-xs">Allocate Payment To *</Label>
                      <Select value={allocation} onValueChange={handleAllocationChange}>
                        <SelectTrigger className="h-10 mt-1.5">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ALLOCATIONS.map((a) => {
                            const Icon = a.icon;
                            return (
                              <SelectItem key={a.id} value={a.id}>
                                <span className="flex items-center gap-2">
                                  <Icon className="w-4 h-4" /> {a.label}
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      {allocationInfo && allocationInfo.id !== "admin_fee" && (
                        <p className="text-[11px] text-muted-foreground mt-1">
                          Pay into: <strong>{allocationInfo.account}</strong>
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs">Month *</Label>
                        <Input type="month" className="h-10 mt-1" required value={month} onChange={(e) => setMonth(e.target.value)} />
                      </div>
                      <div>
                        <Label className="text-xs">
                          Amount (R) *
                          {allocation === "plan" && expectedMonthly > 0 && (
                            <button type="button" onClick={() => setAmount(String(expectedMonthly))}
                              className="ml-2 text-[10px] text-primary underline">
                              Set {formatCurrency(expectedMonthly)}
                            </button>
                          )}
                        </Label>
                        <Input type="number" className="h-10 mt-1" required
                          placeholder={allocation === "plan" ? formatCurrency(expectedMonthly) : "0.00"}
                          value={amount} onChange={(e) => setAmount(e.target.value)} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs">Payment Date</Label>
                        <Input type="date" className="h-10 mt-1" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
                      </div>
                      <div>
                        <Label className="text-xs">Reference</Label>
                        <Input className="h-10 mt-1" placeholder="Optional reference"
                          value={reference} onChange={(e) => setReference(e.target.value)} />
                      </div>
                    </div>

                    <div>
                      <Label className="text-xs">Proof of Payment (optional)</Label>
                      <label className={`mt-1.5 flex items-center gap-3 px-4 py-3 rounded-lg border border-dashed cursor-pointer transition-colors
                        ${proofUrl ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:bg-muted"}`}>
                        {uploading ? (
                          <><Loader2 className="w-4 h-4 animate-spin text-primary" /><span className="text-xs text-muted-foreground">Uploading…</span></>
                        ) : proofUrl ? (
                          <><CheckCircle2 className="w-4 h-4 text-primary" /><span className="text-xs text-primary font-medium">Proof uploaded ✓</span></>
                        ) : (
                          <><Camera className="w-4 h-4 text-muted-foreground" /><span className="text-xs text-muted-foreground">Tap to upload camera photo or PDF</span></>
                        )}
                        <input type="file" className="hidden" accept="image/*,.pdf" onChange={handleFileUpload} />
                      </label>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <Button type="button" variant="outline" className="flex-1 h-10" onClick={clearMember}>Cancel</Button>
                      <Button type="submit" className="flex-1 h-10 gap-2"
                        disabled={!amount || createPayment.isPending || uploading}>
                        {createPayment.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightLeft className="w-4 h-4" />}
                        Record as Paid
                      </Button>
                    </div>

                    {submitted && (
                      <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-2.5 text-sm text-green-700">
                        <CheckCircle2 className="w-4 h-4" /> Payment recorded successfully!
                      </div>
                    )}
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Recent Payments Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="w-4 h-4" /> Recent Office Payments
                </CardTitle>
                {recentPayments.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Select value={reportMonth} onValueChange={setReportMonth}>
                      <SelectTrigger className="h-8 w-[150px] text-xs">
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {reportMonthOptions.map((m) => (
                          <SelectItem key={m.value} value={m.value} className="text-xs">
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={handlePrint}>
                      <Printer className="w-3.5 h-3.5" /> Print
                    </Button>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={handleDownloadPDF}>
                      <Download className="w-3.5 h-3.5" /> PDF
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {recentLoading ? (
                <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              ) : recentPayments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No payments recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="pb-2 font-medium">Member</th>
                        <th className="pb-2 font-medium">Allocation</th>
                        <th className="pb-2 font-medium">Amount</th>
                        <th className="pb-2 font-medium">Month</th>
                        <th className="pb-2 font-medium hidden sm:table-cell">Date</th>
                        <th className="pb-2 font-medium hidden md:table-cell">Ref</th>
                        <th className="pb-2 font-medium">Status</th>
                        <th className="pb-2 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReportPayments.map((p) => {
                        const isCow = p.type === "cow_savings" || (p.cow_proof_url && p.cow_proof_url !== "") || p.cow_proof_status === "verified";
                        const isAdminFee = p.type === "admin_fee";
                        const allocLabel = isAdminFee ? "Reg Fee" : isCow ? "Cow Savings" : "Plan";
                        const AllocIcon = isAdminFee ? CreditCard : isCow ? PiggyBank : Building2;
                        const statusLabel = p.status === "paid" ? "Paid" : "Pending";
                        const statusCls = p.status === "paid" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700";
                        return (
                          <tr key={p.id} className="border-b last:border-0 hover:bg-muted/40">
                            <td className="py-2.5">
                              <p className="font-medium">{p.memberName || "—"}</p>
                              {p.memberPhone && <p className="text-xs text-muted-foreground">{p.memberPhone}</p>}
                            </td>
                            <td className="py-2.5">
                              <span className="flex items-center gap-1 text-xs"><AllocIcon className="w-3 h-3" /> {allocLabel}</span>
                            </td>
                            <td className="py-2.5 font-medium">{formatCurrency(p.amount)}</td>
                            <td className="py-2.5 text-xs">{p.month || "—"}</td>
                            <td className="py-2.5 text-xs hidden sm:table-cell">{p.payment_date ? formatDate(p.payment_date) : "—"}</td>
                            <td className="py-2.5 text-xs hidden md:table-cell max-w-[80px] truncate">{p.reference || "—"}</td>
                            <td className="py-2.5"><Badge className={statusCls} variant="outline">{statusLabel}</Badge></td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => openEditDialog(p)}
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => {
                                    if (window.confirm(`Delete payment of ${formatCurrency(p.amount)} for ${p.memberName || "this member"}?`)) {
                                      deletePayment.mutate(p);
                                    }
                                  }}
                                  disabled={deletePayment.isPending}
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border bg-primary/5 p-4">
                      <p className="text-xs text-muted-foreground">Total Amount Received</p>
                      <p className="text-2xl font-bold text-primary mt-1">
                        {formatCurrency(filteredReportPayments.reduce((sum, p) => sum + (p.amount || 0), 0))}
                      </p>
                    </div>
                    <div className="rounded-lg border bg-accent/5 p-4">
                      <p className="text-xs text-muted-foreground">Paying Clients</p>
                      <p className="text-2xl font-bold text-accent mt-1">
                        {new Set(filteredReportPayments.map((p) => p.member_profile_id)).size}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </>
          )}

          {/* Edit Payment Dialog */}
          <Dialog open={!!editPayment} onOpenChange={(open) => !open && setEditPayment(null)}>
          <DialogContent className="max-w-sm">
          <DialogHeader>
           <DialogTitle>Edit Payment</DialogTitle>
          </DialogHeader>
          {editPayment && (
           <div className="space-y-3 text-sm">
             <p className="text-muted-foreground">
               Member: <strong>{editPayment.memberName || "—"}</strong>
             </p>
             <div className="grid grid-cols-2 gap-3">
               <div>
                 <Label className="text-xs">Amount (R)</Label>
                 <Input type="number" className="h-9 mt-1" value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
               </div>
               <div>
                 <Label className="text-xs">Month</Label>
                 <Input type="month" className="h-9 mt-1" value={editMonth} onChange={(e) => setEditMonth(e.target.value)} />
               </div>
             </div>
             <div className="grid grid-cols-2 gap-3">
               <div>
                 <Label className="text-xs">Payment Date</Label>
                 <Input type="date" className="h-9 mt-1" value={editPaymentDate} onChange={(e) => setEditPaymentDate(e.target.value)} />
               </div>
               <div>
                 <Label className="text-xs">Status</Label>
                 <Select value={editStatus} onValueChange={setEditStatus}>
                   <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                   <SelectContent>
                     <SelectItem value="paid">Paid</SelectItem>
                     <SelectItem value="pending">Pending</SelectItem>
                   </SelectContent>
                 </Select>
               </div>
             </div>
             <div>
               <Label className="text-xs">Reference</Label>
               <Input className="h-9 mt-1" value={editReference} onChange={(e) => setEditReference(e.target.value)} />
             </div>
             <div className="flex gap-2 pt-1">
               <Button variant="outline" className="flex-1" onClick={() => setEditPayment(null)}>Cancel</Button>
               <Button
                 className="flex-1 gap-1.5"
                 disabled={saveEdit.isPending || !editAmount}
                 onClick={() => saveEdit.mutate(editPayment)}
               >
                 {saveEdit.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                 Save Changes
               </Button>
             </div>
           </div>
          )}
          </DialogContent>
          </Dialog>
          </div>
          );
          }