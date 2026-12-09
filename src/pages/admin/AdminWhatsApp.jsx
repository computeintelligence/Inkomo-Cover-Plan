import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import WhatsAppChats from "@/components/admin/WhatsAppChats";
import WhatsAppRequests from "@/components/admin/WhatsAppRequests";
import WhatsAppHandovers from "@/components/admin/WhatsAppHandovers";
import WhatsAppNotifications from "@/components/admin/WhatsAppNotifications";
import WhatsAppReminders from "@/components/admin/WhatsAppReminders";
import WhatsAppChannelSettings from "@/components/admin/WhatsAppChannelSettings";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MessageCircle, Users, ShieldCheck, ShieldOff, Bell, Inbox, Handshake, Settings, BellRing } from "lucide-react";

function StatCard({ icon: Icon, label, value, hint }) {
  return (
    <Card>
      <CardContent className="p-4 flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <p className="text-2xl font-bold leading-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
          {hint && <p className="text-[11px] text-muted-foreground/80 mt-0.5">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminWhatsApp() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("requests");
  const [activeWaId, setActiveWaId] = useState(null);

  const { data: links = [] } = useQuery({
    queryKey: ["wa-links"],
    queryFn: () => db.entities.WaLink.list("-created_at", 2000),
  });
  const { data: messages = [] } = useQuery({
    queryKey: ["wa-messages"],
    queryFn: () => db.entities.WaMessage.list("-created_at", 500),
    refetchInterval: 30000,
  });
  const { data: notifications = [] } = useQuery({
    queryKey: ["wa-notifications"],
    queryFn: () => db.entities.WaNotification.list("-created_at", 50),
    refetchInterval: 30000,
  });
  const { data: settings = [] } = useQuery({
    queryKey: ["wa-settings"],
    queryFn: () => db.entities.WaSetting.list(),
  });
  const { data: members = [] } = useQuery({
    queryKey: ["all-members"],
    queryFn: () => db.entities.MemberProfile.list("-created_date", 2000),
  });
  const { data: handovers = [] } = useQuery({
    queryKey: ["wa-handovers"],
    queryFn: () =>
      db.entities.Message.filter(
        { channel: "whatsapp", sender_role: "member", is_read: false },
        "-created_date",
        20,
      ),
    refetchInterval: 30000,
  });

  const stats = useMemo(() => {
    const linked = links.filter((link) => link.member_profile_id);
    const optedIn = linked.filter((link) => link.opt_in);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const lastWeek = messages.filter((message) => new Date(message.created_at).getTime() >= weekAgo);
    return {
      linked: linked.length,
      optedIn: optedIn.length,
      optedOut: linked.length - optedIn.length,
      isiZulu: optedIn.filter((link) => link.language === "zu").length,
      inboundWeek: lastWeek.filter((message) => message.direction === "in").length,
      outboundWeek: lastWeek.filter((message) => message.direction === "out").length,
      failed: notifications.filter((row) => row.status === "failed").length,
    };
  }, [links, messages, notifications]);

  const chatCount = useMemo(() => new Set(messages.map((row) => row.wa_id)).size, [messages]);

  const onReplied = () => {
    queryClient.invalidateQueries({ queryKey: ["wa-handovers"] });
    queryClient.invalidateQueries({ queryKey: ["wa-messages"] });
  };

  // Jump straight from a handover to that member's conversation.
  const openChat = (memberProfileId) => {
    const link = links.find((row) => row.member_profile_id === memberProfileId && row.wa_id);
    if (!link?.wa_id) {
      toast.error("This member has no WhatsApp number linked.");
      return;
    }
    setActiveWaId(link.wa_id);
    setTab("chats");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-primary" /> WhatsApp Channel
        </h1>
        <p className="text-sm text-muted-foreground">
          Members chatting on WhatsApp, handovers waiting for a reply and the notification log.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Users} label="Linked members" value={stats.linked} />
        <StatCard icon={ShieldCheck} label="Opted in" value={stats.optedIn} hint={`${stats.isiZulu} isiZulu`} />
        <StatCard icon={ShieldOff} label="Opted out" value={stats.optedOut} />
        <StatCard icon={Bell} label="Failed notifications" value={stats.failed} hint="last 50" />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="w-full h-auto flex-wrap justify-start gap-1 p-1">
          <TabsTrigger value="requests" className="gap-1.5 py-1.5">
            <Inbox className="w-3.5 h-3.5" /> Chat requests
          </TabsTrigger>
          <TabsTrigger value="chats" className="gap-1.5 py-1.5">
            <MessageCircle className="w-3.5 h-3.5" /> Recent chats
            <span className="text-[10px] text-muted-foreground">{chatCount}</span>
          </TabsTrigger>
          <TabsTrigger value="reminders" className="gap-1.5 py-1.5">
            <BellRing className="w-3.5 h-3.5" /> Reminders
          </TabsTrigger>
          <TabsTrigger value="handovers" className="gap-1.5 py-1.5">
            <Handshake className="w-3.5 h-3.5" /> Handover queue
            <span className="text-[10px] text-muted-foreground">{handovers.length}</span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5 py-1.5">
            <Bell className="w-3.5 h-3.5" /> Notification log
          </TabsTrigger>
          <TabsTrigger value="settings" className="gap-1.5 py-1.5">
            <Settings className="w-3.5 h-3.5" /> Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="requests">
          <WhatsAppRequests members={members} />
        </TabsContent>

        <TabsContent value="chats">
          <WhatsAppChats
            recentMessages={messages}
            links={links}
            members={members}
            handovers={handovers}
            onReplied={onReplied}
            selectedWaId={activeWaId}
            onSelectChat={setActiveWaId}
          />
        </TabsContent>

        <TabsContent value="reminders">
          <WhatsAppReminders />
        </TabsContent>

        <TabsContent value="handovers">
          <WhatsAppHandovers handovers={handovers} members={members} onOpenChat={openChat} />
        </TabsContent>

        <TabsContent value="notifications">
          <WhatsAppNotifications notifications={notifications} members={members} />
        </TabsContent>

        <TabsContent value="settings">
          <WhatsAppChannelSettings settings={settings} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
