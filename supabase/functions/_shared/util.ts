// Shared helpers for the WhatsApp edge functions.
//
// Security rules enforced here:
//  - secrets are compared in constant time
//  - message previews never contain full ID or bank numbers
//  - phone numbers are normalised to the same canonical form the web app uses

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Constant-time string comparison. Length is allowed to leak; contents are not. */
export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const left = enc.encode(a ?? "");
  const right = enc.encode(b ?? "");
  let diff = left.length ^ right.length;
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

/** Canonical local SA phone number, e.g. 0821234567. Mirrors src/lib/phoneLookup.js. */
export function canonicalPhone(phone: string): string {
  let s = (phone || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("0027")) s = "0" + s.slice(4);
  else if (s.startsWith("27") && s.length === 11) s = "0" + s.slice(2);
  return s;
}

/** Meta sends wa_id as international digits, e.g. 27821234567. */
export function normaliseWaId(input: string): string {
  let s = (input || "").replace(/\D/g, "");
  if (s.startsWith("0027")) s = "27" + s.slice(4);
  if (s.startsWith("0") && s.length === 10) s = "27" + s.slice(1);
  return s;
}

/** Stored phone formats that may match a wa_id. */
export function phoneVariants(waId: string): string[] {
  const e164 = normaliseWaId(waId);
  const local = e164.startsWith("27") ? "0" + e164.slice(2) : e164;
  return [...new Set([e164, `+${e164}`, local, waId])].filter(Boolean);
}

/**
 * Mask anything that looks like an ID number, bank account or long reference.
 * Runs of six or more digits keep only the last four. Amounts, dates and
 * month strings stay readable.
 */
export function maskPreview(text: string): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.replace(/\d{6,}/g, (run) => "*".repeat(Math.max(0, run.length - 4)) + run.slice(-4));
}

/**
 * 24-hex id in the same shape the app's existing rows use. The app tables were
 * migrated from the old backend without an id default, so every insert made by
 * an Edge Function must supply one.
 */
export function newId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function digitsOnly(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

/** Last four digits of an SA ID number, or null when the ID is not usable. */
export function idLast4(idNumber: string | null | undefined): string | null {
  const digits = digitsOnly(idNumber ?? "");
  return digits.length >= 4 ? digits.slice(-4) : null;
}
