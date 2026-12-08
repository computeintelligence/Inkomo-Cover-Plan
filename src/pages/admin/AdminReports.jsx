import React, { useState, useMemo } from "react";
import { db } from "@/api/supabaseClient";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";
import { formatCurrency, PLANS } from "@/lib/plans";
import { BRANCH_LIST, BRANCHES } from "@/lib/branches";
import { Banknote, TrendingUp, Users, FileText, Beef, Activity, ArrowUpRight, ArrowDownRight, Download } from "lucide-react";
import { exportTablePDF } from "@/lib/pdfExport";

const COLORS = [
  "hsl(145, 45%, 28%)",
  "hsl(42, 75%, 50%)",
  "hsl(30, 40%, 35%)",
  "hsl(145, 30%, 45%)",
  "hsl(42, 60%, 65%)",
];

const BRANCH_COLORS = {
  ladysmith: "hsl(145, 45%, 28%)",
  port_shepstone: "hsl(42, 75%, 50%)",
  nongoma: "hsl(30, 40%, 45%)",
  durban: "hsl(200, 60%, 45%)",
};

function StatCard({ icon: Icon, label, value, sub, trend }) {
  const isUp = trend > 0;
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Icon className="w-5 h-5 text-primary" />
          </div>
          {trend !== undefined && (
            <Badge variant="outline" className={`text-xs flex items-center gap-0.5 ${isUp ? "text-green-600 border-green-200 bg-green-50" : "text-red-500 border-red-200 bg-red-50"}`}>
              {isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {Math.abs(trend)}%
            </Badge>
          )}
        </div>
        <p className="text-2xl font-bold mt-3">{value}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
        {sub && <p className="text-xs text-muted-foreground/70 mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

const CustomTooltip = ({ active, payload, label, formatter }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-border rounded-lg shadow-lg p-3 text-sm">
      <p className="font-semibold mb-1 text-foreground">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="text-xs">
          {p.name}: {formatter ? formatter(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

export default function AdminReports() {
  const [period, setPeriod] = useState("6");

  const { data: payments = [] } = useQuery({ queryKey: ["all-payments"], queryFn: () => db.entities.Payment.list("-created_date", 5000) });
  const { data: members = [] } = useQuery({ queryKey: ["all-members"], queryFn: () => db.entities.MemberProfile.list("-created_date", 5000) });
  const { data: claims = [] } = useQuery({ queryKey: ["all-claims"], queryFn: () => db.entities.Claim.list("-created_date", 500) });
  const { data: cows = [] } = useQuery({ queryKey: ["all-cows"], queryFn: () => db.entities.Cow.list("-created_date", 500) });
  const { data: sales = [] } = useQuery({ queryKey: ["all-sales"], queryFn: () => db.entities.Sale.list("-created_date", 500) });

  const months = useMemo(() => {
    const arr = [];
    for (let i = parseInt(period) - 1; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      arr.push({
        key: d.toISOString().slice(0, 7),
        label: d.toLocaleDateString("en-ZA", { month: "short", year: "2-digit" }),
      });
    }
    return arr;
  }, [period]);

  // --- Monthly revenue by branch ---
  const branchRevenueData = useMemo(() => {
    return months.map(({ key, label }) => {
      const row = { month: label };
      BRANCH_LIST.forEach((b) => {
        const total = payments
          .filter((p) => p.month === key && p.status === "paid")
          .filter((p) => {
            const member = members.find((m) => m.id === p.member_profile_id);
            return member?.branch === b.id;
          })
          .reduce((s, p) => s + (p.amount || 0), 0);
        row[b.id] = total;
      });
      return row;
    });
  }, [months, payments, members]);

  // --- Overall monthly revenue with growth trend ---
  const revenueGrowthData = useMemo(() => {
    return months.map(({ key, label }) => {
      const total = payments
        .filter((p) => p.month === key && p.status === "paid")
        .reduce((s, p) => s + (p.amount || 0), 0);
      return { month: label, revenue: total };
    });
  }, [months, payments]);

  // --- Top cattle breeds by sales ---
  const breedSalesData = useMemo(() => {
    const map = {};
    cows.forEach((c) => {
      if (!map[c.breed]) map[c.breed] = { breed: c.breed, sold: 0, available: 0, revenue: 0 };
      if (c.status === "sold") {
        map[c.breed].sold += 1;
        map[c.breed].revenue += c.price || 0;
      } else if (c.status === "available") {
        map[c.breed].available += 1;
      }
    });
    return Object.values(map).sort((a, b) => b.sold - a.sold).slice(0, 8);
  }, [cows]);

  // --- Member retention: active vs lapsed/cancelled per month ---
  const retentionData = useMemo(() => {
    return months.map(({ key, label }) => {
      const monthMembers = members.filter((m) => m.join_date && m.join_date <= `${key}-31`);
      const active = monthMembers.filter((m) => m.status === "active").length;
      const lapsed = monthMembers.filter((m) => m.status === "lapsed" || m.status === "cancelled").length;
      const total = monthMembers.length;
      const rate = total > 0 ? Math.round((active / total) * 100) : 0;
      return { month: label, active, lapsed, retentionRate: rate };
    });
  }, [months, members]);

  // --- Member growth per branch ---
  const membersByBranch = useMemo(() => {
    return BRANCH_LIST.map((b) => ({
      branch: b.label,
      active: members.filter((m) => m.branch === b.id && m.status === "active").length,
      pending: members.filter((m) => m.branch === b.id && m.status === "pending").length,
      lapsed: members.filter((m) => m.branch === b.id && (m.status === "lapsed" || m.status === "cancelled")).length,
    }));
  }, [members]);

  // --- Plan distribution ---
  const planData = useMemo(() => {
    return Object.values(PLANS).map((plan) => ({
      name: plan.name.split("–")[0].trim(),
      value: members.filter((m) => m.plan === plan.id).length,
    })).filter((p) => p.value > 0);
  }, [members]);

  // --- Summary stats ---
  const totalRevenue = payments.filter((p) => p.status === "paid").reduce((s, p) => s + (p.amount || 0), 0);
  const activeMembers = members.filter((m) => m.status === "active").length;
  const retentionRate = members.length > 0 ? Math.round((activeMembers / members.length) * 100) : 0;
  const claimsPaid = claims.filter((c) => c.status === "paid_out").length;
  const totalSalesRevenue = sales.reduce((s, sl) => s + (sl.amount || 0), 0);

  const prevPeriodStart = months[0]?.key;
  const currentMonthRevenue = revenueGrowthData[revenueGrowthData.length - 1]?.revenue || 0;
  const prevMonthRevenue = revenueGrowthData[revenueGrowthData.length - 2]?.revenue || 0;
  const revGrowth = prevMonthRevenue > 0 ? Math.round(((currentMonthRevenue - prevMonthRevenue) / prevMonthRevenue) * 100) : 0;

  return (
    <div className="space-y-6 max-w-7xl pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Analytics & Reports</h2>
          <p className="text-sm text-muted-foreground">Business performance across all branches</p>
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="3">Last 3 Months</SelectItem>
            <SelectItem value="6">Last 6 Months</SelectItem>
            <SelectItem value="12">Last 12 Months</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => {
          exportTablePDF({
            title: "Inkomo Cover Plan — Revenue Report",
            subtitle: `Period: Last ${period} months`,
            filename: `revenue-report-${new Date().toISOString().slice(0,10)}`,
            columns: ["Month", ...BRANCH_LIST.map((b) => b.label), "Total"],
            rows: branchRevenueData.map((row) => {
              const total = BRANCH_LIST.reduce((s, b) => s + (row[b.id] || 0), 0);
              return [row.month, ...BRANCH_LIST.map((b) => `R${(row[b.id] || 0).toLocaleString()}`), `R${total.toLocaleString()}`];
            }),
          });
          exportTablePDF({
            title: "Inkomo Cover Plan — Member Status by Branch",
            subtitle: `Generated ${new Date().toLocaleDateString("en-ZA")}`,
            filename: `member-branch-report-${new Date().toISOString().slice(0,10)}`,
            columns: ["Branch", "Active", "Pending", "Lapsed", "Retention %"],
            rows: membersByBranch.map((row) => {
              const total = row.active + row.pending + row.lapsed;
              const rate = total > 0 ? Math.round((row.active / total) * 100) : 0;
              return [row.branch, row.active, row.pending, row.lapsed, `${rate}%`];
            }),
            orientation: "portrait",
          });
        }}>
          <Download className="w-4 h-4 mr-1" /> Export PDF
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Banknote} label="Total Policy Revenue" value={formatCurrency(totalRevenue)} trend={revGrowth} sub={`This month: ${formatCurrency(currentMonthRevenue)}`} />
        <StatCard icon={Users} label="Active Members" value={activeMembers} sub={`${retentionRate}% retention rate`} trend={retentionRate - 100 > 0 ? retentionRate - 100 : undefined} />
        <StatCard icon={Beef} label="Cattle Sales Revenue" value={formatCurrency(totalSalesRevenue)} sub={`${sales.length} sales recorded`} />
        <StatCard icon={FileText} label="Claims Paid Out" value={claimsPaid} sub={`${claims.length} total claims submitted`} />
      </div>

      {/* Monthly Revenue Growth */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Monthly Revenue Growth</CardTitle>
          <CardDescription>Total policy income across all branches per month</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueGrowthData}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(145, 45%, 28%)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(145, 45%, 28%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(40, 15%, 88%)" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `R${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip formatter={formatCurrency} />} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="hsl(145, 45%, 28%)" strokeWidth={2} fill="url(#revGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Revenue by Branch */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Revenue by Branch</CardTitle>
          <CardDescription>Monthly policy income breakdown per branch</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchRevenueData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(40, 15%, 88%)" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `R${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip formatter={formatCurrency} />} />
                <Legend />
                {BRANCH_LIST.map((b) => (
                  <Bar key={b.id} dataKey={b.id} name={b.label} fill={BRANCH_COLORS[b.id]} radius={[3, 3, 0, 0]} stackId="a" />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Member Retention */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Member Retention Rate</CardTitle>
          <CardDescription>Active vs lapsed member trend over time</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={retentionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(40, 15%, 88%)" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis yAxisId="left" fontSize={12} />
                <YAxis yAxisId="right" orientation="right" fontSize={12} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar yAxisId="left" dataKey="active" name="Active" fill="hsl(145, 45%, 28%)" radius={[3, 3, 0, 0]} />
                <Bar yAxisId="left" dataKey="lapsed" name="Lapsed" fill="hsl(0, 72%, 51%)" radius={[3, 3, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="retentionRate" name="Retention %" stroke="hsl(42, 75%, 50%)" strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Bottom Row: Breeds + Plan Distribution + Members by Branch */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Cattle Breeds */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top-Selling Cattle Breeds</CardTitle>
            <CardDescription>Units sold and available by breed</CardDescription>
          </CardHeader>
          <CardContent>
            {breedSalesData.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={breedSalesData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(40, 15%, 88%)" />
                    <XAxis type="number" fontSize={12} />
                    <YAxis dataKey="breed" type="category" fontSize={11} width={90} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Bar dataKey="sold" name="Sold" fill="hsl(145, 45%, 28%)" radius={[0, 3, 3, 0]} />
                    <Bar dataKey="available" name="Available" fill="hsl(42, 75%, 50%)" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">No cattle data yet</div>
            )}
          </CardContent>
        </Card>

        {/* Plan Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Plan Distribution</CardTitle>
            <CardDescription>Members per plan type</CardDescription>
          </CardHeader>
          <CardContent>
            {planData.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={planData} dataKey="value" nameKey="name" cx="50%" cy="45%" outerRadius={75} label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {planData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend iconType="circle" iconSize={8} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">No member data yet</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Members by Branch Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Member Status by Branch</CardTitle>
          <CardDescription>Active, pending, and lapsed members per location</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground text-xs">
                  <th className="text-left py-2 pr-4 font-medium">Branch</th>
                  <th className="text-right py-2 px-4 font-medium">Active</th>
                  <th className="text-right py-2 px-4 font-medium">Pending</th>
                  <th className="text-right py-2 px-4 font-medium">Lapsed</th>
                  <th className="text-right py-2 pl-4 font-medium">Retention</th>
                </tr>
              </thead>
              <tbody>
                {membersByBranch.map((row) => {
                  const total = row.active + row.pending + row.lapsed;
                  const rate = total > 0 ? Math.round((row.active / total) * 100) : 0;
                  return (
                    <tr key={row.branch} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-3 pr-4 font-medium">{row.branch}</td>
                      <td className="py-3 px-4 text-right">
                        <Badge variant="outline" className="text-green-700 border-green-200 bg-green-50">{row.active}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Badge variant="outline" className="text-yellow-700 border-yellow-200 bg-yellow-50">{row.pending}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">{row.lapsed}</Badge>
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <span className={`font-semibold text-sm ${rate >= 70 ? "text-green-600" : rate >= 40 ? "text-yellow-600" : "text-red-500"}`}>
                          {rate}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}