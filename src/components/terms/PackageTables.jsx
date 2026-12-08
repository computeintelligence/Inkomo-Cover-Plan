import React from "react";
import { PLANS, ADDONS, PACKS, ADMIN_FEE, EXTENDED_FAMILY_FEE, formatCurrency } from "@/lib/plans";

const COVER = {
  plan_1: 60000, // 4 cows x R15,000
  plan_2: 15000, // 1 cow
  plan_3: 15000, // 1 cow
  plan_4: 5000, // grocery
  plan_5: 3000, // goat
  pack_pensioner: 23000,
  pack_family: 150000, // 10 cows x R15,000
};

const HEAD = "text-left font-semibold px-3 py-2.5 whitespace-nowrap";
const CELL = "px-3 py-2.5 align-top";

function Table({ children }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm border-collapse">{children}</table>
    </div>
  );
}

function PlansTable({ plans, label }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-foreground">{label}</h3>
      <Table>
        <thead className="bg-primary text-primary-foreground text-xs">
          <tr>
            <th className={HEAD}>Package</th>
            <th className={HEAD}>Monthly premium</th>
            <th className={HEAD}>Members covered</th>
            <th className={HEAD}>Age range</th>
            <th className={HEAD}>Benefit</th>
            <th className={HEAD}>Cover amount</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id} className="border-t border-border even:bg-muted/40">
              <td className={`${CELL} font-medium`}>{p.name}</td>
              <td className={`${CELL} font-semibold text-primary whitespace-nowrap`}>{formatCurrency(p.price)}/mo</td>
              <td className={CELL}>{p.members}</td>
              <td className={`${CELL} whitespace-nowrap`}>{p.ageRange}</td>
              <td className={`${CELL} text-xs text-muted-foreground`}>{p.benefit}</td>
              <td className={`${CELL} whitespace-nowrap`}>{formatCurrency(COVER[p.id] || 0)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

export default function PackageTables() {
  return (
    <div className="space-y-5 pt-1">
      <PlansTable plans={Object.values(PLANS).filter((p) => !p.isPack)} label="Individual and family plans" />
      <PlansTable plans={PACKS} label="Value packs" />
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Optional add-ons (per beneficiary, per month)</h3>
        <Table>
          <thead className="bg-primary text-primary-foreground text-xs">
            <tr>
              <th className={HEAD}>Add-on</th>
              <th className={HEAD}>Monthly fee</th>
              <th className={HEAD}>Benefit value</th>
              <th className={HEAD}>Description</th>
            </tr>
          </thead>
          <tbody>
            {ADDONS.map((a) => (
              <tr key={a.id} className="border-t border-border even:bg-muted/40">
                <td className={`${CELL} font-medium`}>{a.label}</td>
                <td className={`${CELL} font-semibold text-primary whitespace-nowrap`}>{formatCurrency(a.fee)}/mo</td>
                <td className={`${CELL} whitespace-nowrap`}>{formatCurrency(a.value)}</td>
                <td className={`${CELL} text-xs text-muted-foreground`}>{a.description}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <span className="font-semibold">Once-off administration fee:</span> {formatCurrency(ADMIN_FEE)} on joining.
        </div>
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <span className="font-semibold">Extended family member:</span> {formatCurrency(EXTENDED_FAMILY_FEE)} per member per month.
        </div>
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <span className="font-semibold">Cow savings:</span> your chosen monthly amount, saved towards livestock.
        </div>
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <span className="font-semibold">Waiting period:</span> 6 months on every new member and beneficiary.
        </div>
      </div>
    </div>
  );
}