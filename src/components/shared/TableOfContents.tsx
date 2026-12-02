import { PreviewFieldText, previewField } from "@/components/PreviewFields";
import type { PreviewField } from "@/helpers/manifest-editor-preview";
import type { InternationalString } from "@iiif/presentation-3";
import type { MouseEvent } from "react";
import { useManifest, useVaultSelector } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { useHashValue } from "@/helpers/use-hash-value";
import { IIIFIcon } from "@/components/icons/IIIFIcon";
import { getCanvasNavigationHref, parseCanvasNavigationIndex } from "@/helpers/canvas-navigation";

export function TableOfContents({
  items,
  canvasIndexes,
  treeLabel,
  treeLabelField,
  enabledCanvasId,
  showManifestDetails = true,
  instantNavigation = false,
}: {
  treeLabel?: InternationalString | null;
  treeLabelField?: PreviewField;
  items: {
    id?: string;
    canvasId?: string;
    label?: InternationalString | null;
    labelSource?: { id: string; type: "Canvas" | "Range" };
  }[];
  canvasIndexes?: ReadonlyMap<string, number>;
  enabledCanvasId?: string;
  showManifestDetails?: boolean;
  instantNavigation?: boolean;
}) {
  const manifest = useManifest();
  const labelSources = useVaultSelector((_, vault) => items.map(({ labelSource }) => labelSource ? vault.get(labelSource) : null), [items]);
  const [hash] = useHashValue();
  const hashAsNumber = parseCanvasNavigationIndex(hash);

  return (
    <>
      <div className="mb-3 flex flex-col gap-4">
        <div className="flex">
          {showManifestDetails ? (
            <PreviewFieldText field={previewField(manifest, "/label")} className="delft-title mb-4 flex-1 text-2xl">
              {manifest?.label}
            </PreviewFieldText>
          ) : (
            <div className="flex-1" />
          )}

          <a
            href={`${manifest?.id}?manifest=${manifest?.id}`}
            target="_blank"
            className=""
            title="Drag and Drop IIIF Resource"
            rel="noreferrer"
          >
            <IIIFIcon
              className="text-xl opacity-50 hover:opacity-100"
              title={"Open IIIF Manifest"}
            />
            <span className="sr-only">Open IIIF Manifest</span>
          </a>
        </div>
        {showManifestDetails && treeLabel ? (
          <PreviewFieldText field={treeLabelField} as="div" className="text-lg" enableDangerouslySetInnerHTML>
            {treeLabel}
          </PreviewFieldText>
        ) : null}
      </div>
      <ol className="list-decimal flex flex-col gap-2 font-mono">
        {items.map((item, idx) => {
          const labelSource = labelSources[idx];
          const label = labelSource?.label || item.label;
          if (!label) return null;
          const itemId = item.canvasId || item.id;
          const index = canvasIndexes && itemId ? canvasIndexes.get(itemId) : idx;
          const disabled = index === undefined || Boolean(enabledCanvasId && itemId !== enabledCanvasId);
          const href = !disabled && index !== undefined ? getCanvasNavigationHref(index) : undefined;
          return (
            <li key={`toc_entry_${idx}`} className={twMerge("marker:text-current", disabled && "opacity-35")}>
              <PreviewFieldText
                linked
                field={previewField(labelSource?.label ? labelSource : null, "/label", { canvasId: item.canvasId })}
                as={disabled ? "span" : "a"}
                className={twMerge(
                  "text-md",
                  disabled ? "cursor-not-allowed" : "hover:underline",
                  hashAsNumber === index && !disabled ? "underline" : "",
                )}
                href={href}
                onClick={(event: MouseEvent<HTMLElement>) => {
                  if (
                    !href ||
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey
                  ) return;

                  const sameHash = window.location.hash === href;
                  if (instantNavigation) {
                    const section = event.currentTarget.ownerDocument.getElementById(href.slice(1));
                    if (section) {
                      event.preventDefault();
                      // Keep native fragment history, then cancel any smooth scroll with a direct jump.
                      if (!sameHash) window.location.hash = href;
                      section.scrollIntoView({ behavior: "instant", block: "start" });
                    }
                  }

                  // Clicking the current URL hash again still needs to navigate after using Next/Previous.
                  if (sameHash) {
                    window.dispatchEvent(new HashChangeEvent("hashchange"));
                  }
                }}
                aria-disabled={disabled || undefined}
              >
                {label}
              </PreviewFieldText>
            </li>
          );
        })}
      </ol>
    </>
  );
}
