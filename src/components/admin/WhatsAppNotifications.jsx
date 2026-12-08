import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { whatsappAdmin } from "@/lib/whatsappNotify";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Bell, Loader2 } from "lucide-react";

const NOTIFICATION_COLORS = {
  sent: "bg-green-100 text-green-700",
  queued: "bg-blue-100 text-blue-700",
  failed: "bg-red-100 text-red-700",
  skipped: "bg-muted text-muted-foreground",
};

export default function WhatsAppNotifications({ notifications = [], members = [] }) {
  const queryClient = useQueryClient();
  const [runningReminders, setRunningReminders] = useState(false);

  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  const runReminders = async () => {
    if (!window.confirm("Send premium and waiting-period reminders now? Members already reminded this month are skipped.")) {
      return;
    }
    setRunningReminders(true);
    try {
      const result = await whatsappAdmin("runReminders", { force: true });
      toast.success(
        `Reminders sent: ${result?.premium_queued ?? 0} premium, ${result?.waiting_queued ?? 0} waiting period`,
      );
      queryClient.invalidateQueries({ queryKey: ["wa-notifications"] });
    } catch (error) {
      toast.error(error.message);
    }
    setRunningReminders(false);
  };

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm flex items-center gap-2">
            <Bell className="w-4 h-4" /> Notification log ({notifications.length})
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Every automated WhatsApp message the channel has tried to send.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="gap-1 shrink-0"
          disabled={runningReminders}
          onClick={runReminders}
        >
          {runningReminders ? <Loader2 className="w-3 h-3 animate-spin" /> : <Bell className="w-3 h-3" />}
          Run reminders now
        </Button>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Template</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notifications.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-6">
                  No notifications yet.
                </TableCell>
              </TableRow>
            )}
            {notifications.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium text-xs">{row.template_name}</TableCell>
                <TableCell className="text-xs">
                  {memberById.get(row.member_profile_id)?.full_name || row.member_profile_id || "—"}
                </TableCell>
                <TableCell>
                  <Badge className={`text-[10px] ${NOTIFICATION_COLORS[row.status] || ""}`} variant="secondary">
                    {row.status}
                  </Badge>
                  {row.error && <p className="text-[10px] text-destructive mt-0.5">{row.error}</p>}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleString("en-ZA")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
