// WhatsApp Cloud API webhook.
//
// GET  — Meta's verification handshake (WA_VERIFY_TOKEN).
// POST — validates X-Hub-Signature-256, answers 200 immediately, deduplicates
//        on wa_message_id and runs the conversation state machine in the
//        background.
//
// Deployed with verify_jwt = false (see supabase/config.toml); authenticity is
// established by the Meta signature, never by the Supabase JWT.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { handleInbound, type Inbound } from "../_shared/conversation.ts";
import { callBot } from "../_shared/botApi.ts";
import {
  downloadWhatsappMedia,
  getWhatsappMedia,
  isAllowedChatMedia,
  isAllowedMedia,
  maxMediaBytes,
  MAX_CHAT_BYTES,
  mediaObjectPath,
} from "../_shared/media.ts";
import type { Outbound } from "../_shared/meta.ts";
import { verifyMetaSignature } from "../_shared/meta.ts";
import { json, maskPreview, normaliseWaId, requireEnv, timingSafeEqual } from "../_shared/util.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

const db = createClient(
  requireEnv("SUPABASE_URL"),
  requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token") ?? "";
    const challenge = url.searchParams.get("hub.challenge") ?? "";
    const verifyToken = Deno.env.get("WA_VERIFY_TOKEN") ?? "";
    if (!verifyToken) return new Response("Webhook not configured", { status: 500 });
    if (mode === "subscribe" && timingSafeEqual(token, verifyToken)) {
      return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
    }
    return new Response("Forbidden", { status: 403 });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const appSecret = Deno.env.get("WA_APP_SECRET") ?? "";
  if (!appSecret) return new Response("Webhook not configured", { status: 500 });

  const raw = await req.text();
  const signature = req.headers.get("x-hub-signature-256");
  if (!(await verifyMetaSignature(raw, signature, appSecret))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const work = processPayload(body);
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
    EdgeRuntime.waitUntil(work);
  } else {
    await work;
  }

  // Always acknowledge fast: Meta retries anything that is not a prompt 200.
  return json({ received: true });
});

async function processPayload(body: any): Promise<void> {
  if (body?.object !== "whatsapp_business_account") return;

  for (const entry of body.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      for (const message of value.messages ?? []) {
        try {
          await processMessage(message);
        } catch (error) {
          console.error("wa_webhook_message_failed", (error as Error)?.message);
        }
      }
    }
  }
}

async function processMessage(message: any): Promise<void> {
  const waId = normaliseWaId(message?.from ?? "");
  const waMessageId = message?.id;
  if (!waId || !waMessageId) return;

  const firstDelivery = await logInbound(waId, message);
  if (!firstDelivery) return;

  // Keep the original file so the admin chat view shows the photo, plays the
  // voice note or opens the document instead of a masked "[image]" preview.
  await attachInboundMedia(waId, message);

  await touchSession(waId);

  // Cost and abuse guard: a number that floods the bot is logged and ignored
  // until the window clears. The limit is operator-editable in wa_settings.
  if (await isRateLimited(waId)) {
    await db.from("wa_messages").update({ status: "rate_limited" }).eq("wa_message_id", waMessageId);
    console.warn("wa_inbound_rate_limited", maskPreview(waId));
    return;
  }

  // Staff can pause the bot for one number from the admin chat view. The
  // inbound row is already logged above, so the chat stays visible there.
  if (!(await isBotEnabled(waId))) {
    console.log("wa_bot_paused", maskPreview(waId));
    return;
  }

  const inbound = parseInbound(message);
  if (!inbound) return;

  await handleInbound(waId, inbound, {
    db,
    bot: callBot,
    send: async (to, outbound) => {
      try {
        await sendViaFunction(to, outbound);
      } catch (error) {
        console.error("wa_send_call_failed", (error as Error)?.message);
      }
    },
    saveMedia: async ({ mediaId, mimeType, kind, folder }) => {
      if (!mediaId) return null;
      try {
        const info = await getWhatsappMedia(mediaId);
        const mime = info.mimeType || mimeType || "";
        if (!isAllowedMedia(mime, kind)) return null;
        const bytes = await downloadWhatsappMedia(info.url, maxMediaBytes(kind));
        const path = mediaObjectPath(waId, mime);
        const { error } = await db.storage.from(folder).upload(path, bytes, {
          contentType: mime,
          upsert: false,
        });
        if (error) {
          console.error("wa_media_upload_failed", error.message);
          return null;
        }
        return db.storage.from(folder).getPublicUrl(path).data.publicUrl;
      } catch (error) {
        console.error("wa_media_failed", (error as Error)?.message);
        return null;
      }
    },
  });
}

/** Insert the inbound row; a duplicate wa_message_id means Meta retried. */
async function logInbound(waId: string, message: any): Promise<boolean> {
  const preview = maskPreview(previewOfInbound(message));
  const { error } = await db.from("wa_messages").insert({
    wa_id: waId,
    direction: "in",
    wa_message_id: message.id,
    type: message.type ?? "unknown",
    preview,
    status: "received",
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  console.error("wa_inbound_log_failed", error.code, error.message);
  return false;
}

const CHAT_MEDIA_TYPES = new Set(["image", "video", "audio", "document", "sticker"]);

/**
 * Store the original media on the inbound log row. Never throws: a failed
 * download leaves the masked preview in place and the bot keeps working.
 */
async function attachInboundMedia(waId: string, message: any): Promise<void> {
  const kind = String(message?.type ?? "");
  if (!CHAT_MEDIA_TYPES.has(kind)) return;
  const media = message?.[kind];
  const mediaId = media?.id;
  if (!mediaId) return;
  try {
    const info = await getWhatsappMedia(mediaId);
    const mime = info.mimeType || media.mime_type || "";
    if (!isAllowedChatMedia(mime, kind)) return;
    const bytes = await downloadWhatsappMedia(info.url, MAX_CHAT_BYTES);
    const path = mediaObjectPath(waId, mime);
    const { error } = await db.storage.from("whatsapp-media").upload(path, bytes, {
      contentType: mime,
      upsert: false,
    });
    if (error) {
      console.error("wa_chat_media_upload_failed", error.message);
      return;
    }
    const url = db.storage.from("whatsapp-media").getPublicUrl(path).data.publicUrl;
    const { error: updateError } = await db.from("wa_messages").update({
      media_url: url,
      media_mime: mime,
      media_name: media.filename ?? null,
    }).eq("wa_message_id", message.id);
    if (updateError) {
      console.error("wa_chat_media_update_failed", updateError.code, updateError.message);
    }
  } catch (error) {
    console.error("wa_chat_media_failed", (error as Error)?.message);
  }
}

/** Per-number bot switch; a missing row or column default means the bot is on. */
async function isBotEnabled(waId: string): Promise<boolean> {
  const { data, error } = await db
    .from("wa_sessions")
    .select("bot_enabled")
    .eq("wa_id", waId)
    .maybeSingle();
  if (error) {
    console.error("wa_bot_switch_check_failed", error.code, error.message);
    return true;
  }
  return data?.bot_enabled !== false;
}

async function touchSession(waId: string): Promise<void> {
  const { error } = await db.from("wa_sessions").upsert(
    { wa_id: waId, last_inbound_at: new Date().toISOString() },
    { onConflict: "wa_id" },
  );
  if (error) console.error("wa_session_touch_failed", error.code, error.message);
}

/** Inbound messages per number per hour, from wa_settings.rate_limit_per_hour. */
async function isRateLimited(waId: string): Promise<boolean> {
  const { data } = await db.from("wa_settings")
    .select("value")
    .eq("key", "rate_limit_per_hour")
    .maybeSingle();
  const limit = Number(data?.value ?? 40) || 40;
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await db.from("wa_messages")
    .select("id", { count: "exact", head: true })
    .eq("wa_id", waId)
    .eq("direction", "in")
    .gte("created_at", since);
  if (error) {
    console.error("wa_rate_limit_check_failed", error.code, error.message);
    return false;
  }
  return (count ?? 0) > limit;
}

async function sendViaFunction(waId: string, message: Outbound): Promise<void> {
  const baseUrl = requireEnv("SUPABASE_URL").replace(/\/$/, "");
  const secret = requireEnv("BOT_SHARED_SECRET");
  const response = await fetch(`${baseUrl}/functions/v1/wa-send`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-bot-secret": secret },
    body: JSON.stringify({ wa_id: waId, message }),
  });
  if (!response.ok) {
    // Do not copy the response body into the log: Meta errors can echo the
    // recipient number.
    throw new Error(`wa-send ${response.status}`);
  }
}

function parseInbound(message: any): Inbound | null {
  const waMessageId = message.id;
  switch (message.type) {
    case "text":
      return { kind: "text", text: message.text?.body ?? "", waMessageId };
    case "interactive": {
      const interactive = message.interactive ?? {};
      if (interactive.type === "button_reply" && interactive.button_reply) {
        return {
          kind: "button",
          id: interactive.button_reply.id,
          title: interactive.button_reply.title ?? "",
          waMessageId,
        };
      }
      if (interactive.type === "list_reply" && interactive.list_reply) {
        return {
          kind: "list",
          id: interactive.list_reply.id,
          title: interactive.list_reply.title ?? "",
          waMessageId,
        };
      }
      return null;
    }
    case "image":
    case "document":
      return {
        kind: "media",
        mediaType: message.type,
        mediaId: message[message.type]?.id ?? "",
        mimeType: message[message.type]?.mime_type,
        filename: message[message.type]?.filename,
        waMessageId,
      };
    default:
      // Unsupported types (audio, video, sticker, location) are ignored.
      return null;
  }
}

function previewOfInbound(message: any): string {
  switch (message.type) {
    case "text":
      return message.text?.body ?? "";
    case "interactive":
      return message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title ?? "[reply]";
    case "image":
      return "[image]";
    case "document":
      return "[document]";
    default:
      return `[${message.type ?? "unknown"}]`;
  }
}
