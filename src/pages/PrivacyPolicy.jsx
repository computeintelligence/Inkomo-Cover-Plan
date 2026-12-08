import React, { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { db } from "@/api/supabaseClient";
import { Loader2, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

const DEFAULT_POLICY = `# Idlelo Livestock — Privacy Policy

## 1. Information We Collect
We collect personal information including your name, ID number, phone number, address, beneficiaries, payment records and claim documents.

## 2. Why We Collect It
Information is collected for membership administration, premium collection, beneficiary management, funeral benefit administration, claims processing, communication with members and legal compliance under POPIA.

## 3. How It Is Protected
Information is stored securely with access controls. Sensitive data is encrypted. Access is restricted to authorised personnel only.

## 4. Who Information Is Shared With
We may share information with funeral homes, veterinarians, delivery partners, law enforcement and insurance partners where legally required and with your consent.

## 5. Member Rights
You have the right to access, correct and request deletion of your personal information, subject to legal record-keeping requirements.

## 6. Data Retention
Records are retained for the period required by law and for as long as necessary to provide our services.

## 7. Complaints Procedure
Complaints can be lodged through the Privacy Centre in your member portal or by contacting our Compliance Officer.

## 8. Contact Information
Email: compliance@idlelo.co.za
`;

export default function PrivacyPolicy() {
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const list = await db.entities.PrivacyPolicy.list("-effective_date", 50);
        const active = list.find((p) => p.is_active) || list[0];
        setPolicy(active || { content: DEFAULT_POLICY, version: "1.0" });
      } catch {
        setPolicy({ content: DEFAULT_POLICY, version: "1.0" });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleDownload = () => {
    const blob = new Blob([policy?.content || DEFAULT_POLICY], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `privacy-policy-v${policy?.version || "1.0"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            <h1 className="text-xl font-bold">Privacy Policy</h1>
            {policy?.version && (
              <span className="text-xs text-muted-foreground ml-1">v{policy.version}</span>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={handleDownload}>
            <Download className="w-4 h-4" /> Download
          </Button>
        </div>
        <div className="prose prose-sm max-w-none">
          <ReactMarkdown>{policy?.content || DEFAULT_POLICY}</ReactMarkdown>
        </div>
      </div>
    </div>
  );
}