import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Handshake, MessageSquare } from "lucide-react";

function HandoverCard({ message, member, onOpenChat }) {
  return (
    <Card className="border-accent/40">
      <CardContent className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-sm truncate">{member?.full_name || "Member"}</p>
            <p className="text-xs text-muted-foreground">
              {member?.phone || "—"} · {new Date(message.created_date).toLocaleString("en-ZA")}
            </p>
          </div>
          <Badge variant="secondary" className="text-[10px]">WhatsApp</Badge>
        </div>
        <p className="text-sm bg-muted/50 rounded-lg p-2 whitespace-pre-wrap">{message.content}</p>
        <div className="flex justify-end">
          <Button
            size="sm"
            className="gap-1"
            disabled={!member}
            onClick={() => onOpenChat(message.member_profile_id)}
          >
            <MessageSquare className="w-3 h-3" />
            Open chat
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function WhatsAppHandovers({ handovers = [], members = [], onOpenChat }) {
  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Handshake className="w-4 h-4" /> Handover queue ({handovers.length})
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Member messages still waiting for a staff reply.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {handovers.length === 0 && (
          <p className="text-sm text-muted-foreground py-10 text-center">
            No member messages waiting for a reply.
          </p>
        )}
        {handovers.map((message) => (
          <HandoverCard
            key={message.id}
            message={message}
            member={memberById.get(message.member_profile_id)}
            onOpenChat={onOpenChat}
          />
        ))}
      </CardContent>
    </Card>
  );
}
