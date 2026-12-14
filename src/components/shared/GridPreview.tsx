import { type ReactNode, useMemo } from "react";
import {
  CanvasPanel,
  CanvasWorldObject,
  CanvasStrategyProvider,
  RenderAnnotationStrategy,
  useStrategy,
  ControlsReactContext,
  getImageStrategy,
  RenderImageStrategy,
  StrategyReactContext,
  useCanvas,
  usePaintables,
} from "react-iiif-vault";

import { ViewerZoomControls } from "../ViewerZoomControls";

export function ImagePreview({ children, zoom = false }: { children: ReactNode; zoom?: boolean }) {
  return (
    <CanvasPanel.RenderCanvas
      strategies={["images", "complex-timeline"]}
      enableSizes={false}
      renderViewerControls={zoom ? () => <ViewerZoomControls /> : undefined}
    >
      {children}
    </CanvasPanel.RenderCanvas>
  );
}

const controls = { viewControlsDeps: [], mediaControlsDeps: [], complexTimelineControlsDeps: [] };

// Fixed-size painting bodies are already the preview. Resolving each info.json
// replaces its Atlas world-image with a tile set before the first tile is ready.
// Keep the original bodies mounted throughout the lifetime of both views.
export function GridPreview({ children, zoom = false }: { children: ReactNode; zoom?: boolean }) {
  const canvas = useCanvas();
  const [paintables] = usePaintables();
  const context = useMemo(() => {
    if (!canvas || paintables.choice || paintables.items.length < 2) return null;
    if (
      !paintables.items.every(
        ({ resource }) =>
          resource.type === "Image" && /\/full\/\d+,\d*\/0\/default\.(?:jpg|png|webp)(?:\?|$)/i.test(resource.id ?? ""),
      )
    )
      return null;
    const strategy = getImageStrategy(canvas, paintables, () => undefined);
    return strategy.type === "images" ? { strategy, choices: null } : null;
  }, [canvas, paintables]);

  if (!context) return <ImagePreview zoom={zoom}>{children}</ImagePreview>;
  if (zoom) {
    return (
      <CanvasStrategyProvider strategies={["images"]} renderViewerControls={() => <ViewerZoomControls />}>
        <CanvasWorldObject>
          {context.strategy.images.map((image) => (
            <CanvasPanel.RenderImage key={image.annotationId} id={image.id} image={image} selector={image.selector} />
          ))}
          <ZoomTiles />
          <RenderAnnotationStrategy />
          {children}
        </CanvasWorldObject>
      </CanvasStrategyProvider>
    );
  }
  return (
    <ControlsReactContext.Provider value={controls}>
      <StrategyReactContext.Provider value={context}>
        <CanvasWorldObject>
          <RenderImageStrategy />
          {children}
        </CanvasWorldObject>
      </StrategyReactContext.Provider>
    </ControlsReactContext.Provider>
  );
}

// The base images and tiles share a world object, so their positions stay
// aligned during pan and zoom. Never replace the base when a service resolves.
function ZoomTiles() {
  const context = useStrategy();
  const { strategy } = context;
  if (strategy.type !== "images") return null;
  const tiled = strategy.images.filter((image) => image.service);
  return (
    <StrategyReactContext.Provider value={{ ...context, strategy: { ...strategy, images: tiled } }}>
      <RenderImageStrategy enableSizes={false} />
    </StrategyReactContext.Provider>
  );
}
