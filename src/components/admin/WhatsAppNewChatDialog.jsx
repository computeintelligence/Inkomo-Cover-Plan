import React, { useMemo, useState } from "react";
import { whatsappAdmin } from "@/lib/whatsappNotify";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Send } from "lucide-react";
import { toast } from "sonner";

const RESULT_LABELS = {
  sent: "Sent",
  queued: "Queued",
  skipped: "Skipped",
  not_linked: "Not linked to a member",
  member_not_found: "Member not found",
  opted_out: "Opted out",
  forbidden_branch: "Other branch",
  send_failed: "WhatsApp send failed",
  duplicate: "Already sent",
  template_disabled: "Template switched off",
  notifications_disabled: "Notifications switched off",
  no_number: "No WhatsApp number",
};

const RESULT_COLORS = {
  sent: "bg-green-100 text-green-700",
  queued: "bg-blue-100 text-blue-700",
  skipped: "bg-muted text-muted-foreground",
};

function resultLabel(row) {
  return RESULT_LABELS[row.reason] || RESULT_LABELS[row.status] || row.status;
}

export default function WhatsAppNewChatDialog({ open, onOpenChange, links = [], members = [], onSent }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState([]);
  const [manual, setManual] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);

  const memberById = useMemo(() => {
    const map = new Map();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  const recipients = useMemo(() => {
    return links
      .filter((link) => link.member_profile_id && link.opt_in && link.wa_id)
      .map((link) => ({
        wa_id: link.wa_id,
        name: memberById.get(link.member_profile_id)?.full_name || `+${link.wa_id}`,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [links, memberById]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return recipients;
    return recipients.filter(
      (row) => row.name.toLowerCase().includes(term) || row.wa_id.includes(term.replace(/\D/g, "")),
    );
  }, [recipients, search]);

  const manualNumbers = useMemo(
    () => [...new Set(manual.split(/[\s,;]+/).map((value) => value.replace(/\D/g, "")).filter((value) => value.length >= 9))],
    [manual],
  );

  const totalRecipients = useMemo(
    () => [...new Set([...selected, ...manualNumbers])].length,
    [selected, manualNumbers],
  );

  const filteredIds = useMemo(() => filtered.map((row) => row.wa_id), [filtered]);
  const allFilteredSelected = filtered.length > 0 && filteredIds.every((id) => selected.includes(id));

  const toggle = (waId, checked) => {
    setSelected((current) =>
      checked ? [...new Set([...current, waId])] : current.filter((value) => value !== waId),
    );
  };

  const toggleAll = (checked) => {
    setSelected((current) =>
      checked
        ? [...new Set([...current, ...filteredIds])]
        : current.filter((value) => !filteredIds.includes(value)),
    );
  };

  const reset = () => {
    setSearch("");
    setSelected([]);
    setManual("");
    setText("");
    setResults(null);
  };

  const handleOpenChange = (next) => {
    if (!next) reset();
    onOpenChange?.(next);
  };

  const send = async () => {
    if (!text.trim()) {
      toast.error("Write a message first");
      return;
    }
    if (totalRecipients === 0) {
      toast.error("Choose at least one number");
      return;
    }
    setBusy(true);
    setResults(null);
    try {
      // Send in batches so "select all" works past the function's per-call limit.
      const waIds = [...new Set([...selected, ...manualNumbers])];
      const batch = { sent: 0, queued: 0, skipped: 0, results: [] };
      for (let index = 0; index < waIds.length; index += 50) {
        const data = await whatsappAdmin("sendNumbers", {
          wa_ids: waIds.slice(index, index + 50),
          content: text.trim(),
        });
        batch.sent += data.sent;
        batch.queued += data.queued;
        batch.skipped += data.skipped;
        batch.results.push(...data.results);
      }
      setResults(batch);
      if (batch.sent + batch.queued > 0) {
        toast.success(`${batch.sent} sent, ${batch.queued} queued`);
        onSent?.();
      } else {
        toast.error("No message could be sent");
      }
    } catch (error) {
      toast.error(error.message);
    }
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New chat</DialogTitle>
          <DialogDescription>
            Send a WhatsApp message to one or more members or numbers. Outside the 24-hour window
            the approved reply template is used instead.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search members on WhatsApp"
              className="h-9 pl-8 text-sm"
            />
          </div>

          <div className="border rounded-lg max-h-48 overflow-y-auto">
            <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/40 sticky top-0">
              <Checkbox
                className="min-h-0"
                checked={allFilteredSelected}
                onCheckedChange={(checked) => toggleAll(checked === true)}
                aria-label="Select all"
                disabled={filtered.length === 0}
              />
              <span className="text-xs font-medium">Select all</span>
              <span className="text-[11px] text-muted-foreground ml-auto">{selected.length} selected</span>
            </div>
            {filtered.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-6">
                {recipients.length === 0
                  ? "No members are on WhatsApp yet. Add a number below to message anyone."
                  : "No members match your search."}
              </p>
            )}
            {filtered.map((row) => (
              <label
                key={row.wa_id}
                className="flex items-center gap-3 px-3 py-2 border-b last:border-b-0 cursor-pointer hover:bg-muted/50"
              >
                <Checkbox
                  className="min-h-0"
                  checked={selected.includes(row.wa_id)}
                  onCheckedChange={(checked) => toggle(row.wa_id, checked === true)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium truncate">{row.name}</span>
                  <span className="block text-[11px] text-muted-foreground">+{row.wa_id}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium">Other numbers</p>
            <Input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              placeholder="e.g. 0821234567, 0837654321"
              className="h-9 text-sm"
            />
            <p className="text-[11px] text-muted-foreground">
              Separate numbers with a comma. Numbers that are not linked to a member are messaged directly.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium">Message</p>
            <Textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Write your message…"
              rows={4}
              maxLength={4000}
              className="text-sm"
            />
          </div>

          {results && (
            <div className="border rounded-lg divide-y">
              <p className="px-3 py-2 text-xs font-medium">
                {results.sent} sent · {results.queued} queued · {results.skipped} skipped
              </p>
              {results.results.map((row) => (
                <div key={row.wa_id} className="flex items-center justify-between gap-2 px-3 py-1.5 border-t">
                  <span className="text-xs truncate">
                    {row.name || `+${row.wa_id}`}
                  </span>
                  <Badge className={`text-[10px] ${RESULT_COLORS[row.status] || ""}`} variant="secondary">
                    {resultLabel(row)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={busy}>
            {results ? "Done" : "Cancel"}
          </Button>
          <Button className="gap-1" onClick={send} disabled={busy || totalRecipients === 0 || !text.trim()}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Send to {totalRecipients || 0}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
