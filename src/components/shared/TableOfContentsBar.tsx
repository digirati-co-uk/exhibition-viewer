import { previewField, usePreviewMarks } from "@/components/PreviewFields";
import { ExhibitionDialog as Dialog } from "@/theme/exhibition-theme-context";
import { createRangeHelper } from "@iiif/helpers";
import type { InternationalString } from "@iiif/presentation-3";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePress } from "react-aria";
import { LocaleString, useManifest, useVault, useVaultSelector } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { useHashValue } from "../../helpers/use-hash-value";
import { ContentsIcon } from "../icons/ContentsIcon";
import { TableOfContents } from "./TableOfContents";
import { getCanvasNavigationId, parseCanvasNavigationIndex } from "../../helpers/canvas-navigation";
import { findCurrentTableOfContentsItem, type TableOfContentsItem } from "../../helpers/range-navigation";

// A range heading and its first canvas can be in view together. Track the
// heading at the top edge rather than whichever canvas last crossed 75%.
function useVisibleRange(items?: TableOfContentsItem[]) {
  const [visible, setVisible] = useState<TableOfContentsItem | null>(null);
  useEffect(() => {
    if (!items?.length) {
      setVisible(null);
      return;
    }
    let frame = 0;
    const refresh = () => {
      frame = 0;
      let current: TableOfContentsItem | null = null;
      for (const item of items) {
        const heading = document.getElementById(item.targetId) ??
          (item.canvasIndex === undefined ? null : document.getElementById(getCanvasNavigationId(item.canvasIndex)));
        if (!heading) continue;
        if (heading.getBoundingClientRect().top > 40) {
          current ??= item;
          break;
        }
        current = item;
      }
      setVisible(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(refresh);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [items]);
  return visible;
}

export function TableOfContentsBar({
  initialOpen = false,
  hideInitial = false,
  hideTable = false,
  fixed = false,
  content,
  onPlay,
  children,
  enabledCanvasId,
  excludedCanvasId,
  rangeItems,
  showManifestDetails = true,
  instantNavigation = false,
}: {
  hideInitial?: boolean;
  initialOpen?: boolean;
  fixed?: boolean;
  hideTable?: boolean;
  content: { tableOfContents: string | InternationalString };
  onPlay?: () => void;
  children?: React.ReactNode;
  enabledCanvasId?: string;
  excludedCanvasId?: string;
  rangeItems?: TableOfContentsItem[];
  showManifestDetails?: boolean;
  instantNavigation?: boolean;
}) {
  const marks = usePreviewMarks();
  const [hash] = useHashValue((next) => {
    // A section becoming visible during initial layout also emits a virtual
    // hash. Keep the full-page menu open until navigation changes the URL.
    if (!instantNavigation || window.location.hash.slice(1) === next) setTocOpen(false);
  });
  const manifest = useManifest();
  const vault = useVault();
  const rangeHelper = useMemo(() => createRangeHelper(vault), [vault]);
  const range = useVaultSelector((s, vault) => vault.get((manifest?.structures || [])[0]));
  const canvases = useVaultSelector((s, vault) => vault.get(manifest?.items || []));
  const tree = useMemo(() => rangeHelper.rangeToTableOfContentsTree(range), [range, rangeHelper]);

  const canvasIndexes = new Map((canvases || []).map((canvas, index) => [canvas.id, index]));
  const items = useMemo(() => (tree?.items
    ? tree.items.map((item) => {
        const sourceId = item.type === "Canvas" ? item.resource?.source?.id || item.id : item.id;
        const first = item.firstCanvas?.source;
        return {
          ...item,
          canvasId: (typeof first === "string" ? first : first?.id) || item.id,
          labelSource: { id: sourceId, type: item.type },
        };
      })
    : (canvases || []).map((canvas) => ({
        ...canvas,
        canvasId: canvas.id,
        labelSource: { id: canvas.id, type: "Canvas" as const },
      })))
    .filter((item) => item.canvasId !== excludedCanvasId), [tree, canvases, excludedCanvasId]);

  const visibleRange = useVisibleRange(instantNavigation ? rangeItems : undefined);
  const hashAsNumber = parseCanvasNavigationIndex(hash);
  // Single-canvas previews use a local slide index, not the manifest index.
  const currentItem = enabledCanvasId
    ? canvases?.find((canvas) => canvas.id === enabledCanvasId)
    : visibleRange ?? (rangeItems?.length ? findCurrentTableOfContentsItem(rangeItems, hash) : null) ??
      (hashAsNumber === null ? null : canvases?.[hashAsNumber]);

  const [isTocOpen, setTocOpen] = useState(initialOpen);
  const dialogId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = () => {
    setTocOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  const toggleProps = usePress({
    onPress: (event) => {
      triggerRef.current = event.target as HTMLButtonElement;
      setTocOpen((o) => !o);
    },
  });

  return (
    <div className="relative">
      <div
        className={twMerge(
          "delft-toc-bar z-30 h-14 flex items-center flex-col justify-center bg-ControlBar",
          "transition-opacity drop-shadow-lg px-4",

          fixed && "fixed bottom-0 left-0 right-0 px-4 lg:px-9",

          currentItem || !hideInitial ? "pointer-events-auto opacity-1" : "pointer-events-none opacity-0",
        )}
      >
        <div className="relative z-30 w-full max-w-screen-xl px-5 lg:px-10">
          <div className="flex flex-row items-center justify-between gap-2 text-lg font-medium text-ControlBarText sm:text-2xl font-mono">
            <div className="my-2 font-light flex-1 min-w-0">
              <button
                type="button"
                className="delft-title z-50 text-ControlBarText overflow-ellipsis overflow-hidden whitespace-nowrap max-w-full"
                aria-label={`${isTocOpen ? "Hide" : "Show"} table of contents`}
                aria-expanded={isTocOpen}
                aria-haspopup="dialog"
                aria-controls={dialogId}
                {...toggleProps.pressProps}
                {...marks.actions([{
                  label: "Title",
                  field: currentItem?.label
                    ? previewField(currentItem, "/label")
                    : content.tableOfContents === manifest?.label ? previewField(manifest, "/label") : undefined,
                }])}
              >
                <LocaleString>{currentItem?.label || content.tableOfContents}</LocaleString>
              </button>
            </div>
            <div className="flex flex-row items-center gap-2 text-3xl flex-shrink-0">
              {hideTable ? null : (
                <button
                  type="button"
                  className="z-50 hover:bg-black/10 w-10 h-10 rounded flex items-center justify-center"
                  {...toggleProps.pressProps}
                  aria-label={`${isTocOpen ? "Hide" : "Show"} table of contents`}
                  aria-expanded={isTocOpen}
                  aria-haspopup="dialog"
                  aria-controls={dialogId}
                >
                  <span aria-hidden="true"><ContentsIcon /></span>
                </button>
              )}

              {/* Additional controls. */}
              {children}
            </div>
          </div>
        </div>
      </div>

      <Dialog
        aria-label="Table of contents"
        className={twMerge(
          "exhibition-viewer exhibition-viewer-toc",
          fixed ? "exhibition-viewer-toc--fixed" : "exhibition-viewer-toc--absolute",
          "transition-all duration-300 ease-in-out transform origin-bottom",
          isTocOpen ? "exhibition-viewer-toc--open" : "exhibition-viewer-toc--closed",
        )}
        open={isTocOpen}
        onClose={close}
      >
        <Dialog.Panel id={dialogId} className="delft-toc-contents z-40 flex w-full max-w-screen-xl flex-col px-10 py-6 text-ControlBarText border-b overflow-y-auto border-ControlBarBorder">
          <TableOfContents
            treeLabel={tree?.label}
            treeLabelField={previewField(range, "/label")}
            items={items}
            rangeItems={rangeItems}
            canvasIndexes={canvasIndexes}
            enabledCanvasId={enabledCanvasId}
            showManifestDetails={showManifestDetails}
            instantNavigation={instantNavigation}
          />
        </Dialog.Panel>
      </Dialog>
    </div>
  );
}
