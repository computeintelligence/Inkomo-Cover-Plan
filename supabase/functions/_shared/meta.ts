// Meta WhatsApp Cloud API helpers: signature verification, payload building
// and sending. All limits enforced here match Meta's documented limits so a
// malformed message fails in code instead of being rejected by the API.

import { requireEnv, timingSafeEqual } from "./util.ts";

export type Outbound =
  | { type: "text"; body: string }
  | { type: "buttons"; body: string; buttons: { id: string; title: string }[] }
  | { type: "list"; body: string; button: string; rows: { id: string; title: string; description?: string }[] }
  | { type: "template"; name: string; language: "en" | "zu"; params: string[] };

const MAX_TEXT = 4096;
const MAX_BUTTONS = 3;
const MAX_BUTTON_TITLE = 20;
const MAX_LIST_ROWS = 10;
const MAX_ROW_TITLE = 24;
const MAX_ROW_DESCRIPTION = 72;
const MAX_LIST_BUTTON = 20;

export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Verify Meta's X-Hub-Signature-256 header against the raw request body. */
export async function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): Promise<boolean> {
  if (!appSecret || !signatureHeader?.startsWith("sha256=")) return false;
  const expected = await hmacSha256Hex(appSecret, rawBody);
  return timingSafeEqual(signatureHeader.slice(7).toLowerCase(), expected);
}

export function buildMetaPayload(to: string, message: Outbound): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };

  switch (message.type) {
    case "text": {
      if (!message.body.trim()) throw new Error("text body is empty");
      if (message.body.length > MAX_TEXT) throw new Error(`text body exceeds ${MAX_TEXT} characters`);
      return { ...base, type: "text", text: { body: message.body, preview_url: false } };
    }
    case "buttons": {
      if (!message.body.trim()) throw new Error("button body is empty");
      if (message.body.length > MAX_TEXT) throw new Error(`button body exceeds ${MAX_TEXT} characters`);
      if (message.buttons.length < 1 || message.buttons.length > MAX_BUTTONS) {
        throw new Error(`buttons must be 1-${MAX_BUTTONS}`);
      }
      for (const button of message.buttons) {
        if (!button.id) throw new Error("button id is required");
        if (!button.title || button.title.length > MAX_BUTTON_TITLE) {
          throw new Error(`button title must be 1-${MAX_BUTTON_TITLE} characters: ${button.title}`);
        }
      }
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: message.body },
          action: {
            buttons: message.buttons.map((b) => ({
              type: "reply",
              reply: { id: b.id, title: b.title },
            })),
          },
        },
      };
    }
    case "list": {
      if (!message.body.trim()) throw new Error("list body is empty");
      if (message.body.length > MAX_TEXT) throw new Error(`list body exceeds ${MAX_TEXT} characters`);
      if (!message.button || message.button.length > MAX_LIST_BUTTON) {
        throw new Error(`list button label must be 1-${MAX_LIST_BUTTON} characters`);
      }
      if (message.rows.length < 1 || message.rows.length > MAX_LIST_ROWS) {
        throw new Error(`list rows must be 1-${MAX_LIST_ROWS}`);
      }
      for (const row of message.rows) {
        if (!row.id) throw new Error("list row id is required");
        if (!row.title || row.title.length > MAX_ROW_TITLE) {
          throw new Error(`list row title must be 1-${MAX_ROW_TITLE} characters: ${row.title}`);
        }
        if (row.description && row.description.length > MAX_ROW_DESCRIPTION) {
          throw new Error(`list row description exceeds ${MAX_ROW_DESCRIPTION} characters`);
        }
      }
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: message.body },
          action: {
            button: message.button,
            sections: [{ title: message.button, rows: message.rows }],
          },
        },
      };
    }
    case "template": {
      if (!message.name) throw new Error("template name is required");
      return {
        ...base,
        type: "template",
        template: {
          name: message.name,
          language: { code: message.language },
          components: message.params.length
            ? [{
              type: "body",
              parameters: message.params.map((value) => ({ type: "text", text: String(value) })),
            }]
            : [],
        },
      };
    }
    default:
      throw new Error(`Unsupported message type: ${(message as { type: string }).type}`);
  }
}

export interface SendResult {
  ok: boolean;
  id?: string;
  error?: string;
}

export async function sendToMeta(payload: Record<string, unknown>): Promise<SendResult> {
  const phoneNumberId = requireEnv("WA_PHONE_NUMBER_ID");
  const accessToken = requireEnv("WA_ACCESS_TOKEN");
  const version = Deno.env.get("WA_GRAPH_VERSION") || "v21.0";
  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = body?.error?.message || `Graph API ${response.status}`;
      return { ok: false, error: String(detail).slice(0, 300) };
    }
    return { ok: true, id: body?.messages?.[0]?.id };
  } catch (error) {
    return { ok: false, error: String((error as Error)?.message ?? error).slice(0, 300) };
  }
}

/** Short masked description for the wa_messages log. */
export function previewOfOutbound(message: Outbound): string {
  switch (message.type) {
    case "text":
      return message.body;
    case "buttons":
    case "list":
      return message.body;
    case "template":
      return `[template:${message.name}]`;
  }
}
