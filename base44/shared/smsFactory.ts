import { secrets } from "base44:runtime";

// SMS Factory / SMSPortal / MyMobileAPI REST API (the gateway smsfactory.co.za runs on).
// Docs: https://docs.smsportal.com/reference/bulkmessages
// Send SMS: POST https://rest.mymobileapi.com/BulkMessages
// Auth: Basic base64(ClientID:APISecret)  (SMSFACTORY_USERNAME = Client ID, SMSFACTORY_PASSWORD = API Secret)
// Body: { messages: [{ content, destination, senderId }] }
const SMS_API_URL = "https://rest.mymobileapi.com/BulkMessages";
const SENDER_ID = "Inkomo";

export function normaliseSANumber(phone) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("27") && digits.length === 11) return digits;
  if (digits.startsWith("0") && digits.length === 10) return "27" + digits.slice(1);
  return null;
}

export async function sendSms(to, message) {
  const clientId = secrets.get("SMSFACTORY_USERNAME");
  const apiSecret = secrets.get("SMSFACTORY_PASSWORD");
  if (!clientId || !apiSecret) {
    return { sent: false, error: "SMS Factory REST credentials not configured" };
  }

  const destination = normaliseSANumber(to);
  if (!destination) return { sent: false, error: `Invalid phone number: ${to}` };

  const auth = btoa(`${clientId}:${apiSecret}`);
  const res = await fetch(SMS_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ messages: [{ content: message, destination, senderId: SENDER_ID }] }),
    signal: AbortSignal.timeout(15000),
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }

  if (!res.ok) {
    const detail = typeof data === "object" && data?.error
      ? JSON.stringify(data.error)
      : (typeof data === "string" ? data : JSON.stringify(data));
    return { sent: false, error: `SMS Factory API error ${res.status}: ${detail}`, to: destination };
  }
  return { sent: true, to: destination, response: data };
}