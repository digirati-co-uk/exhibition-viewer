import { sanitizeCreditStatement } from "./descriptive-html";
import type { InternationalString, MetadataItem } from "@iiif/presentation-3";

/**
 * Information shown by the slide metadata popup (the repurposed "info" icon).
 * Mirrors what the IIIF Browser's manifest information popover shows: metadata
 * pairs, rights and the required statement.
 */
export const metadataClasses = {
  container: "w-full block [&>tbody]:block",
  row: "flex flex-col py-1.5 w-full",
  label: "w-full text-sm font-semibold mb-0.5 opacity-80",
  value: "block w-full text-sm whitespace-pre-wrap [overflow-wrap:anywhere] [&_a]:underline [&_a:hover]:opacity-80",
  empty: "opacity-60",
};

export interface CanvasMetadataContent {
  metadata: MetadataItem[];
  rights: string | null;
  requiredStatement: MetadataItem | null;
}

export function hasMetadataText(value: InternationalString | string | null | undefined): boolean {
  if (!value) return false;
  if (typeof value === "string") return value.trim().length > 0;
  return Object.values(value).some((values) => (values || []).some((text) => typeof text === "string" && text.trim()));
}

function isPresentable(item: Partial<MetadataItem> | null | undefined): item is MetadataItem {
  return !!item && (hasMetadataText(item.label) || hasMetadataText(item.value));
}

export function getPresentableMetadataRows(metadata: readonly MetadataItem[] | null | undefined) {
  return (Array.isArray(metadata) ? metadata : []).flatMap((item, index) =>
    isPresentable(item) ? [{ index, ...sanitizeCreditStatement(item) }] : [],
  );
}

export function getCanvasMetadataContent(
  canvas:
    | {
        metadata?: MetadataItem[] | null;
        rights?: string | null;
        requiredStatement?: MetadataItem | null;
      }
    | null
    | undefined
): CanvasMetadataContent {
  const metadata = getPresentableMetadataRows(canvas?.metadata).map(({ label, value }) => ({ label, value }));
  const rights = typeof canvas?.rights === "string" && canvas.rights.trim() ? canvas.rights.trim() : null;
  const requiredStatement =
    canvas?.requiredStatement && hasMetadataText(canvas.requiredStatement.value)
      ? sanitizeCreditStatement(canvas.requiredStatement)
      : null;

  return { metadata, rights, requiredStatement };
}

/** Rights and attribution enrich the popup, but only canvas metadata makes its trigger visible. */
export function hasCanvasMetadataContent(content: CanvasMetadataContent): boolean {
  return content.metadata.length > 0;
}

/**
 * Standard-enabled feature flags: only an explicit `false` turns the popup off.
 * Precedence: explicit prop > surrounding (scroll) theme option > enabled.
 */
export function resolveMetadataPopupEnabled(...flags: Array<boolean | null | undefined>): boolean {
  for (const flag of flags) {
    if (typeof flag === "boolean") return flag;
  }
  return true;
}
