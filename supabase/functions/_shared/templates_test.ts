import { buildTemplateParams, buildTemplateText, isKnownTemplate, statusLabel, TEMPLATES, templatePreview } from "./templates.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`expected ${b}, got ${a}`);
}

function assertThrows(fn: () => unknown): void {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error("expected the call to throw");
}

Deno.test("templates: every documented template is known", () => {
  const names = [
    "premium_reminder",
    "proof_received",
    "proof_verified",
    "proof_rejected",
    "claim_status_update",
    "order_ready",
    "credit_request_update",
    "waiting_period_ended",
    "admin_reply_outside_window",
  ];
  for (const name of names) assertEquals(isKnownTemplate(name), true);
  assertEquals(isKnownTemplate("marketing_blast"), false);
});

Deno.test("templates: params are positional and missing values become empty strings", () => {
  assertEquals(
    buildTemplateParams("premium_reminder", {
      first_name: "Thabo",
      amount: "250",
      month: "December 2026",
      reference: "INK-1234",
    }),
    ["Thabo", "250", "December 2026", "INK-1234"],
  );
  assertEquals(buildTemplateParams("proof_received", { first_name: "Nomsa" }), ["Nomsa", ""]);
});

Deno.test("templates: over-long values are cut to Meta's limit", () => {
  const params = buildTemplateParams("admin_reply_outside_window", {
    first_name: "Sipho",
    reply: "x".repeat(2000),
  });
  assertEquals(params[1].length, 1024);
});

Deno.test("templates: unknown template throws", () => {
  assertThrows(() => buildTemplateParams("nope", {}));
});

Deno.test("templates: every template declares an operator switch", () => {
  for (const definition of Object.values(TEMPLATES)) {
    assertEquals(typeof definition.setting, "string");
    assertEquals(definition.params.length > 0, true);
  }
});

Deno.test("templates: fallback text fills the same placeholders in both languages", () => {
  assertEquals(
    buildTemplateText("proof_verified", { first_name: "Thabo", amount: "240", month: "December 2026" }, "en"),
    "Hi Thabo, your payment of R240 for December 2026 is verified. Thank you. Reply STOP to opt out.",
  );
  assertEquals(buildTemplateText("proof_verified", { first_name: "Thabo" }, "zu").includes("Thabo"), true);
  assertEquals(buildTemplateText("premium_reminder", {}, "en").includes("{"), false);
});

Deno.test("templates: preview renders the positional params as readable copy", () => {
  assertEquals(
    templatePreview("admin_reply_outside_window", ["Thabo", "We will call you"], "en"),
    "Hi Thabo, our team replied to your message: We will call you. Reply to continue the conversation. Reply STOP to opt out.",
  );
  assertEquals(templatePreview("marketing_blast", [], "en"), "[template:marketing_blast]");
});

Deno.test("statusLabel: humanises status values", () => {
  assertEquals(statusLabel("ready_for_collection"), "Ready for collection");
  assertEquals(statusLabel("approved"), "Approved");
  assertEquals(statusLabel(""), "");
});
