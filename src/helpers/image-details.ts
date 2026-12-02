import type { Vault } from "@iiif/helpers/vault";
import { expandTarget } from "@iiif/helpers";
import { previewField } from "../components/PreviewFields";
import { getPaintingItemRefs } from "./canvas-pages";
import type { PreviewField } from "./manifest-editor-preview";
import { formatScrollContent } from "./scroll-content";

export type ImageDetailsItem = {
  id: string;
  label: any;
  summary: any;
  labelField?: PreviewField;
  summaryField?: PreviewField;
  region: any;
};

/**
 * A flat list of painting annotation and image body pairs, exactly as stored. A Vault selector can compare it item
 * by item, so the page items built from it only change when one of these resources does.
 */
export function getImageDetailSources(vault: Vault | any, canvas: any): any[] {
  return getPaintingItemRefs(vault, canvas).flatMap((item: any) => {
    const annotation: any = vault.get(item);
    const resource: any = annotation?.body?.[0] ? vault.get(annotation.body[0]) : null;
    const body: any = resource?.type === "SpecificResource" ? vault.get(resource.source) : resource;
    return annotation && body?.type === "Image" ? [annotation, body] : [];
  });
}

export function getImageDetailItems(sources: any[], canvasId: string, imageLabel: string): ImageDetailsItem[] {
  const items: ImageDetailsItem[] = [];
  for (let index = 0; index < sources.length; index += 2) {
    const annotation = sources[index];
    const body = sources[index + 1];
    const itemIndex = index / 2;
    const target = Array.isArray(annotation.target) ? annotation.target[0] : annotation.target;
    const context = { canvasId, annotationId: annotation.id };

    items.push({
      id: annotation.id || `${canvasId}/image-details/${itemIndex}`,
      label: annotation.label || body.label || { none: [formatScrollContent(imageLabel, itemIndex + 1)] },
      summary: annotation.summary || body.summary || null,
      // A blank field is added to the annotation. An existing one is edited where it lives.
      labelField: previewField(!annotation.label && body.label ? body : annotation, "/label", context),
      summaryField: previewField(!annotation.summary && body.summary ? body : annotation, "/summary", context),
      region: target ? expandTarget(target as any)?.selector?.spatial : null,
    });
  }
  return items;
}
