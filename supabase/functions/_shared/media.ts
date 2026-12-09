// WhatsApp media: download an inbound photo/PDF from Meta and upload it to the
// same Supabase Storage buckets the web app uses, so admin verification screens
// show the file with no extra work.
//
// Only JPEG, PNG, WebP and PDF are accepted, with a hard size cap. Everything
// else is refused before a byte is stored.

import { requireEnv } from "./util.ts";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type MediaKind = "image" | "document";
export type MediaBucket = "payment-proofs" | "claim-documents";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DOCUMENT_TYPES = [...IMAGE_TYPES, "application/pdf"];

export function isAllowedMedia(mimeType: string, kind: MediaKind): boolean {
  const mime = String(mimeType ?? "").toLowerCase().split(";")[0].trim();
  return (kind === "image" ? IMAGE_TYPES : DOCUMENT_TYPES).includes(mime);
}

export function maxMediaBytes(kind: MediaKind): number {
  return kind === "image" ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
}

// ---------------------------------------------------------------------------
// Chat media: every photo, voice note, video, sticker and document a member
// sends is kept so the admin chat view can show the original.
// ---------------------------------------------------------------------------

/** WhatsApp's own ceiling for one media message. */
export const MAX_CHAT_BYTES = 16 * 1024 * 1024;

const CHAT_IMAGE_TYPES = [...IMAGE_TYPES, "image/gif"];
const CHAT_AUDIO_TYPES = [
  "audio/ogg",
  "audio/mpeg",
  "audio/mp4",
  "audio/amr",
  "audio/aac",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
];
const CHAT_VIDEO_TYPES = ["video/mp4", "video/3gpp", "video/quicktime", "video/webm"];
const CHAT_DOCUMENT_TYPES = [
  ...DOCUMENT_TYPES,
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
];

/** Is this inbound media type one the chat view can display or offer? */
export function isAllowedChatMedia(mimeType: string, kind: string): boolean {
  const mime = String(mimeType ?? "").toLowerCase().split(";")[0].trim();
  switch (kind) {
    case "image":
    case "sticker":
      return CHAT_IMAGE_TYPES.includes(mime);
    case "audio":
      return CHAT_AUDIO_TYPES.includes(mime);
    case "video":
      return CHAT_VIDEO_TYPES.includes(mime);
    case "document":
      return CHAT_DOCUMENT_TYPES.includes(mime);
    default:
      return false;
  }
}

export function mediaExtension(mimeType: string): string {
  switch (String(mimeType ?? "").toLowerCase().split(";")[0].trim()) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "application/pdf":
      return "pdf";
    case "audio/ogg":
      return "ogg";
    case "audio/mpeg":
      return "mp3";
    case "audio/mp4":
      return "m4a";
    case "audio/amr":
      return "amr";
    case "audio/aac":
      return "aac";
    case "audio/wav":
    case "audio/x-wav":
      return "wav";
    case "audio/webm":
      return "weba";
    case "video/mp4":
      return "mp4";
    case "video/3gpp":
      return "3gp";
    case "video/quicktime":
      return "mov";
    case "video/webm":
      return "webm";
    case "text/plain":
      return "txt";
    case "text/csv":
      return "csv";
    default:
      return "bin";
  }
}

/** Storage object path: whatsapp/<wa_id>/<timestamp>-<random>.<ext> */
export function mediaObjectPath(waId: string, mimeType: string, now: Date = new Date()): string {
  const safeWa = String(waId ?? "").replace(/\D/g, "") || "unknown";
  const suffix = crypto.randomUUID().slice(0, 8);
  return `whatsapp/${safeWa}/${now.getTime()}-${suffix}.${mediaExtension(mimeType)}`;
}

export interface WhatsappMedia {
  url: string;
  mimeType: string;
  fileSize?: number;
}

/** Resolve a Meta media id to a short-lived download URL. */
export async function getWhatsappMedia(mediaId: string): Promise<WhatsappMedia> {
  const token = requireEnv("WA_ACCESS_TOKEN");
  const version = Deno.env.get("WA_GRAPH_VERSION") || "v21.0";
  const response = await fetch(
    `https://graph.facebook.com/${version}/${encodeURIComponent(mediaId)}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error(`media_lookup_${response.status}`);
  const info = await response.json().catch(() => null);
  if (!info?.url) throw new Error("media_url_missing");
  return {
    url: String(info.url),
    mimeType: String(info.mime_type ?? ""),
    fileSize: Number(info.file_size) || undefined,
  };
}

/** Download the media bytes, refusing anything over the cap. */
export async function downloadWhatsappMedia(url: string, maxBytes: number): Promise<Uint8Array> {
  const token = requireEnv("WA_ACCESS_TOKEN");
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`media_download_${response.status}`);
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("media_too_large");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new Error("media_too_large");
  return bytes;
}
