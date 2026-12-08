import {
  buildMetaPayload,
  hmacSha256Hex,
  previewOfOutbound,
  verifyMetaSignature,
} from "./meta.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function assertThrows(fn: () => unknown, message: string): void {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error(message);
}

Deno.test("hmacSha256Hex matches a known vector", async () => {
  assertEquals(
    await hmacSha256Hex("key", "The quick brown fox jumps over the lazy dog"),
    "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
  );
});

Deno.test("verifyMetaSignature accepts a valid signature only", async () => {
  const secret = "app-secret";
  const body = '{"hello":"world"}';
  const signature = `sha256=${await hmacSha256Hex(secret, body)}`;
  assert(await verifyMetaSignature(body, signature, secret), "valid signature rejected");
  assert(!(await verifyMetaSignature(body, signature, "other")), "wrong secret accepted");
  assert(!(await verifyMetaSignature(`${body} `, signature, secret)), "tampered body accepted");
  assert(!(await verifyMetaSignature(body, null, secret)), "missing signature accepted");
  assert(!(await verifyMetaSignature(body, signature.replace("sha256=", ""), secret)), "bare digest accepted");
});

Deno.test("text payload", () => {
  const payload = buildMetaPayload("27821234567", { type: "text", body: "Hello" }) as any;
  assertEquals(payload.type, "text");
  assertEquals(payload.to, "27821234567");
  assertEquals(payload.text.body, "Hello");
});

Deno.test("button payload rejects more than 3 buttons and long titles", () => {
  assertThrows(
    () =>
      buildMetaPayload("27821234567", {
        type: "buttons",
        body: "Pick",
        buttons: [
          { id: "a", title: "A" },
          { id: "b", title: "B" },
          { id: "c", title: "C" },
          { id: "d", title: "D" },
        ],
      }),
    "4 buttons should be rejected",
  );
  assertThrows(
    () =>
      buildMetaPayload("27821234567", {
        type: "buttons",
        body: "Pick",
        buttons: [{ id: "a", title: "This title is too long" }],
      }),
    "long button title should be rejected",
  );
});

Deno.test("list payload carries rows and button label", () => {
  const payload = buildMetaPayload("27821234567", {
    type: "list",
    body: "What next?",
    button: "Menu",
    rows: [{ id: "cover", title: "My Cover" }, { id: "payments", title: "Payments" }],
  }) as any;
  assertEquals(payload.type, "interactive");
  assertEquals(payload.interactive.type, "list");
  assertEquals(payload.interactive.action.button, "Menu");
  assertEquals(payload.interactive.action.sections[0].rows.length, 2);
});

Deno.test("list payload rejects more than 10 rows", () => {
  assertThrows(
    () =>
      buildMetaPayload("27821234567", {
        type: "list",
        body: "Too many",
        button: "Menu",
        rows: Array.from({ length: 11 }, (_, i) => ({ id: `r${i}`, title: `Row ${i}` })),
      }),
    "11 rows should be rejected",
  );
});

Deno.test("template payload maps params", () => {
  const payload = buildMetaPayload("27821234567", {
    type: "template",
    name: "premium_reminder",
    language: "en",
    params: ["Thabo", "240", "Nov 2026", "2026050339"],
  }) as any;
  assertEquals(payload.type, "template");
  assertEquals(payload.template.name, "premium_reminder");
  assertEquals(payload.template.language.code, "en");
  assertEquals(payload.template.components[0].parameters.length, 4);
});

Deno.test("previewOfOutbound never includes template params", () => {
  assertEquals(
    previewOfOutbound({ type: "template", name: "proof_verified", language: "en", params: ["9001015009087"] }),
    "[template:proof_verified]",
  );
});
