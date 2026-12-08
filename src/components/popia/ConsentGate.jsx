import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Shield, FileText, CheckCircle2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

const PURPOSES = [
  "Membership Administration",
  "Premium Collection",
  "Beneficiary Management",
  "Funeral Benefit Administration",
  "Claims Processing",
  "Communication with Members",
  "Legal Compliance",
];

/**
 * POPIA consent block shown during member registration.
 * All three checkboxes must be ticked before the parent can enable Register.
 */
export default function ConsentGate({ onConsentChange }) {
  const [readPolicy, setReadPolicy] = useState(false);
  const [consentProcessing, setConsentProcessing] = useState(false);
  const [consentCommunication, setConsentCommunication] = useState(false);

  const allAccepted = readPolicy && consentProcessing && consentCommunication;

  React.useEffect(() => {
    onConsentChange?.({ allAccepted, readPolicy, consentProcessing, consentCommunication });
  }, [readPolicy, consentProcessing, consentCommunication]);

  return (
    <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
      <div className="flex items-center gap-2 text-primary">
        <Shield className="w-4 h-4" />
        <h4 className="text-sm font-semibold">POPIA Consent</h4>
      </div>
      <p className="text-xs text-muted-foreground">
        Idlelo Livestock will collect and process your personal information for:
      </p>
      <ul className="text-xs text-muted-foreground space-y-0.5 pl-1">
        {PURPOSES.map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3 text-primary/60" /> {p}
          </li>
        ))}
      </ul>

      <div className="space-y-2 pt-1 border-t">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <Checkbox checked={readPolicy} onCheckedChange={setReadPolicy} className="mt-0.5" />
          <span className="text-xs">
            I have read the{" "}
            <Link to="/privacy-policy" target="_blank" className="text-primary font-semibold underline">
              Privacy Policy
            </Link>
          </span>
        </label>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <Checkbox checked={consentProcessing} onCheckedChange={setConsentProcessing} className="mt-0.5" />
          <span className="text-xs">I consent to the processing of my personal information.</span>
        </label>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <Checkbox checked={consentCommunication} onCheckedChange={setConsentCommunication} className="mt-0.5" />
          <span className="text-xs">I consent to communication via SMS, WhatsApp, Email and Telephone.</span>
        </label>
      </div>
      <p className="text-[10px] text-muted-foreground flex items-center gap-1">
        <FileText className="w-3 h-3" /> Your IP address, device and accepted policy version will be recorded.
      </p>
    </div>
  );
}