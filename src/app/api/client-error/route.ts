import { reportError } from "@/lib/report-error";

/** Receives browser-side render errors from the error boundary (best effort, size-limited). */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 4000) return new Response(null, { status: 413 });
  let body: { message?: string; digest?: string; path?: string } = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  await reportError("client", new Error(String(body.message ?? "unknown").slice(0, 300)), { digest: String(body.digest ?? "").slice(0, 64), path: String(body.path ?? "").slice(0, 200) });
  return new Response(null, { status: 204 });
}
