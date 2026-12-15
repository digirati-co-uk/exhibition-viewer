import { CanvasMetadataPopup, ManifestMetadataPopup } from "@/components/shared/CanvasMetadataPopup";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import type { Manifest } from "@iiif/presentation-3";
import type { CanvasNormalized, ManifestNormalized } from "@iiif/presentation-3-normalized";
import { type CSSProperties, type ReactNode, useEffect } from "react";
import { AtlasStoreProvider, LocaleString, useExistingVault, useManifest } from "react-iiif-vault";
import "./styles/lib.css";
import { NextIcon } from "@/components/icons/NextIcon";
import { PauseIcon } from "@/components/icons/PauseIcon";
import { PlayIcon } from "@/components/icons/PlayIcon";
import { PreviousIcon } from "@/components/icons/PreviousIcon";
import { RestartIcon } from "@/components/icons/RestartIcon";
import { BaseSlide } from "@/components/shared/BaseSlide";
import { CanvasPreviewBlock } from "@/components/CanvasPreviewBlock";
import { ImageBlockPresentation } from "@/components/presentation/ImageBlockPresentation";
import { InfoBlockPresentation } from "@/components/presentation/InfoBlockPresentation";
import { MediaBlockPresentation } from "@/components/presentation/MediaBlockPresentation";
import { TableOfContentsBar } from "@/components/shared/TableOfContentsBar";
import { ExhibitionProvider, useExhibition, useExhibitionStep } from "@/helpers/exhibition-store";
import { useExhibitionStore } from "@/hooks/use-exhibition-store";
import type { Vault } from "@iiif/helpers";
import { Provider } from "./components/Provider";
import { MapCanvasStrategy } from "./helpers/MapCanvasStrategy";
import type { AudioThemeOptions } from "./helpers/audio";
import {
  type DeepPartial,
  type ExhibitionThemeConfig,
  type FloatingPosition,
  getThemeClassName,
  getThemeCssVariables,
  mergeThemeInputs,
  resolveThemeFromSources,
} from "./theme/exhibition-theme";
import { ExhibitionThemeProvider } from "./theme/exhibition-theme-context";

export type DelftPresentationProps = {
  manifest: Manifest | string;
  language?: string | undefined;
  canvasId?: string;
  annotationId?: string;
  viewObjectLinks?: Array<{
    service: string;
    slug: string;
    canvasId: string;
    targetCanvasId: string;
    component: ReactNode;
  }>;
  options?: {
    cutCorners?: boolean;
    autoPlay?: boolean;
    isFloating?: boolean;
    floatingPosition?: FloatingPosition;
    labelOnlyFloating?: boolean;
    ignoreCanvasBackgrounds?: boolean;
    metadataPopup?: boolean;
    showNonLinearTourNavigation?: boolean;
  };
  theme?: DeepPartial<ExhibitionThemeConfig>;
  /** Audio slide defaults, merged over `theme.audio` (canvas behaviors still win per slide). */
  audio?: Partial<AudioThemeOptions>;
  useManifestTheme?: boolean;
  preferManifestStyle?: boolean;
  customVault?: Vault;
  skipLoadManifest?: boolean;
};

export function DelftPresentation(props: DelftPresentationProps) {
  return (
    <Provider
      manifest={props.manifest}
      language={props.language}
      customVault={props.customVault}
      skipLoadManifest={props.skipLoadManifest}
    >
      <PresentationWithStore {...props} />
    </Provider>
  );
}

function PresentationWithStore(props: DelftPresentationProps) {
  const store = useExhibitionStore({ ...props, autoPlay: props.options?.autoPlay });
  return (
    <ExhibitionProvider store={store}>
      <PresentationInner {...props} />
    </ExhibitionProvider>
  );
}

export default DelftPresentation;

function isInteractiveTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement && !!target.closest("a, button, input, select, textarea, [contenteditable='true']")
  );
}

export function PresentationInner(props: DelftPresentationProps) {
  const manifest = useManifest();
  const vault = useExistingVault();
  const resolvedTheme = resolveThemeFromSources({
    manifest: manifest as any,
    theme: props.theme,
    useManifestTheme: props.useManifestTheme,
    preferManifestStyle: props.preferManifestStyle,
    resolveService: (service) => vault.get(service),
  });
  const resolvedOptions =
    mergeThemeInputs(resolvedTheme.delft.presentation, props.options) || resolvedTheme.delft.presentation;
  const { cutCorners, floatingPosition, isFloating, labelOnlyFloating, ignoreCanvasBackgrounds, metadataPopup, showNonLinearTourNavigation } =
    resolvedOptions;
  const state = useExhibition();
  const step = state.currentStep === -1 ? null : state.steps[state.currentStep];
  const hasNavigation = state.steps.length > 1;
  const isFirstStep = state.currentStep <= 0;
  const isLastStep = state.currentStep >= state.steps.length - 1;

  function goToNextStep() {
    if (!isLastStep) {
      state.nextStep();
      return;
    }
    if (state.isPlaying) state.pause();
    state.goToStep(0);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        !hasNavigation ||
        !["Space", "ArrowLeft", "ArrowRight"].includes(event.code) ||
        event.repeat ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isInteractiveTarget(event.target)
      )
        return;

      if (event.code === "ArrowLeft") {
        if (isFirstStep) return;
        event.preventDefault();
        state.previousStep();
        return;
      }

      event.preventDefault();
      goToNextStep();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFirstStep, isLastStep, hasNavigation, state]);

  if (!manifest) return;

  const renderImageSlide = ({ canvas, index }: { canvas: CanvasNormalized; index: number }) => {
    const isActive = step?.canvasId === canvas.id;
    const foundLinks = (props.viewObjectLinks || []).filter((link) => link.canvasId === canvas.id);

    if (canvas.behavior?.includes("splash")) {
      return <PresentationSplashSlide key={index} canvas={canvas} index={index} manifest={manifest} />;
    }

    return (
      <ImageBlockPresentation
        key={index}
        active={isActive}
        canvas={canvas}
        index={index}
        objectLinks={foundLinks}
        isFloating={isFloating}
        floatingPosition={floatingPosition || undefined}
        labelOnlyFloating={labelOnlyFloating}
        ignoreCanvasBackgrounds={ignoreCanvasBackgrounds}
        metadataPopup={metadataPopup}
        showNonLinearTourNavigation={showNonLinearTourNavigation}
      />
    );
  };

  return (
    <ExhibitionThemeProvider theme={resolvedTheme}>
      <div
        className={`exhibition-viewer flex h-full w-full flex-col ${getThemeClassName(resolvedTheme.preset)}`}
        style={getThemeCssVariables(resolvedTheme)}
      >
        <ManifestMetadataPopup enabled={metadataPopup} />
        <h1 className="sr-only">
          <LocaleString>{manifest.label}</LocaleString>
        </h1>
        <div
          data-cut-corners-enabled={cutCorners}
          className={"delft-presentation-viewer relative min-h-0 w-full flex-1 bg-black"}
        >
          {state.steps.length === 0 ? (
            <div className="grid h-full place-items-center text-white/70">No slides</div>
          ) : null}
          <MapCanvasStrategy onlyCanvasId={props.canvasId} items={manifest.items || []}>
            {{
              empty: ({ canvas, index }) => {
                if (canvas.behavior?.includes("splash")) {
                  return <PresentationSplashSlide canvas={canvas} index={index} manifest={manifest} />;
                }
                return <EmptyPresentationSlide canvas={canvas} index={index} metadataPopup={metadataPopup} />;
              },
              "textual-content": ({ canvas, index, strategy }) => {
                const isActive = step?.canvasId === canvas.id;
                return (
                  <InfoBlockPresentation
                    metadataPopup={metadataPopup}
                    //
                    key={index}
                    index={index}
                    active={isActive}
                    canvas={canvas}
                    strategy={strategy}
                  />
                );
              },
              images: renderImageSlide,
              // A duration on a still slide controls autoplay. The vault also
              // reports these paintings as a timeline, even without AV media.
              "complex-timeline": ({ canvas, index, strategy }) =>
                strategy.items.length > 0 && strategy.items.every((item) => item.type === "Image")
                  ? renderImageSlide({ canvas, index })
                  : null,
              media: ({ canvas, index, strategy }) => {
                const isActive = step?.canvasId === canvas.id;
                return (
                  <MediaBlockPresentation
                    metadataPopup={metadataPopup}
                    key={index}
                    active={isActive}
                    canvas={canvas}
                    strategy={strategy}
                    index={index}
                    audio={mergeThemeInputs(resolvedTheme.audio, props.audio) || resolvedTheme.audio}
                  />
                );
              },
            }}
          </MapCanvasStrategy>
        </div>
        <div>
          <TableOfContentsBar
            content={{
              tableOfContents: manifest?.label || "Table of contents",
            }}
            hideTable={!hasNavigation && !props.canvasId}
            enabledCanvasId={props.canvasId}
          >
            {hasNavigation ? (
              <>
                <button
                  type="button"
                  aria-label={state.isPlaying ? "Pause" : "Play"}
                  className="z-50 flex h-10 w-10 items-center justify-center rounded hover:bg-black/10"
                  onClick={state.playPause}
                >
                  {state.isPlaying ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
                </button>

                <div className="relative flex w-16 items-center">
                  <div className="h-1 w-full rounded-full bg-ProgressBar opacity-20" />
                  <div
                    className="absolute left-0 top-0 h-1 rounded-full bg-ProgressBar transition-all"
                    style={{
                      width: `${(state.currentStep / (state.steps.length - 1)) * 100}%`,
                    }}
                  />
                </div>

                <button
                  type="button"
                  aria-label="Previous slide"
                  aria-keyshortcuts="ArrowLeft"
                  className="z-50 flex h-10 w-10 items-center justify-center rounded hover:bg-black/10 disabled:pointer-events-none disabled:opacity-35"
                  onClick={() => state.previousStep()}
                  disabled={isFirstStep}
                  aria-disabled={isFirstStep}
                >
                  <PreviousIcon aria-hidden="true" />
                </button>

                <button
                  type="button"
                  aria-label={isLastStep ? "Restart slideshow" : "Next slide"}
                  aria-keyshortcuts="Space ArrowRight"
                  className="z-50 flex h-10 w-10 items-center justify-center rounded hover:bg-black/10"
                  onClick={goToNextStep}
                >
                  {isLastStep ? <RestartIcon aria-hidden="true" /> : <NextIcon aria-hidden="true" />}
                </button>
              </>
            ) : null}
          </TableOfContentsBar>
        </div>
      </div>
    </ExhibitionThemeProvider>
  );
}

function EmptyPresentationSlide({ canvas, index, metadataPopup }: {
  canvas: CanvasNormalized;
  index: number;
  metadataPopup?: boolean;
}) {
  const step = useExhibitionStep();
  const marks = usePreviewMarks();
  const active = step?.canvasId === canvas.id;
  return (
    <BaseSlide index={index} active={active} className={`${marks.editing ? "relative " : ""}items-center justify-center bg-InfoBlock text-InfoBlockText`}>
      {marks.editing && active ? <CanvasMetadataPopup enabled={metadataPopup} /> : null}
      <p
        {...marks.actions([{ label: "Slide title", field: previewField(canvas, "/label") }])}
        {...marks.missingText(canvas, ["label"])}
      >
        Empty slide
      </p>
    </BaseSlide>
  );
}

function PresentationSplashSlide({
  canvas,
  index,
  manifest,
}: {
  canvas: any;
  index: number;
  manifest: ManifestNormalized;
}) {
  const marks = usePreviewMarks();
  const step = useExhibitionStep();
  const active = step?.canvasId === canvas.id;
  const invertSplash = canvas.behavior?.includes("invert");
  const splashBackground = typeof canvas.backgroundColor === "string" ? canvas.backgroundColor : null;

  return (
    <section
      aria-hidden={!active}
      inert={!active}
      className={`delft-slide override-scrollbars relative z-20 mb-8 items-center justify-center overflow-hidden bg-black p-6 text-center transition-opacity sm:p-10 ${active ? "opacity-100" : "opacity-0"} ${invertSplash ? "text-white" : "text-black"}`}
      style={splashBackground ? ({ "--exv-scroll-splash-overlay": splashBackground } as CSSProperties) : undefined}
    >
      <div className="exv-scroll-title-splash absolute inset-0 z-0">
        <AtlasStoreProvider name={`${canvas.id}-presentation-splash`}>
          <CanvasPreviewBlock
            canvasId={canvas.id}
            cover
            disablePopup
            index={index}
            showCaption={false}
            metadataPopup={false}
          />
        </AtlasStoreProvider>
      </div>
      <div
        className={`relative z-20 flex w-full max-w-3xl flex-col gap-6 p-6 sm:p-8 ${splashBackground ? "" : `backdrop-blur-md ${invertSplash ? "bg-black/25" : "bg-white/25"}`}`}

                {...marks.missing([
                  { label: "Add summary", field: previewField(manifest, "/summary"), value: manifest.summary },
                  { label: "Add credit", field: previewField(manifest, "/requiredStatement/value"), value: manifest.requiredStatement?.value },
                ])}
              >
        <p className="text-xs uppercase tracking-[0.4em] opacity-60">Exhibition</p>
        <h2 className="text-3xl font-semibold sm:text-4xl">
          <PreviewFieldText field={previewField(manifest, "/label")}>{manifest.label}</PreviewFieldText>
        </h2>
        {manifest.summary ? (
          <PreviewFieldText field={previewField(manifest, "/summary")} as="div" enableDangerouslySetInnerHTML className="text-lg leading-relaxed opacity-75">
            {manifest.summary}
          </PreviewFieldText>
        ) : null}
        {manifest.requiredStatement ? (
          <div className="text-sm opacity-75">
            <div className="font-semibold">
              <PreviewFieldText field={previewField(manifest, "/requiredStatement/label")}>{manifest.requiredStatement.label}</PreviewFieldText>
            </div>
            <PreviewFieldText field={previewField(manifest, "/requiredStatement/value")}>{manifest.requiredStatement.value}</PreviewFieldText>
          </div>
        ) : null}
      </div>
    </section>
  );
}
