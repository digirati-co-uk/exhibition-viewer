import { PreviewFieldText, previewField } from "@/components/PreviewFields";
import { useVaultSelector } from "react-iiif-vault";

export function RenderSeeAlso({ resource }: { resource: any }) {
  const res = useVaultSelector((_, vault) => vault.get(resource), [resource]);

  return (
    <div className="underline">
      <PreviewFieldText
        as="a"
        field={previewField(res, "/label")}
        href={res.id}
        target="_blank"
        rel="noreferrer"
      >
        {res.label}
      </PreviewFieldText>
    </div>
  );
}
