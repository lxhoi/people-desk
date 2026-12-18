import { promises as fs } from "node:fs";
import path from "node:path";

/** Serves a pasted feedback screenshot from web/feedback/images (dev only). */
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });
  const name = path.basename(new URL(request.url).searchParams.get("file") ?? "");
  const type = TYPES[path.extname(name).toLowerCase()];
  if (!name || !type) return new Response("Not found", { status: 404 });
  try {
    const bytes = await fs.readFile(path.join(process.cwd(), "feedback", "images", name));
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
