import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { whatsappAdmin } from "@/lib/whatsappNotify";
import { getMemberPlans, getTotalMonthlyPremium, formatCurrency } from "@/lib/plans";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { BellRing, Loader2, Search, Send } from "lucide-react";
import { toast } from "sonner";

const SETTLED_STATUSES = new Set(["paid", "verified", "pending_review"]);

const REASON_LABELS = {
  duplicate: "Already reminded today",
  opted_out: "Opted out",
  not_linked: "Not linked to WhatsApp",
  preference_off: "WhatsApp switched off in privacy centre",
  template_disabled: "Payment reminders are switched off in settings",
  notifications_disabled: "Notifications are switched off in settings",
  no_number: "No phone number",
  forbidden_branch: "Other branch",
  member_not_found: "Member not found",
};

function reasonLabel(reason) {
  if (!reason) return "Skipped";
  return REASON_LABELS[reason] || reason;
}

export default function WhatsAppReminders() {
  const queryClient = useQueryClient();
  const month = new Date().toISOString().slice(0, 7);
  const monthName = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-ZA", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const [search, setSearch] = useState("");
  const [onlyOutstanding, setOnlyOutstanding] = useState(true);
  const [onlyWhatsApp, setOnlyWhatsApp] = useState(true);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);

  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ["reminder-members"],
    queryFn: () => db.entities.MemberProfile.filter({ status: "active" }, "-created_date", 2000),
  });
  const { data: links = [] } = useQuery({
    queryKey: ["wa-links"],
    queryFn: () => db.entities.WaLink.list(null, 2000),
  });
  const { data: payments = [], isLoading: paymentsLoading } = useQuery({
    queryKey: ["reminder-payments", month],
    queryFn: () => db.entities.Payment.filter({ month }, null, 5000),
  });
  const { data: notifications = [] } = useQuery({
    queryKey: ["reminder-log", month],
    queryFn: () => db.entities.WaNotification.filter({ template_name: "premium_reminder" }, "-created_at", 1000),
    refetchInterval: 30000,
  });

  const rows = useMemo(() => {
    const linkByMember = new Map();
    links.forEach((link) => {
      if (link.member_profile_id) linkByMember.set(link.member_profile_id, link);
    });

    const settled = new Set();
    payments.forEach((payment) => {
      if (payment.proof_url || SETTLED_STATUSES.has(String(payment.status ?? ""))) {
        settled.add(payment.member_profile_id);
      }
    });

    const remindedByMember = new Map();
    notifications.forEach((row) => {
      if (row.params?.month !== monthName) return;
      if (!["sent", "queued"].includes(row.status)) return;
      const current = remindedByMember.get(row.member_profile_id);
      if (!current || new Date(row.created_at) > new Date(current.created_at)) {
        remindedByMember.set(row.member_profile_id, row);
      }
    });

    return members
      .filter((member) => getMemberPlans(member).length > 0)
      .map((member) => {
        const link = linkByMember.get(member.id) || null;
        const reminder = remindedByMember.get(member.id) || null;
        const onWhatsApp = Boolean(link?.wa_id && link.opt_in);
        const optedOut = Boolean(link && !link.opt_in);
        // Not linked yet: the reminder goes to the member's profile number.
        const profileNumber = String(member.phone || "").replace(/\D/g, "");
        return {
          member,
          wa_id: link?.wa_id || null,
          onWhatsApp,
          optedOut,
          sendable: onWhatsApp || (!optedOut && profileNumber.length >= 9),
          paid: settled.has(member.id),
          premium: getTotalMonthlyPremium(member),
          remindedAt: reminder?.sent_at || reminder?.created_at || null,
        };
      })
      .sort((a, b) => String(a.member.full_name || "").localeCompare(String(b.member.full_name || "")));
  }, [members, links, payments, notifications, monthName]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (onlyOutstanding && row.paid) return false;
      if (onlyWhatsApp && !row.onWhatsApp) return false;
      if (!term) return true;
      return (
        String(row.member.full_name || "").toLowerCase().includes(term) ||
        String(row.wa_id || "").includes(term.replace(/\D/g, ""))
      );
    });
  }, [rows, search, onlyOutstanding, onlyWhatsApp]);

  const selectableIds = useMemo(
    () => visible.filter((row) => row.sendable).map((row) => row.member.id),
    [visible],
  );
  const selectedIds = selected.filter((id) => selectableIds.includes(id));
  const allSelected = selectableIds.length > 0 && selectedIds.length === selectableIds.length;

  const toggleAll = (checked) => {
    setSelected(checked ? selectableIds : []);
  };

  const toggleOne = (memberId, checked) => {
    setSelected((current) =>
      checked ? [...new Set([...current, memberId])] : current.filter((id) => id !== memberId),
    );
  };

  const stats = useMemo(() => {
    const outstanding = rows.filter((row) => !row.paid);
    return {
      outstanding: outstanding.length,
      onWhatsApp: outstanding.filter((row) => row.onWhatsApp).length,
      reminded: rows.filter((row) => row.remindedAt).length,
    };
  }, [rows]);

  const send = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setResults(null);
    try {
      // Send in batches so "select all" works past the function's per-call limit.
      const batch = { sent: 0, queued: 0, skipped: 0, results: [] };
      for (let index = 0; index < selectedIds.length; index += 100) {
        const data = await whatsappAdmin("sendReminders", {
          member_profile_ids: selectedIds.slice(index, index + 100),
        });
        batch.sent += data.sent;
        batch.queued += data.queued;
        batch.skipped += data.skipped;
        batch.results.push(...data.results);
      }
      setResults(batch);
      if (batch.sent + batch.queued > 0) {
        toast.success(`Payment reminders sent to ${batch.sent + batch.queued} member${batch.sent + batch.queued === 1 ? "" : "s"}`);
      } else {
        toast.error("No reminder could be sent");
      }
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: ["reminder-log", month] });
      queryClient.invalidateQueries({ queryKey: ["wa-notifications"] });
    } catch (error) {
      toast.error(error.message);
    }
    setBusy(false);
  };

  const skipped = (results?.results || []).filter((row) => row.status === "skipped");
  const loading = membersLoading || paymentsLoading;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-2xl font-bold leading-tight">{stats.outstanding}</p>
            <p className="text-xs text-muted-foreground">Outstanding for {monthName}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-2xl font-bold leading-tight">{stats.onWhatsApp}</p>
            <p className="text-xs text-muted-foreground">Outstanding and on WhatsApp</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-2xl font-bold leading-tight">{stats.reminded}</p>
            <p className="text-xs text-muted-foreground">Reminded this month</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <BellRing className="w-4 h-4" /> Payment reminders
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Sends the approved premium reminder (amount, month and payment reference) to the members
            you select. Members who have not linked WhatsApp yet get it on their profile number. One
            reminder per member per day.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search member or number"
                className="h-9 pl-8 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={onlyOutstanding} onCheckedChange={setOnlyOutstanding} />
              Only outstanding
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={onlyWhatsApp} onCheckedChange={setOnlyWhatsApp} />
              Only on WhatsApp
            </label>
            <Button
              size="sm"
              className="gap-1 shrink-0"
              onClick={send}
              disabled={busy || selectedIds.length === 0}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send reminder{selectedIds.length === 1 ? "" : "s"} ({selectedIds.length})
            </Button>
          </div>

          {results && (
            <div className="rounded-lg border bg-muted/30 p-3 text-xs space-y-1">
              <p className="font-medium">
                {results.sent} sent · {results.queued} queued · {results.skipped} skipped
              </p>
              {skipped.map((row) => (
                <p key={row.member_profile_id} className="text-muted-foreground">
                  {row.name || row.member_profile_id}: {reasonLabel(row.reason)}
                </p>
              ))}
            </div>
          )}

          <div className="border rounded-lg overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      className="min-h-0"
                      checked={allSelected}
                      onCheckedChange={(checked) => toggleAll(checked === true)}
                      aria-label="Select all"
                      disabled={selectableIds.length === 0}
                    />
                  </TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Premium</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Reminder</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-6">
                      <Loader2 className="w-4 h-4 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                )}
                {!loading && visible.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-sm text-muted-foreground py-6">
                      No members match these filters.
                    </TableCell>
                  </TableRow>
                )}
                {!loading &&
                  visible.map((row) => (
                    <TableRow key={row.member.id}>
                      <TableCell>
                        <Checkbox
                          className="min-h-0"
                          checked={selectedIds.includes(row.member.id)}
                          onCheckedChange={(checked) => toggleOne(row.member.id, checked === true)}
                          disabled={!row.sendable}
                          aria-label={`Select ${row.member.full_name}`}
                        />
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{row.member.full_name || "—"}</p>
                        <p className="text-[11px] text-muted-foreground">{row.member.account_number || "—"}</p>
                      </TableCell>
                      <TableCell className="text-xs">{row.member.branch || "—"}</TableCell>
                      <TableCell className="text-xs">{formatCurrency(row.premium)}</TableCell>
                      <TableCell>
                        <Badge
                          className={`text-[10px] ${
                            row.paid ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                          }`}
                          variant="secondary"
                        >
                          {row.paid ? "Paid" : "Outstanding"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {row.wa_id ? `+${row.wa_id}` : row.sendable ? row.member.phone : "Not linked"}
                        {row.wa_id && !row.onWhatsApp && (
                          <span className="block text-[10px] text-muted-foreground">Opted out</span>
                        )}
                        {!row.wa_id && row.sendable && (
                          <span className="block text-[10px] text-muted-foreground">Not linked yet</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {row.remindedAt ? new Date(row.remindedAt).toLocaleDateString("en-ZA") : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
