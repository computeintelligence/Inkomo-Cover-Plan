import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const PLAN_NAMES = {
  plan_1: "Plan 1 – Cow Benefit",
  plan_2: "Plan 2 – Grocery Benefit",
  plan_3: "Plan 3 – Pensioner",
};

const BENEFIT_LABELS = {
  cow: "Cow Delivery",
  grocery: "R5,000 Grocery Payout",
  both: "Cow Delivery + R5,000 Grocery Payout",
};

function buildMemberEmailBody(status, claim, member) {
  const benefitLabel = BENEFIT_LABELS[claim.benefit_type] || "Your benefit";
  const planName = PLAN_NAMES[member.plan] || "your plan";

  if (status === "approved") {
    return `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: #2d6a4f; padding: 20px; border-radius: 12px 12px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 22px;">Inkomo Cover Plan</h1>
    <p style="color: #d8f3dc; margin: 6px 0 0; font-size: 13px;">Claim Approved</p>
  </div>
  <div style="background: #f9f9f9; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #eee;">
    <p style="font-size: 15px;">Dear <strong>${member.full_name}</strong>,</p>
    <p>We are pleased to inform you that your claim has been <strong style="color: #2d6a4f;">APPROVED</strong>.</p>
    <div style="background: #d8f3dc; border-left: 4px solid #2d6a4f; padding: 16px; border-radius: 8px; margin: 16px 0;">
      <p style="margin: 0;"><strong>Deceased:</strong> ${claim.deceased_name}</p>
      <p style="margin: 8px 0 0;"><strong>Benefit:</strong> ${benefitLabel}</p>
      ${claim.payout_date ? `<p style="margin: 8px 0 0;"><strong>Payout Date:</strong> ${new Date(claim.payout_date).toLocaleDateString("en-ZA")}</p>` : ""}
    </div>
    ${claim.admin_notes ? `<p style="color: #555;"><strong>Admin Notes:</strong> ${claim.admin_notes}</p>` : ""}
    <p>Our team will be in contact with you regarding the next steps for your payout. Thank you for your trust in Inkomo Cover Plan.</p>
    <p style="margin-top: 24px; font-size: 13px; color: #888;">Inkomo Cover Plan | ${member.branch ? member.branch.charAt(0).toUpperCase() + member.branch.slice(1) : ""} Branch</p>
  </div>
</div>`;
  }

  return `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: #b5111b; padding: 20px; border-radius: 12px 12px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 22px;">Inkomo Cover Plan</h1>
    <p style="color: #ffd5d7; margin: 6px 0 0; font-size: 13px;">Claim Update</p>
  </div>
  <div style="background: #f9f9f9; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #eee;">
    <p style="font-size: 15px;">Dear <strong>${member.full_name}</strong>,</p>
    <p>We regret to inform you that your claim for <strong>${claim.deceased_name}</strong> has been <strong style="color: #b5111b;">REJECTED</strong> at this time.</p>
    ${claim.admin_notes ? `<div style="background: #fff3f3; border-left: 4px solid #b5111b; padding: 16px; border-radius: 8px; margin: 16px 0;"><p style="margin: 0;"><strong>Reason:</strong> ${claim.admin_notes}</p></div>` : ""}
    <p>If you believe this is an error or need further assistance, please contact your nearest Inkomo branch or reply to this email.</p>
    <p style="margin-top: 24px; font-size: 13px; color: #888;">Inkomo Cover Plan | ${member.branch ? member.branch.charAt(0).toUpperCase() + member.branch.slice(1) : ""} Branch</p>
  </div>
</div>`;
}

function buildAgentEmailBody(status, claim, member) {
  const statusLabel = status === "approved" ? "APPROVED ✅" : "REJECTED ❌";
  return `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <h2 style="color: #2d6a4f;">Inkomo Cover Plan – Claim ${statusLabel}</h2>
  <p>A claim you manage has been updated.</p>
  <table style="width:100%; border-collapse: collapse; font-size: 14px;">
    <tr><td style="padding: 6px; color: #666;">Member</td><td style="padding: 6px; font-weight: bold;">${member.full_name}</td></tr>
    <tr><td style="padding: 6px; color: #666;">Plan</td><td style="padding: 6px;">${PLAN_NAMES[member.plan] || "—"}</td></tr>
    <tr><td style="padding: 6px; color: #666;">Phone</td><td style="padding: 6px;">${member.phone || "—"}</td></tr>
    <tr><td style="padding: 6px; color: #666;">Deceased</td><td style="padding: 6px;">${claim.deceased_name}</td></tr>
    <tr><td style="padding: 6px; color: #666;">Date of Death</td><td style="padding: 6px;">${claim.date_of_death ? new Date(claim.date_of_death).toLocaleDateString("en-ZA") : "—"}</td></tr>
    <tr><td style="padding: 6px; color: #666;">Status</td><td style="padding: 6px; font-weight: bold;">${statusLabel}</td></tr>
    ${claim.admin_notes ? `<tr><td style="padding: 6px; color: #666;">Notes</td><td style="padding: 6px;">${claim.admin_notes}</td></tr>` : ""}
  </table>
</div>`;
}

function buildWhatsAppMessage(status, claim, member, recipientType) {
  const approved = status === "approved";
  const benefitLabel = BENEFIT_LABELS[claim.benefit_type] || "your benefit";
  const emoji = approved ? "✅" : "❌";
  const statusWord = approved ? "APPROVED" : "REJECTED";

  if (recipientType === "member") {
    if (approved) {
      return `${emoji} *Inkomo Cover Plan – Claim Approved*\n\nDear ${member.full_name},\n\nYour claim for *${claim.deceased_name}* has been *APPROVED*.\n\n📋 Benefit: ${benefitLabel}${claim.payout_date ? `\n📅 Payout Date: ${new Date(claim.payout_date).toLocaleDateString("en-ZA")}` : ""}\n\nOur team will contact you with next steps. Thank you for trusting Inkomo Cover Plan. 🙏`;
    }
    return `${emoji} *Inkomo Cover Plan – Claim Update*\n\nDear ${member.full_name},\n\nYour claim for *${claim.deceased_name}* has been *REJECTED*.\n\n${claim.admin_notes ? `📝 Reason: ${claim.admin_notes}\n\n` : ""}For assistance, please contact your nearest Inkomo branch.`;
  }

  // Agent message
  return `${emoji} *Inkomo – Claim ${statusWord}*\n\nMember: *${member.full_name}*\nPhone: ${member.phone || "—"}\nDeceased: ${claim.deceased_name}\nStatus: *${statusWord}*${claim.admin_notes ? `\nNotes: ${claim.admin_notes}` : ""}\n\nPlease follow up with the member accordingly.`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { claim_id, status, admin_notes, benefit_type, payout_date } = body;

    if (!claim_id || !status) {
      return Response.json({ error: "claim_id and status are required" }, { status: 400 });
    }

    if (!["approved", "rejected"].includes(status)) {
      return Response.json({ error: "status must be approved or rejected" }, { status: 400 });
    }

    // Fetch claim and member
    const claim = await base44.asServiceRole.entities.Claim.get(claim_id);
    if (!claim) return Response.json({ error: "Claim not found" }, { status: 404 });

    const members = await base44.asServiceRole.entities.MemberProfile.filter({ id: claim.member_profile_id });
    const member = members[0];
    if (!member) return Response.json({ error: "Member not found" }, { status: 404 });

    // Update the claim
    const updateData = { status, admin_notes: admin_notes || claim.admin_notes };
    if (benefit_type) updateData.benefit_type = benefit_type;
    if (payout_date) updateData.payout_date = payout_date;
    await base44.asServiceRole.entities.Claim.update(claim_id, updateData);

    const results = { emails_sent: [], whatsapp_sent: [], errors: [] };
    const updatedClaim = { ...claim, ...updateData };

    // 1. Email member
    if (member.user_email) {
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: member.user_email,
          subject: status === "approved"
            ? `✅ Your claim has been approved – Inkomo Cover Plan`
            : `❌ Claim Update – Inkomo Cover Plan`,
          body: buildMemberEmailBody(status, updatedClaim, member),
        });
        results.emails_sent.push(`member:${member.user_email}`);
      } catch (e) {
        results.errors.push(`member_email: ${e.message}`);
      }
    }

    // 2. Email agent
    if (member.agent_email) {
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: member.agent_email,
          subject: `Claim ${status === "approved" ? "Approved ✅" : "Rejected ❌"} – ${member.full_name}`,
          body: buildAgentEmailBody(status, updatedClaim, member),
        });
        results.emails_sent.push(`agent:${member.agent_email}`);
      } catch (e) {
        results.errors.push(`agent_email: ${e.message}`);
      }
    }

    // 3. WhatsApp member (via wa.me deep link — we log it; actual WA Business API would need a secret)
    // We send the WhatsApp message text so the caller can open wa.me or use it via a WA API
    if (member.phone) {
      results.whatsapp_sent.push({
        to: `member:${member.phone}`,
        message: buildWhatsAppMessage(status, updatedClaim, member, "member"),
      });
    }

    // 4. WhatsApp agent
    if (member.agent_phone) {
      results.whatsapp_sent.push({
        to: `agent:${member.agent_phone}`,
        message: buildWhatsAppMessage(status, updatedClaim, member, "agent"),
      });
    }

    return Response.json({
      success: true,
      claim_id,
      status,
      notifications: results,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});