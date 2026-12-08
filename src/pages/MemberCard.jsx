import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { QRCodeSVG } from "qrcode.react";
import { PLANS } from "@/lib/plans";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Download, Shield, Calendar, MapPin, User, Phone, FileText } from "lucide-react";
import { downloadPolicySchedule } from "@/lib/policySchedulePDF";
import { useMemberProfile } from "@/hooks/useMemberProfile";
import { brandAsset } from "@/lib/brandAssets";

const STATUS_CONFIG = {
  active: { label: "ACTIVE", color: "bg-green-500 text-white", dot: "bg-green-400" },
  pending: { label: "PENDING", color: "bg-yellow-500 text-white", dot: "bg-yellow-400" },
  lapsed: { label: "LAPSED", color: "bg-red-500 text-white", dot: "bg-red-400" },
  cancelled: { label: "CANCELLED", color: "bg-gray-500 text-white", dot: "bg-gray-400" },
};

const BRANCH_LABELS = {
  ladysmith: "Ladysmith",
  port_shepstone: "Port Shepstone",
  nongoma: "Nongoma",
  durban: "Durban",
};

export default function MemberCard() {
  const cardRef = useRef(null);
  const [downloading, setDownloading] = useState(false);

  const { profile, isLoading } = useMemberProfile();

  const { data: familyMembers = [] } = useQuery({
    queryKey: ["my-family", profile?.id],
    queryFn: () => db.entities.FamilyMember.filter({ member_profile_id: profile?.id }),
    enabled: !!profile?.id,
  });
  const plan = profile ? PLANS[profile.plan] : null;
  const statusCfg = STATUS_CONFIG[profile?.status] || STATUS_CONFIG.pending;

  // QR payload — branch staff can scan to verify
  const qrData = profile
    ? JSON.stringify({
        id: profile.id,
        name: profile.full_name,
        idNumber: profile.id_number,
        plan: profile.plan,
        status: profile.status,
        branch: profile.branch,
        joinDate: profile.join_date,
      })
    : "";

  const handleDownload = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(cardRef.current, { scale: 2, useCORS: true });
      const link = document.createElement("a");
      link.download = `inkomo-card-${profile?.full_name?.replace(/\s+/g, "-") || "member"}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (e) {
      console.error(e);
    }
    setDownloading(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 px-6 text-center">
        <Shield className="w-14 h-14 text-muted-foreground/40" />
        <h2 className="text-xl font-semibold">No Profile Found</h2>
        <p className="text-muted-foreground text-sm">Complete your profile setup to receive your digital membership card.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-6 lg:max-w-none lg:px-0 lg:py-0">
      <div className="text-center">
        <h1 className="text-2xl font-display font-bold text-foreground">Membership Card</h1>
        <p className="text-sm text-muted-foreground mt-1">Show this card at any Inkomo branch for quick verification</p>
      </div>

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div>

      {/* The Card */}
      <div
        ref={cardRef}
        className="rounded-2xl overflow-hidden shadow-2xl border border-border"
        style={{ background: "linear-gradient(135deg, #1a4731 0%, #2d6a4f 50%, #1a4731 100%)" }}
      >
        {/* Card Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <img
                src={brandAsset("a868ecff3_WhatsAppImage2026-04-15at085044.jpg")}
                alt="Inkomo"
                className="h-8 w-auto object-contain rounded"
              />
            </div>
            <p className="text-green-200 text-xs mt-1 font-medium tracking-wide uppercase">Cover Plan</p>
          </div>
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${statusCfg.color}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot} animate-pulse`} />
            {statusCfg.label}
          </div>
        </div>

        {/* Member Name & ID */}
        <div className="px-6 pb-4">
          <h2 className="text-white text-xl font-bold tracking-wide">{profile.full_name}</h2>
          {profile.id_number && (
            <p className="text-green-300 text-sm mt-0.5 font-mono">ID: {profile.id_number}</p>
          )}
        </div>

        {/* Divider */}
        <div className="mx-6 border-t border-white/20" />

        {/* Plan Details + QR */}
        <div className="px-6 py-4 flex items-start justify-between gap-4">
          <div className="flex-1 space-y-3">
            {plan && (
              <div>
                <p className="text-green-300 text-xs uppercase tracking-wider font-medium">Plan</p>
                <p className="text-white font-semibold text-sm mt-0.5">{plan.name}</p>
                <p className="text-green-200 text-xs">{plan.benefit}</p>
              </div>
            )}
            {profile.branch && (
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-green-300" />
                <p className="text-green-200 text-xs">{BRANCH_LABELS[profile.branch] || profile.branch} Branch</p>
              </div>
            )}
            {profile.join_date && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-green-300" />
                <p className="text-green-200 text-xs">
                  Member since {new Date(profile.join_date).toLocaleDateString("en-ZA", { month: "long", year: "numeric" })}
                </p>
              </div>
            )}
            {profile.phone && (
              <div className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-green-300" />
                <p className="text-green-200 text-xs">{profile.phone}</p>
              </div>
            )}
          </div>

          {/* QR Code */}
          {qrData && (
            <div className="flex-shrink-0 flex flex-col items-center gap-1">
              <div className="bg-white rounded-xl p-2.5">
                <QRCodeSVG
                  value={qrData}
                  size={96}
                  bgColor="#ffffff"
                  fgColor="#1a4731"
                  level="M"
                />
              </div>
              {profile.account_number && (
                <p className="text-green-200 text-[10px] font-mono tracking-widest text-center">
                  #{profile.account_number}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Waiting Period Warning */}
        {profile.status === "active" && profile.waiting_period_end && new Date(profile.waiting_period_end) > new Date() && (
          <div className="mx-6 mb-4 bg-yellow-500/20 border border-yellow-400/30 rounded-lg px-3 py-2">
            <p className="text-yellow-200 text-xs font-medium">
              ⏳ Waiting period active until {new Date(profile.waiting_period_end).toLocaleDateString("en-ZA")}
            </p>
          </div>
        )}

        {/* Card Footer */}
        <div className="px-6 py-3 bg-black/20 flex items-center justify-between">
          <p className="text-green-300 text-xs font-mono truncate max-w-[55%]">
            {profile.account_number ? `#${profile.account_number}` : `#${profile.id?.slice(-10)?.toUpperCase()}`}
          </p>
          <p className="text-green-400 text-xs">Idlelo Livestock</p>
        </div>
      </div>
      </div>

      <div className="space-y-4">

      {/* Plan Details Summary */}
      {plan && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" /> Coverage Summary
          </h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground text-xs">Monthly Premium</p>
              <p className="font-semibold text-foreground">R{plan.price}{profile.grocery_addon ? " + R45" : ""}/mo</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Members Covered</p>
              <p className="font-semibold text-foreground">Up to {plan.members}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Age Range</p>
              <p className="font-semibold text-foreground">{plan.ageRange} yrs</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Benefit</p>
              <p className="font-semibold text-foreground text-xs">{plan.benefit}</p>
            </div>
          </div>
        </div>
      )}

      {/* Download Buttons */}
      <div className="space-y-2">
        <Button onClick={handleDownload} disabled={downloading} variant="outline" className="w-full gap-2">
          <Download className="w-4 h-4" />
          {downloading ? "Saving..." : "Save Card as Image"}
        </Button>
        <Button
          onClick={() => downloadPolicySchedule(profile, familyMembers)}
          variant="default"
          className="w-full gap-2 bg-primary"
        >
          <FileText className="w-4 h-4" />
          Download Policy Schedule (PDF)
        </Button>
      </div>
      </div>
      </div>
    </div>
  );
}