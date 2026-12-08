import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Settings } from "lucide-react";

const SETTING_LABELS = [
  ["notifications_enabled", "Notifications"],
  ["payment_reminders_enabled", "Payment reminders"],
  ["claim_updates_enabled", "Claim updates"],
  ["order_updates_enabled", "Order & credit updates"],
  ["admin_reply_delivery_enabled", "Staff replies"],
  ["waiting_period_alerts_enabled", "Waiting-period alerts"],
  ["popia_requests_enabled", "Privacy requests"],
  ["rate_limit_per_hour", "Inbound limit / hour"],
  ["session_ttl_minutes", "Session validity (min)"],
  ["reminder_days", "Reminder lead (days)"],
  ["premium_reminder_day", "Premium reminder from day"],
  ["cow_credit_max_open", "Open credit requests allowed"],
];

export default function WhatsAppChannelSettings({ settings = [] }) {
  const settingValue = (key) => settings.find((row) => row.key === key)?.value ?? "—";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Settings className="w-4 h-4" /> Channel settings
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          How the WhatsApp channel behaves for members and staff.
        </p>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
        {SETTING_LABELS.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-medium">{settingValue(key)}</span>
          </div>
        ))}
        <p className="text-[11px] text-muted-foreground pt-2 md:col-span-2">
          Edit these in Supabase → Table editor → <code>wa_settings</code>.
        </p>
      </CardContent>
    </Card>
  );
}
