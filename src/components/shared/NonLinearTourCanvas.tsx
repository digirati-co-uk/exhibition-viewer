import { ObjectLinks } from "@/components/shared/ObjectLinks";
import { useAtlasEditing } from "@/components/shared/AtlasEditTargets";
import { PreviewFieldText, previewField, usePreviewMarks } from "@/components/PreviewFields";
import { createExhibitionStore } from "@/helpers/exhibition-store";
import type { ExhibitionStep } from "@/helpers/exhibition-store";
import type { ObjectLink } from "@/helpers/object-links";
import { useStepDetails } from "@/helpers/use-step-details";
import { resolveMetadataPopupEnabled } from "@/helpers/canvas-metadata";
import { useOptionalScrollTheme } from "@/theme/scroll-theme";
import { NextIcon } from "../icons/NextIcon";
import { PreviousIcon } from "../icons/PreviousIcon";
import { MapPinIcon } from "../icons/MapPinIcon";
import { CanvasMetadataPopup } from "./CanvasMetadataPopup";
import { HTMLPortal, ModeProvider, type Runtime } from "@atlas-viewer/atlas";
import type { CanvasNormalized } from "@iiif/presentation-3-normalized";
import { type MouseEventHandler, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { CanvasPanel, useCanvas, useVault } from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { useStore } from "zustand";

const TOUR_CONTROLLER_CONFIG = { wheelInExploreModeOnly: true };
const TOUR_RUNTIME_OPTIONS = { visibilityRatio: 0.5 };
const TOUR_FOCUS_MARGIN = 20;
const EMPTY_OBJECT_LINKS: ObjectLink[] = [];

// Atlas's HTMLPortal typings omit `style`, but it is applied at runtime. Spreading this object keeps the
// marker portals identical, and avoids the excess-property check on a literal.
export const TOUR_MARKER_PORTAL_PROPS = {
  relative: true,
  interactive: false,
  style: {
    overflow: "visible",
    pointerEvents: "none",
  },
};

export function NonLinearTourCanvas({
  canvas,
  className,
  objectLinks = EMPTY_OBJECT_LINKS,
  viewerBackground,
  metadataPopup,
  showNonLinearTourNavigation,
  showOverviewText = true,
  allowPageScroll = false,
}: {
  canvas: CanvasNormalized;
  className?: string;
  objectLinks?: Array<ObjectLink>;
  viewerBackground?: string;
  /** Standard-enabled slide metadata popup; only an explicit `false` disables it. */
  metadataPopup?: boolean;
  showNonLinearTourNavigation?: boolean;
  showOverviewText?: boolean;
  allowPageScroll?: boolean;
}) {
  const marks = usePreviewMarks();
  const scrollTheme = useOptionalScrollTheme();
  const metadataPopupEnabled = resolveMetadataPopupEnabled(metadataPopup, scrollTheme?.metadataPopup);
  const showNavigation = showNonLinearTourNavigation ?? scrollTheme?.showNonLinearTourNavigation;
  const vault = useVault();
  const contextCanvas = useCanvas();
  const activeCanvas = contextCanvas || canvas;
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [currentStep, setCurrentStep] = useState(-1);
  const focusedRuntime = useRef<Runtime | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const background = viewerBackground || "#000";
  const store = useMemo(
    () =>
      createExhibitionStore({
        vault: vault as any,
        canvases: [activeCanvas as any],
        objectLinks,
        firstStep: false,
      }),
    [vault, activeCanvas, objectLinks]
  );
  const { steps } = useStore(store);
  const pinSteps = useMemo(() => {
    return steps.filter((step) => step.region?.selector?.spatial && !isFullCanvasStep(step, activeCanvas));
  }, [activeCanvas, steps]);
  const markerStyle = activeCanvas.behavior?.includes("tour-marker-pin") ? "pin" : "circle";
  const selectedStep = pinSteps[currentStep] || null;
  const editTargets = useAtlasEditing({
    canvasId: activeCanvas.id,
    width: activeCanvas.width,
    height: activeCanvas.height,
    regions: pinSteps.map((step) => ({ annotationId: step.annotationId, selector: step.region?.selector })),
  });

  useEffect(() => {
    setCurrentStep(-1);
  }, [activeCanvas.id]);

  const goToStep = useCallback(
    (step: number) => {
      if (step === -1 || (step >= 0 && step < pinSteps.length)) {
        setCurrentStep(step);
      }
    },
    [pinSteps.length]
  );

  useEffect(() => {
    if (!runtime) return;

    const immediate = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const region = getSpatialBox(selectedStep?.region?.selector?.spatial);
    if (!region) {
      // Atlas fits the image during initialization. An early transition can capture its
      // placeholder world bounds, so only request a transition when leaving a stop.
      if (focusedRuntime.current === runtime) {
        focusedRuntime.current = null;
        runtime.world.goHome(immediate);
      }
      return;
    }

    focusedRuntime.current = runtime;
    const panel = panelRef.current?.getBoundingClientRect();
    const viewport = panelRef.current?.parentElement?.getBoundingClientRect();
    const paddingPx = {
      left: TOUR_FOCUS_MARGIN,
      right: TOUR_FOCUS_MARGIN,
      top: TOUR_FOCUS_MARGIN,
      bottom: TOUR_FOCUS_MARGIN,
    };
    if (panel && viewport) {
      // Frame the stop in the portion of the viewer visible beside or above the text.
      if (panel.width > viewport.width / 2) {
        paddingPx.bottom += viewport.bottom - panel.top;
      } else {
        paddingPx.left += panel.right - viewport.left;
      }
    }
    runtime.world.gotoRegion({ ...region, paddingPx, immediate });
  }, [runtime, selectedStep]);

  return (
    <div className={twMerge("relative h-full min-h-0 overflow-hidden bg-black text-white", className)}>
      <div
        className={twMerge(
          "exhibition-canvas-panel absolute inset-0 bg-ViewerBackground",
          allowPageScroll && !selectedStep && "[&_canvas]:pointer-events-none",
        )}
        style={
          {
            "--delft-viewer-background": background,
            "--atlas-background": background,
          } as any
        }
      >
        <ModeProvider mode={selectedStep ? "explore" : "static"}>
          <CanvasPanel.Viewer
            containerStyle={{ height: "100%" }}
            controllerConfig={TOUR_CONTROLLER_CONFIG}
            runtimeOptions={TOUR_RUNTIME_OPTIONS}
            homeOnResize
            homeCover={false}
            background={background}
            onCreated={(preset) => {
              setRuntime(preset.runtime);
            }}
          >
            <CanvasPanel.RenderCanvas strategies={["images"]} enableSizes={false}>
              <NonLinearTourMarkers
                currentStep={currentStep}
                goToStep={goToStep}
                markerStyle={markerStyle}
                steps={pinSteps}
              />
              {editTargets}
            </CanvasPanel.RenderCanvas>
          </CanvasPanel.Viewer>
        </ModeProvider>
      </div>

      <CanvasMetadataPopup enabled={metadataPopupEnabled} />

      {selectedStep ? (
        <NonLinearTourPanel
          canvas={activeCanvas}
          step={selectedStep}
          currentStep={currentStep}
          stepCount={pinSteps.length}
          goToStep={goToStep}
          showNavigation={showNavigation}
          panelRef={panelRef}
        />
      ) : showOverviewText ? (
        <div className="pointer-events-none absolute left-5 top-5 z-20 max-w-sm rounded-sm bg-black/70 p-4 backdrop-blur-sm" {...marks.missingText(activeCanvas, ["label", "summary"])}>
          <PreviewFieldText field={previewField(activeCanvas, "/label")} as="h2" className="text-xl font-semibold leading-tight">
            {activeCanvas.label}
          </PreviewFieldText>
          {activeCanvas.summary ? (
            <PreviewFieldText field={previewField(activeCanvas, "/summary")} className="mt-2 block text-sm leading-relaxed text-white/70" enableDangerouslySetInnerHTML>
              {activeCanvas.summary}
            </PreviewFieldText>
          ) : null}
        </div>
      ) : null}

      {selectedStep ? (
        <button
          type="button"
          className="absolute right-5 top-5 z-30 bg-white px-4 py-2 text-sm font-medium text-black transition hover:bg-white/85"
          onClick={() => goToStep(-1)}
        >
          Exit
        </button>
      ) : null}
    </div>
  );
}

function NonLinearTourMarkers({
  currentStep,
  goToStep,
  markerStyle,
  steps,
}: {
  currentStep: number;
  goToStep: (step: number) => void;
  markerStyle: TourMarkerStyle;
  steps: ExhibitionStep[];
}) {
  return (
    <>
      {steps.map((step, stepIndex) => {
        const target = step.region?.selector?.spatial;
        if (!target) return null;

        const selected = stepIndex === currentStep;
        return (
          <HTMLPortal
            key={step.annotationId || `non-linear-tour-marker-${stepIndex}`}
            target={target as any}
            {...TOUR_MARKER_PORTAL_PROPS}
          >
            <TourMarkerButton
              ariaLabel={`${selected ? "Close" : "Open"} tour stop ${stepIndex + 1}`}
              markerStyle={markerStyle}
              selected={selected}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                goToStep(selected ? -1 : stepIndex);
              }}
            />
          </HTMLPortal>
        );
      })}
    </>
  );
}

export type TourMarkerStyle = "circle" | "pin";

export function TourMarkerButton({
  ariaLabel,
  markerStyle,
  onClick,
  selected,
}: {
  ariaLabel: string;
  markerStyle: TourMarkerStyle;
  onClick: MouseEventHandler<HTMLButtonElement>;
  selected: boolean;
}) {
  const markerColor = "var(--exv-scroll-annotation-color, #333)";

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-current={selected ? "step" : undefined}
      className={twMerge(
        "pointer-events-auto absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center transition hover:scale-110",
        selected
          ? "h-10 w-10 rounded-full border-2 border-white text-2xl font-medium leading-none shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_3px_10px_rgba(0,0,0,0.32)]"
          : markerStyle === "pin"
            ? "text-[2.5rem] drop-shadow-[0_0_1px_rgba(255,255,255,0.95)] [filter:drop-shadow(0_0_1px_rgba(0,0,0,0.95))_drop-shadow(0_2px_6px_rgba(0,0,0,0.42))]"
            : "h-10 w-10 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65),0_3px_10px_rgba(0,0,0,0.32)]"
      )}
      style={{
        backgroundColor: selected || markerStyle === "circle" ? markerColor : undefined,
        color: markerColor,
      }}
      onClick={onClick}
    >
      {selected ? (
        <span
          aria-hidden="true"
          style={{
            filter: "invert(1) grayscale(1) contrast(2)",
          }}
        >
          &times;
        </span>
      ) : markerStyle === "pin" ? (
        <MapPinIcon aria-hidden="true" />
      ) : (
        <span
          className="h-2 w-2 rounded-full"
          style={{
            backgroundColor: markerColor,
            filter: "invert(1) grayscale(1) contrast(2)",
          }}
        />
      )}
    </button>
  );
}

function isFullCanvasStep(step: ExhibitionStep, canvas: CanvasNormalized) {
  const target = getSpatialBox(step.region?.selector?.spatial);
  if (!target) return false;

  return target.x === 0 && target.y === 0 && target.width === canvas.width && target.height === canvas.height;
}

function getSpatialBox(spatial: any): { height: number; width: number; x: number; y: number } | null {
  if (!spatial) return null;

  const read = (...keys: string[]) => {
    for (const key of keys) {
      const value = typeof spatial.get === "function" ? spatial.get(key) : spatial[key];
      const numberValue = typeof value === "string" ? Number(value) : value;
      if (Number.isFinite(numberValue)) return numberValue;
    }
    return null;
  };

  const x = read("x");
  const y = read("y");
  const width = read("width", "w");
  const height = read("height", "h");

  if (x === null || y === null || width === null || height === null) return null;

  return { height, width, x, y };
}

export function NonLinearTourPanel({
  canvas,
  currentStep,
  stepCount,
  goToStep,
  showNavigation = true,
  panelRef,
  step,
}: {
  canvas: CanvasNormalized;
  currentStep: number;
  stepCount: number;
  goToStep: (step: number) => void;
  showNavigation?: boolean;
  panelRef: RefObject<HTMLElement>;
  step: ExhibitionStep;
}) {
  const marks = usePreviewMarks();
  const { label, summary, showBody, toShow, labelField, summaryField, bodyContext } = useStepDetails(canvas, step);

  return (
    <aside
      ref={panelRef}
      {...marks.missing([
        { label: "Add title", field: labelField, value: label },
        ...(toShow.length ? [] : [{ label: "Add summary", field: summaryField, value: summary }]),
      ])}
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[50%] flex-col overflow-hidden rounded-t-lg bg-white text-black shadow-2xl md:left-5 md:right-auto md:top-5 md:bottom-auto md:w-80 md:max-w-[45%] md:max-h-[calc(100%-2.5rem)] md:rounded-sm"
    >
      <div key={currentStep} className="relative overflow-y-auto p-6" aria-live="polite">
        <button
          type="button"
          aria-label="Close tour stop"
          className="absolute right-4 top-4 text-3xl leading-none text-black hover:text-black/65"
          onClick={() => goToStep(-1)}
        >
          &times;
        </button>
        <PreviewFieldText field={labelField} as="h2" className="pr-10 text-2xl font-semibold leading-tight">
          {label}
        </PreviewFieldText>
        {summary ? (
          <PreviewFieldText field={summaryField} as="div" className="mt-6 text-lg leading-relaxed text-black/80" enableDangerouslySetInnerHTML>
            {summary}
          </PreviewFieldText>
        ) : null}
        {showBody && toShow
          ? (toShow || []).map((body, index) => {
              if (body.type === "TextualBody") {
                return (
                  <div className="exhibition-html mt-5 text-base leading-relaxed text-black/80" key={index}>
                    <PreviewFieldText field={previewField(body, "/value", { ...bodyContext, language: body.language })} enableDangerouslySetInnerHTML>{body.value}</PreviewFieldText>
                  </div>
                );
              }
              return null;
            })
          : null}
        <ObjectLinks step={step} />
      </div>
      {showNavigation && stepCount > 1 ? (
        <div className="flex shrink-0 justify-between px-3 pb-3">
          <button
            type="button"
            aria-label="Previous tour stop"
            className="grid h-11 w-11 place-items-center rounded text-3xl enabled:hover:bg-black/10 disabled:opacity-30"
            disabled={currentStep === 0}
            onClick={() => goToStep(currentStep - 1)}
          >
            <PreviousIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next tour stop"
            className="grid h-11 w-11 place-items-center rounded text-3xl enabled:hover:bg-black/10 disabled:opacity-30"
            disabled={currentStep === stepCount - 1}
            onClick={() => goToStep(currentStep + 1)}
          >
            <NextIcon aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </aside>
  );
}
