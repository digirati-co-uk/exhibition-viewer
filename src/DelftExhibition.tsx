import { ManifestMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import { ImageBlock } from "@/components/exhibition/ImageBlock";
import { InfoBlock } from "@/components/exhibition/InfoBlock";
import { MediaBlock } from "@/components/exhibition/MediaBlock";
import { ScrollImageBlock } from "@/components/scroll/ScrollImageBlock";
import { ScrollProgressBar } from "@/components/scroll/ScrollProgressBar";
import { ScrollTourBlock } from "@/components/scroll/ScrollTourBlock";
import type { Manifest } from "@iiif/presentation-3";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { type ReactNode, Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { LanguageProvider, ManifestContext, VaultProvider, useExistingVault, useManifest, useVaultSelector } from "react-iiif-vault";
import { TitlePanel } from "./components/exhibition/TitleBlock";
import { RangeTitleBlock } from "./components/exhibition/RangeTitleBlock";
import "./styles/lib.css";
import { CloseIcon } from "@/components/icons/CloseIcon";
import { createRangeHelper, type Vault } from "@iiif/helpers";
import { usePress } from "react-aria";
import { twMerge } from "tailwind-merge";
import { useMediaQuery } from "usehooks-ts";
import { Provider } from "./components/Provider";
import { PlayIcon } from "./components/icons/PlayIcon";
import { TopIcon } from "./components/icons/TopIcon";
import { SectionNavigationControls } from "./components/shared/SectionNavigationControls";
import { TableOfContentsBar } from "./components/shared/TableOfContentsBar";
import { TableOfContentsHeader } from "./components/shared/TableOfContentsHeader";
import { MapCanvasStrategy } from "./helpers/MapCanvasStrategy";
import { getCanvasNavigationId } from "./helpers/canvas-navigation";
import { scrollElementIntoViewInstantly } from "./helpers/instant-scroll";
import { createTableOfContentsItems, groupRangeItemsByCanvasIndex } from "./helpers/range-navigation";
import type { AudioThemeOptions } from "./helpers/audio";
import { hasPageScroll } from "./helpers/exhibition";
import {
  type DeepPartial,
  type ExhibitionThemeConfig,
  getThemeClassName,
  getThemeCssVariables,
  mergeThemeInputs,
  resolveThemeFromSources,
} from "./theme/exhibition-theme";
import { ScrollThemeProvider } from "./theme/scroll-theme";
import { ExhibitionDialog as Dialog, ExhibitionThemeProvider } from "./theme/exhibition-theme-context";

export type DelftExhibitionProps = {
  manifest: Manifest | string;
  skipLoadManifest?: boolean;
  canvasId?: string;
  vaultManifestId?: string;
  language?: string | undefined;
  viewObjectLinks?: Array<{
    service: string;
    slug: string;
    canvasId: string;
    targetCanvasId: string;
    component: ReactNode;
  }>;
  options?: {
    hideTitle?: boolean;
    fullTitleBar?: boolean;
    fullWidthGrid?: boolean;
    hideTableOfContents?: boolean;
    tableOfContentsPlacement?: "header" | "footer";
    showProgressBar?: boolean;
    showProgressTableOfContents?: boolean;
    showNavigationControls?: boolean;
    disablePresentation?: boolean;
    hideTitleCard?: boolean;
    cutCorners?: boolean;
    alternativeImageMode?: boolean;
    transitionScale?: boolean;
    imageInfoIcon?: boolean;
    metadataPopup?: boolean;
    showNonLinearTourNavigation?: boolean;
    coverImages?: boolean;
    ignoreCanvasBackgrounds?: boolean;
    showRangeTitles?: boolean;
    hideRangeTitles?: boolean;
    viewTransition?: boolean;
  };
  content?: {
    exhibition: string;
    tableOfContents: string;
    readMore?: string;
  };
  theme?: DeepPartial<ExhibitionThemeConfig>;
  /** Audio slide defaults, merged over `theme.audio` (canvas behaviors still win per slide). */
  audio?: Partial<AudioThemeOptions>;
  useManifestTheme?: boolean;
  preferManifestStyle?: boolean;
  customVault?: Vault;
};

const Presentation = lazy(() => import("./DelftPresentation"));

export function DelftExhibition(props: DelftExhibitionProps) {
  const matches = useMediaQuery("(min-width: 1200px)");

  return (
    <Provider
      key={matches ? "large" : "small"}
      language={props.language}
      manifest={props.manifest}
      customVault={props.customVault}
      skipLoadManifest={props.skipLoadManifest}
    >
      <DelftExhibitionInner {...props} />
    </Provider>
  );
}

export function DelftExhibitionInner(props: DelftExhibitionProps) {
  const manifest = useManifest();
  const vault = useExistingVault();
  const containerRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const resolvedTheme = resolveThemeFromSources({
    manifest: manifest as any,
    theme: props.theme,
    useManifestTheme: props.useManifestTheme,
    preferManifestStyle: props.preferManifestStyle,
    resolveService: (service) => vault.get(service),
  });
  const canvasOptions = props.canvasId
    ? {
        hideTitleCard: true,
        disablePresentation: true,
        hideTableOfContents: true,
      }
    : null;
  const resolvedOptions =
    mergeThemeInputs(mergeThemeInputs(resolvedTheme.delft.exhibition, canvasOptions), props.options) ||
    resolvedTheme.delft.exhibition;

  const {
    cutCorners = true,
    fullTitleBar = true,
    hideTitleCard = !!props.canvasId,
    disablePresentation = !!props.canvasId,
    alternativeImageMode = true,
    hideTitle = false,
    transitionScale = false,
    imageInfoIcon = false,
    metadataPopup = true,
    showNonLinearTourNavigation,
    coverImages = false,
    ignoreCanvasBackgrounds = false,
    fullWidthGrid = false,
    hideTableOfContents = !!props.canvasId,
    tableOfContentsPlacement = "footer",
    showProgressBar = false,
    showProgressTableOfContents = false,
    showNavigationControls = true,
  } = resolvedOptions;
  const viewTransition = props.options?.viewTransition ?? false;
  const showRangeTitles = Boolean(props.options?.showRangeTitles && !props.options?.hideRangeTitles && !props.canvasId);
  const initialHashScrollKey = useRef<string | null>(null);
  const rangeHelper = useMemo(() => createRangeHelper(vault), [vault]);
  const range = useVaultSelector((_s, v) => v.get((manifest?.structures || [])[0]));
  const canvases = useVaultSelector((_s, v) => v.get(manifest?.items || []));
  const tree = useMemo(() => (showRangeTitles ? rangeHelper.rangeToTableOfContentsTree(range) : null), [showRangeTitles, range, rangeHelper]);
  const tableOfContentsItems = useMemo(
    () => (showRangeTitles ? createTableOfContentsItems(tree, canvases) : []),
    [showRangeTitles, tree, canvases]
  );
  const rangeItems = tableOfContentsItems.some((item) => item.type === "Range") ? tableOfContentsItems : undefined;
  const rangeTitlesByCanvasIndex = useMemo(
    () => (showRangeTitles ? groupRangeItemsByCanvasIndex(tableOfContentsItems) : new Map()),
    [showRangeTitles, tableOfContentsItems]
  );
  const firstRangeTitleCanvasIndex = useMemo(
    () =>
      showRangeTitles
        ? tableOfContentsItems.find(
            (item) => item.type === "Range" && item.depth === 0 && item.canvasIndex !== undefined
          )?.canvasIndex
        : undefined,
    [showRangeTitles, tableOfContentsItems]
  );

  useEffect(() => {
    if (!showRangeTitles || typeof window === "undefined" || !window.location.hash) return;
    const hash = window.location.hash.slice(1);
    const targetId = (() => {
      try {
        return decodeURIComponent(hash);
      } catch {
        return hash;
      }
    })();
    const scrollKey = `${manifest?.id || ""}:${targetId}`;
    if (initialHashScrollKey.current === scrollKey) return;

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (target) {
        scrollElementIntoViewInstantly(target, { block: "start" });
        initialHashScrollKey.current = scrollKey;
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [showRangeTitles, manifest?.id, tableOfContentsItems.length]);

  const renderRangeTitles = (index: number) => {
    if (!showRangeTitles) return null;
    const rangeTitles = rangeTitlesByCanvasIndex.get(index);
    return rangeTitles?.length ? (
      <RangeTitleBlock
        items={rangeTitles}
        isFirstRangeTitle={firstRangeTitleCanvasIndex === 0 && index === firstRangeTitleCanvasIndex}
        scrollEnabled={!enabled}
      />
    ) : null;
  };

  if (!manifest) return null;

  // Manifest items are references in the normalized manifest, so the canvas has to be resolved to read its behavior.
  const hasScrollingCanvases = (manifest.items || []).some((item) =>
    hasPageScroll(vault.get<CanvasNormalized>(item)?.behavior)
  );
  const showHeaderTableOfContents = !hideTableOfContents && tableOfContentsPlacement === "header";
  const showFooterTableOfContents = !hideTableOfContents && tableOfContentsPlacement === "footer";
  const showProgressTableOfContentsInHeader = showHeaderTableOfContents && showProgressTableOfContents;
  const showTopBar = showProgressBar || showProgressTableOfContentsInHeader || hasScrollingCanvases;

  const { pressProps: closeButtonProps } = usePress({
    onPress: () => setEnabled(false),
  });
  const { pressProps: playButtonProps } = usePress({
    onPress: () => setEnabled(true),
  });
  const viewportBreakoutClass = "col-span-12 ml-[calc(50%_-_50vw)] mr-[calc(50%_-_50vw)] w-screen max-w-none";

  return (
    <ExhibitionThemeProvider theme={resolvedTheme}>
      <div
        className={`exhibition-viewer delft-exhibition-viewer ${getThemeClassName(resolvedTheme.preset)}`}
        style={getThemeCssVariables(resolvedTheme)}
      >
        <ManifestMetadataPopup enabled={metadataPopup} />
        {showTopBar ? (
          <ScrollProgressBar
            containerRef={containerRef}
            enabledCanvasId={props.canvasId}
            rangeItems={rangeItems}
            showProgress={showProgressBar}
            showTableOfContents={showProgressTableOfContentsInHeader}
            showManifestDetails={false}
            floating={tableOfContentsPlacement === "footer"}
            hideUntilScrolled
          />
        ) : null}
        {showNavigationControls ? <SectionNavigationControls containerRef={containerRef} disabled={enabled} /> : null}

        {disablePresentation ? null : (
          <Dialog
            aria-label="Slideshow"
            className="exhibition-viewer exhibition-viewer-dialog"
            open={enabled}
            onClose={() => setEnabled(false)}
          >
            <div className="fixed modal-top left-0 right-0 bg-black/30" aria-hidden="true" />
            <div className="mobile-height fixed modal-top left-0 bottom-0 right-0 flex w-screen items-center lg:p-4">
              {/* A touch on the close button must count as an interaction inside the panel. */}
              <Dialog.Panel className="h-full w-full">
                <button
                  type="button"
                  aria-label="Close slideshow"
                  className="absolute top-3 right-3 lg:right-8 lg:top-8 z-30 flex h-8 w-8 items-center justify-center rounded bg-CloseBackground text-CloseText hover:bg-CloseBackgroundHover"
                  {...closeButtonProps}
                >
                  <CloseIcon fill="currentColor" />
                </button>
                <div className="relative flex h-full w-full justify-center overflow-y-auto overflow-x-hidden rounded bg-white">
                  {enabled ? (
                    <Suspense>
                      <Presentation
                        {...props}
                        options={{ autoPlay: true, ignoreCanvasBackgrounds, metadataPopup, showNonLinearTourNavigation }}
                      />
                    </Suspense>
                  ) : null}
                </div>
              </Dialog.Panel>
            </div>
          </Dialog>
        )}

        {hideTitle || hideTitleCard ? (
          <div id="top" />
        ) : (
          <TableOfContentsHeader
            label={manifest.label}
            content={{
              exhibition: props.content?.exhibition || "Exhibition",
            }}
          />
        )}

        {showFooterTableOfContents ? (
          <TableOfContentsBar
            fixed
            instantNavigation
            rangeItems={rangeItems}
            content={{
              tableOfContents: props.content?.tableOfContents || "Table of Contents",
            }}
            onPlay={() => setEnabled(true)}
            showManifestDetails={false}
          >
            <a
              href="#top"
              aria-label={"Back to top"}
              className="z-50 hover:bg-black/10 w-10 h-10 rounded flex items-center justify-center"
            >
              <TopIcon />
            </a>

            {disablePresentation ? null : (
              <button
                type="button"
                className="z-50 hover:bg-black/10 w-10 h-10 rounded flex items-center justify-center"
                aria-label="Play"
                {...playButtonProps}
              >
                <span className="sr-only">Play</span>
                <PlayIcon aria-hidden="true" />
              </button>
            )}
          </TableOfContentsBar>
        ) : null}

        <div ref={containerRef} data-cut-corners-enabled={cutCorners}>
          <div
            className={twMerge(
              "delft-exhibition-viewer slides w-full auto-rows-auto grid-cols-12 content-center justify-center lg:grid",
              enabled ? "opacity-0" : ""
            )}
          >
            {!fullTitleBar && !hideTitleCard ? (
              <TitlePanel manifest={manifest} headingLevel={hideTitle ? 1 : 2} />
            ) : null}

            <MapCanvasStrategy onlyCanvasId={props.canvasId} items={manifest.items || []}>
              {{
                // When its images.
                images: ({ index, canvas }) => {
                  const foundLinks = (props.viewObjectLinks || []).filter((link) => link.canvasId === canvas.id);

                  if (hasPageScroll(canvas.behavior)) {
                    return (
                      <>
                        {renderRangeTitles(index)}
                        <ScrollThemeProvider
                          key={canvas.id}
                          options={{
                            ...resolvedTheme.scroll.options,
                            ignoreCanvasBackgrounds,
                            metadataPopup,
                            showNonLinearTourNavigation:
                              showNonLinearTourNavigation ?? resolvedTheme.scroll.options.showNonLinearTourNavigation,
                          }}
                        >
                          {canvas.annotations.length ? (
                            <div className={viewportBreakoutClass}>
                              <ScrollTourBlock
                                id={getCanvasNavigationId(index)}
                                canvas={canvas}
                                index={index + 1}
                                scrollEnabled={!enabled}
                                objectLinks={foundLinks}
                                cutCorners={cutCorners}
                              />
                            </div>
                          ) : (
                            <ScrollImageBlock
                              id={getCanvasNavigationId(index)}
                              canvas={canvas}
                              index={index + 1}
                              scrollEnabled={!enabled}
                              objectLinks={foundLinks}
                              className={viewportBreakoutClass}
                            />
                          )}
                        </ScrollThemeProvider>
                      </>
                    );
                  }

                  return (
                    <>
                      {renderRangeTitles(index)}
                      <ImageBlock
                        key={index}
                        scrollEnabled={!enabled}
                        canvas={canvas}
                        index={index}
                        fullWidthGrid={fullWidthGrid}
                        coverImages={coverImages}
                        objectLinks={foundLinks}
                        transitionScale={transitionScale}
                        imageInfoIcon={imageInfoIcon}
                        metadataPopup={metadataPopup}
                        showNonLinearTourNavigation={showNonLinearTourNavigation}
                        viewTransition={viewTransition}
                        ignoreCanvasBackgrounds={ignoreCanvasBackgrounds}
                      />
                    </>
                  );
                },

                // Textual content
                "textual-content": ({ index, canvas, strategy }) => (
                  <>
                    {renderRangeTitles(index)}
                    <InfoBlock
                      metadataPopup={metadataPopup}
                      scrollEnabled={!enabled}
                      index={index}
                      firstInfo={fullTitleBar && index === 1}
                      canvas={canvas}
                      strategy={strategy}
                      content={props.content}
                    />
                  </>
                ),

                // Media content
                media: ({ index, canvas, strategy }) => (
                  <>
                    {renderRangeTitles(index)}
                    <Suspense key={index} fallback={<div className={"cut-corners bg-black text-white"} />}>
                      <MediaBlock
                        key={index}
                        scrollEnabled={!enabled}
                        canvas={canvas}
                        strategy={strategy}
                        index={index}
                        fullWidthGrid={fullWidthGrid}
                        metadataPopup={metadataPopup}
                        audio={mergeThemeInputs(resolvedTheme.audio, props.audio) || resolvedTheme.audio}
                      />
                    </Suspense>
                  </>
                ),
              }}
            </MapCanvasStrategy>
          </div>
        </div>
      </div>
    </ExhibitionThemeProvider>
  );
}
