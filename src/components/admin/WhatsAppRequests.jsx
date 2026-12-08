import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { db } from "@/api/supabaseClient";
import { PLANS } from "@/lib/plans";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, Inbox, Loader2 } from "lucide-react";

// Every write the chatbot performs is audited as whatsapp_<action>. This map is
// the readable form of those actions: which group a request belongs to, how it
// reads in the feed and where staff handle it.
const REQUESTS = {
  whatsapp_register_member: { group: "Registrations", title: "New registration", link: "/admin/members", status: "Registered" },
  whatsapp_link_number: { group: "Account", title: "Number linked", link: "/admin/members" },
  whatsapp_unlink_number: { group: "Account", title: "Number unlinked", link: "/admin/members" },
  whatsapp_submit_payment_proof: { group: "Payments", title: "Proof of payment", link: "/admin/payments" },
  whatsapp_submit_claim: { group: "Claims", title: "Claim submitted", link: "/admin/claims" },
  whatsapp_create_cow_order: { group: "Cow shop", title: "Cow order", link: "/admin/inventory" },
  whatsapp_create_cow_credit_request: { group: "Cow shop", title: "Credit request", link: "/admin/inventory" },
  whatsapp_add_beneficiary: { group: "Beneficiaries", title: "Beneficiary added", link: "/admin/beneficiaries", status: "Added" },
  whatsapp_remove_beneficiary: { group: "Beneficiaries", title: "Beneficiary removed", link: "/admin/beneficiaries", status: "Removed" },
  whatsapp_create_popia_request: { group: "Privacy", title: "Privacy request", link: "/admin/popia" },
  whatsapp_message_to_admin: { group: "Messages", title: "Message to admin", status: "Sent to staff" },
  whatsapp_record_consent: { group: "Consent", title: "Consent accepted", status: "Accepted" },
  whatsapp_withdraw_consent: { group: "Consent", title: "Consent withdrawn", status: "Withdrawn" },
  whatsapp_update_communication_preferences: { group: "Consent", title: "Preferences updated" },
};

const ACTIONS = Object.keys(REQUESTS);

const STATUS_COLORS = {
  registered: "bg-green-100 text-green-700",
  approved: "bg-green-100 text-green-700",
  verified: "bg-green-100 text-green-700",
  collected: "bg-green-100 text-green-700",
  added: "bg-green-100 text-green-700",
  accepted: "bg-green-100 text-green-700",
  pending: "bg-amber-100 text-amber-700",
  pending_review: "bg-amber-100 text-amber-700",
  submitted: "bg-blue-100 text-blue-700",
  sent: "bg-blue-100 text-blue-700",
  sent_to_staff: "bg-blue-100 text-blue-700",
  removed: "bg-muted text-muted-foreground",
  withdrawn: "bg-muted text-muted-foreground",
  rejected: "bg-red-100 text-red-700",
  declined: "bg-red-100 text-red-700",
  cancelled: "bg-red-100 text-red-700",
  not_submitted: "bg-muted text-muted-foreground",
};

function parseValue(raw) {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function money(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? `R${amount.toLocaleString("en-ZA")}` : "";
}

function monthLabel(value) {
  if (!/^\d{4}-\d{2}$/.test(String(value ?? ""))) return "";
  const [year, month] = value.split("-");
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-ZA", {
    month: "short",
    year: "numeric",
  });
}

function detailOf(action, value) {
  switch (action) {
    case "whatsapp_register_member":
      return [
        value.branch ? value.branch.charAt(0).toUpperCase() + value.branch.slice(1) : "",
        PLANS[value.plan]?.name || "",
      ].filter(Boolean).join(" · ");
    case "whatsapp_submit_payment_proof":
      return [
        value.type === "cow_savings" ? "Cow savings" : "Plan premium",
        monthLabel(value.month),
        money(value.amount),
      ].filter(Boolean).join(" · ");
    case "whatsapp_submit_claim":
      return [
        value.waiting_period_flag ? "Inside waiting period" : "Outside waiting period",
        value.payment_preference === "monetary" ? "Cash payout" : "Service provider",
      ].filter(Boolean).join(" · ");
    case "whatsapp_create_cow_order":
      return [value.item_name, money(value.amount)].filter(Boolean).join(" · ");
    case "whatsapp_create_cow_credit_request":
      return [
        value.item_name,
        money(value.item_price),
        value.shortfall ? `shortfall ${money(value.shortfall)}` : "",
      ].filter(Boolean).join(" · ");
    case "whatsapp_add_beneficiary":
      return value.relationship || "";
    case "whatsapp_create_popia_request":
      return String(value.type || "").replace(/_/g, " ");
    default:
      return "";
  }
}

function statusLabel(status) {
  return String(status || "").replace(/_/g, " ");
}

export default function WhatsAppRequests({ members = [] }) {
  const [group, setGroup] = useState("All");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["wa-requests"],
    queryFn: () => db.entities.PopiaAuditLog.filter({ action: ACTIONS }, "-created_date", 300),
    refetchInterval: 30000,
  });

  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  const parsed = useMemo(
    () => logs.map((log) => ({ log, value: parseValue(log.new_value) })),
    [logs],
  );

  const idsOf = (action, key) => [
    ...new Set(
      parsed
        .filter((row) => row.log.action === action)
        .map((row) => row.value[key])
        .filter(Boolean),
    ),
  ];

  const claimIds = idsOf("whatsapp_submit_claim", "claim_id");
  const orderIds = idsOf("whatsapp_create_cow_order", "order_id");
  const creditIds = idsOf("whatsapp_create_cow_credit_request", "request_id");
  const popiaIds = idsOf("whatsapp_create_popia_request", "request_id");
  const paymentMemberIds = [
    ...new Set(
      parsed
        .filter((row) => row.log.action === "whatsapp_submit_payment_proof")
        .map((row) => row.log.entity_id)
        .filter(Boolean),
    ),
  ];

  const { data: claims = [] } = useQuery({
    queryKey: ["wa-request-claims", claimIds],
    queryFn: () => db.entities.Claim.filter({ id: claimIds }),
    enabled: claimIds.length > 0,
  });
  const { data: orders = [] } = useQuery({
    queryKey: ["wa-request-orders", orderIds],
    queryFn: () => db.entities.CowOrder.filter({ id: orderIds }),
    enabled: orderIds.length > 0,
  });
  const { data: credits = [] } = useQuery({
    queryKey: ["wa-request-credits", creditIds],
    queryFn: () => db.entities.CowCreditRequest.filter({ id: creditIds }),
    enabled: creditIds.length > 0,
  });
  const { data: popiaRequests = [] } = useQuery({
    queryKey: ["wa-request-popia", popiaIds],
    queryFn: () => db.entities.PopiaRequest.filter({ id: popiaIds }),
    enabled: popiaIds.length > 0,
  });
  const { data: payments = [] } = useQuery({
    queryKey: ["wa-request-payments", paymentMemberIds],
    queryFn: () => db.entities.Payment.filter({ member_profile_id: paymentMemberIds }, "-created_date", 2000),
    enabled: paymentMemberIds.length > 0,
  });

  const liveStatus = useMemo(() => {
    const claimById = new Map(claims.map((row) => [row.id, row.status]));
    const orderById = new Map(orders.map((row) => [row.id, row.status]));
    const creditById = new Map(credits.map((row) => [row.id, row.status]));
    const popiaById = new Map(popiaRequests.map((row) => [row.id, row.status]));
    const paymentByKey = new Map();
    payments.forEach((row) => {
      const key = `${row.member_profile_id}|${row.month}|${row.type}`;
      if (!paymentByKey.has(key)) paymentByKey.set(key, row);
    });

    return (action, entityId, value) => {
      switch (action) {
        case "whatsapp_submit_claim":
          return claimById.get(value.claim_id) || "submitted";
        case "whatsapp_create_cow_order":
          return orderById.get(value.order_id) || "pending";
        case "whatsapp_create_cow_credit_request":
          return creditById.get(value.request_id) || "pending";
        case "whatsapp_create_popia_request":
          return popiaById.get(value.request_id) || "submitted";
        case "whatsapp_submit_payment_proof": {
          const payment = paymentByKey.get(`${entityId}|${value.month}|${value.type}`);
          return value.type === "cow_savings" ? payment?.cow_proof_status : payment?.proof_status;
        }
        default:
          return null;
      }
    };
  }, [claims, orders, credits, popiaRequests, payments]);

  const requests = useMemo(
    () =>
      parsed
        .map(({ log, value }) => {
          const meta = REQUESTS[log.action];
          if (!meta) return null;
          const member = memberById.get(log.entity_id);
          return {
            id: log.id,
            group: meta.group,
            title: meta.title,
            detail: detailOf(log.action, value),
            memberName: member?.full_name || log.user_email || "Unknown member",
            memberPhone: member?.phone || log.user_email || "",
            status: liveStatus(log.action, log.entity_id, value) || meta.status || "",
            when: log.created_date,
            link: meta.link || null,
          };
        })
        .filter(Boolean),
    [parsed, memberById, liveStatus],
  );

  const groups = useMemo(() => {
    const counts = new Map();
    requests.forEach((row) => counts.set(row.group, (counts.get(row.group) || 0) + 1));
    return [
      { name: "All", count: requests.length },
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count })),
    ];
  }, [requests]);

  const visible = useMemo(
    () => (group === "All" ? requests : requests.filter((row) => row.group === group)),
    [requests, group],
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Inbox className="w-4 h-4" /> Chatbot requests ({requests.length})
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Registrations, payments, claims, cow shop orders and every other request members made on WhatsApp.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {groups.map(({ name, count }) => (
            <Button
              key={name}
              size="sm"
              variant={group === name ? "default" : "outline"}
              className="h-7 text-xs"
              onClick={() => setGroup(name)}
            >
              {name} ({count})
            </Button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>When</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6">
                    <Loader2 className="w-4 h-4 animate-spin inline text-muted-foreground" />
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-6">
                    No chatbot requests yet.
                  </TableCell>
                </TableRow>
              )}
              {visible.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="align-top">
                    <p className="text-xs font-medium">{row.title}</p>
                    {row.detail && <p className="text-[11px] text-muted-foreground">{row.detail}</p>}
                  </TableCell>
                  <TableCell className="align-top">
                    <p className="text-xs">{row.memberName}</p>
                    {row.memberPhone && row.memberPhone !== row.memberName && (
                      <p className="text-[11px] text-muted-foreground">{row.memberPhone}</p>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {row.status ? (
                      <Badge
                        variant="secondary"
                        className={`text-[10px] capitalize ${
                          STATUS_COLORS[String(row.status).toLowerCase().replace(/\s+/g, "_")] || ""
                        }`}
                      >
                        {statusLabel(row.status)}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(row.when).toLocaleString("en-ZA")}
                  </TableCell>
                  <TableCell className="align-top text-right">
                    {row.link && (
                      <Button asChild size="sm" variant="ghost" className="h-7 gap-1 text-xs">
                        <Link to={row.link}>
                          Open <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
