import {
  isAllowedMedia,
  maxMediaBytes,
  mediaExtension,
  mediaObjectPath,
  MAX_DOCUMENT_BYTES,
  MAX_IMAGE_BYTES,
} from "./media.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("only photos and PDFs are accepted, with a size cap", () => {
  assert(isAllowedMedia("image/jpeg", "image"), "jpeg image");
  assert(isAllowedMedia("image/png", "image"), "png image");
  assert(isAllowedMedia("image/jpeg; charset=binary", "image"), "parameterised mime");
  assert(!isAllowedMedia("application/pdf", "image"), "pdf is not an image");
  assert(isAllowedMedia("application/pdf", "document"), "pdf document");
  assert(!isAllowedMedia("video/mp4", "document"), "video rejected");
  assert(!isAllowedMedia("application/zip", "document"), "zip rejected");
  assert(!isAllowedMedia("", "document"), "empty rejected");

  assertEquals(maxMediaBytes("image"), MAX_IMAGE_BYTES);
  assertEquals(maxMediaBytes("document"), MAX_DOCUMENT_BYTES);
});

Deno.test("media paths stay inside the whatsapp prefix", () => {
  assertEquals(mediaExtension("image/jpeg"), "jpg");
  assertEquals(mediaExtension("image/png"), "png");
  assertEquals(mediaExtension("application/pdf"), "pdf");
  assertEquals(mediaExtension("application/octet-stream"), "bin");

  const path = mediaObjectPath("27821234567", "application/pdf", new Date("2026-12-03T10:00:00Z"));
  assert(path.startsWith("whatsapp/27821234567/"), `unexpected path: ${path}`);
  assert(path.endsWith(".pdf"), `unexpected extension: ${path}`);
  assert(!path.includes("+"), "no plus in the path");
});
