"use server";
import { auth } from "@/lib/auth";
import type {
  PayCredentials,
  PayHook,
  PayPaymentsPage,
  PayStatus,
} from "@/lib/pay";

/**
 * TICKETWAZE PAY HOOKS, FROM THE DASHBOARD.
 *
 * The token is read at call time, not captured at render: an access token
 * lives fifteen minutes and a screen someone works in outlives that.
 *
 * `credentials` (the API key, the webhook secret) come back in the one answer
 * that created them and nowhere else; the API stores the key hashed and cannot
 * read it back, so none of these actions ever fetches one.
 */

export type PayResult =
  | { ok: true; hook?: PayHook; credentials?: PayCredentials }
  | { ok: false; code?: string; message: string };

async function call(
  path: string,
  init: { method: string; body?: unknown },
  locale: string,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const session = await auth();
  const organisationId = session?.activeOrganisation?.organisationId;
  const request = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/organisations/${organisationId}/pay${path}`,
    {
      method: init.method,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session?.user.accessToken ?? ""}`,
        "Accept-Language": locale,
        "origin": process.env.NEXT_PUBLIC_ORGANISATION_URL!,
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      cache: "no-store",
    },
  );
  const body = await request.json().catch(() => ({}));
  return { ok: request.ok, status: request.status, body };
}

function result(
  response: Awaited<ReturnType<typeof call>>,
  fallback: string,
): PayResult {
  const { ok, body } = response;
  if (!ok) {
    return {
      ok: false,
      code: typeof body.code === "string" ? body.code : undefined,
      message: String(body.message ?? fallback),
    };
  }
  return {
    ok: true,
    hook: body.hook as PayHook | undefined,
    credentials: body.credentials as PayCredentials | undefined,
  };
}

async function run(
  path: string,
  init: { method: string; body?: unknown },
  locale: string,
  fallback: string,
): Promise<PayResult> {
  try {
    return result(await call(path, init, locale), fallback);
  } catch {
    return { ok: false, message: "Could not reach the server." };
  }
}

export async function CreateHook(
  input: { name: string; webhookUrl: string | null; returnOrigins: string[] },
  locale: string,
) {
  return run(
    "/hooks",
    { method: "POST", body: input },
    locale,
    "Could not create the hook.",
  );
}

export async function UpdateHook(
  hookId: string,
  input: {
    name?: string;
    webhookUrl?: string | null;
    returnOrigins?: string[];
    active?: boolean;
  },
  locale: string,
) {
  return run(
    `/hooks/${hookId}`,
    { method: "PATCH", body: input },
    locale,
    "Could not save your changes.",
  );
}

export async function DeleteHook(hookId: string, locale: string) {
  return run(
    `/hooks/${hookId}`,
    { method: "DELETE" },
    locale,
    "Could not delete the hook.",
  );
}

export async function RotateHookKey(hookId: string, locale: string) {
  return run(
    `/hooks/${hookId}/rotate-key`,
    { method: "POST" },
    locale,
    "Could not create a new key.",
  );
}

export async function RotateHookSecret(hookId: string, locale: string) {
  return run(
    `/hooks/${hookId}/rotate-secret`,
    { method: "POST" },
    locale,
    "Could not create a new secret.",
  );
}

export async function ListPayPayments(
  query: {
    hookId?: string;
    status?: PayStatus | "all";
    search?: string;
    page?: number;
  },
  locale: string,
): Promise<{ ok: true; data: PayPaymentsPage } | { ok: false }> {
  try {
    const params = new URLSearchParams({ limit: "10" });
    if (query.hookId) params.set("hookId", query.hookId);
    if (query.status && query.status !== "all")
      params.set("status", query.status);
    if (query.search?.trim()) params.set("search", query.search.trim());
    if (query.page && query.page > 1) params.set("page", String(query.page));
    const response = await call(
      `/payments?${params.toString()}`,
      { method: "GET" },
      locale,
    );
    if (!response.ok) return { ok: false };
    return { ok: true, data: response.body as unknown as PayPaymentsPage };
  } catch {
    return { ok: false };
  }
}
