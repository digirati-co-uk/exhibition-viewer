import { useAtlasEditing } from "@/components/shared/AtlasEditTargets";
import { useExhibitionStep } from "@/helpers/exhibition-store";
import type { ObjectLink } from "@/helpers/object-links";
import { useCanvasHighlights } from "@/helpers/use-canvas-highlights";
import type { DefaultPresetOptions, Preset } from "@atlas-viewer/atlas";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CanvasPanel, useCanvas } from "react-iiif-vault";
import { resolveMetadataPopupEnabled } from "@/helpers/canvas-metadata";
import { CanvasMetadataPopup } from "../shared/CanvasMetadataPopup";

interface CanvasPresentationBlockProps {
  canvasId: string;
  cover?: boolean;
  index: number;
  objectLinks?: Array<ObjectLink>;
  fullWidth?: boolean;
  ignoreCanvasBackgrounds?: boolean;
  /** Standard-enabled slide metadata popup; only an explicit `false` disables it. */
  metadataPopup?: boolean;
  /** Only the active slide exposes the (focusable) metadata button. */
  metadataPopupActive?: boolean;
}

export function CanvasPresentationBlock(props: CanvasPresentationBlockProps) {
  const canvas = useCanvas();
  const step = useExhibitionStep();
  const atlas = useRef<Preset | null>(null);
  const [isReady, setIsReady] = useState(false);
  const config = useMemo(
    () =>
      [
        "default-preset",
        {
          runtimeOptions: { visibilityRatio: 0.75, maxOverZoom: 3 },
          interactive: true,
        } as DefaultPresetOptions,
      ] as any,
    []
  );

  const stepCurrent = step?.canvasId === props.canvasId ? step : null;
  const highlights = useCanvasHighlights();
  const editTargets = useAtlasEditing({ canvasId: canvas?.id, width: canvas?.width, height: canvas?.height, regions: highlights });

  const shouldPreload =
    step?.canvasId === props.canvasId ||
    step?.previousCanvasId === props.canvasId ||
    step?.nextCanvasId === props.canvasId;

  const region = step?.region?.selector?.spatial;

  // biome-ignore lint/correctness/useExhaustiveDependencies: Needed for window size changes.
  useLayoutEffect(() => {
    if (atlas.current && isReady && stepCurrent) {
      if (step?.region?.selector?.type === "BoxSelector" || step?.region?.selector?.type === "SvgSelector") {
        atlas.current.runtime.setHomePosition({
          ...(step.region?.selector?.spatial as any),
          padding: 50,
        });
      } else {
        atlas.current.runtime.setHomePosition(undefined);
      }
      atlas.current.runtime.world.goHome();
    }
  }, [step, stepCurrent, isReady, props.fullWidth]);

  if (!canvas || !shouldPreload) {
    return null;
  }

  const viewerBackground =
    !props.ignoreCanvasBackgrounds && typeof (canvas as any).backgroundColor === "string"
      ? (canvas as any).backgroundColor
      : undefined;

  return (
    <div
      className="exhibition-canvas-panel text-ImageCaption relative flex flex-col flex-1 min-w-0 min-h-0 h-full"
      style={
        viewerBackground
          ? ({
              "--delft-viewer-background": viewerBackground,
              "--atlas-background": viewerBackground,
            } as any)
          : {}
      }
    >
      <CanvasPanel.Viewer
        homePosition={region as any}
        renderPreset={config}
        resizeHash={props.fullWidth ? 1 : 2}
        homeOnResize
        loadWhenVisible
        homeCover={props.cover}
        background={viewerBackground}
        onCreated={(preset) => {
          atlas.current = preset;
          const clear = preset.runtime.registerHook("useAfterFrame", () => {
            const renderers = (preset.renderer as any).renderers;
            const canvasRenderer = renderers[0]?.canvas ? renderers[0] : null;
            if (!canvasRenderer) {
              setIsReady(true);
              clear();
              return;
            }
            if (canvasRenderer.isReady()) {
              preset.runtime.updateNextFrame();
              setTimeout(() => {
                setIsReady(true);
              }, 300);
              clear();
            }
          });
          setTimeout(() => preset.runtime.updateNextFrame(), 1000);
        }}
      >
        <CanvasPanel.RenderCanvas
          // ignoreSize
          strategies={["images", "complex-timeline"]}
          enableSizes={false}
        >
          {highlights.length > 1
            ? null
            : highlights.map((highlight, index) => {
                const target = highlight?.selector?.spatial as any;
                if (!target) return null;

                if (highlight?.selector?.type === "SvgSelector") {
                  const Shape = "shape" as any;
                  return (
                    <Shape
                      points={highlight?.selector.points}
                      relativeStyle={true}
                      target={{
                        x: 0,
                        y: 0,
                        width: canvas.width,
                        height: canvas.height,
                      }}
                      style={highlight.selector.boxStyle}
                    />
                  );
                }

                return <box key={index} target={target} relativeStyle html style={highlight?.selector?.boxStyle} />;
              })}
          {editTargets}
        </CanvasPanel.RenderCanvas>
      </CanvasPanel.Viewer>
      <CanvasMetadataPopup
        enabled={resolveMetadataPopupEnabled(props.metadataPopup) && props.metadataPopupActive !== false}
      />
    </div>
  );
}
