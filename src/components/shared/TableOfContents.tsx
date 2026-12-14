import { PreviewFieldText, previewField } from "@/components/PreviewFields";
import type { PreviewField } from "@/helpers/manifest-editor-preview";
import type { InternationalString } from "@iiif/presentation-3";
import { useMemo, type MouseEvent } from "react";
import { useManifest, useVaultSelector } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { useHashValue } from "@/helpers/use-hash-value";
import { IIIFIcon } from "@/components/icons/IIIFIcon";
import { getCanvasNavigationHref, parseCanvasNavigationIndex } from "@/helpers/canvas-navigation";
import { scrollElementIntoViewInstantly } from "@/helpers/instant-scroll";
import { findCurrentTableOfContentsItem, type TableOfContentsItem } from "@/helpers/range-navigation";

type ContentsEntry = {
  id?: string;
  canvasId?: string;
  canvasIndex?: number;
  label?: InternationalString | null;
  labelSource?: { id: string; type: "Canvas" | "Range" };
  targetId?: string;
  depth?: number;
};

export function TableOfContents({
  items,
  rangeItems,
  canvasIndexes,
  treeLabel,
  treeLabelField,
  enabledCanvasId,
  showManifestDetails = true,
  instantNavigation = false,
}: {
  treeLabel?: InternationalString | null;
  treeLabelField?: PreviewField;
  items: ContentsEntry[];
  rangeItems?: TableOfContentsItem[];
  canvasIndexes?: ReadonlyMap<string, number>;
  enabledCanvasId?: string;
  showManifestDetails?: boolean;
  instantNavigation?: boolean;
}) {
  const manifest = useManifest();
  const entries = useMemo<ContentsEntry[]>(
    () => rangeItems?.length
      ? rangeItems.map((item) => ({ ...item, labelSource: { id: item.id, type: item.type } }))
      : items,
    [items, rangeItems],
  );
  const labelSources = useVaultSelector(
    (_, vault) => entries.map(({ labelSource }) => labelSource ? vault.get(labelSource) : null),
    [entries],
  );
  const [hash, setHash] = useHashValue();
  const hashAsNumber = parseCanvasNavigationIndex(hash);
  const activeRange = rangeItems?.length ? findCurrentTableOfContentsItem(rangeItems, hash) : null;
  let topLevelIndex = 0;

  function navigate(event: MouseEvent<HTMLElement>, href: string, canvasHref: string) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) return;

    if (instantNavigation) {
      const document = event.currentTarget.ownerDocument;
      const getTarget = () => document.getElementById(href.slice(1)) || document.getElementById(canvasHref.slice(1));
      const target = getTarget();
      if (target) {
        event.preventDefault();
        const targetHref = `#${target.id}`;
        if (window.location.hash !== targetHref) window.history.pushState(null, "", targetHref);
        setHash(target.id);
        window.requestAnimationFrame(() => {
          if (window.location.hash === targetHref) {
            scrollElementIntoViewInstantly(
              () => window.location.hash === targetHref ? getTarget() : null,
              { block: "start" },
            );
          }
        });
        return;
      }
    }

    // The presentation also handles same-hash links after stepping with Next/Previous.
    if (window.location.hash === href) window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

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
        {entries.map((item, idx) => {
          const labelSource = labelSources[idx];
          const label = labelSource?.label || item.label;
          if (!label) return null;
          const itemId = item.canvasId || item.id;
          const index = item.canvasIndex ?? (canvasIndexes && itemId ? canvasIndexes.get(itemId) : idx);
          const disabled = index === undefined || Boolean(enabledCanvasId && itemId !== enabledCanvasId);
          const canvasHref = index === undefined ? undefined : getCanvasNavigationHref(index);
          const href = disabled ? undefined : item.targetId ? `#${item.targetId}` : canvasHref;
          const active = !disabled && (rangeItems?.length ? activeRange?.targetId === item.targetId : hashAsNumber === index);
          const itemNumber = rangeItems?.length && !item.depth ? ++topLevelIndex : undefined;
          return (
            <li
              key={item.targetId || `toc_entry_${idx}`}
              value={itemNumber}
              className={twMerge("marker:text-current", item.depth && "list-none", disabled && "opacity-35")}
              style={item.depth ? { marginInlineStart: `${item.depth * 1.25}rem` } : undefined}
            >
              <PreviewFieldText
                linked
                field={previewField(labelSource?.label ? labelSource : null, "/label", { canvasId: item.canvasId })}
                as={disabled ? "span" : "a"}
                className={twMerge(
                  "text-md",
                  disabled ? "cursor-not-allowed" : "hover:underline",
                  active && "underline",
                )}
                href={href}
                onClick={href && canvasHref ? (event: MouseEvent<HTMLElement>) => navigate(event, href, canvasHref) : undefined}
                aria-disabled={disabled || undefined}
                aria-current={active ? "location" : undefined}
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
