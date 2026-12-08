import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { sendSms } from "../../shared/smsFactory.ts";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    const { event, data } = body;

    // Only act on overdue or failed payments
    const status = data?.status;
    if (status !== "overdue" && status !== "failed") {
      return Response.json({ skipped: true, reason: "Status not overdue/failed" });
    }

    const memberId = data?.member_profile_id;
    if (!memberId) {
      return Response.json({ skipped: true, reason: "No member_profile_id" });
    }

    // Fetch member profile
    const members = await base44.asServiceRole.entities.MemberProfile.filter({ id: memberId });
    const member = members?.[0];
    if (!member) {
      return Response.json({ skipped: true, reason: "Member not found" });
    }

    const month = data?.month || "unknown month";
    const amount = data?.amount ? `R${data.amount.toFixed(2)}` : "your monthly premium";
    const statusLabel = status === "overdue" ? "overdue" : "failed";

    const subject = `⚠️ Inkomo: Your payment for ${month} is ${statusLabel}`;
    const body_html = `
Dear ${member.full_name},

We noticed that your Inkomo funeral cover payment for <strong>${month}</strong> is marked as <strong>${statusLabel.toUpperCase()}</strong>.

<strong>Amount due: ${amount}</strong>

To keep your cover active, please make your payment as soon as possible using the following banking details:

  Bank: FNB
  Account Name: Inkomo Funeral Cover
  Account Number: 123456789
  Reference: <strong>${member.full_name}</strong>

Once paid, please upload your proof of payment on the Inkomo member portal.

If you have already made payment, please disregard this message or contact us for assistance.

Thank you,
Inkomo Team
    `.trim().replace(/\n/g, "<br/>");

    // Send email if user_email is available
    if (member.user_email) {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: member.user_email,
        subject,
        body: body_html,
        from_name: "Inkomo Funeral Cover",
      });
    }

    // Send SMS to member's phone
    let sms_result = { sent: false };
    if (member.phone) {
      const smsText = `Inkomo: Your payment for ${month} is ${statusLabel.toUpperCase()}. Amount: ${amount}. Please pay urgently to keep your cover active. Bank: FNB, Acc: 62925475492, Ref: ${member.full_name}`;
      sms_result = await sendSms(member.phone, smsText);
    }

    return Response.json({
      success: true,
      member: member.full_name,
      email_sent: !!member.user_email,
      sms_sent: sms_result.sent,
      status,
      month,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});