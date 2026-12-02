import type { Vault } from "@iiif/helpers/vault";

/** A flat list of annotation id and stored body pairs, so that a Vault selector can compare it item by item. */
export function getTextBodyEntries(vault: Vault | any, annotationPages: any, locale: string): any[] {
  const pages: any[] = vault.get(annotationPages || []);
  const annotations: any[] = vault.get(pages.flatMap((page) => page?.items || []));

  return annotations.flatMap((annotation) => {
    const bodies: any[] = vault.get(Array.isArray(annotation.body) ? annotation.body : [annotation.body]);
    return bodies.flatMap((body) =>
      body?.type === "TextualBody" && body.value?.trim() && (bodies.length === 1 || body.language === locale)
        ? [annotation.id, body]
        : [],
    );
  });
}

export function toTextBlocks(entries: any[], locale: string) {
  const blocks: { body: any; locale: string; annotationId: string }[] = [];
  for (let index = 0; index < entries.length; index += 2) {
    blocks.push({ annotationId: entries[index], body: entries[index + 1], locale });
  }
  return blocks;
}
