import React, { useMemo, useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Download, Printer, Table as TableIcon, Loader2 } from "lucide-react";
import { getMemberPlans, getTotalMonthlyPremium } from "@/lib/plans";

// ─── Ziyanda underwriting rates (per person per month) ────────────────────────
const RATES = {
  family: {
    "16-64": { 10000: 71.37, 15000: 107.06, 30000: 214.11 },
    "65-74": { 10000: 223.73, 15000: 335.60, 30000: 671.19 },
    "75-84": { 10000: 329.16, 15000: 493.74, 30000: 987.48 },
    "85-100": { 10000: 646.49, 15000: 969.74, 30000: 1939.47 },
  },
  individual: {
    "16-64": { 10000: 32.76, 15000: 49.14, 30000: 98.28 },
    "65-74": { 10000: 104.13, 15000: 156.20, 30000: 312.39 },
    "75-84": { 10000: 156.78, 15000: 235.17, 30000: 470.34 },
    "85-100": { 10000: 247.39, 15000: 371.09, 30000: 742.17 },
  },
  adult_dependent: {
    "16-64": { 10000: 24.96, 15000: 37.44, 30000: 74.88 },
    "65-74": { 10000: 120.12, 15000: 180.18, 30000: 360.36 },
    "75-84": { 10000: 212.29, 15000: 318.44, 30000: 636.87 },
    "85-100": { 10000: 287.82, 15000: 431.73, 30000: 863.46 },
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

function familyRelationship(fm) {
  switch (fm?.relationship) {
    case "spouse": return "Spouse";
    case "child":  return "Child";
    default:       return "Adult Dep.";
  }
}

function memberPlanLabel(m) {
  const plans = getMemberPlans(m);
  if (!plans.length) return "No Plan";
  return plans.map((p) => `${p.name.split("–")[0].trim()} (R${p.price})`).join(" + ");
}

const HEADERS = [
  "No", "Surname", "Names", "ID", "Age", "Relationship", "Status",
  "R10k Cost", "R15k Cost", "R30k Cost",
  "Net R10k", "Net R15k", "Net R30k",
];

export default function AdminPayingMembers() {
  const [members, setMembers]  = useState([]);
  const [family,  setFamily]   = useState([]);
  const [loading, setLoading]  = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const all     = await db.entities.MemberProfile.list("-created_date", 5000);
        const fetched = await db.entities.FamilyMember.list("-created_date", 5000);
        setMembers(all     || []);
        setFamily (fetched || []);
      } catch (e) {
        console.error("Failed to load members", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const rows = useMemo(() => {
    const byMember = {};
    family.forEach((fm) => { (byMember[fm.member_profile_id] ||= []).push(fm); });

    const list = [];
    let no = 1;
    const sorted = [...members].sort((a, b) =>
      (a.full_name || "").localeCompare(b.full_name || "")
    );

    sorted.forEach((m) => {
      const paying = m.status === "active" && getMemberPlans(m).length > 0;
      const status = paying ? "Paying" : "Not Paying";
      const { surname, names } = splitName(m.full_name);
      const age = ageFromIdOrDob(m.id_number, m.date_of_birth);
      const deps = byMember[m.id] || [];
      const appCategory = deps.length > 0 ? "family" : "individual";
      const appPrem = premium(appCategory, age);
      const inkomoPremium = getTotalMonthlyPremium(m);

      // Family accumulators
      const totals = { 10000: 0, 15000: 0, 30000: 0 };
      let incomplete = false;

      const addCost = (prem) => {
        if (!prem) { incomplete = true; return; }
        COVERS.forEach((c) => { totals[c] += prem[c] || 0; });
      };

      // Applicant row
      list.push({
        type: "person",
        no: no++,
        surname, names,
        id: m.id_number || "",
        age: age !== null ? age : "—",
        relationship: "Applicant",
        status,
        p10: appPrem ? appPrem[10000] : null,
        p15: appPrem ? appPrem[15000] : null,
        p30: appPrem ? appPrem[30000] : null,
      });
      addCost(appPrem);

      // Dependants
      deps.forEach((fm) => {
        const fmAge = ageFromIdOrDob(fm.id_number, fm.date_of_birth);
        const rel = familyRelationship(fm);

        if (fmAge !== null && fmAge < 21) {
          list.push({
            type: "person", no: no++,
            ...splitName(fm.full_name),
            id: fm.id_number || "",
            age: fmAge,
            relationship: rel,
            status,
            p10: 0, p15: 0, p30: 0,
            isFree: true,
          });
          return; // free — adds nothing to underwriter cost
        }

        const adPrem = premium("adult_dependent", fmAge);
        list.push({
          type: "person", no: no++,
          ...splitName(fm.full_name),
          id: fm.id_number || "",
          age: fmAge !== null ? fmAge : "—",
          relationship: "Adult Dep.",
          status,
          p10: adPrem ? adPrem[10000] : null,
          p15: adPrem ? adPrem[15000] : null,
          p30: adPrem ? adPrem[30000] : null,
        });
        addCost(adPrem);
      });

      // Net per cover level: surplus (inkomo > cost) positive, deficit negative
      const net = (c) => (incomplete ? null : inkomoPremium - totals[c]);

      list.push({
        type: "total",
        no: "Σ",
        label: `${memberPlanLabel(m)} · R${inkomoPremium}/mo · ${deps.length + 1} people`,
        planPremium: inkomoPremium,
        t10: totals[10000],
        t15: totals[15000],
        t30: totals[30000],
        d10: net(10000),
        d15: net(15000),
        d30: net(30000),
        status,
      });
    });
    return list;
  }, [members, family]);

  const totalPeople    = rows.filter((r) => r.type === "person").length;
  const totalApplicants  = members.length;
  const payingApplicants = useMemo(
    () => members.filter((m) => m.status === "active" && getMemberPlans(m).length > 0).length,
    [members]
  );

  // ── Grand totals across all families/family-total rows ──────────────────────
  const totals = useMemo(() => {
    const t = { inkomo: 0, t10: 0, t15: 0, t30: 0 };
    let hasKnown = false;
    rows.forEach((r) => {
      if (r.type !== "total") return;
      if (r.planPremium) t.inkomo += r.planPremium;
      if (!r.incomplete) { t.t10 += r.t10 || 0; t.t15 += r.t15 || 0; t.t30 += r.t30 || 0; hasKnown = true; }
    });
    return hasKnown ? t : null;
  }, [rows]);

  // ── Export ──────────────────────────────────────────────────────────────────
  function exportToExcel() {
    const esc = (v) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lineFor = (r) => {
      if (r.type === "total") {
        return ["", "FAMILY TOTAL", r.label, "", "", "", r.status,
          r.incomplete ? "(partial)" : fmt(r.t10),
          r.incomplete ? "(partial)" : fmt(r.t15),
          r.incomplete ? "(partial)" : fmt(r.t30),
          r.d10 === null ? "—" : (r.d10 < 0 ? `-${fmt(Math.abs(r.d10))}` : `+${fmt(r.d10)}`),
          r.d15 === null ? "—" : (r.d15 < 0 ? `-${fmt(Math.abs(r.d15))}` : `+${fmt(r.d15)}`),
          r.d30 === null ? "—" : (r.d30 < 0 ? `-${fmt(Math.abs(r.d30))}` : `+${fmt(r.d30)}`),
        ].map(esc).join(",");
      }
      return [r.no, r.surname, r.names, r.id, r.age, r.relationship, r.status,
        r.isFree ? "Free" : fmt(r.p10),
        r.isFree ? "Free" : fmt(r.p15),
        r.isFree ? "Free" : fmt(r.p30),
        "", "", "", // net columns — blank for person rows
      ].map(esc).join(",");
    };
    const netStr = (d) => (d === null ? "—" : d < 0 ? `-${fmt(Math.abs(d))}` : `+${fmt(d)}`);
    const totalLine = totals
      ? ["", "GRAND TOTAL", `Inkomo premiums: ${fmt(totals.inkomo)}/mo`, "", "", "", "",
          fmt(totals.t10), fmt(totals.t15), fmt(totals.t30),
          netStr(totals.inkomo - totals.t10), netStr(totals.inkomo - totals.t15), netStr(totals.inkomo - totals.t30),
        ].map(esc).join(",")
      : "";
    const csv = [HEADERS.join(","), ...rows.map(lineFor), totalLine].filter(Boolean).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url;
    a.download = `Inkomo_Member_Register_${new Date().toISOString().slice(0, 10)}.csv`;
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
    const rowHtml = rows.map((r) => {
      if (r.type === "total") {
        return `<tr class="tot">
          <td colspan="3" class="lbl">FAMILY TOTAL — ${r.label}</td>
          <td colspan="4" class="prem">Inkomo premium: R${r.planPremium}/mo</td>
          <td class="totcost">${r.incomplete ? "(partial)" : fmt(r.t10)}</td>
          <td class="totcost">${r.incomplete ? "(partial)" : fmt(r.t15)}</td>
          <td class="totcost">${r.incomplete ? "(partial)" : fmt(r.t30)}</td>
          ${net(r.d10)}${net(r.d15)}${net(r.d30)}
        </tr>`;
      }
      return `<tr>
        <td>${r.no}</td><td>${r.surname || ""}</td><td>${r.names || ""}</td>
        <td>${r.id || ""}</td><td>${r.age}</td><td>${r.relationship}</td><td>${r.status}</td>
        <td${r.isFree ? ' class="free"' : ""}>${r.isFree ? "Free" : fmt(r.p10)}</td>
        <td${r.isFree ? ' class="free"' : ""}>${r.isFree ? "Free" : fmt(r.p15)}</td>
        <td${r.isFree ? ' class="free"' : ""}>${r.isFree ? "Free" : fmt(r.p30)}</td>
        <td colspan="3"></td>
      </tr>`;
    }).join("");
    const grandHtml = totals ? `<tr class="gtot">
      <td colspan="3" class="lbl">GRAND TOTAL — all ${totalApplicants} families</td>
      <td colspan="4" class="prem">Inkomo premiums: ${fmt(totals.inkomo)}/mo</td>
      <td class="totcost">${fmt(totals.t10)}</td>
      <td class="totcost">${fmt(totals.t15)}</td>
      <td class="totcost">${fmt(totals.t30)}</td>
      ${net(totals.inkomo - totals.t10)}${net(totals.inkomo - totals.t15)}${net(totals.inkomo - totals.t30)}
    </tr>` : "";
    win.document.write(`<!doctype html><html><head><meta charset="utf-8">
      <title>Inkomo — Member Register</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 16px; color: #1a1a1a; font-size: 11px; }
        h1 { font-size: 15px; margin: 0 0 3px; }
        .meta { font-size: 10px; color: #555; margin-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #aaa; padding: 4px 6px; text-align: left; white-space: nowrap; }
        th { background: #2e7d32; color: #fff; }
        tr:nth-child(even) td { background: #f6f6f6; }
        .free { color: #2e7d32; font-style: italic; }
        tr.tot td { background: #fff3f3 !important; font-weight: 700; }
        tr.tot td.lbl { color: #1a1a1a; }
        tr.tot td.prem { color: #2e7d32; }
        .totcost { color: #c62828; } /* underwriter cost total — red */
        tr.gtot td { background: #ffe0e0 !important; font-weight: 800; border-top: 2px solid #c62828; }
        .deficit { color: #c62828; font-weight: 700; }   /* loss — red */
        .surplus { color: #2e7d32; font-weight: 700; }   /* profit — green */
        @media print { body { padding: 0; } }
      </style></head><body>
      <h1>Inkomo Cover Plan — Member Register with Underwriting Premiums & Profit/Loss</h1>
      <div class="meta">
        Generated ${today} &middot;
        ${totalApplicants} members (${payingApplicants} paying, ${totalApplicants - payingApplicants} not paying) &middot;
        ${totalPeople} people &middot;
        Net = Inkomo premium − Ziyanda underwriter cost
        (red deficit = loss, green surplus = profit); dependants under 21 are free.
      </div>
      <table>
        <thead><tr>${HEADERS.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rowHtml}${grandHtml}</tbody>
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
            <TableIcon className="w-5 h-5 text-primary" />
            Member Register — Underwriting Premiums & Profit/Loss
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {totalApplicants} members ({payingApplicants} paying, {totalApplicants - payingApplicants} not paying)
            · {totalPeople} people · Red = loss/deficit, Green = profit/surplus · Dependants under 21 are free
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={printSheet} disabled={loading || !rows.length}>
            <Printer className="w-4 h-4" /> Print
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
                  <th key={h} className="text-left font-semibold px-3 py-2 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={HEADERS.length} className="px-3 py-10 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                    Loading members…
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={HEADERS.length} className="px-3 py-10 text-center text-muted-foreground">
                    No members found.
                  </td>
                </tr>
              )}
              {!loading && rows.map((r, i) => {
                if (r.type === "total") {
                  return (
                    <tr key={`t-${i}`} className="border-b-2 border-primary/30 bg-destructive/5">
                      <td className="px-3 py-2 text-center font-bold text-destructive/70">{r.no}</td>
                      <td className="px-3 py-2 font-bold" colSpan={2}>
                        <span className="text-destructive">FAMILY TOTAL —</span>{" "}
                        <span className="text-foreground">{r.label.split(" · ")[0]}</span>
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          {r.label.split(" · ").slice(1).join(" · ")}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-bold text-primary whitespace-nowrap">R{r.planPremium}/mo</td>
                      <td className="px-3 py-2"></td>
                      <td className="px-3 py-2"></td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                          r.status === "Paying" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                        }`}>{r.status}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">
                        {r.incomplete ? "(partial)" : fmt(r.t10)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">
                        {r.incomplete ? "(partial)" : fmt(r.t15)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">
                        {r.incomplete ? "(partial)" : fmt(r.t30)}
                      </td>
                      <NetCell v={r.d10} /><NetCell v={r.d15} /><NetCell v={r.d30} />
                    </tr>
                  );
                }
                return (
                  <tr key={r.no} className="border-b border-border hover:bg-muted/50">
                    <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{r.no}</td>
                    <td className="px-3 py-2 font-medium">{r.surname}</td>
                    <td className="px-3 py-2">{r.names}</td>
                    <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{r.id}</td>
                    <td className="px-3 py-2 text-center">{r.age}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-primary/10 text-primary px-2 py-0.5 text-xs font-semibold">
                        {r.relationship}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                        r.status === "Paying" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                      }`}>{r.status}</span>
                    </td>
                    <td className={`px-3 py-2 whitespace-nowrap text-right ${r.isFree ? "text-primary italic text-xs" : ""}`}>
                      {r.isFree ? "Free" : fmt(r.p10)}
                    </td>
                    <td className={`px-3 py-2 whitespace-nowrap text-right ${r.isFree ? "text-primary italic text-xs" : ""}`}>
                      {r.isFree ? "Free" : fmt(r.p15)}
                    </td>
                    <td className={`px-3 py-2 whitespace-nowrap text-right ${r.isFree ? "text-primary italic text-xs" : ""}`}>
                      {r.isFree ? "Free" : fmt(r.p30)}
                    </td>
                    <td className="px-3 py-2"></td>
                    <td className="px-3 py-2"></td>
                    <td className="px-3 py-2"></td>
                  </tr>
                );
              })}
              {!loading && totals && (
                <tr className="border-t-2 border-primary bg-destructive/10">
                  <td className="px-3 py-2 text-center font-bold text-destructive">Σ</td>
                  <td className="px-3 py-2 font-bold" colSpan={3}>
                    <span className="text-destructive">GRAND TOTAL — all {totalApplicants} families</span>
                  </td>
                  <td className="px-3 py-2 font-bold text-primary whitespace-nowrap">{fmt(totals.inkomo)}/mo</td>
                  <td className="px-3 py-2"></td>
                  <td className="px-3 py-2"></td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.t10)}</td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.t15)}</td>
                  <td className="px-3 py-2 text-right font-bold text-destructive whitespace-nowrap">{fmt(totals.t30)}</td>
                  <NetCell v={totals.inkomo - totals.t10} /><NetCell v={totals.inkomo - totals.t15} /><NetCell v={totals.inkomo - totals.t30} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}