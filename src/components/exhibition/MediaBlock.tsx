import { PreviewArea, PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { CloseIcon } from "@/components/icons/CloseIcon";
import { ExhibitionDialog as Dialog, useIsDelftTheme } from "@/theme/exhibition-theme-context";
import { getValue } from "@iiif/helpers";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { Suspense, lazy, useState } from "react";
import { usePress } from "react-aria";
import { type MediaStrategy, type SingleYouTubeVideo, useThumbnail } from "react-iiif-vault";
import { getYouTubeEmbedUrl } from "../../helpers/youtube";
import { type AudioThemeOptions, isSoundStrategy } from "../../helpers/audio";
import { AudioBlock } from "../audio/AudioBlock";
import { CanvasMetadataPopup } from "../shared/CanvasMetadataPopup";
import { BaseExhibitionBlock } from "./BaseExhibitionBlock";

export interface MediaBlockProps {
  canvas: CanvasNormalized;
  strategy: MediaStrategy;
  index: number;
  id?: string;
  scrollEnabled?: boolean;
  fullWidthGrid?: boolean;
  /** Standard-enabled slide metadata popup; only an explicit `false` disables it. */
  metadataPopup?: boolean;
  /** Audio slide defaults (`theme.audio`); only used when the canvas is painted with a Sound. */
  audio?: Partial<AudioThemeOptions> | null;
}

const IIIFMediaPlayer = lazy(() => import("../shared/IIIFMediaPlayer"));

export function MediaBlock(props: MediaBlockProps) {
  // Sound canvases play inline as audio slides; everything else keeps the video modal below.
  if (isSoundStrategy(props.strategy)) {
    return <AudioBlock {...props} />;
  }

  return <VideoMediaBlock {...props} />;
}

function VideoMediaBlock(props: MediaBlockProps) {
  const isDelft = useIsDelftTheme();
  const marks = usePreviewMarks();
  const [isOpen, setIsOpen] = useState(false);
  const thumbnail = useThumbnail({ width: 1024, height: 1024 });
  const media = props.strategy.media as SingleYouTubeVideo;
  const openMedia = () => setIsOpen(true);
  const { pressProps } = usePress({
    onPress: openMedia,
  });
  const { pressProps: closePressProps } = usePress({
    onPress: () => setIsOpen(false),
  });
  const annotation = media.annotation;

  const label = props.canvas?.label || annotation.label;
  const summary = props.canvas?.summary || annotation.summary;

  return (
    <BaseExhibitionBlock
      id={props.id}
      index={props.index}
      scrollEnabled={props.scrollEnabled}
      fullWidthGrid={props.fullWidthGrid}
      onSummaryClick={openMedia}
    >
      <div className="relative h-full w-full">
        <button
          type="button"
          className="h-full w-full"
          aria-label={`Play ${getValue(label) || "media"}`}
          {...pressProps}
        >
          <img className={isDelft && !isOpen
            ? "h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover/exhibition-block:scale-[1.02]"
            : "h-full w-full object-cover"} src={thumbnail?.id} alt={getValue(label) || "Media thumbnail"} />
        </button>
        <PreviewArea
          offers={[
            { field: previewField(annotation, "/body", { canvasId: props.canvas.id, annotationId: annotation?.id }), label: "Video" },
            { field: props.canvas.thumbnail?.[0] ? previewField(props.canvas, "/thumbnail/0") : undefined, label: "Poster" },
          ]}
        />
        {/* Sibling of the play button, never nested inside it. */}
        <CanvasMetadataPopup enabled={props.metadataPopup !== false} />
      </div>
      <Dialog
        aria-label="Media player"
        className="exhibition-viewer exhibition-viewer-dialog"
        open={isOpen}
        onClose={() => setIsOpen(false)}
      >
        <div className="fixed modal-top left-0 right-0 bottom-0 bg-BackgroundOverlay" aria-hidden="true" />
        <div className="mobile-height fixed modal-top left-0 right-0 bottom-0 flex w-screen items-center p-4">
          {/* A touch on the close button must count as an interaction inside the panel. */}
          <Dialog.Panel className="h-full w-full">
            <button
              type="button"
              aria-label="Close media"
              className="absolute right-6 top-6 z-20 flex h-16 w-16 items-center justify-center rounded bg-ControlBar hover:bg-ControlHover"
              {...closePressProps}
            >
              <CloseIcon fill="#fff" />
            </button>
            <div className="relative flex h-full w-full flex-col justify-center overflow-y-auto overflow-x-hidden rounded bg-InfoBlock text-InfoBlockText">
              <div className="relative w-full h-full flex-1">
                <PreviewArea
                  offers={[
                    { field: previewField(annotation, "/body", { canvasId: props.canvas.id, annotationId: annotation?.id }), label: "Video" },
                  ]}
                />
                {media.type === "VideoYouTube" ? (
                  <iframe
                    title="YouTube video player"
                    className="h-full w-full border-none object-cover"
                    src={getYouTubeEmbedUrl((media as SingleYouTubeVideo).youTubeId)}
                    // @ts-ignore
                    referrerPolicy="no-referrer compute-pressure"
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                  />
                ) : (
                  <Suspense>
                    <IIIFMediaPlayer
                      className="absolute bottom-0 left-0 right-0 top-0 z-10"
                      poster={thumbnail?.id}
                      // autoPlay
                      media={{
                        duration: media.duration,
                        format: "video/mp4",
                        url: media.url,
                      }}
                    />
                  </Suspense>
                )}
              </div>
              {label || summary ? (
                <div className="p-8 text-InfoBlockText" {...marks.missingText(props.canvas, ["label", "summary"])}>
                  {label ? (
                    <h3 className="mb-2 uppercase">
                      <PreviewFieldText field={previewField(props.canvas?.label || !annotation?.label ? props.canvas : annotation, "/label", { canvasId: props.canvas?.id })}>{label}</PreviewFieldText>
                    </h3>
                  ) : null}
                  {summary ? (
                    <PreviewFieldText field={previewField(props.canvas?.summary || !annotation?.summary ? props.canvas : annotation, "/summary", { canvasId: props.canvas?.id })} as="div" enableDangerouslySetInnerHTML>
                      {summary}
                    </PreviewFieldText>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>
    </BaseExhibitionBlock>
  );
}
