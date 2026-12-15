import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import type { Manifest } from "@iiif/presentation-3";
import useEmblaCarousel from "embla-carousel-react";
import { type CSSProperties, type ReactNode, Suspense } from "react";
import { usePress } from "react-aria";
import { AtlasStoreProvider, LocaleString, VaultProvider, useExistingVault } from "react-iiif-vault";
import { CanvasPreviewBlock } from "./components/CanvasPreviewBlock";
import { ImageBlock } from "./components/exhibition/ImageBlock";
import { InfoBlock } from "./components/exhibition/InfoBlock";
import { MediaBlock } from "./components/exhibition/MediaBlock";
import { NextIcon } from "./components/icons/NextIcon";
import { PreviousIcon } from "./components/icons/PreviousIcon";
import { MapCanvasStrategy } from "./helpers/MapCanvasStrategy";
import { type AudioThemeOptions, isSoundStrategy } from "./helpers/audio";
import {
  type DeepPartial,
  type ExhibitionThemeConfig,
  getThemeCssVariables,
  mergeThemeInputs,
  resolveThemeFromSources,
} from "./theme/exhibition-theme";

interface DelftSlideshowProps {
  manifest: Manifest;
  canvasId?: string;
  vaultManifestId?: string;
  language: string | undefined;
  viewObjectLinks?: Array<{
    service: string;
    slug: string;
    canvasId: string;
    targetCanvasId: string;
    component: ReactNode;
  }>;
  options?: {
    alternativeImageMode?: boolean;
    transitionScale?: boolean;
    imageInfoIcon?: boolean;
    metadataPopup?: boolean;
    showNonLinearTourNavigation?: boolean;
    coverImages?: boolean;
    ignoreCanvasBackgrounds?: boolean;
  };
  theme?: DeepPartial<ExhibitionThemeConfig>;
  /** Audio slide defaults, merged over `theme.audio` (canvas behaviors still win per slide). */
  audio?: Partial<AudioThemeOptions>;
  useManifestTheme?: boolean;
  preferManifestStyle?: boolean;
  content?: {
    exhibition: string;
  };
}

export function DelftSlideshow(props: DelftSlideshowProps) {
  const marks = usePreviewMarks();
  const vault = useExistingVault();
  const resolvedTheme = resolveThemeFromSources({
    manifest: props.manifest as any,
    theme: props.theme,
    useManifestTheme: props.useManifestTheme,
    preferManifestStyle: props.preferManifestStyle,
    resolveService: (service) => vault.get(service),
  });
  const resolvedOptions =
    mergeThemeInputs(resolvedTheme.delft.slideshow, props.options) || resolvedTheme.delft.slideshow;
  const {
    alternativeImageMode = true,
    transitionScale = false,
    imageInfoIcon = false,
    metadataPopup = true,
    showNonLinearTourNavigation,
    coverImages = false,
    ignoreCanvasBackgrounds = false,
  } = resolvedOptions;

  const [emblaRef, emblaApi] = useEmblaCarousel();
  const enabled = true;

  if (props.manifest?.id && !vault.requestStatus(props.manifest.id)) {
    vault.loadSync(props.manifest.id, JSON.parse(JSON.stringify(props.manifest)));
  }

  const firstItem = props.manifest.items?.[0];
  const firstCanvas = firstItem ? vault.get<any>(firstItem) : null;
  const firstCanvasIsSplash = firstCanvas?.behavior?.includes("splash");
  const selectedSplashCanvas = !!props.canvasId && firstCanvas?.id === props.canvasId && firstCanvasIsSplash;
  const showSplashSlide = firstCanvasIsSplash && (!props.canvasId || selectedSplashCanvas);
  const canvasItems = firstCanvasIsSplash ? (props.manifest.items || []).slice(1) : props.manifest.items || [];
  const invertSplash = firstCanvas?.behavior?.includes("invert");
  const splashBackground = typeof firstCanvas?.backgroundColor === "string" ? firstCanvas.backgroundColor : null;

  const scrollPrev = usePress({
    onPress: () => {
      if (emblaApi) emblaApi.scrollPrev();
    },
  });

  const scrollNext = usePress({
    onPress: () => {
      if (emblaApi) emblaApi.scrollNext();
    },
  });

  return (
    <VaultProvider vault={vault}>
      <div
        className="exhibition-viewer flex flex-col h-full w-full min-h-0"
        style={getThemeCssVariables(resolvedTheme)}
      >
        <div className="overflow-hidden bg-black relative flex-1" ref={emblaRef}>
          <div className="flex h-full">
            {showSplashSlide ? (
              <div
                className={`exhibition-slideshow-slide exv-scroll-title-splash relative items-center justify-center overflow-hidden p-6 text-center sm:p-10 ${invertSplash ? "text-white" : "text-black"}`}
                style={
                  splashBackground ? ({ "--exv-scroll-splash-overlay": splashBackground } as CSSProperties) : undefined
                }
              >
                <div className="absolute inset-0 z-0">
                  <AtlasStoreProvider name={`${firstCanvas.id}-slideshow-splash`}>
                    <CanvasPreviewBlock
                      canvasId={firstCanvas.id}
                      cover
                      disablePopup
                      index={0}
                      showCaption={false}
                      metadataPopup={false}
                    />
                  </AtlasStoreProvider>
                </div>
                <div
                  className={`relative z-20 flex w-full max-w-3xl flex-col gap-6 p-6 sm:p-8 ${splashBackground ? "" : `backdrop-blur-md ${invertSplash ? "bg-black/25" : "bg-white/25"}`}`}

                {...marks.missing([
                  { label: "Add summary", field: previewField(props.manifest, "/summary"), value: props.manifest.summary },
                  { label: "Add credit", field: previewField(props.manifest, "/requiredStatement/value"), value: props.manifest.requiredStatement?.value },
                ])}
              >
                  <p className="text-xs uppercase tracking-[0.4em] opacity-60">
                    {props.content?.exhibition || "Exhibition"}
                  </p>
                  <h1 className="text-3xl font-semibold sm:text-4xl">
                    <PreviewFieldText field={previewField(props.manifest, "/label")}>{props.manifest.label}</PreviewFieldText>
                  </h1>
                  {props.manifest.summary ? (
                    <PreviewFieldText field={previewField(props.manifest, "/summary")} as="div" enableDangerouslySetInnerHTML className="text-lg leading-relaxed opacity-75">
                      {props.manifest.summary}
                    </PreviewFieldText>
                  ) : null}
                  {props.manifest.requiredStatement ? (
                    <div className="text-sm opacity-75">
                      <div className="font-semibold">
                        <PreviewFieldText field={previewField(props.manifest, "/requiredStatement/label")}>{props.manifest.requiredStatement.label}</PreviewFieldText>
                      </div>
                      <PreviewFieldText field={previewField(props.manifest, "/requiredStatement/value")}>{props.manifest.requiredStatement.value}</PreviewFieldText>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {!selectedSplashCanvas ? (
              <MapCanvasStrategy onlyCanvasId={props.canvasId} items={canvasItems}>
                {{
                  // When its images.
                  images: ({ index, canvas }) => {
                    const foundLinks = (props.viewObjectLinks || []).filter((link) => link.canvasId === canvas.id);

                    return (
                      <div className="exhibition-slideshow-slide">
                        <ImageBlock
                          key={index}
                          scrollEnabled={!enabled}
                          canvas={canvas}
                          index={index}
                          fullWidthGrid
                          coverImages={coverImages}
                          objectLinks={foundLinks}
                          transitionScale={transitionScale}
                          imageInfoIcon={imageInfoIcon}
                          metadataPopup={metadataPopup}
                          showNonLinearTourNavigation={showNonLinearTourNavigation}
                          ignoreCanvasBackgrounds={ignoreCanvasBackgrounds}
                        />
                      </div>
                    );
                  },

                  // Textual content
                  "textual-content": ({ index, canvas, strategy }) => (
                    <div className="exhibition-slideshow-slide">
                      <InfoBlock
                        metadataPopup={metadataPopup}
                        // scrollEnabled={!enabled}
                        index={index}
                        // firstInfo={fullTitleBar && index === 1}
                        canvas={canvas}
                        strategy={strategy}
                      />
                    </div>
                  ),

                  // Media content
                  media: ({ index, canvas, strategy }) => {
                    const block = (
                      <MediaBlock
                        key={index}
                        scrollEnabled={!enabled}
                        canvas={canvas}
                        fullWidthGrid
                        strategy={strategy}
                        index={index}
                        metadataPopup={metadataPopup}
                        audio={mergeThemeInputs(resolvedTheme.audio, props.audio) || resolvedTheme.audio}
                      />
                    );

                    return (
                      <Suspense key={index} fallback={<div className={"cut-corners bg-black text-white"} />}>
                        {/* Audio plays inline in its carousel slide (video keeps its own modal). */}
                        {isSoundStrategy(strategy) ? (
                          <div className="exhibition-slideshow-slide [&>section]:w-full [&>section]:min-w-0">
                            {block}
                          </div>
                        ) : (
                          block
                        )}
                      </Suspense>
                    );
                  },
                }}
              </MapCanvasStrategy>
            ) : null}
          </div>
        </div>
        <div className="bg-ControlBar items-center text-TextPrimary py-2 px-6 flex gap-4">
          <div className="flex-1 text-lg font-mono">
            <LocaleString>{props.manifest.label}</LocaleString>
          </div>
          <button
            className="z-50 flex h-10 w-10 items-center justify-center rounded hover:bg-black/10"
            {...scrollPrev.pressProps}
          >
            <PreviousIcon className="text-2xl" />
          </button>
          <button
            className="z-50 flex h-10 w-10 items-center justify-center rounded hover:bg-black/10"
            {...scrollNext.pressProps}
          >
            <NextIcon className="text-2xl" />
          </button>
        </div>
      </div>
    </VaultProvider>
  );
}
