import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { sendSms } from "../../shared/smsFactory.ts";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { to, message } = body;

    if (!to || !message) {
      return Response.json({ error: "Missing 'to' or 'message'" }, { status: 400 });
    }

    const result = await sendSms(to, message);
    if (!result.sent) {
      return Response.json({ error: result.error || "SMS failed to send" }, { status: 502 });
    }
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});