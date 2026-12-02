import { PaintingText } from "@/components/shared/PaintingText";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { CanvasMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import { BaseGridSection } from "@/components/shared/BaseGridSection";
import { ReadMoreBlock } from "@/components/shared/ReadMore";
import { getClassName } from "@/helpers/exhibition";
import { getItemsByLocale } from "@/helpers/get-items-by-locale";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { Suspense } from "react";
import type { TextualContentStrategy } from "react-iiif-vault";
import { LocaleString, useIIIFLanguage, useVault } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { Hookable } from "../EditorHooks";

export interface InfoBlockProps {
  canvas: CanvasNormalized;
  strategy: TextualContentStrategy;
  firstInfo?: boolean;
  metadataPopup?: boolean;
  id?: string;
  scrollEnabled?: boolean;
  index: number;
}

export function InfoBlock({ id, index, canvas, strategy, firstInfo, scrollEnabled, metadataPopup }: InfoBlockProps) {
  const marks = usePreviewMarks();
  const className = getClassName(canvas.behavior, firstInfo);
  const locale = useIIIFLanguage();
  const items = getItemsByLocale(strategy.items, locale);
  const vault = useVault();
  const annotationPage = vault.get(canvas.annotations || []);
  const annotations = vault.get(annotationPage.flatMap((page) => page?.items || []));

  return (
    <BaseGridSection
      {...marks.section(canvas)}
      enabled={scrollEnabled}
      updatesTitle={!!canvas.label}
      id={id || `${index}`}
      className={twMerge("relative cut-corners bg-InfoBlock p-6 text-InfoBlockText", className)}
    >
      <CanvasMetadataPopup enabled={metadataPopup !== false} />
      <div className="exhibition-info-block" {...marks.missingText(canvas, ["label"])}>
        {canvas.label ? (
          <div className="text-m mb-4 font-mono delft-title">
            <Hookable type="localeStringEditor" property="label" resource={canvas}>
              <PreviewFieldText field={previewField(canvas, "/label")}>{canvas.label}</PreviewFieldText>
            </Hookable>
          </div>
        ) : (
          ""
        )}
        {items.map((item, idx) => (
          <PaintingText key={idx} item={item} canvasId={canvas.id} className="mb-3" />
        ))}

        {annotations.length ? (
          <Suspense
            fallback={
              <div className="underline underline-offset-4">
                <LocaleString>Read more</LocaleString>
              </div>
            }
          >
            <ReadMoreBlock />
          </Suspense>
        ) : (
          ""
        )}
      </div>
    </BaseGridSection>
  );
}
