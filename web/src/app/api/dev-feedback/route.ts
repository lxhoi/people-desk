import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

/**
 * Dev-only store for UI feedback left with the feedback overlay
 * (src/components/dev/feedback-overlay.tsx). Comments live in
 * web/feedback/comments.json so Claude can read them and fix the UI.
 * Every handler answers 404 outside `next dev`.
 */

export type FeedbackStatus = "open" | "resolved";

export type FeedbackComment = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: FeedbackStatus;
  /** Page path, e.g. /hiring/jobs */
  route: string;
  /** Full URL including query string */
  url: string;
  comment: string;
  /** CSS selector that finds the element again */
  selector: string;
  /** Closest React components, innermost first */
  components: string[];
  tag: string;
  classes: string;
  text: string;
  rect: { x: number; y: number; width: number; height: number };
  viewport: { width: number; height: number };
  /** Dragged region, offset from the element's top-left (px). Absent when the whole element was picked. */
  region?: { x: number; y: number; width: number; height: number };
  /** Pasted screenshots, paths relative to web/ (e.g. feedback/images/fb_x-1.png) */
  images?: string[];
};

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_DIR = path.join(process.cwd(), "feedback", "images");

async function saveImages(id: string, dataUrls: unknown): Promise<string[]> {
  if (!Array.isArray(dataUrls)) return [];
  await fs.mkdir(IMAGE_DIR, { recursive: true });
  const saved: string[] = [];
  for (const [i, url] of dataUrls.slice(0, MAX_IMAGES).entries()) {
    const match = typeof url === "string" ? /^data:(image\/[a-z+]+);base64,(.+)$/.exec(url) : null;
    const ext = match ? IMAGE_TYPES[match[1]] : undefined;
    if (!match || !ext) continue;
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.length > MAX_IMAGE_BYTES) continue;
    const name = `${id}-${i + 1}.${ext}`;
    await fs.writeFile(path.join(IMAGE_DIR, name), bytes);
    saved.push(`feedback/images/${name}`);
  }
  return saved;
}

async function deleteImages(images: string[] | undefined) {
  for (const img of images ?? []) {
    await fs.rm(path.join(IMAGE_DIR, path.basename(img)), { force: true });
  }
}

const FILE = path.join(process.cwd(), "feedback", "comments.json");
const isDev = process.env.NODE_ENV === "development";

async function readAll(): Promise<FeedbackComment[]> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FeedbackComment[]) : [];
  } catch {
    return [];
  }
}

async function writeAll(items: FeedbackComment[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

export async function GET() {
  if (!isDev) return notFound();
  return NextResponse.json(await readAll());
}

export async function POST(request: Request) {
  if (!isDev) return notFound();
  const body = (await request.json()) as Partial<Omit<FeedbackComment, "images">> & { images?: unknown };
  const hasImages = Array.isArray(body.images) && body.images.length > 0;
  if ((!body.comment?.trim() && !hasImages) || !body.selector) {
    return NextResponse.json({ error: "comment (or an image) and selector are required" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const id = `fb_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const item: FeedbackComment = {
    id,
    createdAt: now,
    updatedAt: now,
    status: "open",
    route: body.route ?? "/",
    url: body.url ?? "",
    comment: body.comment?.trim() ?? "",
    selector: body.selector,
    components: body.components ?? [],
    tag: body.tag ?? "",
    classes: body.classes ?? "",
    text: body.text ?? "",
    rect: body.rect ?? { x: 0, y: 0, width: 0, height: 0 },
    viewport: body.viewport ?? { width: 0, height: 0 },
    region: body.region,
    images: await saveImages(id, body.images),
  };
  const items = await readAll();
  items.push(item);
  await writeAll(items);
  return NextResponse.json(item, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isDev) return notFound();
  const body = (await request.json()) as { id?: string; status?: FeedbackStatus; comment?: string };
  const items = await readAll();
  const item = items.find((i) => i.id === body.id);
  if (!item) return notFound();
  if (body.status) item.status = body.status;
  if (body.comment?.trim()) item.comment = body.comment.trim();
  item.updatedAt = new Date().toISOString();
  await writeAll(items);
  return NextResponse.json(item);
}

export async function DELETE(request: Request) {
  if (!isDev) return notFound();
  const id = new URL(request.url).searchParams.get("id");
  const items = await readAll();
  const target = items.find((i) => i.id === id);
  if (!target) return notFound();
  await deleteImages(target.images);
  await writeAll(items.filter((i) => i.id !== id));
  return NextResponse.json({ ok: true });
}
