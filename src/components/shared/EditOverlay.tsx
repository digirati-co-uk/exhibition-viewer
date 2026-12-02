import { useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Box, contains, intersect, placeAddButtons, placeCornerButton, placeToolbar, smallest, union, visibleCentre } from "../../helpers/edit-overlay-layout";
import type { PreviewField } from "../../helpers/manifest-editor-preview";
import { PreviewFieldSelection, type PreviewOffer, type PreviewSelection } from "../PreviewFields";

type Frame = { box: Box; tone: "hover" | "outline" | "active"; cover: boolean };
type Toolbar = { top: number; right: number; title: string; offers: PreviewOffer[]; canvasId?: string };
type Adder = { left: number; top: number; above: boolean; offers: PreviewOffer[] };
type Layout = { top: number; right: number; canvasId: string };
type Snapshot = { frames: Frame[]; toolbar: Toolbar | null; layout: Layout | null; adders: Adder[] };
type Menu = { canvasId: string; top: number; right: number };

const EMPTY: Snapshot = { frames: [], toolbar: null, layout: null, adders: [] };
const LAYOUT_BUTTON = { width: 90, height: 28 };
const HOVERABLE = "[data-iiif-editable]:not([data-iiif-area]), [data-iiif-actions]:not([data-iiif-area])";
/** Layers that sit above the page. Controls for things underneath them are hidden. */
const LAYERS = '[role="dialog"], .exv-scroll-progress, .delft-toc-bar, .exv-exhibition-edit';
const LEAVE_DELAY = 300;

/**
 * Every editing control, drawn above the viewer. Nothing is added to the content itself, so the page keeps its
 * published layout, and controls cannot be clipped by a caption, card or dialog.
 */
export function EditOverlay() {
  const selection = useContext(PreviewFieldSelection)!;
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [snapshot, setSnapshot] = useState(EMPTY);
  const [menu, setMenu] = useState<Menu | null>(null);
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const hovered = useRef<Element | null>(null);
  const section = useRef<Element | null>(null);

  useEffect(() => {
    const element = document.createElement("div");
    element.className = "exv-overlay";
    // The top layer is above dialogs and is not clipped or repositioned by anything around it.
    element.setAttribute("popover", "manual");
    document.documentElement.appendChild(element);
    element.showPopover?.();
    document.documentElement.setAttribute("data-iiif-editing", "");
    setHost(element);
    return () => {
      document.documentElement.removeAttribute("data-iiif-editing");
      element.remove();
    };
  }, []);

  useEffect(() => {
    if (!host) return;
    let leaving: number | undefined;

    function hover(element: Element | null) {
      if (element) {
        window.clearTimeout(leaving);
        leaving = undefined;
        hovered.current = element;
      } else if (hovered.current && leaving === undefined) {
        // Time to cross the gap to the toolbar.
        leaving = window.setTimeout(() => {
          leaving = undefined;
          if (!menuRef.current) hovered.current = null;
        }, LEAVE_DELAY);
      }
    }

    function pointerMove(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (host!.contains(target)) {
        window.clearTimeout(leaving);
        leaving = undefined;
        return;
      }
      // The slide under the pointer keeps its display options until another one is reached.
      if (!menuRef.current) section.current = target.closest("[data-iiif-section]");
      hover(target.closest(HOVERABLE) || areaAt(event.clientX, event.clientY, target));
    }

    function focus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.matches(HOVERABLE)) hover(event.target);
    }

    // Handled here, ahead of the page, so that pressing a control never counts as a click outside a dialog or
    // contents list, and never reaches the thing underneath.
    function press(event: Event) {
      const target = event.target;
      if (!(target instanceof Element) || !host!.contains(target)) {
        if (event.type === "pointerdown") setMenu(null);
        return;
      }
      event.stopImmediatePropagation();
      if (event.type === "pointerdown" || event.type === "mousedown") event.preventDefault();
      if (event.type !== "click") return;
      const button = target.closest<HTMLElement>("[data-exv-action]");
      if (button) run(button.dataset);
    }

    function run({ exvAction, index, group, option }: DOMStringMap) {
      const current = snapshotRef.current;
      const { select, chooseOption } = selectionRef.current;
      if (exvAction === "edit") {
        const offer = current.toolbar?.offers[Number(index)];
        if (offer) select(offer.field);
      } else if (exvAction === "add") {
        const [adder, item] = String(index).split(":").map(Number);
        const offer = current.adders[adder!]?.offers[item!];
        if (offer) select(offer.field);
      } else if (exvAction === "menu" || exvAction === "layout") {
        const from = exvAction === "layout" ? current.layout : current.toolbar;
        if (!from?.canvasId) return;
        setMenu(menuRef.current ? null : { canvasId: from.canvasId, top: from.top + 30, right: from.right });
      } else if (exvAction === "option" && menuRef.current) {
        chooseOption(menuRef.current.canvasId, group!, option!);
        setMenu(null);
      }
    }

    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menuRef.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setMenu(null);
    }

    const presses = ["pointerdown", "pointerup", "mousedown", "mouseup", "click"] as const;
    window.addEventListener("pointermove", pointerMove, true);
    window.addEventListener("focusin", focus, true);
    window.addEventListener("keydown", escape, true);
    for (const type of presses) window.addEventListener(type, press, true);
    const left = () => {
      if (!menuRef.current) section.current = null;
      hover(null);
    };
    document.documentElement.addEventListener("pointerleave", left);

    // Content moves without events: scrolling, image zoom and slide transitions. So positions are read each frame.
    let frame = 0;
    let previous = "";
    function measureFrame() {
      const next = measure(hovered.current, section.current, selectionRef.current);
      const key = JSON.stringify(next);
      if (key !== previous) {
        previous = key;
        setSnapshot(next);
      }
      frame = window.requestAnimationFrame(measureFrame);
    }
    measureFrame();

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(leaving);
      window.removeEventListener("pointermove", pointerMove, true);
      window.removeEventListener("focusin", focus, true);
      window.removeEventListener("keydown", escape, true);
      for (const type of presses) window.removeEventListener(type, press, true);
      document.documentElement.removeEventListener("pointerleave", left);
    };
  }, [host]);

  if (!host) return null;

  const groups = menu ? selection.canvasOptions[menu.canvasId] || [] : [];
  const { toolbar, layout } = snapshot;

  return createPortal(
    <>
      {snapshot.frames.map(({ box, tone, cover }, index) => (
        <div key={index} className="exv-frame" data-tone={tone} data-cover={cover ? "" : undefined} style={{ left: box.x, top: box.y, width: box.width, height: box.height }} />
      ))}
      {snapshot.adders.map((adder, adderIndex) => (
        <div key={adderIndex} className="exv-adders" data-above={adder.above ? "" : undefined} style={{ left: adder.left, top: adder.top }}>
          {adder.offers.map((offer, index) => (
            <button key={offer.label + offer.field.path} type="button" className="exv-add" data-exv-action="add" data-index={`${adderIndex}:${index}`}>
              + {offer.label}
            </button>
          ))}
        </div>
      ))}
      {toolbar ? (
        <div className="exv-toolbar" style={{ top: toolbar.top, left: toolbar.right }}>
          {toolbar.offers.length === 1 ? <span className="exv-toolbar-title">{toolbar.title}</span> : null}
          {toolbar.offers.map((offer, index) => (
            <button
              key={offer.label + offer.field.path}
              type="button"
              className="exv-tool"
              aria-label={`Edit ${offer.label.toLowerCase()}`}
              data-exv-action="edit"
              data-index={index}
            >
              <PencilIcon />
              {toolbar.offers.length > 1 ? <span>{offer.label}</span> : null}
            </button>
          ))}
          {toolbar.canvasId ? (
            <button type="button" className="exv-tool" aria-label="Display options" aria-expanded={Boolean(menu)} data-exv-action="menu">
              <LayoutIcon />
            </button>
          ) : null}
        </div>
      ) : null}
      {layout ? (
        <div className="exv-toolbar" style={{ top: layout.top, left: layout.right }}>
          <button type="button" className="exv-tool" aria-label="Display options" aria-expanded={Boolean(menu)} data-exv-action="layout">
            <LayoutIcon />
            <span>Layout</span>
          </button>
        </div>
      ) : null}
      {menu && groups.length ? (
        <div className="exv-menu" role="menu" style={{ top: menu.top, left: menu.right }}>
          {groups.map((group) => (
            <div key={group.id} role="group" aria-label={group.label}>
              <div className="exv-menu-heading">{group.label}</div>
              {group.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={option.selected}
                  data-exv-action="option"
                  data-group={group.id}
                  data-option={option.id}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </>,
    host,
  );
}

const toBox = (rect: DOMRect): Box => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });

/** An image can run well past the block that shows it, so covers are cut down to what is actually visible. */
function clipToContainers(element: Element, box: Box) {
  let visible = box;
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    const isSection = parent.hasAttribute("data-iiif-section");
    if (isSection || style.overflowX !== "visible" || style.overflowY !== "visible" || style.clipPath !== "none") {
      const bounds = toBox(parent.getBoundingClientRect());
      if (bounds.width && bounds.height) visible = intersect(visible, bounds);
    }
    if (isSection) break;
  }
  return visible;
}

function boxOf(element: Element): Box {
  const own = toBox(element.getBoundingClientRect());
  // Rich text is often an inline element around paragraphs, whose own box does not cover them.
  const inner = getComputedStyle(element).display === "inline" ? Array.from(element.children, (child) => child.getBoundingClientRect()) : [];
  const whole = inner.length ? union([own, ...inner].filter((item) => item.width && item.height)) : own;
  const box = element.hasAttribute("data-iiif-area") ? clipToContainers(element, whole) : whole;
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) };
}

const onScreen = (box: Box) => box.width > 0 && box.height > 0 && box.y < window.innerHeight && box.y + box.height > 0 && box.x < window.innerWidth && box.x + box.width > 0;

function isShown(element: Element, box: Box) {
  if (!element.isConnected || !onScreen(box) || element.closest("[inert]")) return false;
  if (element.checkVisibility && !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  // A modal dialog covers the whole page, including the parts it does not paint over.
  const modals = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'));
  if (modals.length && !modals.some((modal) => modal.contains(element))) return false;
  const { x, y } = visibleCentre(box, { width: window.innerWidth, height: window.innerHeight });
  const layer = document.elementFromPoint(x, y)?.closest(LAYERS);
  return !layer || layer.contains(element);
}

/** Images, regions and media are covers that ignore the pointer, so they are found by position. */
function areaAt(x: number, y: number, target: Element) {
  const areas = Array.from(document.querySelectorAll("[data-iiif-area]")).filter((area) => {
    const viewer = area.closest(".exhibition-canvas-panel, .exv-audio") || area.parentElement;
    const box = boxOf(area);
    return viewer?.contains(target) && contains(box, x, y) && isShown(area, box);
  });
  return smallest(areas, boxOf) || null;
}

function offersOf(element: Element, attribute: "data-iiif-actions" | "data-iiif-missing"): PreviewOffer[] {
  try {
    return JSON.parse(element.getAttribute(attribute) || "[]");
  } catch {
    return [];
  }
}

/** The element's own field, as an offer. */
function ownOffer(element: Element): PreviewOffer | null {
  const get = (name: string) => element.getAttribute(`data-iiif-${name}`) || undefined;
  if (!element.hasAttribute("data-iiif-editable")) return null;
  const field: PreviewField = {
    resource: { id: get("id")!, type: get("type")! },
    path: get("path")!,
    language: get("language"),
    canvasId: get("canvas-id"),
    annotationId: get("annotation-id"),
    renderedResource: get("rendered-id") ? { id: get("rendered-id")!, type: "Image" } : undefined,
  };
  const hint = get("hint") || "Edit";
  return { label: hint.replace(/^(Edit|Add) /, "").replace(/^./, (letter) => letter.toUpperCase()), field };
}

function canvasOf(offers: PreviewOffer[]) {
  for (const { field } of offers) {
    const id = field.canvasId || (field.resource.type === "Canvas" ? field.resource.id : undefined);
    if (id) return id;
  }
}

function measure(hoveredElement: Element | null, section: Element | null, selection: PreviewSelection): Snapshot {
  const frames: Frame[] = [];
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const add = (element: Element, tone: Frame["tone"]) => {
    const box = boxOf(element);
    if (isShown(element, box)) frames.push({ box, tone, cover: element.hasAttribute("data-iiif-area") });
  };

  if (selection.outlines) {
    for (const element of Array.from(document.querySelectorAll("[data-iiif-editable]"))) {
      if (element !== hoveredElement && !element.hasAttribute("data-iiif-active")) add(element, "outline");
    }
  }
  for (const element of Array.from(document.querySelectorAll("[data-iiif-active]"))) add(element, "active");

  const buttons = Array.from(document.querySelectorAll(".exhibition-metadata-trigger"), boxOf).filter(onScreen);
  const bar = document.querySelector(".exv-scroll-progress");
  const barBox = bar ? boxOf(bar) : null;
  // The height of a bar fixed to the top of the page, which controls stay below.
  const clearTop = barBox && barBox.y <= 0 ? Math.max(0, barBox.y + barBox.height) : 0;

  let layout: Layout | null = null;
  const sectionCanvas = section?.getAttribute("data-iiif-section");
  if (section && sectionCanvas && selection.canvasOptions[sectionCanvas]?.length) {
    const box = boxOf(section);
    if (isShown(section, box)) {
      layout = { ...placeCornerButton(box, viewport, LAYOUT_BUTTON.width, buttons, clearTop), canvasId: sectionCanvas };
    }
  }

  let toolbar: Toolbar | null = null;
  if (hoveredElement) {
    const box = boxOf(hoveredElement);
    if (isShown(hoveredElement, box)) {
      const own = ownOffer(hoveredElement);
      const offers = [...(own ? [own] : []), ...offersOf(hoveredElement, "data-iiif-actions")];
      const canvasId = canvasOf(offers);
      if (!hoveredElement.hasAttribute("data-iiif-active")) frames.push({ box, tone: "hover", cover: hoveredElement.hasAttribute("data-iiif-area") });
      const taken = layout ? [{ x: layout.right - LAYOUT_BUTTON.width, y: layout.top, ...LAYOUT_BUTTON }] : [];
      toolbar = {
        ...placeToolbar(box, viewport, [...buttons, ...taken], bar?.contains(hoveredElement) ? 0 : clearTop),
        title: offers[0]?.label || "",
        offers,
        // Where the slide has its own button, one is enough.
        canvasId: canvasId && canvasId !== layout?.canvasId && selection.canvasOptions[canvasId]?.length ? canvasId : undefined,
      };
    }
  }

  const footer = document.querySelector(".delft-toc-bar");
  const footerBox = footer ? boxOf(footer) : null;
  const floor = footerBox && footerBox.y > viewport.height / 2 ? Math.min(footerBox.y, viewport.height) : viewport.height;

  const adders: Adder[] = [];
  for (const element of Array.from(document.querySelectorAll("[data-iiif-missing]"))) {
    const box = boxOf(element);
    if (!isShown(element, box)) continue;
    const holds = element.hasAttribute("data-iiif-section") || !element.textContent?.trim();
    const space = { height: footer?.contains(element) ? viewport.height : floor };
    adders.push({ ...placeAddButtons(box, space, holds), offers: offersOf(element, "data-iiif-missing") });
  }

  return { frames, toolbar, layout, adders };
}

function PencilIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
    </svg>
  );
}

function LayoutIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 4h18v16H3zM13 4v16M13 12h8" />
    </svg>
  );
}
