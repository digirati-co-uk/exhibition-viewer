import { PreviewArea, previewField } from "@/components/PreviewFields";
import type { PreviewField } from "@/helpers/manifest-editor-preview";
import { useCanvas } from "react-iiif-vault";
import { getAudioArtworkCanvasId } from "./AudioArtwork";

/** Pencils for the parts of an audio slide that are not text. Only rendered while editing. */
export function AudioEditArea({ sourceField, waveformField }: { sourceField?: PreviewField; waveformField?: PreviewField }) {
  const canvas = useCanvas();
  const artworkPath = getAudioArtworkCanvasId({ accompanyingCanvas: canvas?.accompanyingCanvas })
    ? "/accompanyingCanvas"
    : getAudioArtworkCanvasId({ placeholderCanvas: canvas?.placeholderCanvas })
      ? "/placeholderCanvas"
      : canvas?.thumbnail?.[0] ? "/thumbnail/0" : undefined;

  return (
    <PreviewArea
      offers={[
        { label: "Audio", field: sourceField },
        { label: "Artwork", field: artworkPath ? previewField(canvas, artworkPath) : undefined },
        { label: "Waveform", field: waveformField },
      ]}
    />
  );
}
