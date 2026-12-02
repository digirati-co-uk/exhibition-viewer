import { useMemo } from "react";
import { useCanvas, useIIIFLanguage, useVaultSelector } from "react-iiif-vault";
import { getTextBodyEntries, toTextBlocks } from "../helpers/text-bodies";

export function useInfoBlockContents() {
  const canvas = useCanvas();
  const locale = useIIIFLanguage();
  // Select ids and stored bodies, so this only changes when the text it shows does.
  const entries = useVaultSelector((_, vault) => getTextBodyEntries(vault, canvas?.annotations, locale), [canvas?.annotations, locale]);

  return useMemo(() => toTextBlocks(entries, locale), [entries, locale]);
}
