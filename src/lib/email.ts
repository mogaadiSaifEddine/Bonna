import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";

export type EmailMessage = { to: string; subject: string; html: string; text?: string };

let client: Resend | null | undefined;
const resend = () => {
  if (client === undefined) client = env().RESEND_API_KEY ? new Resend(env().RESEND_API_KEY) : null;
  return client;
};

/** Sends via Resend; without RESEND_API_KEY it logs to the console (dev). */
export async function sendEmail(msg: EmailMessage): Promise<{ ok: boolean; error?: string }> {
  const r = resend();
  if (!r) {
    console.info(`[email:dev] to=${msg.to} subject="${msg.subject}"\n${msg.text ?? msg.html}`);
    return { ok: true };
  }
  const { error } = await r.emails.send({ from: env().EMAIL_FROM, ...msg });
  if (error) {
    console.error("[email] send failed", error);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Minimal, mobile-friendly transactional layout. */
export function emailLayout(opts: { title: string; body: string; cta?: { label: string; url: string }; dir?: "ltr" | "rtl" }) {
  const cta = opts.cta
    ? `<p style="margin:24px 0"><a href="${esc(opts.cta.url)}" style="background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${esc(opts.cta.label)}</a></p>`
    : "";
  return `<!doctype html><html dir="${opts.dir ?? "ltr"}"><body style="font-family:system-ui,Segoe UI,Roboto,Tahoma,sans-serif;background:#f5f5f4;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:12px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${esc(opts.title)}</h1>
<div style="font-size:15px;line-height:1.6;color:#333">${opts.body}</div>${cta}
<p style="font-size:12px;color:#888;margin-top:32px">Bonna</p></div></body></html>`;
}

export { esc as escapeHtml };
