import React, { useState, useRef, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Loader2 } from "lucide-react";
import { useMemberProfile } from "@/hooks/useMemberProfile";

export default function Messages() {
  const [text, setText] = useState("");
  const scrollRef = useRef(null);
  const queryClient = useQueryClient();

  const { profile } = useMemberProfile();

  const { data: messages = [] } = useQuery({
    queryKey: ["messages", profile?.id],
    queryFn: () => db.entities.Message.filter({ member_profile_id: profile?.id }, "created_date"),
    enabled: !!profile?.id,
    refetchInterval: 5000,
  });

  const sendMessage = useMutation({
    mutationFn: (content) =>
      db.entities.Message.create({
        member_profile_id: profile.id,
        content,
        sender_role: "member",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      setText("");
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!text.trim() || !profile) return;
    sendMessage.mutate(text.trim());
  };

  if (!profile) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        Complete your profile to start chatting with admin.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)]">
      <h2 className="text-lg font-bold mb-3">Chat with Admin</h2>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-2 pb-2">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-10">
            No messages yet. Send a message to get help.
          </p>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender_role === "member" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm ${
                msg.sender_role === "member"
                  ? "bg-primary text-primary-foreground rounded-br-md"
                  : "bg-muted text-foreground rounded-bl-md"
              }`}
            >
              {msg.content}
              <p className={`text-[10px] mt-1 ${
                msg.sender_role === "member" ? "text-primary-foreground/60" : "text-muted-foreground"
              }`}>
                {new Date(msg.created_date).toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
          </div>
        ))}
        <div ref={scrollRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="flex gap-2 pt-2 border-t border-border">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message…"
          className="flex-1"
        />
        <Button type="submit" size="icon" className="bg-primary" disabled={!text.trim() || sendMessage.isPending}>
          {sendMessage.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </form>
    </div>
  );
}