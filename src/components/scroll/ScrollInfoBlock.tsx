import { PaintingText } from "@/components/shared/PaintingText";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { CanvasMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import { BaseGridSection } from "@/components/shared/BaseGridSection";
import { InfoBlockContentsInner } from "@/components/shared/InfoBlockContents";
import { getItemsByLocale } from "@/helpers/get-items-by-locale";
import { useScrollTheme } from "@/theme/scroll-theme";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { Suspense } from "react";
import type { TextualContentStrategy } from "react-iiif-vault";
import { useIIIFLanguage } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";

export interface ScrollInfoBlockProps {
  canvas: CanvasNormalized;
  strategy: TextualContentStrategy;
  id?: string;
  scrollEnabled?: boolean;
  index: number;
}

export function ScrollInfoBlock({ id, index, canvas, strategy, scrollEnabled }: ScrollInfoBlockProps) {
  const marks = usePreviewMarks();
  const { infoBlock, metadataPopup } = useScrollTheme();
  const locale = useIIIFLanguage();
  const items = getItemsByLocale(strategy.items, locale);
  const painted = items.length ? (
    <div className="space-y-4 text-lg leading-relaxed">
      {items.map((item, index) => (
        <PaintingText key={item.annotationId + ":" + index} item={item} canvasId={canvas.id} />
      ))}
    </div>
  ) : null;

  return (
    <BaseGridSection
      {...marks.section(canvas)}
      enabled={scrollEnabled}
      updatesTitle={!!canvas.label}
      id={id || `${index}`}
      className={twMerge(infoBlock.className, "relative py-12 sm:py-16", "px-6 sm:px-10")}
    >
      <CanvasMetadataPopup enabled={metadataPopup !== false} />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 exhibition-info-scroll" {...marks.missingText(canvas, ["label"])}>
        {canvas.label ? (
          <h2 className="text-2xl font-semibold sm:text-3xl">
            <PreviewFieldText field={previewField(canvas, "/label")}>{canvas.label}</PreviewFieldText>
          </h2>
        ) : null}

        {canvas.annotations?.length ? (
          <Suspense fallback={<div className="opacity-60">Read more</div>}>
            <InfoBlockContentsInner className={infoBlock.innerClassName} fallback={painted} />
          </Suspense>
        ) : painted}
      </div>
    </BaseGridSection>
  );
}
