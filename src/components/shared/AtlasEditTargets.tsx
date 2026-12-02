import { HTMLPortal } from "@atlas-viewer/atlas";
import type { SupportedTarget } from "@iiif/helpers";
import { useContext } from "react";
import { useStrategy } from "react-iiif-vault";
import type { PreviewField } from "@/helpers/manifest-editor-preview";
import { fieldAttributes, isActiveField, PreviewFieldSelection, previewField, type PreviewSelection } from "../PreviewFields";

type SpatialRegion = NonNullable<SupportedTarget["selector"]>["spatial"];
export type EditRegion = { annotationId?: string | null; selector?: { spatial?: SpatialRegion } | null } | null;
type Bounds = { x: number; y: number; width: number; height: number };

type AtlasEditingOptions = { canvasId?: string; width?: number; height?: number; regions?: EditRegion[] };

/**
 * Marks the images and tour regions inside an Atlas canvas for the editing overlay. The marks ignore the
 * pointer, so panning, popups and tour markers behave as they do when published.
 */
export function useAtlasEditing({ canvasId, width = 0, height = 0, regions = [] }: AtlasEditingOptions) {
  const selection = useContext(PreviewFieldSelection);
  if (!selection?.enabled || !canvasId) return null;

  // Atlas renders outside this React tree, so the selection is passed in rather than read from context.
  return <AtlasEditTargets canvasId={canvasId} width={width} height={height} regions={regions} selection={selection} />;
}

function toPixels(bounds: any, width: number, height: number): Bounds | null {
  if (!bounds) return null;
  const { x = 0, y = 0, width: w, height: h } = bounds;
  if (typeof w !== "number" || typeof h !== "number" || w <= 0 || h <= 0) return null;
  return bounds.unit === "percent"
    ? { x: (x * width) / 100, y: (y * height) / 100, width: (w * width) / 100, height: (h * height) / 100 }
    : { x, y, width: w, height: h };
}

const covers = (a: Bounds, b: Bounds, tolerance: number) =>
  Math.abs(a.x - b.x) <= tolerance && Math.abs(a.y - b.y) <= tolerance && Math.abs(a.width - b.width) <= tolerance && Math.abs(a.height - b.height) <= tolerance;

/**
 * Tour regions worth marking on their own. A step that points at an image, or frames exactly that image or the
 * whole canvas, is edited with the image, so the two never appear as separate things.
 */
export function getEditableRegions(regions: EditRegion[], images: { annotationId?: string; bounds: Bounds | null }[], width: number, height: number) {
  const tolerance = Math.max(width, height) * 0.01;
  return regions.flatMap((region) => {
    if (!region?.annotationId || images.some((image) => image.annotationId === region.annotationId)) return [];
    const bounds = toPixels(region.selector?.spatial, width, height);
    if (!bounds || covers(bounds, { x: 0, y: 0, width, height }, tolerance)) return [];
    if (images.some((image) => image.bounds && covers(bounds, image.bounds, tolerance))) return [];
    return [{ annotationId: region.annotationId, bounds }];
  });
}

function AtlasEditTargets({ canvasId, width, height, regions, selection }: {
  canvasId: string;
  width: number;
  height: number;
  regions: EditRegion[];
  selection: PreviewSelection;
}) {
  const { strategy } = useStrategy();
  const images =
    strategy.type === "images"
      ? strategy.images.map((image) => ({
          annotationId: image.annotationId,
          bounds: toPixels(image.target?.spatial, width, height),
          field: previewField(image.annotation, "/body", { canvasId, annotationId: image.annotationId }),
          renderedId: image.id,
        }))
      : [];
  const targets: { key: string; bounds: Bounds; field: PreviewField; label: string }[] = [
    ...images.flatMap((image, index) =>
      image.field && image.bounds
        ? [{
            key: `image-${image.renderedId}-${index}`,
            bounds: image.bounds,
            field: { ...image.field, renderedResource: { id: image.renderedId, type: "Image" } },
            label: images.length > 1 ? `image ${index + 1}` : "image",
          }]
        : [],
    ),
    ...getEditableRegions(regions, images, width, height).map(({ annotationId, bounds }, index) => ({
      key: `region-${annotationId}`,
      bounds,
      field: previewField({ id: annotationId, type: "Annotation" }, "/target", { canvasId, annotationId })!,
      label: `tour region ${index + 1}`,
    })),
  ];

  return (
    <>
      {targets.map(({ key, bounds, field, label }) => (
        <HTMLPortal key={key} target={bounds} relative interactive={false} {...{ style: { pointerEvents: "none" } }}>
          <div className="exv-edit-area" data-iiif-area="" {...fieldAttributes(field, `Edit ${label}`, isActiveField(selection.active, field))} />
        </HTMLPortal>
      ))}
    </>
  );
}
