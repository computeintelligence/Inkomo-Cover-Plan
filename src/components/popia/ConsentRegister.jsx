import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Search, Download, Loader2 } from "lucide-react";

const fmt = (d) => (d ? new Date(d).toLocaleString("en-ZA") : "—");

export default function ConsentRegister() {
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data: consents = [], isLoading } = useQuery({
    queryKey: ["popia-consents"],
    queryFn: () => db.entities.PopiaConsent.list("-created_date", 500),
  });

  const filtered = useMemo(() => {
    return consents.filter((c) => {
      if (branch !== "all" && c.branch !== branch) return false;
      if (search && !`${c.member_name} ${c.member_phone}`.toLowerCase().includes(search.toLowerCase())) return false;
      const d = c.accepted_at || c.created_date;
      if (from && d && new Date(d) < new Date(from)) return false;
      if (to && d && new Date(d) > new Date(to + "T23:59:59")) return false;
      return true;
    });
  }, [consents, search, branch, from, to]);

  const exportCSV = () => {
    const rows = [
      ["Member", "Phone", "Branch", "Read Policy", "Processing", "Communication", "Status", "Policy Version", "Accepted At", "IP", "Device"],
      ...filtered.map((c) => [
        c.member_name || "", c.member_phone || "", c.branch || "",
        c.read_privacy_policy ? "Yes" : "No",
        c.consent_processing ? "Yes" : "No",
        c.consent_communication ? "Yes" : "No",
        c.status, c.policy_version || "", fmt(c.accepted_at || c.created_date),
        c.ip_address || "", c.device || "",
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `popia-consent-register-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadConsentPDF = (c) => {
    const win = window.open("", "_blank");
    win.document.write(`<html><head><title>Consent Record</title><style>body{font-family:Arial;margin:32px}h1{color:#21553d}table{width:100%;border-collapse:collapse}td{padding:6px;border-bottom:1px solid #ddd;font-size:13px}td:first-child{font-weight:bold;width:40%}</style></head><body>
      <h1>POPIA Consent Record</h1>
      <table>
        <tr><td>Member</td><td>${c.member_name || ""}</td></tr>
        <tr><td>Phone</td><td>${c.member_phone || ""}</td></tr>
        <tr><td>Branch</td><td>${c.branch || ""}</td></tr>
        <tr><td>Policy Version</td><td>v${c.policy_version || "1.0"}</td></tr>
        <tr><td>Accepted At</td><td>${fmt(c.accepted_at || c.created_date)}</td></tr>
        <tr><td>IP Address</td><td>${c.ip_address || "client"}</td></tr>
        <tr><td>Device</td><td>${c.device || ""}</td></tr>
        <tr><td>Read Privacy Policy</td><td>${c.read_privacy_policy ? "Yes" : "No"}</td></tr>
        <tr><td>Consent to Processing</td><td>${c.consent_processing ? "Yes" : "No"}</td></tr>
        <tr><td>Consent to Communication</td><td>${c.consent_communication ? "Yes" : "No"}</td></tr>
        <tr><td>Status</td><td>${c.status}</td></tr>
      </table></body></html>`);
    win.document.close();
    win.print();
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <Label className="text-xs">Search</Label>
            <div className="relative mt-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input className="pl-8 h-9" placeholder="Name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Branch</Label>
            <Select value={branch} onValueChange={setBranch}>
              <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                <SelectItem value="ladysmith">Ladysmith</SelectItem>
                <SelectItem value="port_shepstone">Port Shepstone</SelectItem>
                <SelectItem value="nongoma">Nongoma</SelectItem>
                <SelectItem value="durban">Durban</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">From</Label>
            <Input type="date" className="h-9 mt-1" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input type="date" className="h-9 mt-1" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">{filtered.length} record(s)</p>
          <Button variant="outline" size="sm" onClick={exportCSV}><Download className="w-4 h-4" /> Export CSV</Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Member</th>
                  <th className="pb-2 font-medium">Branch</th>
                  <th className="pb-2 font-medium">Version</th>
                  <th className="pb-2 font-medium">Accepted</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="py-2.5">
                      <p className="font-medium">{c.member_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{c.member_phone}</p>
                    </td>
                    <td className="py-2.5 text-xs capitalize">{c.branch?.replace(/_/g, " ") || "—"}</td>
                    <td className="py-2.5 text-xs">v{c.policy_version || "1.0"}</td>
                    <td className="py-2.5 text-xs">{fmt(c.accepted_at || c.created_date)}</td>
                    <td className="py-2.5">
                      <Badge variant="outline" className={c.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => downloadConsentPDF(c)}>
                        <Download className="w-3.5 h-3.5" /> PDF
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}