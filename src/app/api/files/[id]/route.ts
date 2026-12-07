import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { getCurrentUser, isStaff } from "@/lib/auth/session";
import { storage, verifyFileSignature } from "@/lib/storage";

/**
 * Serves uploaded files.
 * - public uploads: cached, no auth
 * - private uploads: valid signed URL, staff, or the owner
 */
export async function GET(request: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });

  const [upload] = await db
    .select()
    .from(uploads)
    .where(and(eq(uploads.id, id), isNull(uploads.deletedAt)))
    .limit(1);
  if (!upload) return new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  if (upload.visibility === "private") {
    const signed = verifyFileSignature(id, url.searchParams.get("exp"), url.searchParams.get("sig"));
    if (!signed) {
      const user = await getCurrentUser();
      if (!user || (!isStaff(user) && user.id !== upload.ownerUserId)) {
        return new Response("Not found", { status: 404 });
      }
    }
  }

  const file = await storage().get(upload.storageKey);
  if (!file) return new Response("Not found", { status: 404 });

  const download = url.searchParams.has("download");
  const safeName = upload.filename.replace(/[^\w.\- ]+/g, "_");
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.data.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control":
        upload.visibility === "public" ? "public, max-age=31536000, immutable" : "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      // Sandbox everything except PDFs (browsers' PDF viewers refuse sandboxed documents).
      "Content-Security-Policy":
        file.contentType === "application/pdf"
          ? "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
          : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
