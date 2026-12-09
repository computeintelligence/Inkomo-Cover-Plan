import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db, setWaBotEnabled } from "@/api/supabaseClient";
import { whatsappAdmin } from "@/lib/whatsappNotify";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FileText, Loader2, MessageCircle, MessageSquarePlus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import WhatsAppNewChatDialog from "@/components/admin/WhatsAppNewChatDialog";

function chatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-ZA", { day: "2-digit", month: "short" });
}

const MEDIA_TYPES = new Set(["image", "video", "audio", "document", "sticker"]);

const MEDIA_LABELS = {
  image: "Photo",
  sticker: "Sticker",
  video: "Video",
  audio: "Voice note",
  document: "Document",
};

function bubbleText(row) {
  const preview = row.preview || "";
  if (row.type && MEDIA_TYPES.has(row.type)) {
    const label = MEDIA_LABELS[row.type] || "Media";
    if (preview && preview !== `[${row.type}]`) return `${label} · ${preview}`;
    // Older media was logged as a placeholder and its file was never kept.
    return row.media_url ? label : `${label} · file not saved`;
  }
  // Rows logged before templates kept their wording: show the name, not the marker.
  const template = preview.match(/^\[template:([a-z0-9_]+)\]$/i);
  if (template) return `Template · ${template[1].replace(/_/g, " ")}`;
  return preview || "[message]";
}

/** Why a reply did not reach the member, in the admin's words. */
function deliveryError(result) {
  if (result?.reason === "Template not approved in Meta yet, and this chat's 24h window is closed") {
    return "Not delivered — the WhatsApp reply template isn't approved in Meta yet and the 24-hour reply window is closed";
  }
  if (result?.mode === "template") {
    return "Not delivered — WhatsApp needs an approved reply template for this chat";
  }
  return "Reply saved but WhatsApp delivery failed";
}

/** Show the original file a member sent, not a "[image]" placeholder. */
function MediaBubble({ row }) {
  const url = row.media_url;
  if (!url) return null;
  if (row.type === "image" || row.type === "sticker") {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img
          src={url}
          alt={row.media_name || "WhatsApp photo"}
          loading="lazy"
          className="rounded-md max-h-64 max-w-full w-auto"
        />
      </a>
    );
  }
  if (row.type === "video") {
    return <video src={url} controls className="rounded-md max-h-64 max-w-full" />;
  }
  if (row.type === "audio") {
    return <audio src={url} controls className="w-60 max-w-full" />;
  }
  if (row.type === "document") {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-xs underline">
        <FileText className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{row.media_name || "Document"}</span>
      </a>
    );
  }
  return null;
}

function bubbleTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
}

function dayLabel(value) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-ZA", { day: "2-digit", month: "short", year: "numeric" });
}

export default function WhatsAppChats({
  recentMessages = [],
  links = [],
  members = [],
  handovers = [],
  onReplied,
  selectedWaId = null,
  onSelectChat,
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [botBusy, setBotBusy] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const threadRef = useRef(null);

  const { data: sessions = [], refetch: refetchSessions } = useQuery({
    queryKey: ["wa-sessions"],
    queryFn: () => db.entities.WaSession.list(null, 2000),
  });

  const sessionByWaId = useMemo(() => {
    const map = new Map();
    sessions.forEach((session) => map.set(session.wa_id, session));
    return map;
  }, [sessions]);

  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  const linkByWaId = useMemo(() => {
    const map = new Map();
    links.forEach((link) => {
      if (link.wa_id) map.set(link.wa_id, link);
    });
    return map;
  }, [links]);

  const unreadByMember = useMemo(() => {
    const map = new Map();
    handovers.forEach((row) => {
      map.set(row.member_profile_id, (map.get(row.member_profile_id) || 0) + 1);
    });
    return map;
  }, [handovers]);

  const chats = useMemo(() => {
    const map = new Map();
    recentMessages.forEach((row) => {
      const current = map.get(row.wa_id);
      if (!current) {
        map.set(row.wa_id, { wa_id: row.wa_id, last: row, count: 1 });
      } else {
        current.count += 1;
        if (new Date(row.created_at) > new Date(current.last.created_at)) current.last = row;
      }
    });
    return [...map.values()]
      .map((chat) => {
        const link = linkByWaId.get(chat.wa_id);
        const member = link ? memberById.get(link.member_profile_id) : null;
        return {
          ...chat,
          member,
          link,
          name: member?.full_name || `+${chat.wa_id}`,
          unread: member ? unreadByMember.get(member.id) || 0 : 0,
        };
      })
      .sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
  }, [recentMessages, linkByWaId, memberById, unreadByMember]);

  const filteredChats = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return chats;
    return chats.filter((chat) => chat.name.toLowerCase().includes(term) || chat.wa_id.includes(term));
  }, [chats, search]);

  const activeWaId = selectedWaId || chats[0]?.wa_id || null;
  const activeChat = useMemo(() => {
    const found = chats.find((chat) => chat.wa_id === activeWaId);
    if (found) return found;
    // A chat opened from the handover queue may sit outside the recent window;
    // still show its thread instead of an empty panel.
    if (!activeWaId) return null;
    const link = linkByWaId.get(activeWaId) || null;
    const member = link ? memberById.get(link.member_profile_id) : null;
    return {
      wa_id: activeWaId,
      last: { created_at: null },
      count: 0,
      member,
      link,
      name: member?.full_name || `+${activeWaId}`,
      unread: 0,
    };
  }, [chats, activeWaId, linkByWaId, memberById]);

  const { data: thread = [], isLoading: threadLoading } = useQuery({
    queryKey: ["wa-thread", activeWaId],
    queryFn: () => db.entities.WaMessage.filter({ wa_id: activeWaId }, "created_at", 1000),
    enabled: !!activeWaId,
    refetchInterval: activeWaId ? 15000 : false,
  });

  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [thread.length, activeWaId]);

  const send = async () => {
    if (!text.trim() || !activeChat?.member) return;
    setBusy(true);
    try {
      const result = await whatsappAdmin("reply", {
        member_profile_id: activeChat.member.id,
        content: text.trim(),
      });
      if (result?.delivered) {
        toast.success(result.mode === "template" ? "Reply queued as a WhatsApp template" : "Reply sent on WhatsApp");
      } else {
        toast.error(deliveryError(result));
      }
      await whatsappAdmin("markRead", { member_profile_id: activeChat.member.id }, { silent: true });
      setText("");
      queryClient.invalidateQueries({ queryKey: ["wa-thread", activeChat.wa_id] });
      onReplied?.();
    } catch (error) {
      toast.error(error.message);
    }
    setBusy(false);
  };

  const onNewChatSent = () => {
    queryClient.invalidateQueries({ queryKey: ["wa-messages"] });
    queryClient.invalidateQueries({ queryKey: ["wa-thread"] });
    onReplied?.();
  };

  const activeBotEnabled = activeChat
    ? sessionByWaId.get(activeChat.wa_id)?.bot_enabled !== false
    : true;

  const toggleBot = async (next) => {
    if (!activeChat) return;
    setBotBusy(true);
    try {
      await setWaBotEnabled(activeChat.wa_id, next);
      toast.success(next ? "Bot turned on for this chat" : "Bot paused for this chat only");
      refetchSessions();
    } catch (error) {
      toast.error(error.message);
    }
    setBotBusy(false);
  };

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <MessageCircle className="w-4 h-4" /> Recent chats ({chats.length})
        </CardTitle>
        <Button size="sm" variant="outline" className="gap-1 shrink-0" onClick={() => setNewChatOpen(true)}>
          <MessageSquarePlus className="w-3.5 h-3.5" /> New chat
        </Button>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] border rounded-lg overflow-hidden">
          <div className="order-2 md:order-1 md:border-r flex flex-col h-[460px]">
            <div className="p-2 border-b">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search chats"
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {filteredChats.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-8 px-4">
                  {chats.length === 0 ? "No WhatsApp chats yet." : "No chats match your search."}
                </p>
              )}
              {filteredChats.map((chat) => {
                const active = chat.wa_id === activeWaId;
                return (
                  <button
                    key={chat.wa_id}
                    type="button"
                    onClick={() => onSelectChat?.(chat.wa_id)}
                    className={`w-full text-left px-3 py-2.5 border-b last:border-b-0 transition-colors ${
                      active ? "bg-primary/10" : "hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium truncate">{chat.name}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {chatTime(chat.last.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground truncate">
                        {chat.last.direction === "in" ? "" : "Bot: "}
                        {bubbleText(chat.last)}
                      </span>
                      {sessionByWaId.get(chat.wa_id)?.bot_enabled === false && (
                        <Badge variant="outline" className="text-[9px] h-4 px-1 shrink-0 text-muted-foreground">
                          Bot off
                        </Badge>
                      )}
                      {chat.unread > 0 && (
                        <Badge className="bg-green-600 text-white text-[10px] h-4 min-w-4 px-1 shrink-0">
                          {chat.unread}
                        </Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="order-1 md:order-2 flex flex-col h-[460px] bg-muted/20">
            {!activeChat && (
              <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
                Select a chat to view the conversation.
              </div>
            )}
            {activeChat && (
              <>
                <div className="px-4 py-2.5 border-b bg-background flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{activeChat.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      +{activeChat.wa_id}
                      {activeChat.member
                        ? ` · ${activeChat.link?.language === "zu" ? "isiZulu" : "English"}`
                        : " · not linked to a member"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-medium ${
                        activeBotEnabled ? "text-green-600" : "text-muted-foreground"
                      }`}
                    >
                      {activeBotEnabled ? "Bot on" : "Bot off"}
                    </span>
                    <Switch
                      checked={activeBotEnabled}
                      onCheckedChange={toggleBot}
                      disabled={botBusy}
                      aria-label="Bot replies for this chat"
                    />
                  </div>
                </div>
                <div ref={threadRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                  {threadLoading && (
                    <div className="flex justify-center py-6">
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    </div>
                  )}
                  {!threadLoading && thread.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-6">No messages yet.</p>
                  )}
                  {thread.map((row, index) => {
                    const inbound = row.direction === "in";
                    const day = new Date(row.created_at).toDateString();
                    const previousDay =
                      index > 0 ? new Date(thread[index - 1].created_at).toDateString() : null;
                    return (
                      <React.Fragment key={row.id}>
                        {day !== previousDay && (
                          <div className="flex justify-center py-1">
                            <span className="text-[10px] uppercase tracking-wide bg-background border rounded-full px-2 py-0.5 text-muted-foreground">
                              {dayLabel(row.created_at)}
                            </span>
                          </div>
                        )}
                        <div className={`flex flex-col ${inbound ? "items-start" : "items-end"}`}>
                          <div
                            className={`max-w-[78%] rounded-lg px-3 py-1.5 text-sm ${
                              inbound
                                ? "bg-background border text-foreground"
                                : "bg-primary text-primary-foreground"
                            }`}
                          >
                            {row.media_url && MEDIA_TYPES.has(row.type) ? (
                              <>
                                <MediaBubble row={row} />
                                {row.preview && row.preview !== `[${row.type}]` && (
                                  <p className="text-xs mt-1 whitespace-pre-wrap break-words">{row.preview}</p>
                                )}
                              </>
                            ) : (
                              <p className="whitespace-pre-wrap break-words">{bubbleText(row)}</p>
                            )}
                            <p
                              className={`text-[10px] mt-0.5 text-right ${
                                inbound ? "text-muted-foreground" : "text-primary-foreground/70"
                              }`}
                            >
                              {bubbleTime(row.created_at)}
                            </p>
                          </div>
                          {!inbound && row.status === "failed" && (
                            <span className="text-[10px] text-destructive mt-0.5">Not delivered</span>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="border-t bg-background p-2 flex items-center gap-2">
                  <Input
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    placeholder={activeChat.member ? "Reply on WhatsApp…" : "Number not linked to a member"}
                    disabled={!activeChat.member || busy}
                    className="h-9 text-sm"
                    maxLength={4000}
                  />
                  <Button
                    size="sm"
                    className="gap-1 shrink-0"
                    disabled={!activeChat.member || busy || !text.trim()}
                    onClick={send}
                  >
                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                    Send
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </CardContent>
      <WhatsAppNewChatDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        links={links}
        members={members}
        onSent={onNewChatSent}
      />
    </Card>
  );
}
