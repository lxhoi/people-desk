"use client";

import { Check, ImagePlus, MessageSquarePlus, MousePointerClick, RotateCcw, Trash2, X } from "lucide-react";
import { usePathname } from "next/navigation";
import * as React from "react";
import type { FeedbackComment } from "@/app/api/dev-feedback/route";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Dev-only feedback overlay. Turn on "Pick" (or press Alt+Shift+F), hover to
 * highlight any element, click it and write a comment. Comments are saved to
 * web/feedback/comments.json through /api/dev-feedback, with a CSS selector and
 * the React component names, so Claude can find the code and fix it.
 */

const UI_ATTR = "data-feedback-ui";
const API = "/api/dev-feedback";

// React and Next.js internals that are never the component the user means.
const IGNORED_COMPONENTS = new Set([
  "AppRouter", "Router", "HotReload", "ReactDevOverlay", "ErrorBoundary", "ErrorBoundaryHandler",
  "LoadingBoundary", "RedirectBoundary", "RedirectErrorBoundary", "HTTPAccessFallbackBoundary",
  "HTTPAccessFallbackErrorBoundary", "InnerLayoutRouter", "OuterLayoutRouter", "RenderFromTemplateContext",
  "ScrollAndFocusHandler", "InnerScrollAndFocusHandler", "InnerScrollHandler", "ScrollHandler", "SegmentViewNode", "SegmentStateProvider",
  "SegmentBoundaryTriggerNode", "DevRootHTTPAccessFallbackBoundary", "AppDevOverlayErrorBoundary",
  "ClientPageRoot", "ClientSegmentRoot", "LayoutRouter", "Head", "Providers", "QueryClientProvider",
  "Slot", "SlotClone", "Primitive", "Presence", "Portal", "DismissableLayer", "FocusScope",
]);

type Rect = { x: number; y: number; width: number; height: number };
/** What the comment is about: an element, or a dragged region inside an element. */
type Selection = { el: Element; region?: Rect };

/** Region offsets are stored relative to the element, so they follow scroll and layout. */
function regionRect(el: Element, region?: Rect): Rect {
  const r = el.getBoundingClientRect();
  return region ? { x: r.left + region.x, y: r.top + region.y, width: region.width, height: region.height } : toRect(r);
}

function normalize(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

/** Smallest element that fully contains the dragged rectangle. */
function containerFor(rect: Rect): Element {
  const hit = document
    .elementsFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
    .find((n) => !isOverlayNode(n));
  let node: Element | null = hit ?? document.body;
  while (node && node !== document.body) {
    const r = node.getBoundingClientRect();
    if (r.left <= rect.x + 1 && r.top <= rect.y + 1 && r.right >= rect.x + rect.width - 1 && r.bottom >= rect.y + rect.height - 1) break;
    node = node.parentElement;
  }
  return node ?? document.body;
}

function isOverlayNode(node: EventTarget | null) {
  return node instanceof Element && !!node.closest(`[${UI_ATTR}]`);
}

function cssPath(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.id && !/^(radix-|:r)/.test(node.id)) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const testId = node.getAttribute("data-testid");
    if (testId) {
      parts.unshift(`[data-testid="${CSS.escape(testId)}"]`);
      break;
    }
    const tag = node.tagName.toLowerCase();
    const parent: Element | null = node.parentElement;
    const nodeTag = node.tagName;
    const sameTag = parent ? Array.from(parent.children).filter((c) => c.tagName === nodeTag) : [];
    parts.unshift(sameTag.length > 1 ? `${tag}:nth-of-type(${sameTag.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return parts.length && !parts[0].startsWith("#") && !parts[0].startsWith("[") ? `body > ${parts.join(" > ")}` : parts.join(" > ");
}

type Fiber = { type: unknown; return: Fiber | null };

function componentNames(el: Element): string[] {
  const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  let fiber = key ? ((el as unknown as Record<string, Fiber>)[key] ?? null) : null;
  const names: string[] = [];
  while (fiber && names.length < 5) {
    const t = fiber.type as { name?: string; displayName?: string; render?: { name?: string; displayName?: string }; type?: { name?: string; displayName?: string } } | string | null;
    let name: string | undefined;
    if (typeof t === "function") name = (t as { displayName?: string; name?: string }).displayName || (t as { name?: string }).name;
    else if (t && typeof t === "object") name = t.displayName || t.render?.displayName || t.render?.name || t.type?.displayName || t.type?.name;
    if (name && /^[A-Z]/.test(name) && !/(Context|Provider)$/.test(name) && !IGNORED_COMPONENTS.has(name) && !names.includes(name)) names.push(name);
    fiber = fiber.return;
  }
  return names;
}

function describe(el: Element) {
  const tag = el.tagName.toLowerCase();
  const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
  return cls ? `${tag}.${cls}` : tag;
}

function toRect(r: DOMRect): Rect {
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

function findElement(selector: string): Element | null {
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

export function FeedbackOverlay() {
  const pathname = usePathname();
  const [picking, setPicking] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [showAllPages, setShowAllPages] = React.useState(false);
  const [hovered, setHovered] = React.useState<Element | null>(null);
  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [dragRect, setDragRect] = React.useState<Rect | null>(null);
  const [draft, setDraft] = React.useState("");
  const [draftImages, setDraftImages] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [comments, setComments] = React.useState<FeedbackComment[]>([]);
  const [focusedId, setFocusedId] = React.useState<string | null>(null);
  const [, setTick] = React.useState(0);
  const childStack = React.useRef<Element[]>([]);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const hoveredRef = React.useRef<Element | null>(null);
  React.useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

  const load = React.useCallback(async () => {
    try {
      const res = await fetch(API, { cache: "no-store" });
      if (res.ok) setComments((await res.json()) as FeedbackComment[]);
    } catch {
      /* dev server restarting */
    }
  }, []);

  React.useEffect(() => {
    // Fetch once on mount; setState runs after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Re-measure pins and the highlight on scroll and resize.
  React.useEffect(() => {
    let frame = 0;
    const bump = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((t) => t + 1));
    };
    window.addEventListener("scroll", bump, true);
    window.addEventListener("resize", bump);
    const interval = window.setInterval(bump, 1000);
    return () => {
      window.removeEventListener("scroll", bump, true);
      window.removeEventListener("resize", bump);
      window.clearInterval(interval);
      cancelAnimationFrame(frame);
    };
  }, []);

  const stopPicking = React.useCallback(() => {
    setPicking(false);
    setHovered(null);
    childStack.current = [];
  }, []);

  // Keyboard: Alt+Shift+F toggles picking, Esc cancels, ArrowUp/Down walks parent/child.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyF") {
        e.preventDefault();
        setSelected(null);
        if (picking) stopPicking();
        else setPicking(true);
        return;
      }
      if (e.key === "Escape") {
        if (selected) setSelected(null);
        else if (picking) stopPicking();
        return;
      }
      if (picking && hovered && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        if (e.key === "ArrowUp" && hovered.parentElement && hovered.parentElement !== document.body) {
          childStack.current.push(hovered);
          setHovered(hovered.parentElement);
        } else if (e.key === "ArrowDown") {
          const child = childStack.current.pop();
          if (child) setHovered(child);
        }
      }
      if (picking && hovered && e.key === "Enter") {
        e.preventDefault();
        setSelected({ el: hovered });
        setHovered(null);
        setDraft("");
        setDraftImages([]);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [picking, hovered, selected, stopPicking]);

  // While picking (and no comment box is open), swallow pointer events so the
  // app does not react. Click picks an element; drag picks a free region.
  const active = picking && !selected;
  React.useEffect(() => {
    if (!active) return;
    let start: { x: number; y: number } | null = null;
    let drag: Rect | null = null;
    let suppressClick = false;
    const open = (sel: Selection) => {
      setSelected(sel);
      setHovered(null);
      setDraft("");
      setDraftImages([]);
      setError(null);
    };
    const onMove = (e: MouseEvent) => {
      if (start) {
        const rect = normalize(start, { x: e.clientX, y: e.clientY });
        if (drag || rect.width > 4 || rect.height > 4) {
          drag = rect;
          setDragRect(rect);
          setHovered(null);
          return;
        }
      }
      const target = e.target;
      if (isOverlayNode(target) || !(target instanceof Element)) return;
      childStack.current = [];
      setHovered((prev) => (prev === target ? prev : target));
    };
    const block = (e: Event) => {
      if (isOverlayNode(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onDown = (e: MouseEvent) => {
      if (isOverlayNode(e.target) || e.button !== 0) return;
      block(e);
      start = { x: e.clientX, y: e.clientY };
      drag = null;
    };
    const onUp = (e: MouseEvent) => {
      if (!start) return;
      block(e);
      // Measure from the release point too: fast drags may send no pointermove.
      drag = normalize(start, { x: e.clientX, y: e.clientY });
      if (drag.width > 4 && drag.height > 4) {
        const el = containerFor(drag);
        const r = el.getBoundingClientRect();
        open({ el, region: { x: drag.x - r.left, y: drag.y - r.top, width: drag.width, height: drag.height } });
        suppressClick = true;
      }
      start = null;
      drag = null;
      setDragRect(null);
    };
    const onClick = (e: MouseEvent) => {
      if (suppressClick) {
        suppressClick = false;
        block(e);
        return;
      }
      if (isOverlayNode(e.target)) return;
      block(e);
      const el = hoveredRef.current ?? (e.target instanceof Element ? e.target : null);
      if (el) open({ el });
    };
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    for (const type of ["mousedown", "mouseup", "dblclick", "submit", "dragstart", "selectstart"]) {
      document.addEventListener(type, block, true);
    }
    document.addEventListener("click", onClick, true);
    document.body.style.cursor = "crosshair";
    return () => {
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      for (const type of ["mousedown", "mouseup", "dblclick", "submit", "dragstart", "selectstart"]) {
        document.removeEventListener(type, block, true);
      }
      document.removeEventListener("click", onClick, true);
      document.body.style.cursor = "";
      setDragRect(null);
    };
  }, [active]);

  const addImageFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    for (const file of images) {
      if (file.size > 8 * 1024 * 1024) {
        setError("Ảnh lớn hơn 8 MB, hãy chụp nhỏ lại.");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const url = reader.result;
          setDraftImages((list) => (list.length >= 6 ? list : [...list, url]));
        }
      };
      reader.readAsDataURL(file);
    }
    return true;
  };

  const canSave = draft.trim().length > 0 || draftImages.length > 0;

  const save = async () => {
    if (!selected || !canSave) return;
    const { el, region } = selected;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          route: pathname,
          url: window.location.pathname + window.location.search,
          comment: draft,
          images: draftImages,
          selector: cssPath(el),
          components: componentNames(el),
          tag: el.tagName.toLowerCase(),
          classes: typeof el.className === "string" ? el.className : "",
          text: (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 140),
          rect: regionRect(el, region),
          region,
          viewport: { width: window.innerWidth, height: window.innerHeight },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const item = (await res.json()) as FeedbackComment;
      setComments((list) => [...list, item]);
      setSelected(null);
      setDraft("");
      setDraftImages([]);
    } catch (e) {
      setError(`Không lưu được comment (${e instanceof Error ? e.message : "lỗi"}). Thử lại.`);
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id: string, status: FeedbackComment["status"]) => {
    setComments((list) => list.map((c) => (c.id === id ? { ...c, status } : c)));
    await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) });
  };

  const remove = async (id: string) => {
    setComments((list) => list.filter((c) => c.id !== id));
    await fetch(`${API}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  };

  const pageComments = comments.filter((c) => c.route === pathname);
  const openOnPage = pageComments.filter((c) => c.status === "open");
  const listed = (showAllPages ? comments : pageComments).slice().reverse();
  const openTotal = comments.filter((c) => c.status === "open").length;

  const hoverRect = active && hovered ? toRect(hovered.getBoundingClientRect()) : null;
  const selectedRect = selected ? regionRect(selected.el, selected.region) : null;

  const popoverStyle: React.CSSProperties | undefined = selectedRect
    ? (() => {
        const width = 360;
        const left = Math.min(Math.max(8, selectedRect.x), window.innerWidth - width - 8);
        const below = selectedRect.y + selectedRect.height + 8;
        const top = below + 220 < window.innerHeight ? below : Math.max(8, selectedRect.y - 228);
        return { left, top };
      })()
    : undefined;

  return (
    <div {...{ [UI_ATTR]: "" }}>
      {/* Hover highlight */}
      {hoverRect && hovered ? (
        <div
          className="pointer-events-none fixed z-[1000] rounded-ds-xs border-2 border-ds-primary bg-ds-primary-bg/40"
          style={{ left: hoverRect.x, top: hoverRect.y, width: hoverRect.width, height: hoverRect.height }}
        >
          <span className="absolute bottom-full left-0 mb-ds-xxs max-w-ds-sidebar-lg truncate whitespace-nowrap rounded-ds-sm bg-ds-bg-spotlight px-ds-xs py-ds-xxs text-ds-sm text-ds-text-light-solid">
            {componentNames(hovered)[0] ? <strong className="font-ds-strong">{`<${componentNames(hovered)[0]}> `}</strong> : null}
            {describe(hovered)} · {Math.round(hoverRect.width)}×{Math.round(hoverRect.height)}
          </span>
        </div>
      ) : null}

      {/* Region being dragged */}
      {dragRect ? (
        <div
          className="pointer-events-none fixed z-[1000] rounded-ds-xs border-2 border-dashed border-ds-primary bg-ds-primary-bg/40"
          style={{ left: dragRect.x, top: dragRect.y, width: dragRect.width, height: dragRect.height }}
        >
          <span className="absolute bottom-full left-0 mb-ds-xxs whitespace-nowrap rounded-ds-sm bg-ds-bg-spotlight px-ds-xs py-ds-xxs text-ds-sm text-ds-text-light-solid">
            Vùng · {Math.round(dragRect.width)}×{Math.round(dragRect.height)}
          </span>
        </div>
      ) : null}

      {/* Selected element + comment box */}
      {selectedRect && selected ? (
        <>
          <div
            className={cn(
              "pointer-events-none fixed z-[1000] rounded-ds-xs border-2 border-ds-primary",
              selected.region && "border-dashed bg-ds-primary-bg/40"
            )}
            style={{ left: selectedRect.x, top: selectedRect.y, width: selectedRect.width, height: selectedRect.height }}
          />
          <div
            role="dialog"
            aria-label="Thêm feedback"
            className="fixed z-[1001] grid w-ds-sidebar-lg grid-cols-1 gap-ds-xs rounded-ds-lg border border-ds-border bg-ds-bg-container p-ds-sm shadow-ds-secondary"
            style={popoverStyle}
          >
            <div className="flex items-start justify-between gap-ds-xs">
              <div className="min-w-0">
                <p className="truncate text-ds-sm font-ds-strong text-ds-text">
                  {selected.region ? "Vùng trong " : ""}
                  {componentNames(selected.el).length ? componentNames(selected.el).slice(0, 3).join(" ‹ ") : describe(selected.el)}
                </p>
                <p className="truncate text-ds-sm text-ds-text-secondary">
                  {describe(selected.el)}
                  {selected.region ? ` · ${Math.round(selected.region.width)}×${Math.round(selected.region.height)}` : ""}
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Đóng" onClick={() => setSelected(null)}>
                <X className="size-ds-base" />
              </Button>
            </div>
            <Textarea
              autoFocus
              onPaste={(e) => {
                if (addImageFiles(Array.from(e.clipboardData.files))) e.preventDefault();
              }}
              onDrop={(e) => {
                if (addImageFiles(Array.from(e.dataTransfer.files))) e.preventDefault();
              }}
              rows={4}
              value={draft}
              placeholder="Feedback cho phần này… Dán ảnh bằng ⌘/Ctrl+V. ⌘/Ctrl+Enter để lưu."
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void save();
                }
              }}
            />
            {draftImages.length ? (
              <ul aria-label="Ảnh đính kèm" className="flex flex-wrap gap-ds-xs">
                {draftImages.map((src, i) => (
                  <li key={i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                    <img src={src} alt={`Ảnh ${i + 1}`} className="size-ds-xxl rounded-ds-base border border-ds-border object-cover" />
                    <button
                      type="button"
                      aria-label={`Bỏ ảnh ${i + 1}`}
                      onClick={() => setDraftImages((list) => list.filter((_, j) => j !== i))}
                      className="absolute -right-ds-xxs -top-ds-xxs flex size-ds-control-sm cursor-pointer items-center justify-center rounded-ds-full bg-ds-bg-spotlight text-ds-text-light-solid"
                    >
                      <X className="size-ds-sm" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addImageFiles(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
            {error ? <p className="text-ds-sm text-ds-red-7">{error}</p> : null}
            <div className="flex items-center justify-end gap-ds-xs">
              <Button variant="ghost" size="sm" className="mr-auto" disabled={draftImages.length >= 6} onClick={() => fileInput.current?.click()}>
                <ImagePlus className="size-ds-base" />
                Thêm ảnh
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
                Huỷ
              </Button>
              <Button size="sm" disabled={!canSave || saving} onClick={() => void save()}>
                {saving ? "Đang lưu…" : "Lưu comment"}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {/* Numbered pins on commented elements of this page */}
      {openOnPage.map((c) => {
        const el = findElement(c.selector);
        if (!el) return null;
        const box = regionRect(el, c.region);
        const r = { left: box.x, top: box.y, width: box.width, height: box.height, right: box.x + box.width, bottom: box.y + box.height };
        if (r.bottom < 0 || r.top > window.innerHeight) return null;
        const n = pageComments.indexOf(c) + 1;
        return (
          <React.Fragment key={c.id}>
            {focusedId === c.id ? (
              <div
                className="pointer-events-none fixed z-[999] rounded-ds-xs border-2 border-dashed border-ds-primary"
                style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
              />
            ) : null}
            <button
              type="button"
              title={c.comment || "Ảnh feedback"}
              aria-label={`Feedback ${n}: ${c.comment}`}
              onClick={() => {
                setPanelOpen(true);
                setFocusedId(c.id);
              }}
              className="fixed z-[999] flex size-ds-control-sm -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-ds-full border-2 border-ds-bg-container bg-ds-primary text-ds-sm font-ds-strong text-ds-text-light-solid shadow-ds-secondary hover:bg-ds-primary-text-active"
              style={{ left: Math.min(r.right, window.innerWidth - 16), top: Math.max(r.top, 16) }}
            >
              {n}
            </button>
          </React.Fragment>
        );
      })}

      {/* Comment list */}
      {panelOpen ? (
        <aside
          aria-label="Feedback"
          className="fixed bottom-ds-xxl left-ds-base top-ds-base z-[1001] flex w-ds-sidebar-lg flex-col rounded-ds-lg border border-ds-border bg-ds-bg-container shadow-ds-secondary"
        >
          <header className="flex items-center justify-between gap-ds-xs border-b border-ds-border-secondary px-ds-base py-ds-sm">
            <div>
              <h2 className="text-ds-lg font-ds-strong text-ds-text">Feedback</h2>
              <p className="text-ds-sm text-ds-text-secondary">
                Lưu trong <code>web/feedback/comments.json</code>
              </p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Đóng danh sách" onClick={() => setPanelOpen(false)}>
              <X className="size-ds-base" />
            </Button>
          </header>
          <div className="flex gap-ds-xxs px-ds-base pt-ds-sm">
            {[
              { label: `Trang này (${pageComments.length})`, all: false },
              { label: `Tất cả (${comments.length})`, all: true },
            ].map((tab) => (
              <Button
                key={tab.label}
                size="sm"
                variant={showAllPages === tab.all ? "secondary" : "ghost"}
                onClick={() => setShowAllPages(tab.all)}
              >
                {tab.label}
              </Button>
            ))}
          </div>
          <ul className="flex-1 space-y-ds-xs overflow-y-auto p-ds-base">
            {listed.length === 0 ? (
              <li className="grid justify-items-center gap-ds-xs rounded-ds-lg border border-dashed border-ds-border p-ds-lg text-center">
                <p className="text-ds-base text-ds-text">Chưa có feedback</p>
                <p className="text-ds-sm text-ds-text-secondary">Bấm “Chọn phần tử”, rê chuột lên một khối rồi click để comment.</p>
                <Button
                  size="sm"
                  onClick={() => {
                    setPanelOpen(false);
                    setPicking(true);
                  }}
                >
                  Chọn phần tử
                </Button>
              </li>
            ) : (
              listed.map((c) => {
                const n = comments.filter((x) => x.route === c.route).indexOf(c) + 1;
                const onPage = c.route === pathname;
                return (
                  <li
                    key={c.id}
                    onMouseEnter={() => setFocusedId(c.id)}
                    onMouseLeave={() => setFocusedId(null)}
                    className={cn(
                      "grid min-w-0 grid-cols-1 gap-ds-xxs rounded-ds-lg border p-ds-sm",
                      focusedId === c.id ? "border-ds-primary-border bg-ds-primary-bg" : "border-ds-border-secondary",
                      c.status === "resolved" && "opacity-60"
                    )}
                  >
                    <div className="flex items-center gap-ds-xs">
                      <span className="flex size-ds-control-sm shrink-0 items-center justify-center rounded-ds-full bg-ds-primary text-ds-sm font-ds-strong text-ds-text-light-solid">
                        {n}
                      </span>
                      <p className="min-w-0 flex-1 truncate text-ds-sm text-ds-text-secondary">
                        {c.region ? "Vùng trong " : ""}
                        {c.components[0] ? `<${c.components[0]}>` : c.tag}
                        {showAllPages ? ` · ${c.route}` : ""}
                      </p>
                      {c.status === "open" ? (
                        <Button variant="ghost" size="icon" aria-label="Đánh dấu đã xử lý" title="Đã xử lý" onClick={() => void setStatus(c.id, "resolved")}>
                          <Check className="size-ds-base" />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="icon" aria-label="Mở lại" title="Mở lại" onClick={() => void setStatus(c.id, "open")}>
                          <RotateCcw className="size-ds-base" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Xoá feedback" title="Xoá" onClick={() => void remove(c.id)}>
                        <Trash2 className="size-ds-base" />
                      </Button>
                    </div>
                    {c.comment ? (
                      <p className={cn("whitespace-pre-wrap wrap-anywhere text-ds-base text-ds-text", c.status === "resolved" && "line-through")}>{c.comment}</p>
                    ) : null}
                    {c.images?.length ? (
                      <div className="flex flex-wrap gap-ds-xs">
                        {c.images.map((img) => {
                          const src = `${API}/image?file=${encodeURIComponent(img.split("/").pop() ?? "")}`;
                          return (
                            <a key={img} href={src} target="_blank" rel="noreferrer" title="Mở ảnh">
                              {/* eslint-disable-next-line @next/next/no-img-element -- dev-only local file */}
                              <img src={src} alt="Ảnh feedback" className="h-ds-xxl max-w-full rounded-ds-base border border-ds-border object-cover" />
                            </a>
                          );
                        })}
                      </div>
                    ) : null}
                    {onPage && !findElement(c.selector) ? (
                      <p className="text-ds-sm text-ds-gold-9">Không còn thấy phần tử này trên trang.</p>
                    ) : null}
                  </li>
                );
              })
            )}
          </ul>
        </aside>
      ) : null}

      {/* Toolbar */}
      <div className="fixed bottom-ds-base left-1/2 z-[1001] flex -translate-x-1/2 items-center gap-ds-xxs rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-xxs shadow-ds-secondary">
        <Button
          size="sm"
          variant={picking ? "default" : "text"}
          aria-pressed={picking}
          title="Chọn phần tử để comment (Alt+Shift+F)"
          onClick={() => {
            setSelected(null);
            if (picking) stopPicking();
            else setPicking(true);
          }}
        >
          {picking ? <MousePointerClick className="size-ds-base" /> : <MessageSquarePlus className="size-ds-base" />}
          {picking ? "Đang chọn… (Esc)" : "Chọn phần tử"}
        </Button>
        <Button size="sm" variant={panelOpen ? "secondary" : "text"} aria-pressed={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
          Feedback
          <span className="rounded-ds-full bg-ds-primary-bg px-ds-xs text-ds-sm text-ds-primary-text-active">{openTotal}</span>
        </Button>
      </div>
      {active ? (
        <p className="pointer-events-none fixed bottom-ds-xxl left-1/2 z-[1001] mb-ds-sm -translate-x-1/2 whitespace-nowrap rounded-ds-sm bg-ds-bg-spotlight px-ds-xs py-ds-xxs text-ds-sm text-ds-text-light-solid">
          Click để chọn khối · Kéo để chọn vùng · ↑/↓ khối cha/con · Esc thoát
        </p>
      ) : null}
    </div>
  );
}
