import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Download, Loader2 } from "lucide-react";

const fmt = (d) => (d ? new Date(d).toLocaleString("en-ZA") : "—");

export default function AuditLogViewer() {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["popia-audit"],
    queryFn: () => db.entities.PopiaAuditLog.list("-created_date", 500),
  });

  const actions = useMemo(() => [...new Set(logs.map((l) => l.action))].sort(), [logs]);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (action !== "all" && l.action !== action) return false;
      if (search && !`${l.action} ${l.entity_type} ${l.user_email}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [logs, search, action]);

  const exportCSV = () => {
    const rows = [
      ["Date", "Action", "Entity", "Entity ID", "User", "Role", "Device", "IP", "Old Value", "New Value"],
      ...filtered.map((l) => [
        fmt(l.created_date), l.action, l.entity_type, l.entity_id,
        l.user_email, l.user_role, l.device, l.ip_address, l.old_value, l.new_value,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `popia-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label className="text-xs">Search</Label>
            <div className="relative mt-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input className="pl-8 h-9" placeholder="Action, entity, user" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Action</Label>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                {actions.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5">
              <Download className="w-4 h-4" /> Export CSV
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Date / Time</th>
                  <th className="pb-2 font-medium">Action</th>
                  <th className="pb-2 font-medium">User</th>
                  <th className="pb-2 font-medium hidden md:table-cell">Entity</th>
                  <th className="pb-2 font-medium hidden lg:table-cell">Device</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="py-2 text-xs">{fmt(l.created_date)}</td>
                    <td className="py-2"><Badge variant="outline" className="text-xs">{l.action}</Badge></td>
                    <td className="py-2 text-xs">{l.user_email || "—"}<br /><span className="text-muted-foreground">{l.user_role || ""}</span></td>
                    <td className="py-2 text-xs hidden md:table-cell">{l.entity_type || "—"}{l.entity_id ? ` · ${l.entity_id.slice(-6)}` : ""}</td>
                    <td className="py-2 text-xs hidden lg:table-cell max-w-[160px] truncate text-muted-foreground">{l.device}</td>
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