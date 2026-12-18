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
};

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
  const body = (await request.json()) as Partial<FeedbackComment>;
  if (!body.comment?.trim() || !body.selector) {
    return NextResponse.json({ error: "comment and selector are required" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const item: FeedbackComment = {
    id: `fb_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    updatedAt: now,
    status: "open",
    route: body.route ?? "/",
    url: body.url ?? "",
    comment: body.comment.trim(),
    selector: body.selector,
    components: body.components ?? [],
    tag: body.tag ?? "",
    classes: body.classes ?? "",
    text: body.text ?? "",
    rect: body.rect ?? { x: 0, y: 0, width: 0, height: 0 },
    viewport: body.viewport ?? { width: 0, height: 0 },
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
  const next = items.filter((i) => i.id !== id);
  if (next.length === items.length) return notFound();
  await writeAll(next);
  return NextResponse.json({ ok: true });
}
