import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "@/api/supabaseClient";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, Loader2, Filter } from "lucide-react";
import { PLANS } from "@/lib/plans";
import { BRANCHES, BRANCH_LIST } from "@/lib/branches";

const RELATIONSHIP_LABELS = {
  spouse: "Spouse",
  child: "Child",
  parent: "Parent",
  sibling: "Sibling",
  extended: "Extended",
};

export default function AllBeneficiaries() {
  const [branchFilter, setBranchFilter] = useState("all");
  const [policyNumber, setPolicyNumber] = useState("");
  const [memberName, setMemberName] = useState("");
  const [dobFilter, setDobFilter] = useState("");

  const { data: profiles = [], isLoading: loadingProfiles } = useQuery({
    queryKey: ["beneficiary-profiles", "all"],
    queryFn: () => db.entities.MemberProfile.filter({}, "-created_date", 1000),
  });

  const { data: beneficiaries = [], isLoading: loadingBen } = useQuery({
    queryKey: ["all-beneficiaries", "all"],
    queryFn: () => db.entities.FamilyMember.filter({}, "-created_date", 2000),
  });

  const profileMap = useMemo(() => {
    const m = {};
    (profiles || []).forEach((p) => { m[p.id] = p; });
    return m;
  }, [profiles]);

  const rows = useMemo(() => {
    const list = (beneficiaries || []).filter((b) => b.member_profile_id && profileMap[b.member_profile_id]);

    const policyTerm = policyNumber.trim().toLowerCase();
    const memberTerm = memberName.trim().toLowerCase();

    return list.filter((b) => {
      const p = profileMap[b.member_profile_id];

      if (branchFilter !== "all" && p?.branch !== branchFilter) return false;
      if (policyTerm && !(p?.account_number || "").toLowerCase().includes(policyTerm)) return false;
      if (memberTerm && !(p?.full_name || "").toLowerCase().includes(memberTerm)) return false;
      if (dobFilter && (b.date_of_birth || "").slice(0, 10) !== dobFilter) return false;

      return true;
    });
  }, [beneficiaries, profileMap, branchFilter, policyNumber, memberName, dobFilter]);

  const isLoading = loadingProfiles || loadingBen;
  const hasFilters = branchFilter !== "all" || policyNumber || memberName || dobFilter;

  const clearFilters = () => {
    setBranchFilter("all");
    setPolicyNumber("");
    setMemberName("");
    setDobFilter("");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Filter className="w-4 h-4" /> Filters
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Select value={branchFilter} onValueChange={setBranchFilter}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Branch" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All branches</SelectItem>
            {BRANCH_LIST.map((b) => (
              <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder="Policy / account number"
          value={policyNumber}
          onChange={(e) => setPolicyNumber(e.target.value)}
        />
        <Input
          placeholder="Member name"
          value={memberName}
          onChange={(e) => setMemberName(e.target.value)}
        />
        <Input
          type="date"
          value={dobFilter}
          onChange={(e) => setDobFilter(e.target.value)}
        />
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Badge variant="secondary" className="gap-1">
          <Users className="w-3.5 h-3.5" /> {rows.length} beneficiaries
        </Badge>
        {hasFilters && (
          <button
            onClick={clearFilters}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Clear filters
          </button>
        )}
      </div>

      <Card className="overflow-x-auto">
        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow className="bg-muted">
              <TableHead>Beneficiary</TableHead>
              <TableHead>ID Number</TableHead>
              <TableHead>DOB</TableHead>
              <TableHead>Relationship</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Add-ons</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Policy No.</TableHead>
              <TableHead>Member Phone</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Member Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin inline text-muted-foreground" />
                </TableCell>
              </TableRow>
            )}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} className="text-center text-muted-foreground py-8">
                  No beneficiaries found
                </TableCell>
              </TableRow>
            )}
            {!isLoading && rows.map((b) => {
              const p = profileMap[b.member_profile_id];
              const planName = b.plan && b.plan !== "none" ? (PLANS[b.plan]?.name || b.plan) : "—";
              return (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.full_name || "—"}</TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">{b.id_number || "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {b.date_of_birth ? new Date(b.date_of_birth).toLocaleDateString("en-ZA") : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{RELATIONSHIP_LABELS[b.relationship] || b.relationship || "—"}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{planName}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {b.cow_addon && <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px]">Cow</Badge>}
                      {b.goat_addon && <Badge className="bg-orange-100 text-orange-800 border-orange-300 text-[10px]">Goat</Badge>}
                      {b.grocery_addon && <Badge className="bg-green-100 text-green-800 border-green-300 text-[10px]">Grocery</Badge>}
                      {!b.cow_addon && !b.goat_addon && !b.grocery_addon && <span className="text-muted-foreground text-xs">—</span>}
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">{p?.full_name || "—"}</TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">{p?.account_number || "—"}</TableCell>
                  <TableCell className="text-sm">{p?.phone || "—"}</TableCell>
                  <TableCell className="text-sm">{BRANCHES[p?.branch]?.label || p?.branch || "—"}</TableCell>
                  <TableCell><Badge variant="secondary">{p?.status || "—"}</Badge></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}