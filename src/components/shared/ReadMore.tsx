import { CloseIcon } from "@/components/icons/CloseIcon";
import { useInfoBlockContents } from "@/hooks/use-info-box-contents";
import { ExhibitionDialog as Dialog, useIsDelftTheme } from "@/theme/exhibition-theme-context";
import { type CSSProperties, useEffect, useState } from "react";
import { usePress } from "react-aria";
import { LocaleString } from "react-iiif-vault";
import { InfoBlockContentsInner } from "./InfoBlockContents";

export function ReadMoreBlock({
  label = "Read more",
  isOpen: controlledIsOpen,
  onOpenChange,
}: {
  label?: string;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
} = {}) {
  const [uncontrolledIsOpen, setUncontrolledIsOpen] = useState(false);
  const isOpen = controlledIsOpen ?? uncontrolledIsOpen;
  const setIsOpen = onOpenChange ?? setUncontrolledIsOpen;
  const annotationsToShow = useInfoBlockContents();
  const isDelft = useIsDelftTheme();
  // Delft keeps its close button clear of a classic (space-taking) scrollbar.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  useEffect(() => {
    if (!scroller || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setScrollbarWidth(scroller.offsetWidth - scroller.clientWidth));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller]);
  const { pressProps: closeProps } = usePress({
    onPress: () => setIsOpen(false),
  });
  const { pressProps: openProps } = usePress({
    onPress: () => setIsOpen(true),
  });

  if (annotationsToShow.length === 0) {
    return null;
  }

  return (
    <>
      <Dialog
        className="exhibition-viewer exhibition-viewer-dialog"
        open={isOpen}
        onClose={() => setIsOpen(false)}
        aria-label={label}
        onClick={(event: React.MouseEvent) => event.stopPropagation()}
      >
        <div className="fixed modal-top left-0 right-0 bottom-0 bg-black/30" aria-hidden="true" />
        {isDelft ? (
          <div className="mobile-height fixed modal-top left-0 right-0 bottom-0 flex w-screen items-center justify-center p-4">
            <Dialog.Panel
              className="relative flex max-h-full w-full max-w-[40rem] overflow-hidden rounded-lg bg-white/95 text-black shadow-lg"
              style={{ "--read-more-scrollbar-width": `${scrollbarWidth}px` } as CSSProperties}
            >
              {/* A plain click: closing on pointer up would let a touch's click fall through to the page. */}
              <button
                type="button"
                aria-label="Close"
                className="absolute right-[calc(0.75rem+var(--read-more-scrollbar-width))] top-3 z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded bg-white text-black shadow-sm ring-1 ring-black/10 hover:bg-slate-100 md:right-[calc(1rem+var(--read-more-scrollbar-width))] md:top-4"
                onClick={() => setIsOpen(false)}
              >
                <CloseIcon fill="currentColor" />
              </button>
              <div ref={setScroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-10 md:p-11">
                <InfoBlockContentsInner className="w-full max-w-none [&>*:first-child]:mt-0 [&>*:first-child>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&>*:last-child>*:last-child]:mb-0" />
              </div>
            </Dialog.Panel>
          </div>
        ) : (
          <div className="mobile-height fixed modal-top left-0 right-0 bottom-0 flex w-screen items-center p-4">
            {/* A touch on the close button must count as an interaction inside the panel. */}
            <Dialog.Panel className="h-full w-full">
              <button
                type="button"
                aria-label="Close"
                className="absolute right-8 top-8 z-10 flex h-8 w-8 items-center justify-center rounded hover:bg-slate-100"
                {...closeProps}
              >
                <CloseIcon />
              </button>
              <div className="relative flex h-full w-full justify-center overflow-y-auto overflow-x-hidden rounded bg-white">
                <InfoBlockContentsInner />
              </div>
            </Dialog.Panel>
          </div>
        )}
      </Dialog>
      <button type="button" className="underline underline-offset-4" {...openProps}>
        <LocaleString>{label}</LocaleString>
      </button>
    </>
  );
}
