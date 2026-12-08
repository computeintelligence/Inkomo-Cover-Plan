import React from "react";
import { useParams } from "react-router-dom";
import BranchDashboard from "./BranchDashboard";
import CowInventory from "./CowInventory";
import PointOfSale from "./PointOfSale";
import BranchMembers from "./BranchMembers";
import AllBeneficiaries from "@/components/admin/AllBeneficiaries";

export function BranchDashboardPage() {
  const { branchId } = useParams();
  return <BranchDashboard branch={branchId} />;
}

export function CowInventoryPage() {
  const { branchId } = useParams();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Cattle Inventory</h1>
      <CowInventory branch={branchId} />
    </div>
  );
}

export function PointOfSalePage() {
  const { branchId } = useParams();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Point of Sale</h1>
      <PointOfSale branch={branchId} />
    </div>
  );
}

export function BranchMembersPage() {
  const { branchId } = useParams();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Branch Members</h1>
      <BranchMembers branch={branchId} />
    </div>
  );
}

export function BranchBeneficiariesPage() {
  const { branchId } = useParams();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Beneficiaries — All Policies</h1>
      <AllBeneficiaries />
    </div>
  );
}