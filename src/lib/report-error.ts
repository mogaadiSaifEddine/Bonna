import "server-only";

/** Structured error report: always logged (Vercel captures stdout); optionally POSTed to ERROR_WEBHOOK_URL (Slack/Discord/Sentry-compatible relay). */
export async function reportError(source: string, err: unknown, extra: Record<string, unknown> = {}) {
  const e = err instanceof Error ? err : new Error(String(err));
  const payload = { level: "error", source, message: e.message, name: e.name, digest: (e as { digest?: string }).digest, stack: e.stack?.split("\n").slice(0, 8).join("\n"), ...extra, at: new Date().toISOString() };
  console.error(JSON.stringify(payload));
  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: `[Bonna] ${source}: ${payload.message}`, ...payload }), signal: AbortSignal.timeout(3000) });
  } catch {
    /* never let reporting fail a request */
  }
}
