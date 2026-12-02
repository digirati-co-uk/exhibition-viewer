import { PaintingText } from "@/components/shared/PaintingText";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { CanvasMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import type { InfoBlockProps } from "@/components/exhibition/InfoBlock";
import { BaseSlide, type BaseSlideProps } from "@/components/shared/BaseSlide";
import { useExhibitionStep } from "@/helpers/exhibition-store";
import { useIIIFLanguage } from "react-iiif-vault";
import { getItemsByLocale } from "../../helpers/get-items-by-locale";
import InfoBlockContents from "../shared/InfoBlockContents";

export function InfoBlockPresentation({ canvas, index, strategy, metadataPopup }: InfoBlockProps & BaseSlideProps) {
  const marks = usePreviewMarks();
  const locale = useIIIFLanguage();
  const items = getItemsByLocale(strategy.items, locale);
  const step = useExhibitionStep();
  const active = step?.canvasId === canvas.id;

  return (
    <BaseSlide className={"relative bg-white flex items-center px-8 py-8"} index={index} active={active} attributes={{ ...marks.section(canvas), ...marks.missingText(canvas, ["label"]) }}>
      {active ? <CanvasMetadataPopup enabled={metadataPopup !== false} /> : null}
      <InfoBlockContents
        canvasId={canvas.id}
        fallback={
          <>
            {canvas.label ? (
              <div className="text-m mb-4 font-mono delft-title">
                <PreviewFieldText field={previewField(canvas, "/label")}>{canvas.label}</PreviewFieldText>
              </div>
            ) : (
              ""
            )}
            {items.map((item, idx) => (
              <PaintingText key={idx} item={item} canvasId={canvas.id} className="mb-3" />
            ))}
          </>
        }
      />
    </BaseSlide>
  );
}
