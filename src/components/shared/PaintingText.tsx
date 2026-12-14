import { PreviewFieldSelection, PreviewFieldText, previewField } from "@/components/PreviewFields";
import { useContext, useMemo } from "react";
import type { RenderingStrategy } from "react-iiif-vault";
import { useLocaleString, useVault, useVaultSelector } from "react-iiif-vault";

type PaintingTextItem = Extract<RenderingStrategy, { type: "textual-content" }>["items"][number];

type PaintingTextProps = { item: PaintingTextItem; canvasId: string; className?: string };

export function PaintingText(props: PaintingTextProps) {
  const selection = useContext(PreviewFieldSelection);
  return selection
    ? <LivePaintingText {...props} />
    : <PreviewFieldText className={props.className} enableDangerouslySetInnerHTML>{props.item.text}</PreviewFieldText>;
}

function LivePaintingText({ item, canvasId, className }: PaintingTextProps) {
  const annotationId = item.annotationId;
  const vault = useVault();
  const [displayedText, displayedLanguage] = useLocaleString(item.text);
  const references = useVaultSelector((_, currentVault) =>
    currentVault.get({ id: annotationId, type: "Annotation" })?.body,
    [annotationId],
  );
  // Resolve ownership from the rendering strategy, then subscribe to that body's current value.
  // A value edit does not invalidate ownership while the strategy catches up.
  const bodyId = useMemo(() => {
    const bodies = vault.get(references || []);
    const textBodies = bodies.filter(
      (body): body is Extract<typeof body, { type: "TextualBody" }> => body?.type === "TextualBody",
    );
    if (bodies.length === 1 && textBodies[0] && !Array.isArray(textBodies[0].language)) return textBodies[0].id;
    const matching = textBodies.filter((body) => (body.language || "none") === displayedLanguage && body.value === displayedText);
    return matching.length === 1 ? matching[0].id : undefined;
  }, [vault, references, displayedLanguage, displayedText]);
  const resource = useVaultSelector((_, currentVault) =>
    bodyId ? currentVault.get({ id: bodyId, type: "ContentResource" }) : null,
    [bodyId],
  );
  const body = resource?.type === "TextualBody" ? resource : null;

  const language = typeof body?.language === "string" ? body.language : undefined;

  return (
    <PreviewFieldText
      field={previewField(body, "/value", { canvasId, annotationId, language })}
      className={className}
      enableDangerouslySetInnerHTML
    >
      {body && (!displayedLanguage || (language || "none") === displayedLanguage)
        ? { [language || "none"]: [body.value || ""] }
        : item.text}
    </PreviewFieldText>
  );
}
