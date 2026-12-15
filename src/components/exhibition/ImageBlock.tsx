import { shouldCoverPanel } from "@/helpers/exhibition";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { Suspense, useState } from "react";
import { useIsDelftTheme } from "@/theme/exhibition-theme-context";
import { CanvasPreviewBlock, type CanvasPreviewBlockProps } from "../CanvasPreviewBlock";
import { NonLinearTourCanvas } from "../shared/NonLinearTourCanvas";
import { BaseExhibitionBlock } from "./BaseExhibitionBlock";

export interface ImageBlockProps extends CanvasPreviewBlockProps {
  id?: string;
  index: number;
  coverImages?: boolean;
  showNonLinearTourNavigation?: boolean;
  canvas: CanvasNormalized;
  scrollEnabled?: boolean;
  fullWidthGrid?: boolean;
}

export function ImageBlock({
  canvas,
  id,
  index,
  scrollEnabled,
  coverImages,
  showNonLinearTourNavigation,
  fullWidthGrid,
  ...props
}: ImageBlockProps) {
  const behavior = canvas?.behavior || [];
  const isDelft = useIsDelftTheme();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const isTour = behavior.includes("non-linear-tour");
  // Delft: the text beside an image opens the same popup as the image.
  const opensFromSummary = isDelft && !isTour && !props.disablePopup;

  return (
    <BaseExhibitionBlock
      id={id}
      index={index}
      scrollEnabled={scrollEnabled}
      fullWidthGrid={fullWidthGrid}
      onSummaryClick={opensFromSummary ? () => setIsPreviewOpen(true) : undefined}
    >
      <Suspense fallback={<div className="h-full w-full" />}>
        {isTour ? (
          <NonLinearTourCanvas
            canvas={canvas}
            objectLinks={props.objectLinks}
            metadataPopup={props.metadataPopup}
            showNonLinearTourNavigation={showNonLinearTourNavigation}
          />
        ) : (
          <CanvasPreviewBlock
            index={index}
            canvasId={canvas.id}
            cover={shouldCoverPanel(behavior, coverImages)}
            {...props}
            isOpen={isPreviewOpen}
            onOpenChange={setIsPreviewOpen}
          />
        )}
      </Suspense>
    </BaseExhibitionBlock>
  );
}
