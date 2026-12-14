import { ExhibitionDialog as Dialog } from "@/theme/exhibition-theme-context";
import { usePress } from "react-aria";

export function TableOfContentsModal({ tocOpen, onClose }: { tocOpen: boolean; onClose: () => void }) {
  const closeButtons = usePress({
    onPress: onClose,
  });

  return (
    <Dialog
      aria-label="Table of contents"
      className="exhibition-viewer exhibition-viewer-dialog"
      open={tocOpen}
      onClose={onClose}
    >
      <div className="fixed modal-top flex h-full w-full flex-row items-center">
        <Dialog.Panel className="mx-auto w-4/5 border-2 border-red-700 bg-slate-500 p-10 text-2xl">
          <h2>TABLE OF CONTENTS</h2>
          <button type="button" aria-label="Close table of contents" {...closeButtons.pressProps}>X</button>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
