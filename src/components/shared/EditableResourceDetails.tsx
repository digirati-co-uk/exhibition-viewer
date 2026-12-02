import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { getPresentableMetadataRows, hasMetadataText, metadataClasses } from "@/helpers/canvas-metadata";
import { sanitizeCreditStatement } from "@/helpers/descriptive-html";
import type { CanvasNormalized, ManifestNormalized } from "@iiif/presentation-3-normalized";
import type { ReactNode } from "react";
import { LocaleString, useVault } from "react-iiif-vault";

type Resource = CanvasNormalized | ManifestNormalized;

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-1">
      <h3 className="m-0 text-sm font-semibold opacity-80">{heading}</h3>
      {children}
    </div>
  );
}

/** The information popup while editing: every field it covers, with blank ones ready to be filled in. */
export function EditableResourceDetails({ resource }: { resource: Resource }) {
  // Metadata rows keep their position in the stored list, which is how the host addresses them.
  const rows = getPresentableMetadataRows(resource.metadata);
  const statement = resource.requiredStatement ? sanitizeCreditStatement(resource.requiredStatement) : null;
  const rights = typeof resource.rights === "string" ? resource.rights.trim() : "";
  const rightsIsLink = /^https?:\/\//i.test(rights);

  return (
    <>
      <Section heading="Title">
        <PreviewFieldText as="div" field={previewField(resource, "/label")} emptyLabel="Add title">
          {resource.label}
        </PreviewFieldText>
      </Section>
      <Section heading="Summary">
        <PreviewFieldText as="div" field={previewField(resource, "/summary")} emptyLabel="Add summary" enableDangerouslySetInnerHTML>
          {resource.summary}
        </PreviewFieldText>
      </Section>
      <Section heading="Metadata">
        {rows.length ? (
          <table className={metadataClasses.container}>
            <tbody>
              {rows.map(({ index, label, value }) => (
                <tr key={index} className={metadataClasses.row}>
                  <th className={`${metadataClasses.label} text-left`} scope="row">
                    <PreviewFieldText field={previewField(resource, `/metadata/${index}/label`)} emptyLabel="Add label" enableDangerouslySetInnerHTML>
                      {hasMetadataText(label) ? label : undefined}
                    </PreviewFieldText>
                  </th>
                  <td className={metadataClasses.value}>
                    <PreviewFieldText field={previewField(resource, `/metadata/${index}/value`)} emptyLabel="Add value" enableDangerouslySetInnerHTML>
                      {hasMetadataText(value) ? value : undefined}
                    </PreviewFieldText>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <PreviewFieldText field={previewField(resource, "/metadata")} emptyLabel="Add metadata row">{undefined}</PreviewFieldText>
      </Section>
      <Section heading="Rights">
        <div>
          <PreviewFieldText
            as={rightsIsLink ? "a" : undefined}
            field={previewField(resource, "/rights")}
            emptyLabel="Add rights"
            {...(rightsIsLink ? { className: "underline", href: rights, rel: "noreferrer noopener", target: "_blank" } : {})}
          >
            {rights || undefined}
          </PreviewFieldText>
        </div>
      </Section>
      <Section heading="Credit">
        <div className="font-semibold">
          <PreviewFieldText field={previewField(resource, "/requiredStatement/label")} emptyLabel="Add credit label">
            {statement?.label}
          </PreviewFieldText>
        </div>
        <PreviewFieldText as="div" field={previewField(resource, "/requiredStatement/value")} emptyLabel="Add credit" enableDangerouslySetInnerHTML>
          {statement?.value}
        </PreviewFieldText>
      </Section>
      <RelatedResources resource={resource} />
    </>
  );
}

const relatedFields = {
  provider: "Provider",
  homepage: "Homepage",
  seeAlso: "See also",
  rendering: "Rendering",
  thumbnail: "Thumbnail",
} as const;

function RelatedResources({ resource }: { resource: Resource }) {
  const vault = useVault();
  const marks = usePreviewMarks();
  const references = Object.entries(relatedFields).flatMap(([key, name]) => {
    const list: any = resource[key as keyof typeof relatedFields];
    return (Array.isArray(list) ? list : []).flatMap((reference: any, index: number) =>
      reference?.id ? [{ key, index, id: reference.id as string, name: list.length > 1 ? `${name} ${index + 1}` : name }] : [],
    );
  });

  if (!references.length) return null;

  return (
    <Section heading="Related">
      <ul className="grid gap-1">
        {references.map(({ key, index, id, name }) => {
          const linked: any = vault.get(id);
          return (
            <li
              className="w-fit cursor-default"
              key={key + index}
              {...marks.actions([
                { label: name, field: previewField(resource, `/${key}/${index}`) },
                { label: `${name} label`, field: linked?.label ? previewField(linked, "/label") : undefined },
              ])}
            >
              <span className="font-semibold">{name}</span>
              {linked?.label ? <LocaleString className="ml-2 opacity-80">{linked.label}</LocaleString> : null}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
