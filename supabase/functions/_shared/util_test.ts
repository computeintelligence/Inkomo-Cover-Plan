// Run with: deno test supabase/functions/_shared/
// (or: docker run --rm -v "$PWD":/app -w /app denoland/deno:2 deno test supabase/functions/_shared/)

import {
  canonicalPhone,
  digitsOnly,
  idLast4,
  maskPreview,
  normaliseWaId,
  phoneVariants,
  timingSafeEqual,
} from "./util.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("canonicalPhone handles SA formats", () => {
  assertEquals(canonicalPhone("082 123 4567"), "0821234567");
  assertEquals(canonicalPhone("+27 82 123 4567"), "0821234567");
  assertEquals(canonicalPhone("27821234567"), "0821234567");
  assertEquals(canonicalPhone("0027821234567"), "0821234567");
});

Deno.test("normaliseWaId returns international digits", () => {
  assertEquals(normaliseWaId("27821234567"), "27821234567");
  assertEquals(normaliseWaId("+27 82 123 4567"), "27821234567");
  assertEquals(normaliseWaId("0821234567"), "27821234567");
  assertEquals(normaliseWaId("0027821234567"), "27821234567");
});

Deno.test("phoneVariants covers stored formats", () => {
  assertEquals(phoneVariants("27821234567"), ["27821234567", "+27821234567", "0821234567"]);
});

Deno.test("maskPreview hides ID and account numbers but keeps amounts", () => {
  assertEquals(maskPreview("ID 9001015009087 paid R240"), "ID *********9087 paid R240");
  assertEquals(maskPreview("acc 1054980055 ref 2026050339"), "acc ******0055 ref ******0339");
  assertEquals(maskPreview("Nov 2026 — R1,250"), "Nov 2026 — R1,250");
});

Deno.test("digitsOnly and idLast4", () => {
  assertEquals(digitsOnly("90-0101 5009087"), "9001015009087");
  assertEquals(idLast4("9001015009087"), "9087");
  assertEquals(idLast4("123"), null);
  assertEquals(idLast4(null), null);
});

Deno.test("timingSafeEqual compares contents", () => {
  assert(timingSafeEqual("abc", "abc"), "equal strings should match");
  assert(!timingSafeEqual("abc", "abd"), "different strings should not match");
  assert(!timingSafeEqual("abc", "abcd"), "different lengths should not match");
});
