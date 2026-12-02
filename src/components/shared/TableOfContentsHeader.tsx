import type { InternationalString } from "@iiif/presentation-3";
import { PreviewFieldText, previewField } from "@/components/PreviewFields";
import { useManifest } from "react-iiif-vault";

export function TableOfContentsHeader({
  label,
  content,
}: {
  label?: InternationalString | null;
  content: { exhibition: string };
}) {
  const manifest = useManifest();
  return (
    <div
      className={"col-span-12 w-full px-5 pb-8 text-black scroll-m-9"}
      id="top"
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-row justify-between">
          <div className="text-xl uppercase">{content.exhibition}</div>
        </div>
        <div className="flex flex-row justify-between">
          <h1 className="text-4xl font-light">
            <PreviewFieldText field={previewField(manifest, "/label")}>{label}</PreviewFieldText>
          </h1>
        </div>
      </div>
    </div>
  );
}
