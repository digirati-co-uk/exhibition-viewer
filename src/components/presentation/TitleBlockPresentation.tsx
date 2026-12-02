import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import type { Manifest } from "@iiif/presentation-3";
import { BaseSlide, type BaseSlideProps } from "@/components/shared/BaseSlide";

export function TitleBlockPresentation({
  manifest,
  ...props
}: { manifest: Manifest } & BaseSlideProps) {
  const marks = usePreviewMarks();
  return (
    <BaseSlide
      className={
        "bg-TitleCard text-TitleCardText items-center flex flex-col justify-center"
      }
      {...props}
    >
      <div className="flex flex-col items-center gap-4" {...marks.missing([{ label: "Add exhibition title", field: previewField(manifest, "/label"), value: manifest.label }])}>
        <h1 className="my-3 text-center text-4xl font-medium">
          <PreviewFieldText field={previewField(manifest, "/label")}>{manifest.label}</PreviewFieldText>
        </h1>
        <div className="iiif-link-wrapper">
          <a
            href={`${manifest.id}?manifest=${manifest.id}`}
            target="_blank"
            className=""
            title="Drag and Drop IIIF Resource"
            rel="noreferrer"
          >
            <span className="sr-only">Open IIIF Manifest</span>
          </a>
        </div>
      </div>
    </BaseSlide>
  );
}
