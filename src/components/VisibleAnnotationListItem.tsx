import { ObjectLinks } from "@/components/shared/ObjectLinks";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import type { Canvas } from "@iiif/presentation-3";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { useEffect, useRef } from "react";
import { twMerge } from "tailwind-merge";
import type { ExhibitionStep } from "../helpers/exhibition-store";
import { useStepDetails } from "../helpers/use-step-details";

export function VisibleAnnotationsListingItem({
  canvas,
  step,
  stepIndex,
  index,
  goToStep,
  hoverProps,
}: {
  canvas: CanvasNormalized | Canvas;
  step: ExhibitionStep;
  stepIndex: number;
  index: number;
  hoverProps: any;
  goToStep?: (step: number) => void;
}) {
  const { label, summary, showBody, showSummary, toShow, labelField, summaryField, bodyContext } = useStepDetails(canvas, step);

  const itemRef = useRef<HTMLDivElement>(null);
  const marks = usePreviewMarks();
  // The whole item opens its tour stop, so its text gets pencils instead of taking over the click.
  const linked = Boolean(goToStep) || undefined;

  useEffect(() => {
    if (goToStep && index === stepIndex && itemRef.current) {
      itemRef.current.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [index, stepIndex]);

  return (
    <div
      data-step-id={index}
      ref={itemRef}
      {...hoverProps}
      {...marks.missing([
        { label: "Add title", field: labelField, value: label },
        ...(toShow?.length ? [] : [{ label: "Add summary", field: summaryField, value: summary }]),
      ])}
      className="annotation-list-item cursor-pointer data-[hovered=true]:underline"
      onClick={() => goToStep?.(index)}
      role={goToStep ? "button" : undefined}
      tabIndex={goToStep ? 0 : undefined}
      aria-current={index === stepIndex ? "step" : undefined}
      onKeyDown={goToStep ? (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          goToStep(index);
        }
      } : undefined}
    >
      <PreviewFieldText field={labelField} linked={linked}
        as="h3"
        className={twMerge("text-semibold hover:hover:underline", index === stepIndex ? "text-AnnotationSelected" : "")}
      >
        {label}
      </PreviewFieldText>
      <PreviewFieldText field={summaryField} linked={linked} as="div" className="annotation-summary whitespace-pre-wrap text-sm" enableDangerouslySetInnerHTML>
        {summary}
      </PreviewFieldText>
      {showBody && toShow
        ? (toShow || []).map((body, n) => {
            if (body.type === "TextualBody") {
              return (
                <div
                  className={twMerge(
                    "prose-sm exhibition-html",
                    "text-semibold hover:hover:underline",
                    index === stepIndex ? "prose-headings:text-AnnotationSelected" : "",
                  )}
                  key={n}
                >
                  <PreviewFieldText field={previewField(body, "/value", { ...bodyContext, language: body.language })} linked={linked} enableDangerouslySetInnerHTML>{body.value}</PreviewFieldText>
                </div>
              );
            }
            return null;
          })
        : null}
      <ObjectLinks step={step} />
    </div>
  );
}
