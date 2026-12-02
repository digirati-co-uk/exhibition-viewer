import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { LocaleString, useLocaleString } from "react-iiif-vault";
import { hasMetadataText } from "../helpers/canvas-metadata";
import {
  MANIFEST_EDITOR_PREVIEW_ACTIVE_FIELD,
  MANIFEST_EDITOR_PREVIEW_CANVAS_OPTION,
  MANIFEST_EDITOR_PREVIEW_CANVAS_OPTIONS,
  MANIFEST_EDITOR_PREVIEW_EDIT_MODE,
  MANIFEST_EDITOR_PREVIEW_FIELD,
  type PreviewCanvasOptions,
  type PreviewField,
} from "../helpers/manifest-editor-preview";
import { EditOverlay } from "./shared/EditOverlay";

export type PreviewSelection = {
  /** The host has turned editing on. Controls appear on hover, over the content. */
  enabled: boolean;
  /** Every editable thing is outlined, not just the one under the pointer. */
  outlines: boolean;
  /** The field the host is currently editing. */
  active: PreviewField | null;
  /** Display settings the host offers for each canvas. */
  canvasOptions: PreviewCanvasOptions;
  select: (field: PreviewField) => void;
  chooseOption: (canvasId: string, groupId: string, optionId: string) => void;
};

/** Only provided by the preview routes. Published exhibitions render without it. */
export const PreviewFieldSelection = createContext<PreviewSelection | null>(null);

export function usePreviewEditing() {
  return Boolean(useContext(PreviewFieldSelection)?.enabled);
}

export function usePreviewOutlines() {
  const selection = useContext(PreviewFieldSelection);
  return Boolean(selection?.enabled && selection.outlines);
}

export function getPreviewHost() {
  if (window.parent !== window) return window.parent;
  return window.opener && !window.opener.closed ? window.opener : null;
}

function isPreviewField(value: any): value is PreviewField {
  return typeof value?.resource?.id === "string" && typeof value.resource.type === "string" && typeof value.path === "string";
}

const NO_CANVAS_OPTIONS: PreviewCanvasOptions = {};

export function usePreviewFieldSelection(allowedOrigin: string): PreviewSelection {
  const [mode, setMode] = useState<{ origin: string; outlines: boolean; accent?: string } | null>(null);
  const [active, setActive] = useState<PreviewField | null>(null);
  const [canvasOptions, setCanvasOptions] = useState(NO_CANVAS_OPTIONS);
  const enabled = mode?.origin === allowedOrigin;
  const outlines = enabled && Boolean(mode?.outlines);
  const accent = enabled ? mode?.accent : undefined;

  useEffect(() => {
    const host = getPreviewHost();
    if (!host) return;
    function handleMessage(event: MessageEvent) {
      if (event.origin !== allowedOrigin || event.source !== host) return;
      const data = event.data;
      if (data?._type === MANIFEST_EDITOR_PREVIEW_EDIT_MODE && typeof data.enabled === "boolean") {
        setMode(data.enabled ? { origin: allowedOrigin, outlines: data.outlines === true, accent: typeof data.accent === "string" ? data.accent : undefined } : null);
        if (!data.enabled) setActive(null);
      }
      if (data?._type === MANIFEST_EDITOR_PREVIEW_ACTIVE_FIELD && (data.field === null || isPreviewField(data.field))) {
        setActive(data.field);
      }
      if (data?._type === MANIFEST_EDITOR_PREVIEW_CANVAS_OPTIONS && data.canvases && typeof data.canvases === "object") {
        setCanvasOptions(data.canvases);
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [allowedOrigin]);

  useEffect(() => {
    if (!accent || !CSS.supports("color", accent)) return;
    const root = document.documentElement;
    root.style.setProperty("--exv-edit-accent", accent);
    return () => {
      root.style.removeProperty("--exv-edit-accent");
    };
  }, [accent]);

  const select = useCallback((field: PreviewField) => {
    // Highlight straight away. The host can replace or clear this.
    setActive(field);
    getPreviewHost()?.postMessage({ _type: MANIFEST_EDITOR_PREVIEW_FIELD, field }, allowedOrigin);
  }, [allowedOrigin]);

  const chooseOption = useCallback((canvasId: string, groupId: string, optionId: string) => {
    getPreviewHost()?.postMessage({ _type: MANIFEST_EDITOR_PREVIEW_CANVAS_OPTION, canvasId, groupId, optionId }, allowedOrigin);
  }, [allowedOrigin]);

  return useMemo(
    () => ({ enabled, outlines, active: enabled ? active : null, canvasOptions, select, chooseOption }),
    [enabled, outlines, active, canvasOptions, select, chooseOption],
  );
}

export function usePreviewOrigin(origin: string | undefined) {
  return useMemo(() => {
    const source = origin || document.referrer;
    return source ? new URL(source).origin : window.location.origin;
  }, [origin]);
}

/**
 * Holds the editing state itself, so that a change re-renders the fields that read it and not the viewer around them.
 * It must be mounted before the preview reports ready, or the host's first messages are missed.
 */
export function PreviewFieldProvider({ origin, children }: { origin?: string; children: ReactNode }) {
  const selection = usePreviewFieldSelection(usePreviewOrigin(origin));
  return (
    <PreviewFieldSelection.Provider value={selection}>
      {children}
      {selection.enabled ? <EditOverlay /> : null}
    </PreviewFieldSelection.Provider>
  );
}

type FieldResource = { id?: string; type: string };
type FieldContext = Pick<PreviewField, "canvasId" | "annotationId" | "language">;

export function previewField(resource: FieldResource | null | undefined, path: string, context?: FieldContext): PreviewField | undefined {
  return resource?.id ? { resource: { id: resource.id, type: resource.type }, path, ...context } : undefined;
}

export function isActiveField(active: PreviewField | null | undefined, field: PreviewField) {
  return Boolean(
    active &&
      active.resource.id === field.resource.id &&
      active.path === field.path &&
      (!active.renderedResource || !field.renderedResource || active.renderedResource.id === field.renderedResource.id),
  );
}

const ownerNames: Record<string, string> = {
  Manifest: "exhibition",
  Canvas: "slide",
  Range: "section",
  Annotation: "annotation",
};

const fieldNames: Record<string, string> = {
  "/label": "title",
  "/summary": "summary",
  "/value": "text",
  "/requiredStatement/label": "credit label",
  "/requiredStatement/value": "credit",
  "/rights": "rights",
  "/metadata": "metadata row",
  "/body": "media",
  "/target": "region",
};

/** The short name shown beside a field while editing, e.g. "Slide summary". */
export function describeField(field: PreviewField) {
  const metadata = /^\/metadata\/\d+\/(label|value)$/.exec(field.path);
  const name = metadata ? `metadata ${metadata[1]}` : fieldNames[field.path] || "field";
  const owner = field.resource.type === "TextualBody" ? "" : ownerNames[field.resource.type];
  const text = owner ? `${owner} ${name}` : name;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function fieldAttributes(field: PreviewField, hint: string, active: boolean) {
  return {
    "data-iiif-id": field.resource.id,
    "data-iiif-type": field.resource.type,
    "data-iiif-path": field.path,
    "data-iiif-language": field.language,
    "data-iiif-canvas-id": field.canvasId,
    "data-iiif-annotation-id": field.annotationId,
    "data-iiif-rendered-id": field.renderedResource?.id,
    "data-iiif-editable": "",
    "data-iiif-hint": hint,
    "data-iiif-active": active ? "" : undefined,
  };
}

/** Something that can be edited from the overlay: a pencil, or an "Add" button for a blank field. */
export type PreviewOffer = { label: string; field: PreviewField };
type Offer = { label: string; field?: PreviewField };

const usable = (offers: Offer[]) => offers.filter((offer): offer is PreviewOffer => Boolean(offer.field));

/**
 * Attributes that let the overlay edit things an element cannot offer itself. They add nothing to the page, so
 * markup keeps its published layout, and are empty unless the host has turned editing on.
 */
export function previewMarks(selection: PreviewSelection | null) {
  const editing = Boolean(selection?.enabled);
  const attribute = (name: string, offers: PreviewOffer[]) => (editing && offers.length ? { [name]: JSON.stringify(offers) } : {});
  const actions = (offers: Offer[]) => attribute("data-iiif-actions", usable(offers));
  const missing = (offers: (Offer & { value: unknown })[]) =>
    attribute("data-iiif-missing", usable(offers.filter((offer) => !hasMetadataText(offer.value as any)).map(({ label, field }) => ({ label, field }))));

  return {
    editing,
    /** The block or slide showing a canvas, which carries that canvas's display options in its top corner. */
    section: (canvas: { id?: string } | null | undefined): Record<string, string> => (editing && canvas?.id ? { "data-iiif-section": canvas.id } : {}),
    /** Pencils shown while this element is under the pointer. */
    actions,
    /** "Add" buttons for fields that are blank, shown over this element. */
    missing,
    /** The usual blank title and summary of a canvas or manifest. */
    missingText(resource: (FieldResource & { label?: unknown; summary?: unknown }) | null | undefined, keys: ("label" | "summary")[], context?: FieldContext) {
      return missing(keys.map((key) => ({ label: key === "label" ? "Add title" : "Add summary", field: previewField(resource, `/${key}`, context), value: resource?.[key] })));
    },
  };
}

export function usePreviewMarks() {
  return previewMarks(useContext(PreviewFieldSelection));
}

/** An invisible cover over media, which gains pencils without getting in the way of its controls. */
export function PreviewArea({ offers }: { offers: Offer[] }) {
  const marks = usePreviewMarks();
  const list = usable(offers);
  if (!marks.editing || !list.length) return null;
  return <div className="exv-edit-area" data-iiif-area="" {...marks.actions(list)} />;
}

type PreviewFieldTextProps = ComponentProps<typeof LocaleString> & {
  field?: PreviewField;
  /** Shown while editing when the field is blank. Only for surfaces that exist for editing, like popups. */
  emptyLabel?: string;
  /** The text already does something when clicked, so it keeps doing that and is edited from its pencil. */
  linked?: boolean;
};

export function PreviewFieldText({ field, emptyLabel, linked, children, className, ...props }: PreviewFieldTextProps) {
  const selection = useContext(PreviewFieldSelection);
  const textClassName = props.enableDangerouslySetInnerHTML
    ? [className, "exv-rich-text"].filter(Boolean).join(" ")
    : className;
  if (!field || !selection) {
    return <LocaleString {...props} className={textClassName}>{children}</LocaleString>;
  }

  return (
    <PreviewableText
      {...props}
      className={textClassName}
      field={field}
      selection={selection}
      emptyLabel={emptyLabel}
      linked={linked}
    >
      {children}
    </PreviewableText>
  );
}

/** Rich text with nothing to click except its links is edited from its pencil. */
function isOnlyLinks(text: string) {
  return /<a\b/i.test(text) && !text.replace(/<a\b[\s\S]*?<\/a>/gi, "").replace(/<[^>]*>/g, "").trim();
}

function PreviewableText({ field, selection, emptyLabel, linked, children, ...props }: PreviewFieldTextProps & {
  field: PreviewField;
  selection: PreviewSelection;
}) {
  const [text, language] = useLocaleString(children, undefined, props.separator);
  const blank = !text.trim();
  const editing = selection.enabled && (!blank || Boolean(emptyLabel));
  const target = { ...field, language: field.language ?? (!blank && typeof children === "object" ? language : undefined) };
  const isLinked = !blank && (linked ?? (props.as === "a" || (Boolean(props.enableDangerouslySetInnerHTML) && isOnlyLinks(text))));

  function activate(event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    selection.select(target);
  }

  const interaction = isLinked
    ? { "data-iiif-linked": "" }
    : {
        tabIndex: props.tabIndex ?? 0,
        onClick: (event: ReactMouseEvent<HTMLElement>) => {
          props.onClick?.(event);
          if (event.defaultPrevented) return;
          const control = event.target instanceof Element ? event.target.closest("a, button, input, textarea, select") : null;
          if (control && event.currentTarget.contains(control)) return;
          // Selecting text to copy it is not a request to edit it.
          const highlighted = window.getSelection();
          if (highlighted && !highlighted.isCollapsed && event.currentTarget.contains(highlighted.anchorNode)) {
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          activate(event);
        },
        onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
          props.onKeyDown?.(event);
          if (!event.defaultPrevented && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
            activate(event);
          }
        },
      };

  // One element in every state, so that turning editing on or off never replaces it.
  return (
    <LocaleString
      {...props}
      {...(editing
        ? ({
            ...fieldAttributes(target, `${blank ? "Add" : "Edit"} ${describeField(target).toLowerCase()}`, isActiveField(selection.active, target)),
            "data-iiif-empty": blank ? "" : undefined,
            ...interaction,
          } as object)
        : {})}
    >
      {editing && blank ? emptyLabel : children}
    </LocaleString>
  );
}
