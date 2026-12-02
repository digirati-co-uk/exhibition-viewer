import type { Annotation, Canvas, ContentResource } from "@iiif/presentation-3";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { useContext } from "react";
import { useIIIFLanguage, useVaultSelector } from "react-iiif-vault";
import { PreviewFieldSelection, previewField } from "../components/PreviewFields";
import type { ExhibitionStep } from "./exhibition-store";

const NO_BODIES: any[] = [];

function asLanguageString(value: string, language?: string) {
  return { [language || "none"]: [value] };
}

function splitHtmlH2(value: string) {
  if (typeof DOMParser === "undefined") {
    const match = value.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
    const title = match?.[1].replace(/<[^>]+>/g, "").trim();
    if (!match || !title) return null;

    return {
      title,
      summary: value.replace(match[0], "").trim(),
    };
  }

  const document = new DOMParser().parseFromString(`<div>${value}</div>`, "text/html");
  const wrapper = document.body.firstElementChild;
  const h2 = wrapper?.querySelector("h2");
  const title = h2?.textContent?.trim();

  if (!h2 || !title) return null;

  h2.remove();

  return {
    title,
    summary: wrapper?.innerHTML.trim() || "",
  };
}

export function useStepDetails(
  canvas: CanvasNormalized | Canvas,
  step: ExhibitionStep | null,
) {
  const locale = useIIIFLanguage();
  const behavior = canvas.behavior || [];
  const isLeft = behavior.includes("left");
  const isRight = behavior.includes("right");
  const isBottom = behavior.includes("bottom");
  const isTop = behavior.includes("top");

  const isActive = step?.canvasId === canvas.id;
  const region = step?.region;
  // Tour steps copy their text. An editor preview reads it live; a published exhibition uses the copy.
  const live = useContext(PreviewFieldSelection) !== null;
  const storedOwner = useVaultSelector((_, vault) =>
    live && step?.annotationId ? vault.get<Annotation>({ id: step.annotationId, type: "Annotation" }) : null,
  [live, step?.annotationId]);
  // The selector catches up an effect later than a change of step, so ignore the previous step's annotation.
  const owner = storedOwner?.id === step?.annotationId ? storedOwner : null;
  const bodies: any[] = useVaultSelector((_, vault) =>
    live ? (step?.body || NO_BODIES).map((body) => (body.id ? vault.get<ContentResource>(body.id) || body : body)) : step?.body || NO_BODIES,
  [live, step?.body]);
  const bodyContext = {
    canvasId: canvas.id,
    annotationId: step?.behaviorAnnotationId ?? step?.annotationId ?? undefined,
  };
  const textualBodies = region
    ? bodies.filter((t) => t.type === "TextualBody")
    : [];
  const label = region ? (owner ? owner.label : step?.label) : canvas.label;
  const summary = region ? (owner ? owner.summary : step?.summary) : canvas.summary;
  const showSummary =
    Boolean(canvas.summary && (isLeft || isRight || isBottom || isTop)) ||
    (isActive && region && label) ||
    (region && textualBodies.length > 0);

  const h2Body =
    !label && !summary && bodies.length === 1 && bodies[0]?.type === "TextualBody"
      ? splitHtmlH2((bodies[0] as any).value || "")
      : null;
  const resolvedLabel = h2Body?.title ? asLanguageString(h2Body.title, (bodies[0] as any)?.language) : label;
  const resolvedSummary = h2Body ? asLanguageString(h2Body.summary, (bodies[0] as any)?.language) : summary;

  const annotation = step?.annotationId ? { id: step.annotationId, type: "Annotation" } : null;
  const source = region ? annotation : canvas;
  const splitBodyField = h2Body && previewField(bodies[0], "/value", bodyContext);
  const labelField = h2Body ? splitBodyField || undefined : previewField(source, "/label", bodyContext);
  const summaryField = h2Body ? splitBodyField || undefined : previewField(source, "/summary", bodyContext);

  const showBody = !(resolvedLabel && resolvedSummary);
  const toShow = showBody
    ? bodies.length === 1
      ? bodies
      : bodies.filter((t: any) => (t as any).language === locale)
    : [];

  return {
    isActive,
    labelField,
    summaryField,
    bodyContext,
    label: resolvedLabel,
    summary: resolvedSummary,
    showSummary,
    showBody,
    toShow,
    isLeft,
    isRight,
    isBottom,
    isTop,
  };
}
