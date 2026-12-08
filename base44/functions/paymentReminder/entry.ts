import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { sendSms } from "../../shared/smsFactory.ts";

function buildMemberReminderEmail(member, currentMonth) {
  const monthLabel = new Date(currentMonth + "-01").toLocaleString("en-ZA", { month: "long", year: "numeric" });
  return `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="background: #2d6a4f; padding: 20px; border-radius: 12px 12px 0 0; text-align: center;">
    <h1 style="color: white; margin: 0; font-size: 22px;">Inkomo Cover Plan</h1>
    <p style="color: #d8f3dc; margin: 6px 0 0; font-size: 13px;">Payment Reminder</p>
  </div>
  <div style="background: #f9f9f9; padding: 24px; border-radius: 0 0 12px 12px; border: 1px solid #eee;">
    <p style="font-size: 15px;">Dear <strong>${member.full_name}</strong>,</p>
    <p>This is a friendly reminder that we have not yet received your <strong>proof of payment</strong> for <strong>${monthLabel}</strong>.</p>
    <div style="background: #fff8e1; border-left: 4px solid #f9a825; padding: 16px; border-radius: 8px; margin: 16px 0;">
      <p style="margin: 0; font-weight: bold;">⚠️ Action Required</p>
      <p style="margin: 8px 0 0;">Please upload your proof of payment before the <strong>25th of ${monthLabel}</strong> to keep your cover active.</p>
    </div>
    <p>You can upload your proof of payment by logging into the <strong>Inkomo Cover Plan member portal</strong>.</p>
    <div style="margin: 20px 0; padding: 16px; background: #e8f5e9; border-radius: 8px;">
      <p style="margin: 0; font-size: 13px; color: #555;"><strong>Banking Details:</strong></p>
      <p style="margin: 6px 0 0; font-size: 13px;">Account Name: Inkomo Cover Plan<br/>Bank: FNB<br/>Account Type: Cheque<br/>Account Number: 62925475492<br/>Branch Code: 250655</p>
    </div>
    <p style="font-size: 13px; color: #888;">If you have already made payment, please ensure your proof is uploaded. For assistance, contact your agent or visit your nearest branch.</p>
    <p style="margin-top: 24px; font-size: 13px; color: #888;">Inkomo Cover Plan | Idlelo Livestock${member.branch ? " | " + member.branch.charAt(0).toUpperCase() + member.branch.slice(1) + " Branch" : ""}</p>
  </div>
</div>`;
}

function buildAgentReminderEmail(member, currentMonth) {
  const monthLabel = new Date(currentMonth + "-01").toLocaleString("en-ZA", { month: "long", year: "numeric" });
  return `
<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
  <h2 style="color: #2d6a4f;">Inkomo Cover Plan – Payment Reminder Alert</h2>
  <p>The following member under your care has <strong>not submitted proof of payment</strong> for ${monthLabel}.</p>
  <table style="width:100%; border-collapse: collapse; font-size: 14px; margin: 16px 0;">
    <tr style="background:#f0f0f0;"><td style="padding: 8px; color: #666;">Member Name</td><td style="padding: 8px; font-weight: bold;">${member.full_name}</td></tr>
    <tr><td style="padding: 8px; color: #666;">Phone</td><td style="padding: 8px;">${member.phone || "—"}</td></tr>
    <tr style="background:#f0f0f0;"><td style="padding: 8px; color: #666;">Plan</td><td style="padding: 8px;">${member.plan || "—"}</td></tr>
    <tr><td style="padding: 8px; color: #666;">Month</td><td style="padding: 8px;">${monthLabel}</td></tr>
  </table>
  <p>Please follow up with this member to ensure they submit their proof of payment before the 25th.</p>
  <p style="font-size: 13px; color: #888;">Inkomo Cover Plan | Idlelo Livestock</p>
</div>`;
}

function buildWhatsAppReminder(member, currentMonth, recipientType) {
  const monthLabel = new Date(currentMonth + "-01").toLocaleString("en-ZA", { month: "long", year: "numeric" });
  if (recipientType === "member") {
    return `⚠️ *Inkomo Cover Plan – Payment Reminder*\n\nDear *${member.full_name}*,\n\nWe have not yet received your proof of payment for *${monthLabel}*.\n\nPlease upload your proof of payment before the *25th* to keep your cover active.\n\n🏦 *Banking Details:*\nAccount: Inkomo Cover Plan\nBank: FNB\nAcc No: 62925475492\nBranch: 250655\n\nLog into your member portal to upload your proof. Thank you 🙏`;
  }
  return `⚠️ *Inkomo – Payment Reminder Alert*\n\nMember *${member.full_name}* (${member.phone || "—"}) has not submitted proof of payment for *${monthLabel}*.\n\nPlease follow up to ensure they pay before the 25th. 📋`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // This function is called by a scheduled automation — verify it's a service-level call
    // or allow unauthenticated for scheduler (use a simple guard)
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const forcedMonth = body.month || null; // Optional override for testing

    const now = new Date();
    const currentMonth = forcedMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const dayOfMonth = now.getDate();

    // Only run reminders on or after the 25th (unless forced via payload)
    if (!forcedMonth && dayOfMonth < 25) {
      return Response.json({
        success: true,
        skipped: true,
        message: `Day ${dayOfMonth} — reminders only sent from the 25th onwards.`,
      });
    }

    // Fetch all active members
    const activeMembers = await base44.asServiceRole.entities.MemberProfile.filter({ status: "active" });

    if (!activeMembers.length) {
      return Response.json({ success: true, processed: 0, reminded: 0 });
    }

    // Fetch all payments for the current month
    const allPayments = await base44.asServiceRole.entities.Payment.filter({ month: currentMonth });

    // Build a set of member IDs who have already submitted proof this month
    const submittedMemberIds = new Set(
      allPayments
        .filter((p) => p.proof_status && p.proof_status !== "not_submitted")
        .map((p) => p.member_profile_id)
    );

    // Members who need reminders
    const toRemind = activeMembers.filter((m) => !submittedMemberIds.has(m.id));

    const results = { reminded: 0, emails_sent: [], whatsapp_queued: [], errors: [] };

    for (const member of toRemind) {
      // Email member
      if (member.user_email) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: member.user_email,
            from_name: "Inkomo Cover Plan",
            subject: `⚠️ Payment Proof Required – ${currentMonth} | Inkomo Cover Plan`,
            body: buildMemberReminderEmail(member, currentMonth),
          });
          results.emails_sent.push(`member:${member.user_email}`);
        } catch (e) {
          results.errors.push(`member_email(${member.full_name}): ${e.message}`);
        }
      }

      // Email agent
      if (member.agent_email) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: member.agent_email,
            from_name: "Inkomo Cover Plan",
            subject: `Payment Reminder – ${member.full_name} | ${currentMonth}`,
            body: buildAgentReminderEmail(member, currentMonth),
          });
          results.emails_sent.push(`agent:${member.agent_email}`);
        } catch (e) {
          results.errors.push(`agent_email(${member.full_name}): ${e.message}`);
        }
      }

      // SMS member via email-to-SMS gateway
      if (member.phone) {
        const monthLabel = new Date(currentMonth + "-01").toLocaleString("en-ZA", { month: "long", year: "numeric" });
        const smsText = `Inkomo: Reminder - proof of payment for ${monthLabel} not yet received. Please pay & upload your POP before the 25th. Bank: FNB Acc: 62925475492 Ref: ${member.full_name}`;
        try {
          const smsResult = await sendSms(member.phone, smsText);
          if (smsResult.sent) results.emails_sent.push(`sms:${member.phone}`);
          else results.errors.push(`sms(${member.full_name}): ${smsResult.error}`);
        } catch (e) {
          results.errors.push(`sms(${member.full_name}): ${e.message}`);
        }
      }

      // Queue WhatsApp messages (returned for manual send via wa.me)
      if (member.phone) {
        results.whatsapp_queued.push({
          to: member.phone,
          label: `Member: ${member.full_name}`,
          message: buildWhatsAppReminder(member, currentMonth, "member"),
        });
      }
      if (member.agent_phone) {
        results.whatsapp_queued.push({
          to: member.agent_phone,
          label: `Agent of ${member.full_name}: ${member.agent_name || "Agent"}`,
          message: buildWhatsAppReminder(member, currentMonth, "agent"),
        });
      }

      results.reminded++;
    }

    return Response.json({
      success: true,
      month: currentMonth,
      active_members: activeMembers.length,
      processed: toRemind.length,
      ...results,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});