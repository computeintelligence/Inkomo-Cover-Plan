import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";

const fmt = (d) => (d ? new Date(d).toLocaleString("en-ZA") : "—");

const STATUS_FLOW = ["submitted", "under_review", "approved", "declined", "completed"];

export default function DataRequests() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState(null);
  const [notes, setNotes] = useState("");
  const [blockers, setBlockers] = useState("");

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ["popia-requests"],
    queryFn: () => db.entities.PopiaRequest.list("-created_date", 500),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ req, status }) => {
      const patch = {
        status,
        admin_notes: notes || req.admin_notes,
        handled_by: "admin",
      };
      if (status === "declined") patch.legal_blockers = blockers || req.legal_blockers;
      if (status === "completed" || status === "approved" || status === "declined") patch.completed_at = new Date().toISOString();
      return db.entities.PopiaRequest.update(req.id, patch);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["popia-requests"] });
      qc.invalidateQueries({ queryKey: ["popia-stats"] });
      setSelected(null);
      setNotes("");
      setBlockers("");
    },
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="p-4 space-y-2">
          <h3 className="font-semibold text-sm">Data Subject Requests</h3>
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : requests.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No requests submitted.</p>
          ) : (
            requests.map((r) => (
              <button
                key={r.id}
                onClick={() => { setSelected(r); setNotes(r.admin_notes || ""); setBlockers(r.legal_blockers || ""); }}
                className={`w-full text-left rounded-lg border p-3 text-sm transition-colors ${
                  selected?.id === r.id ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium capitalize">{r.type} — {r.member_name}</span>
                  <Badge variant="outline" className="capitalize">{r.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{fmt(r.requested_at)}</p>
              </button>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 space-y-3">
          <h3 className="font-semibold text-sm">Review Request</h3>
          {!selected ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Select a request to review.</p>
          ) : (
            <>
              <div className="rounded-lg bg-muted/40 p-3 space-y-1 text-sm">
                <p><strong className="capitalize">{selected.type}</strong> request from <strong>{selected.member_name}</strong></p>
                <p className="text-xs text-muted-foreground">{selected.member_phone} · {selected.branch?.replace(/_/g, " ")}</p>
                <p className="text-xs mt-1">{selected.details}</p>
                {selected.legal_blockers && <p className="text-xs text-destructive">Blocker: {selected.legal_blockers}</p>}
              </div>
              <div>
                <Label className="text-xs">Admin Notes</Label>
                <Textarea className="mt-1" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              {selected.type === "deletion" && (
                <div>
                  <Label className="text-xs">Legal Blockers (if declining deletion)</Label>
                  <Textarea className="mt-1" rows={2} value={blockers} onChange={(e) => setBlockers(e.target.value)}
                    placeholder="e.g. Outstanding claim, statutory record-keeping" />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => updateStatus.mutate({ req: selected, status: "under_review" })}>
                  Mark Under Review
                </Button>
                <Button size="sm" className="gap-1.5" onClick={() => updateStatus.mutate({ req: selected, status: "approved" })}>
                  <CheckCircle2 className="w-4 h-4" /> Approve
                </Button>
                <Button size="sm" className="gap-1.5" onClick={() => updateStatus.mutate({ req: selected, status: "completed" })}>
                  <CheckCircle2 className="w-4 h-4" /> Complete
                </Button>
                <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => updateStatus.mutate({ req: selected, status: "declined" })}>
                  <XCircle className="w-4 h-4" /> Decline
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Current status: <Badge variant="outline" className="capitalize">{selected.status}</Badge></p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}