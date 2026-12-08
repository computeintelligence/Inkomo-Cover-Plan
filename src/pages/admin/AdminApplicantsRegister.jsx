import React, { useMemo, useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Download, Printer, Table as TableIcon, Loader2, UserRound } from "lucide-react";
import { getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";
import { exportRegulatoryRegisterPDF } from "@/lib/regulatoryRegisterPDF";
import { APPLICANT_FILE_IDS, normalizeId } from "@/lib/applicantFileIds";

// ─── Ziyanda underwriting rates (per person per month) — applicant/individual ─
const RATES = {
  individual: {
    "16-64": { 10000: 32.76, 15000: 49.14, 30000: 98.28 },
    "65-74": { 10000: 104.13, 15000: 156.20, 30000: 312.39 },
    "75-84": { 10000: 156.78, 15000: 235.17, 30000: 470.34 },
    "85-100": { 10000: 247.39, 15000: 371.09, 30000: 742.17 },
  },
};

const COVERS = [10000, 15000, 30000];

function ageGroup(age) {
  if (age === null || age === undefined || isNaN(age)) return null;
  if (age >= 16 && age <= 64) return "16-64";
  if (age >= 65 && age <= 74) return "65-74";
  if (age >= 75 && age <= 84) return "75-84";
  if (age >= 85 && age <= 100) return "85-100";
  return null;
}

function premium(category, age) {
  const grp = ageGroup(age);
  if (!grp) return null;
  const catRates = RATES[category];
  if (!catRates) return null;
  return catRates[grp] || null;
}

function ageFromIdOrDob(idNumber, dob) {
  const today = new Date();
  if (idNumber && /^\d{13}$/.test(idNumber.trim())) {
    const id = idNumber.trim();
    let year = parseInt(id.substring(0, 2), 10);
    const month = parseInt(id.substring(2, 4), 10);
    const day = parseInt(id.substring(4, 6), 10);
    year = year <= today.getFullYear() % 100 ? 2000 + year : 1900 + year;
    const birth = new Date(year, month - 1, day);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }
  if (dob) {
    const birth = new Date(dob);
    if (!isNaN(birth)) {
      let age = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
      return age;
    }
  }
  return null;
}

const fmt = (v) =>
  v === null || v === undefined ? "—" : `R${Number(v).toFixed(2)}`;

function splitName(full = "") {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { surname: "", names: "" };
  if (parts.length === 1) return { surname: parts[0], names: "" };
  return { surname: parts[parts.length - 1], names: parts.slice(0, -1).join(" ") };
}

function memberPlanLabel(m) {
  const plans = getMemberPlans(m);
  if (!plans.length) return "No Plan";
  return plans.map((p) => `${p.name.split("–")[0].trim()} (R${p.price})`).join(" + ");
}

const HEADERS = [
  "No", "Surname", "Names", "ID", "Age", "Plan", "Status",
  "Inkomo Premium",
  "R10k Cost", "R15k Cost", "R30k Cost",
  "Net R10k", "Net R15k", "Net R30k",
];

export default function AdminApplicantsRegister() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const all = await db.entities.MemberProfile.list("-created_date", 5000);
        setMembers(all || []);
      } catch (e) {
        console.error("Failed to load members", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const rows = useMemo(() => {
    const sorted = [...members].sort((a, b) =>
      (a.full_name || "").localeCompare(b.full_name || "")
    );
    return sorted.map((m, i) => {
      const paying = m.status === "active" && getMemberPlans(m).length > 0;
      const status = paying ? "Paying" : "Not Paying";
      const { surname, names } = splitName(m.full_name);
      const age = ageFromIdOrDob(m.id_number, m.date_of_birth);
      const appPrem = premium("individual", age);
      const inkomoPremium = getTotalMonthlyPremium(m);

      const c10 = appPrem ? appPrem[10000] : null;
      const c15 = appPrem ? appPrem[15000] : null;
      const c30 = appPrem ? appPrem[30000] : null;

      const net = (cost) => (cost === null ? null : inkomoPremium - cost);

      return {
        no: i + 1,
        surname, names,
        id: m.id_number || "",
        age: age !== null ? age : "—",
        plan: memberPlanLabel(m),
        status,
        inkomoPremium,
        c10, c15, c30,
        d10: net(c10),
        d15: net(c15),
        d30: net(c30),
      };
    });
  }, [members]);

  const totalApplicants = members.length;
  const payingApplicants = useMemo(
    () => members.filter((m) => m.status === "active" && getMemberPlans(m).length > 0).length,
    [members]
  );

  // ── Grand totals (only rows with known costs) ───────────────────────────────
  const totals = useMemo(() => {
    const t = { c10: 0, c15: 0, c30: 0, inkomo: 0 };
    COVERS.forEach((c) => (t[c] = 0));
    let hasKnown = false;
    rows.forEach((r) => {
      if (r.inkomoPremium) { t.inkomo += r.inkomoPremium; hasKnown = true; }
      if (r.c10 !== null) t.c10 += r.c10;
      if (r.c15 !== null) t.c15 += r.c15;
      if (r.c30 !== null) t.c30 += r.c30;
    });
    return hasKnown ? t : null;
  }, [rows]);

  // ── Export ──────────────────────────────────────────────────────────────────
  function exportToExcel() {
    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const netStr = (d) =>
      d === null ? "—" : d < 0 ? `-${fmt(Math.abs(d))}` : `+${fmt(d)}`;
    const lineFor = (r) =>
      [r.no, r.surname, r.names, r.id, r.age, r.plan, r.status, fmt(r.inkomoPremium),
        fmt(r.c10), fmt(r.c15), fmt(r.c30),
        netStr(r.d10), netStr(r.d15), netStr(r.d30),
      ].map(esc).join(",");
    const totalLine = totals
      ? ["", "GRAND TOTAL", "", "", "", "", "", fmt(totals.inkomo),
          fmt(totals.c10), fmt(totals.c15), fmt(totals.c30),
          netStr(totals.inkomo - totals.c10), netStr(totals.inkomo - totals.c15), netStr(totals.inkomo - totals.c30),
        ].map(esc).join(",")
      : "";
    const csv = [HEADERS.join(","), ...rows.map(lineFor), totalLine].filter(Boolean).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Inkomo_Applicant_Register_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ── Print ───────────────────────────────────────────────────────────────────
  function printSheet() {
    const win = window.open("", "_blank", "width=1300,height=700");
    if (!win) return;
    const today = new Date().toLocaleDateString("en-ZA");
    const net = (d) => {
      if (d === null) return '<td>—</td>';
      const neg = d < 0;
      return `<td class="${neg ? "deficit" : "surplus"}">${neg ? "−" : "+"}${fmt(Math.abs(d))}</td>`;
    };
    const rowHtml = rows.map((r) => `<tr>
      <td>${r.no}</td><td>${r.surname || ""}</td><td>${r.names || ""}</td>
      <td>${r.id || ""}</td><td>${r.age}</td><td>${r.plan}</td><td>${r.status}</td>
      <td class="prem">${fmt(r.inkomoPremium)}</td>
      <td>${fmt(r.c10)}</td><td>${fmt(r.c15)}</td><td>${fmt(r.c30)}</td>
      ${net(r.d10)}${net(r.d15)}${net(r.d30)}
    </tr>`).join("");
    const grand = totals ? `<tr class="tot">
      <td colspan="7" class="lbl">GRAND TOTAL — ${totalApplicants} applicants</td>
      <td class="prem">${fmt(totals.inkomo)}</td>
      <td class="totcost">${fmt(totals.c10)}</td>
      <td class="totcost">${fmt(totals.c15)}</td>
      <td class="totcost">${fmt(totals.c30)}</td>
      <td class="${(totals.inkomo - totals.c10) < 0 ? "deficit" : "surplus"}">${(totals.inkomo - totals.c10) < 0 ? "−" : "+"}${fmt(Math.abs(totals.inkomo - totals.c10))}</td>
      <td class="${(totals.inkomo - totals.c15) < 0 ? "deficit" : "surplus"}">${(totals.inkomo - totals.c15) < 0 ? "−" : "+"}${fmt(Math.abs(totals.inkomo - totals.c15))}</td>
      <td class="${(totals.inkomo - totals.c30) < 0 ? "deficit" : "surplus"}">${(totals.inkomo - totals.c30) < 0 ? "−" : "+"}${fmt(Math.abs(totals.inkomo - totals.c30))}</td>
    </tr>` : "";
    win.document.write(`<!doctype html><html><head><meta charset="utf-8">
      <title>Inkomo — Applicant Register</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 16px; color: #1a1a1a; font-size: 11px; }
        h1 { font-size: 15px; margin: 0 0 3px; }
        .meta { font-size: 10px; color: #555; margin-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #aaa; padding: 4px 6px; text-align: left; white-space: nowrap; }
        th { background: #2e7d32; color: #fff; }
        tr:nth-child(even) td { background: #f6f6f6; }
        .prem { color: #2e7d32; font-weight: 700; }
        .deficit { color: #c62828; font-weight: 700; }
        .surplus { color: #2e7d32; font-weight: 700; }
        tr.tot td { background: #fff3f3 !important; font-weight: 700; }
        tr.tot td.lbl { color: #1a1a1a; }
        tr.tot td.prem { color: #2e7d32; }
        .totcost { color: #c62828; }
        @media print { body { padding: 0; } }
      </style></head><body>
      <h1>Inkomo Cover Plan — Applicant Register (Underwriting Premiums & Profit/Loss)</h1>
      <div class="meta">
        Generated ${today} &middot;
        ${totalApplicants} applicants (${payingApplicants} paying, ${totalApplicants - payingApplicants} not paying) &middot;
        Applicants only — no dependants &middot;
        Net = Inkomo premium − Ziyanda underwriter cost (red deficit = loss, green surplus = profit).
      </div>
      <table>
        <thead><tr>${HEADERS.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rowHtml}${grand}</tbody>
      </table>
      <script>window.onload=function(){setTimeout(function(){window.print();},300);}<\/script>
    </body></html>`);
    win.document.close();
  }

  // ── Render helpers ──────────────────────────────────────────────────────────
  const NetCell = ({ v }) => {
    if (v === null || v === undefined) return <td className="px-3 py-2 text-right text-muted-foreground">—</td>;
    const neg = v < 0;
    return (
      <td className={`px-3 py-2 text-right whitespace-nowrap font-semibold ${neg ? "text-destructive" : "text-primary"}`}>
        {neg ? "−" : "+"}{fmt(Math.abs(v))}
      </td>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <UserRound className="w-5 h-5 text-primary" />
            Applicant Register — Underwriting Premiums & Profit/Loss
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {totalApplicants} applicants ({payingApplicants} paying, {totalApplicants - payingApplicants} not paying)
            · applicants only, no dependants · Red = loss/deficit, Green = profit/surplus
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={printSheet} disabled={loading || !rows.length}>
            <Printer className="w-4 h-4" /> Print
          </Button>
          <Button
            variant="outline"
            onClick={() => exportRegulatoryRegisterPDF(
              [...members].sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""))
            )}
            disabled={loading || !rows.length}
          >
            <Download className="w-4 h-4" /> Member Data PDF
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              const listed = members
                .filter((m) => APPLICANT_FILE_IDS.has(normalizeId(m.id_number)))
                .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
              if (!listed.length) { window.alert("No members in the app match the ID numbers in the attached file."); return; }
              exportRegulatoryRegisterPDF(listed, "Inkomo_Listed_Members_Data_Register");
            }}
            disabled={loading || !rows.length}
          >
            <Download className="w-4 h-4" /> Listed Members PDF
          </Button>
          <Button onClick={exportToExcel} disabled={loading || !rows.length}>
            <Download className="w-4 h-4" /> Export to Excel
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-primary text-primary-foreground z-10">
              <tr>
                {HEADERS.map((h) => (
                  <th key={h} className="text-left font-semibold px-3 py-2 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={HEADERS.length} className="px-3 py-10 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    Loading applicants…
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={HEADERS.length} className="px-3 py-10 text-center text-muted-foreground">
                    No applicants found.
                  </td>
                </tr>
              )}
              {!loading && rows.map((r) => (
                <tr key={r.no} className="border-b border-border hover:bg-muted/50">

                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{r.no}</td>
                  <td className="px-3 py-2 font-medium">{r.surname}</td>
                  <td className="px-3 py-2">{r.names}</td>
                  <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{r.id}</td>
                  <td className="px-3 py-2 text-center">{r.age}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-xs text-muted-foreground">{r.plan}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                      r.status === "Paying" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}>{r.status}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-primary whitespace-nowrap">
                    R{r.inkomoPremium}/mo
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-right">{fmt(r.c10)}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-right">{fmt(r.c15)}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-right">{fmt(r.c30)}</td>
                  <NetCell v={r.d10} /><NetCell v={r.d15} /><NetCell v={r.d30} />
                </tr>
              ))}
              {!loading && totals && (
                <tr className="border-t-2 border-primary bg-primary/10 sticky bottom-0">
                  <td className="px-3 py-2 font-bold text-primary" colSpan={7}>GRAND TOTAL — {totalApplicants} applicants</td>
                  <td className="px-3 py-2 text-right font-bold text-primary whitespace-nowrap">
                    {fmt(totals.inkomo)}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.c10)}</td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.c15)}</td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.c30)}</td>
                  <td className="px-3 py-2 text-right font-bold whitespace-nowrap" style={{ color: (totals.inkomo - totals.c10) < 0 ? 'hsl(var(--destructive))' : 'hsl(var(--primary))' }}>
                    {((totals.inkomo - totals.c10) < 0 ? "−" : "+")}{fmt(Math.abs(totals.inkomo - totals.c10))}
                  </td>
                  <td className="px-3 py-2 text-right font-bold whitespace-nowrap" style={{ color: (totals.inkomo - totals.c15) < 0 ? 'hsl(var(--destructive))' : 'hsl(var(--primary))' }}>
                    {((totals.inkomo - totals.c15) < 0 ? "−" : "+")}{fmt(Math.abs(totals.inkomo - totals.c15))}
                  </td>
                  <td className="px-3 py-2 text-right font-bold whitespace-nowrap" style={{ color: (totals.inkomo - totals.c30) < 0 ? 'hsl(var(--destructive))' : 'hsl(var(--primary))' }}>
                    {((totals.inkomo - totals.c30) < 0 ? "−" : "+")}{fmt(Math.abs(totals.inkomo - totals.c30))}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}