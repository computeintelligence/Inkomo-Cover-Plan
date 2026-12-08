import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const SMS_GATEWAY_DOMAIN = "sms.mymobileapi.com";

function normaliseSANumber(phone) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("27") && digits.length === 11) return digits;
  if (digits.startsWith("0") && digits.length === 10) return "27" + digits.slice(1);
  return null;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const { to, message } = await req.json();
    if (!to || !message) return Response.json({ error: "Missing 'to' or 'message'" }, { status: 400 });

    const number = normaliseSANumber(to);
    if (!number) return Response.json({ error: `Invalid phone number: ${to}` }, { status: 400 });

    await base44.asServiceRole.integrations.Core.SendEmail({
      to: `${number}@${SMS_GATEWAY_DOMAIN}`,
      from_name: "Inkomo",
      subject: "Inkomo",
      body: message,
    });

    return Response.json({ sent: true, to: number });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});