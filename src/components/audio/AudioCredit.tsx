import type { MetadataItem } from "@iiif/presentation-3";
import { useMemo } from "react";
import { PreviewFieldText, previewField } from "@/components/PreviewFields";
import { sanitizeCreditStatement } from "./credit-html";

/** Required-statement text below the audio label, inside the controls revealed after first play. */
export function AudioCredit({ statement, canvasId }: { statement: MetadataItem; canvasId?: string }) {
  const canvas = canvasId ? { id: canvasId, type: "Canvas" } : undefined;
  const safe = useMemo(() => sanitizeCreditStatement(statement), [statement]);

  return (
    <div className="exv-audio-credit" data-audio-credit>
      {safe.label ? (
        <PreviewFieldText field={previewField(canvas, "/requiredStatement/label")} as="span" enableDangerouslySetInnerHTML className="exv-audio-credit-label">
          {safe.label}
        </PreviewFieldText>
      ) : null}
      {/* A real space keeps "Attribution Audio: …" from running together for assistive tech and copy/paste. */}
      {safe.label ? " " : null}
      <PreviewFieldText field={previewField(canvas, "/requiredStatement/value")} as="span" enableDangerouslySetInnerHTML className="exv-audio-credit-value">
        {safe.value}
      </PreviewFieldText>
    </div>
  );
}
