// Client used by the webhook to call the Bot API with the shared secret.

import { requireEnv } from "./util.ts";

export interface BotError extends Error {
  status?: number;
  code?: string;
}

export async function callBot<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const url = requireEnv("BASE44_BOT_API_URL");
  const secret = requireEnv("BOT_SHARED_SECRET");

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bot-secret": secret,
    },
    body: JSON.stringify({ action, ...payload }),
  });

  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.ok) {
    const error = new Error(body?.error || `bot_api_${response.status}`) as BotError;
    error.status = response.status;
    error.code = body?.error;
    throw error;
  }
  return body.data as T;
}
