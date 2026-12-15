// This will handle the helpers for class names in the theme.

import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { createContext, useContext, useMemo } from "react";
import { useCanvas } from "react-iiif-vault";

export type ScrollThemeOptions = {
  showTitleBlock?: boolean;
  showTableOfContents?: boolean;
  tableOfContentsPlacement?: "header" | "footer" | "none";
  showProgressBar?: boolean;
  showProgressTableOfContents?: boolean;
  showScrollToTop?: boolean;
  showNavigationControls?: boolean;
  tourCaptionClearance?: boolean;
  ignoreCanvasBackgrounds?: boolean;
  /** Standard-enabled slide metadata popup; only an explicit `false` disables it. */
  metadataPopup?: boolean;
  showNonLinearTourNavigation?: boolean;
  titleBlock?: {
    fullHeight?: boolean;
  };
};

function cn(...c: Array<string | null | false | undefined>) {
  return c.filter(Boolean).join(" ");
}

function useCreateScrollTheme(canvas: CanvasNormalized | undefined, options: ScrollThemeOptions) {
  const {
    ignoreCanvasBackgrounds = false,
    metadataPopup = true,
    showNonLinearTourNavigation = true,
    showNavigationControls = true,
    tourCaptionClearance = true,
    titleBlock: { fullHeight = true } = {},
  } = options;

  // Broken into sections that match the UI ordering and organisation.
  //
  //
  // TODO: Behaviours to parse:
  // - blur-background
  //
  return useMemo(() => {
    return {
      titleBlock: {
        className: cn(
          //
          "exv-scroll-grid-title py-16 sm:py-20",
          fullHeight && "min-h-[calc(90*var(--exv-vh,1vh))] flex items-center"
        ),
      },
      tourBlock: {
        useBlurBackground: false,
        viewerBackground: undefined,
        viewerMargin: tourCaptionClearance,
        ignoreCanvasBackgrounds,
      },
      metadataPopup,
      showNonLinearTourNavigation,
      showNavigationControls,
      annotationBlock: {
        className: cn(
          //
          "exv-scroll-annotation-container",
          "m-8 min-w-[min(22rem,calc(100vw-4rem))] overflow-hidden p-6 drop-shadow-lg"
        ),
      },
      infoBlock: {
        className: cn(
          //
          "exv-scroll-info-block"
        ),
        innerClassName: "",
      },
    };
  }, [fullHeight, ignoreCanvasBackgrounds, metadataPopup, showNonLinearTourNavigation, showNavigationControls, tourCaptionClearance]);
}

const ScrollThemeContext = createContext<ReturnType<typeof useCreateScrollTheme> | null>(null);

export function useScrollTheme() {
  const ctx = useContext(ScrollThemeContext);

  if (!ctx) {
    throw new Error("useScrollTheme must be used within a ScrollThemeProvider");
  }

  return ctx;
}

/** Like useScrollTheme, but returns null outside a ScrollThemeProvider (e.g. grid/slideshow blocks). */
export function useOptionalScrollTheme() {
  return useContext(ScrollThemeContext);
}

export function ScrollThemeProvider({
  children,
  options = {},
}: {
  children: React.ReactNode;
  options?: Partial<ScrollThemeOptions>;
}) {
  const canvas = useCanvas();
  const theme = useCreateScrollTheme(canvas!, options);

  return <ScrollThemeContext.Provider value={theme}> {children} </ScrollThemeContext.Provider>;
}
