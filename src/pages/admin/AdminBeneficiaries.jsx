import React from "react";
import AllBeneficiaries from "@/components/admin/AllBeneficiaries";

export default function AdminBeneficiaries() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">All Beneficiaries — Every Policy</h1>
      <AllBeneficiaries />
    </div>
  );
}