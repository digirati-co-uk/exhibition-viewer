import { ObjectLinks } from "@/components/shared/ObjectLinks";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { type ExhibitionStep, useStepDetails } from "@/library";
import { useScrollTheme } from "@/theme/scroll-theme";
import { memo } from "react";
import { useCanvas } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";

export const ScrollTourAnnotation = memo(function ScrollTourAnnotation({
  step,
  cutCorners = false,
}: { step: ExhibitionStep; cutCorners?: boolean }) {
  const canvas = useCanvas()!;
  const marks = usePreviewMarks();
  const { label, summary, showSummary, showBody, toShow, labelField, summaryField, bodyContext } = useStepDetails(canvas, step);
  const { annotationBlock } = useScrollTheme();
  const side = step.behavior?.includes("left") ? "left" : step.behavior?.includes("right") ? "right" : canvas.behavior?.includes("right") ? "right" : "left";
  const hasLabel = Boolean(label);

  return (
    <div
      key={step.annotationId}
      data-scroll-tour-step=""
      className={twMerge("h-[var(--exv-screen,100vh)] w-full flex items-center prose-headings:mt-0", side === "right" ? "justify-end" : "justify-start")}
    >
      <div
        {...marks.missing([
          { label: "Add title", field: labelField, value: label },
          ...(toShow.length ? [] : [{ label: "Add summary", field: summaryField, value: summary }]),
        ])}
        data-scroll-tour-caption={side} className={twMerge(annotationBlock.className, cutCorners && "cut-corners")}>
        <PreviewFieldText field={labelField} as="h3" className={twMerge("text-semibold")}>
          {label}
        </PreviewFieldText>
        {summary ? (
          <PreviewFieldText field={summaryField}
            as="div"
            className={twMerge("whitespace-pre-wrap text-sm", hasLabel && "annotation-summary")}
            enableDangerouslySetInnerHTML
          >
            {summary}
          </PreviewFieldText>
        ) : null}
        {showBody && toShow
          ? (toShow || []).map((body, n) => {
              if (body.type === "TextualBody") {
                return (
                  <div className={twMerge("prose-sm exhibition-html", "text-semibold")} key={n}>
                    <PreviewFieldText field={previewField(body, "/value", { ...bodyContext, language: body.language })} enableDangerouslySetInnerHTML>{body.value}</PreviewFieldText>
                  </div>
                );
              }
              return null;
            })
          : null}
        <ObjectLinks step={step} />
      </div>
    </div>
  );
});
