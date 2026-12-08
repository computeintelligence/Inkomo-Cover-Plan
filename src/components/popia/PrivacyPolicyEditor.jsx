import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, CheckCircle2, History } from "lucide-react";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-ZA") : "—");

export default function PrivacyPolicyEditor() {
  const qc = useQueryClient();
  const [version, setVersion] = useState("");
  const [content, setContent] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split("T")[0]);
  const [showHistory, setShowHistory] = useState(false);

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ["privacy-policies"],
    queryFn: () => db.entities.PrivacyPolicy.list("-effective_date", 50),
  });

  const activePolicy = policies.find((p) => p.is_active) || policies[0];

  useEffect(() => {
    if (activePolicy && !version) {
      const next = bumpVersion(activePolicy.version);
      setVersion(next);
      setContent(activePolicy.content || "");
    }
  }, [activePolicy]);

  const save = useMutation({
    mutationFn: async (activate) => {
      const created = await db.entities.PrivacyPolicy.create({
        version: version || "1.0",
        content,
        effective_date: effectiveDate,
        is_active: activate,
        updated_by: "admin",
      });
      if (activate) {
        const others = policies.filter((p) => p.id !== created.id && p.is_active);
        await Promise.all(others.map((p) => db.entities.PrivacyPolicy.update(p.id, { is_active: false })));
      }
      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["privacy-policies"] });
      setVersion(bumpVersion(activePolicy?.version));
      alert("Privacy policy saved.");
    },
  });

  const activate = (p) => {
    db.entities.PrivacyPolicy.update(p.id, { is_active: true }).then(() => {
      const others = policies.filter((o) => o.id !== p.id && o.is_active);
      Promise.all(others.map((o) => db.entities.PrivacyPolicy.update(o.id, { is_active: false }))).then(() => {
        qc.invalidateQueries({ queryKey: ["privacy-policies"] });
      });
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Edit Privacy Policy</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setShowHistory(!showHistory)}>
              <History className="w-4 h-4" /> {showHistory ? "Hide" : "Version"} History
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Version</Label>
              <Input className="h-9 mt-1" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0" />
            </div>
            <div>
              <Label className="text-xs">Effective Date</Label>
              <Input type="date" className="h-9 mt-1" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="text-xs">Policy Content (Markdown)</Label>
            <Textarea className="mt-1 font-mono text-xs" rows={12} value={content} onChange={(e) => setContent(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button className="gap-1.5" disabled={save.isPending || !content} onClick={() => save.mutate(true)}>
              {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save & Activate
            </Button>
            <Button variant="outline" className="gap-1.5" disabled={save.isPending || !content} onClick={() => save.mutate(false)}>
              <Plus className="w-4 h-4" /> Save as Draft
            </Button>
          </div>
        </CardContent>
      </Card>

      {showHistory && (
        <Card>
          <CardHeader><CardTitle className="text-base">Version History</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin" /></div>
            ) : policies.length === 0 ? (
              <p className="text-sm text-muted-foreground">No policy versions yet.</p>
            ) : (
              <div className="space-y-2">
                {policies.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-medium">v{p.version} {p.is_active && <Badge className="ml-1">Active</Badge>}</p>
                      <p className="text-xs text-muted-foreground">Effective: {fmt(p.effective_date)} · Updated by {p.updated_by || "—"}</p>
                    </div>
                    {!p.is_active && (
                      <Button variant="outline" size="sm" onClick={() => activate(p)}>Activate</Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function bumpVersion(v) {
  if (!v) return "1.0";
  const parts = String(v).split(".");
  const minor = parseInt(parts[1] || "0", 10) + 1;
  return `${parts[0] || "1"}.${minor}`;
}