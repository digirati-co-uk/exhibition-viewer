import { PreviewArea, PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { CanvasMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import type { MediaBlockProps } from "@/components/exhibition/MediaBlock";
import { BaseSlide, type BaseSlideProps } from "@/components/shared/BaseSlide";
import { useExhibitionStep } from "@/helpers/exhibition-store";
import { getYouTubeEmbedUrl } from "@/helpers/youtube";
import { isSoundStrategy } from "@/helpers/audio";
import { AudioBlockPresentation } from "@/components/audio/AudioBlockPresentation";
import { Suspense } from "react";
import { type SingleYouTubeVideo, useThumbnail } from "react-iiif-vault";
import IIIFMediaPlayer from "../shared/IIIFMediaPlayer";

export function MediaBlockPresentation(props: BaseSlideProps & MediaBlockProps) {
  // Sound canvases are audio slides; everything else keeps the video layout below.
  if (isSoundStrategy(props.strategy)) {
    return <AudioBlockPresentation {...props} />;
  }

  return <VideoMediaBlockPresentation {...props} />;
}

function VideoMediaBlockPresentation(props: BaseSlideProps & MediaBlockProps) {
  const marks = usePreviewMarks();
  const media = props.strategy.media as SingleYouTubeVideo;
  const annotation = media.annotation;
  const thumbnail = useThumbnail({ width: 1024, height: 1024 });
  const step = useExhibitionStep();
  const active = step?.canvasId === props.canvas.id;

  const label = annotation.label || props.canvas.label;
  const summary = annotation.summary || props.canvas.summary;

  return (
    <BaseSlide className={"relative flex flex-col items-center bg-black px-8 pb-8"} index={props.index} active={active}>
      {active ? <CanvasMetadataPopup enabled={props.metadataPopup !== false} /> : null}
      <div
        className="h-full w-full flex-1 relative"
        {...marks.missing([
          { label: "Add title", field: previewField(props.canvas, "/label"), value: label },
          { label: "Add summary", field: previewField(props.canvas, "/summary"), value: summary },
        ])}
      >
        <PreviewArea
          offers={[
            { field: previewField(annotation, "/body", { canvasId: props.canvas.id, annotationId: annotation?.id }), label: "Video" },
            { field: props.canvas.thumbnail?.[0] ? previewField(props.canvas, "/thumbnail/0") : undefined, label: "Poster" },
          ]}
        />
        {!active ? null : media.type === "VideoYouTube" ? (
          <iframe
            title="YouTube video player"
            className="h-full w-full border-none object-cover"
            src={getYouTubeEmbedUrl((media as SingleYouTubeVideo).youTubeId)}
            referrerPolicy="strict-origin-when-cross-origin"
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
        <div className="p-8 text-white w-full">
          {label ? (
            <h3 className="mb-2 uppercase">
              <PreviewFieldText field={previewField(annotation.label ? annotation : props.canvas, "/label", { canvasId: props.canvas?.id })}>{label}</PreviewFieldText>
            </h3>
          ) : null}
          {summary ? (
            <PreviewFieldText field={previewField(annotation.summary ? annotation : props.canvas, "/summary", { canvasId: props.canvas?.id })} as="div" enableDangerouslySetInnerHTML>
              {summary}
            </PreviewFieldText>
          ) : null}
        </div>
      ) : null}
    </BaseSlide>
  );
}
