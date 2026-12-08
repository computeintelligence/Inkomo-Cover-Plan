import React, { useState, useEffect } from "react";
import { db } from "@/api/supabaseClient";
import FamilyList from "@/components/member/FamilyList";
import AddFamilyDialog from "@/components/member/AddFamilyDialog";
import ErrorBoundary from "@/components/shared/ErrorBoundary";

export default function MemberBeneficiaries({ memberId, onTotalChange }) {
  const [showDialog, setShowDialog] = useState(false);
  const [editBeneficiary, setEditBeneficiary] = useState(null);
  const [familyMembers, setFamilyMembers] = useState([]);

  const load = async () => {
    if (!memberId) return;
    try {
      const res = await db.functions.invoke("getMemberBeneficiaries", { memberId });
      setFamilyMembers(Array.isArray(res.data?.beneficiaries) ? res.data.beneficiaries : []);
    } catch (e) {
      setFamilyMembers([]);
    }
  };

  useEffect(() => { load(); }, [memberId]);

  const handleAdd = () => { setEditBeneficiary(null); setShowDialog(true); };
  const handleEdit = (m) => { setEditBeneficiary(m); setShowDialog(true); };
  const handleDelete = async (id) => {
    await db.entities.FamilyMember.delete(id);
    load();
  };
  const handleSuccess = () => load();

  return (
    <ErrorBoundary>
      <FamilyList
        familyMembers={familyMembers}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onTotalChange={onTotalChange}
      />
      {showDialog && (
        <AddFamilyDialog
          open={showDialog}
          onOpenChange={setShowDialog}
          profileId={memberId}
          editMember={editBeneficiary}
          onSuccess={handleSuccess}
        />
      )}
    </ErrorBoundary>
  );
}