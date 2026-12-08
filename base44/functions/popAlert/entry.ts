import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { sendSms } from "../../shared/smsFactory.ts";

const ADMIN_EMAIL = "blaqtelecoms@gmail.com";
const ADMIN_PHONE = ""; // Set admin phone here e.g. "0821234567" to receive SMS alerts

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    // Called by entity automation on Payment update
    const { event, data } = body;

    // Only act when proof_status changes to pending_review
    if (!data || data.proof_status !== "pending_review" || !data.proof_url) {
      return Response.json({ skipped: true, reason: "Not a pending_review POP submission" });
    }

    // Get member info
    let memberName = "Unknown Member";
    let memberPhone = "";
    let memberAccount = "";
    if (data.member_profile_id) {
      const members = await base44.asServiceRole.entities.MemberProfile.filter({ id: data.member_profile_id });
      if (members.length) {
        memberName = members[0].full_name || memberName;
        memberPhone = members[0].phone || "";
        memberAccount = members[0].account_number || "";
      }
    }

    const monthLabel = data.month
      ? new Date(data.month + "-01").toLocaleString("en-ZA", { month: "long", year: "numeric" })
      : "—";

    const emailBody = `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: #2d6a4f; padding: 20px; border-radius: 12px 12px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 22px;">Inkomo Cover Plan</h1>
    <p style="color: #d8f3dc; margin: 6px 0 0; font-size: 13px;">New Proof of Payment Submitted</p>
  </div>
  <div style="background: #f9f9f9; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #eee;">
    <p style="font-size: 15px;">A member has submitted a <strong>Proof of Payment</strong> and it requires your review.</p>
    <table style="width:100%; border-collapse: collapse; font-size: 14px; margin: 16px 0;">
      <tr style="background:#f0f0f0;"><td style="padding:8px;color:#666;">Member Name</td><td style="padding:8px;font-weight:bold;">${memberName}</td></tr>
      <tr><td style="padding:8px;color:#666;">Account #</td><td style="padding:8px;">${memberAccount || "—"}</td></tr>
      <tr style="background:#f0f0f0;"><td style="padding:8px;color:#666;">Phone</td><td style="padding:8px;">${memberPhone || "—"}</td></tr>
      <tr><td style="padding:8px;color:#666;">Month</td><td style="padding:8px;">${monthLabel}</td></tr>
      <tr style="background:#f0f0f0;"><td style="padding:8px;color:#666;">Amount</td><td style="padding:8px;">R${data.amount?.toLocaleString("en-ZA") || "—"}</td></tr>
      <tr><td style="padding:8px;color:#666;">Reference</td><td style="padding:8px;">${data.reference || "—"}</td></tr>
    </table>
    <div style="margin: 16px 0; padding: 16px; background: #fff8e1; border-left: 4px solid #f9a825; border-radius: 8px;">
      <p style="margin:0;font-weight:bold;">⚡ Action Required</p>
      <p style="margin:8px 0 0;">Please log into the admin portal, open this member's payment history, and approve or reject the proof of payment.</p>
    </div>
    ${data.proof_url ? `<p><a href="${data.proof_url}" style="color:#2d6a4f;font-weight:bold;">📎 View Proof of Payment</a></p>` : ""}
    <p style="font-size: 13px; color: #888; margin-top: 24px;">Inkomo Cover Plan | Tulnat Livestock</p>
  </div>
</div>`;

    await base44.asServiceRole.integrations.Core.SendEmail({
      to: ADMIN_EMAIL,
      from_name: "Inkomo Cover Plan",
      subject: `💳 POP Review Required – ${memberName} | ${monthLabel}`,
      body: emailBody,
    });

    // SMS admin if phone is configured
    let sms_sent = false;
    if (ADMIN_PHONE) {
      const smsText = `Inkomo: POP submitted by ${memberName} for ${monthLabel}. Please review in admin portal.`;
      const smsResult = await sendSms(ADMIN_PHONE, smsText);
      sms_sent = smsResult.sent;
    }

    return Response.json({ success: true, alert_sent_to: ADMIN_EMAIL, sms_sent, member: memberName, month: data.month });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});