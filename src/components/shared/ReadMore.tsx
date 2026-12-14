import { CloseIcon } from "@/components/icons/CloseIcon";
import { useInfoBlockContents } from "@/hooks/use-info-box-contents";
import { ExhibitionDialog as Dialog } from "@/theme/exhibition-theme-context";
import { useState } from "react";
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
        onClick={(event) => event.stopPropagation()}
      >
        <div className="fixed modal-top left-0 right-0 bottom-0 bg-black/30" aria-hidden="true" />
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
      </Dialog>
      <button type="button" className="underline underline-offset-4" {...openProps}>
        <LocaleString>{label}</LocaleString>
      </button>
    </>
  );
}
