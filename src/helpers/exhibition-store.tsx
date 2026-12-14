import { type SupportedTarget, type Vault, expandTarget, getValue } from "@iiif/helpers";
import type { Annotation, Canvas, InternationalString, Manifest } from "@iiif/presentation-3";
import type { AnnotationNormalized, CanvasNormalized, ManifestNormalized } from "@iiif/presentation-3-normalized";
import { createContext, useContext } from "react";
import invariant from "tiny-invariant";
import { useStore } from "zustand";
import { type StoreApi, createStore } from "zustand/vanilla";
import { normalizeImageServiceId, type ObjectLink } from "./object-links";

function getStepBodies(vault: Vault, annotation: AnnotationNormalized) {
  return vault.get(annotation.body) || [];
}

export interface ExhibitionStep {
  canvasId: string;
  canvasIndex: number;
  region: null | SupportedTarget;
  body: ReturnType<typeof getStepBodies>;
  highlight: null | SupportedTarget;
  annotationId: null | string;
  behaviorAnnotationId?: null | string;
  behavior?: string[];
  duration?: number;

  // Content.
  label: null | InternationalString;
  summary: null | InternationalString;
  /** The first matching destination, retained for consumers that render one link. */
  objectLink: null | ObjectLink;
  /** All matching destinations when there are multiple links for the image on this canvas. */
  objectLinks?: ObjectLink[];

  // Links
  previousCanvasId: null | string;
  nextCanvasId: null | string;
}

export interface ExhibitionStore {
  currentStep: number;
  /** Changes on every traversal, including a one-slide loop. */
  stepVisit: number;
  steps: ExhibitionStep[];

  // Methods.
  nextStep(loop?: boolean): void;
  previousStep(): void;
  goToStep(step: number): void;
  goToCanvasIndex(index: number): void;

  // Time-based.
  play(): void;
  pause(): void;
  playPause(): void;
  isPlaying: boolean;
}

export type ExhibitionStoreOptions = {
  vault: Vault;
  manifest?: Manifest | ManifestNormalized;
  canvases?: Canvas[];
  objectLinks?: Array<ObjectLink>;
  timePerSlide?: number;
  startCanvasIndex?: number;
  /** Overrides the starting step. Use -1 to start with no step selected. */
  initialStep?: number;
  firstStep?: boolean;
  collapseNonLinearTourCanvases?: boolean;
};

const ExhibitionContext = createContext<StoreApi<ExhibitionStore> | null>(null);
ExhibitionContext.displayName = "Exhibition";

export function ExhibitionProvider({
  store,
  children,
}: {
  store: StoreApi<ExhibitionStore>;
  children: React.ReactNode;
}) {
  return <ExhibitionContext.Provider value={store}>{children}</ExhibitionContext.Provider>;
}

export function useExhibitionStepCanvas() {
  return useExhibitionStep()?.canvasId;
}

export function useExhibition() {
  const store = useContext(ExhibitionContext);
  invariant(store, "useExhibition must be used within a ExhibitionProvider");
  return useStore(store);
}

export function useExhibitionStep() {
  const exhibition = useExhibition();

  if (exhibition.currentStep === -1) {
    return null;
  }

  return exhibition.steps[exhibition.currentStep];
}

function getCanvasTourSteps({
  vault,
  canvas,
  canvasIndex,
  objectLinks,
  firstStep,
  collapseNonLinearTourCanvases,
  previousCanvasId,
  nextCanvasId,
}: {
  vault: Vault;
  canvas: CanvasNormalized;
  canvasIndex: number;
  objectLinks: Array<ObjectLink>;
  firstStep?: boolean;
  collapseNonLinearTourCanvases?: boolean;
  previousCanvasId: string | null;
  nextCanvasId: string | null;
}): ExhibitionStep[] {
  const steps: ExhibitionStep[] = [];
  const annotations = vault.get(canvas.annotations).flatMap((page) => page.items || []);
  const canvasObjectLinks = objectLinks.filter((link) => link.canvasId === canvas.id);

  if (collapseNonLinearTourCanvases && canvas.behavior?.includes("non-linear-tour")) {
    return [
      {
        label: canvas.label || null,
        summary: canvas.summary || null,
        region: null,
        objectLink: null,
        canvasId: canvas.id,
        body: [],
        canvasIndex,
        duration: canvas.duration,
        annotationId: null,
        highlight: null,
        previousCanvasId,
        nextCanvasId,
      },
    ];
  }

  for (const item of annotations) {
    const annotation = vault.get<Annotation>(item);
    if (!annotation?.target) continue;
    const target = vault.get<Canvas | Annotation>(annotation.target as any);
    if (!target) {
      const region = expandTarget(annotation.target as any);
      if (region.selector?.spatial) {
        steps.push({
          label: annotation.label || null,
          summary: annotation.summary || null,
          region,
          body: getStepBodies(vault, annotation),
          objectLink: null,
          canvasId: canvas.id,
          annotationId: annotation.id,
          behaviorAnnotationId: annotation.id,
          behavior: annotation.behavior,
          canvasIndex: canvasIndex,
          highlight: null,
          previousCanvasId,
          nextCanvasId,
        });
      }
      continue;
    }

    if (target.type === "Canvas") {
      const target = expandTarget(annotation.target as any);
      if ((getValue(annotation.label) && getValue(annotation.summary)) || target.selector?.spatial) {
        steps.push({
          label: annotation.label || null,
          summary: annotation.summary || null,
          region: expandTarget(annotation.target as any),
          body: getStepBodies(vault, annotation),
          objectLink: null,
          canvasId: canvas.id,
          annotationId: annotation.id,
          behaviorAnnotationId: annotation.id,
          behavior: annotation.behavior,
          canvasIndex: canvasIndex,
          highlight: null,
          previousCanvasId,
          nextCanvasId,
        });
      }
      continue;
    }

    let imageService: null | string = null;
    if (target.body) {
      const [body] = vault.get(target.body);
      const service = body && "service" in body ? body.service?.[0] : undefined;
      if (service) {
        const id = "id" in service ? service.id : "@id" in service ? service["@id"] : null;
        if (typeof id === "string") imageService = id;
      }
    }

    const region = expandTarget(target.target as any);
    const serviceId = imageService ? normalizeImageServiceId(imageService) : null;
    const relatedLinks = serviceId
      ? canvasObjectLinks.filter((link) => normalizeImageServiceId(link.service) === serviceId)
      : [];

    steps.push({
      label: target.label || null,
      summary: target.summary || null,
      region,
      body: [],
      objectLink: relatedLinks[0] || null,
      objectLinks: relatedLinks.length > 1 ? relatedLinks : undefined,
      canvasId: canvas.id,
      annotationId: target.id,
      behaviorAnnotationId: annotation.id,
      behavior: annotation.behavior,
      canvasIndex: canvasIndex,
      highlight: null, // @todo come back to?
      previousCanvasId,
      nextCanvasId,
    });
  }

  // @todo check if this is the right logic.
  if (firstStep) {
    steps.unshift({
      label: canvas.label || null,
      summary: canvas.summary || null,
      region: null,
      objectLink: null,
      canvasId: canvas.id,
      body: [],
      canvasIndex: canvasIndex,
      duration: canvas.duration,
      annotationId: null,
      behaviorAnnotationId: null,
      behavior: [],
      highlight: null,
      previousCanvasId,
      nextCanvasId,
    });
  }

  return steps;
}

export function createExhibitionStore(options: ExhibitionStoreOptions) {
  const {
    vault,
    manifest,
    canvases,
    objectLinks = [],
    timePerSlide = 5000,
    startCanvasIndex = 0,
    initialStep,
    firstStep = false,
    collapseNonLinearTourCanvases = false,
  } = options;

  const selectedCanvases = canvases || manifest?.items || [];

  const allSteps: ExhibitionStep[] = [];
  for (const [index, item] of selectedCanvases.entries()) {
    const canvas = vault.get<CanvasNormalized>(item);
    const previousCanvasId = index > 0 && manifest ? manifest.items[index - 1].id : null;
    const nextCanvasId = manifest && index < manifest.items.length - 1 ? manifest.items[index + 1].id : null;
    if (!canvas) continue;
    const steps = getCanvasTourSteps({
      vault,
      canvas,
      canvasIndex: index,
      objectLinks,
      previousCanvasId,
      nextCanvasId,
      firstStep,
      collapseNonLinearTourCanvases,
    });
    allSteps.push(...steps);
  }

  let startIndex = allSteps.findIndex((step) => step.canvasIndex === startCanvasIndex);
  if (startIndex === -1) {
    startIndex = 0;
  }

  return createStore<ExhibitionStore>((set, get) => {
    let nextFrameTimer: ReturnType<typeof setTimeout> | null = null;
    const play = () => {
      nextTimer();
    };
    const nextTimer = () => {
      if (nextFrameTimer) {
        clearTimeout(nextFrameTimer);
        nextFrameTimer = null;
      }
      const goToNext = () => {
        get().nextStep(true);
      };
      const stepIdx = get().currentStep;
      const step = get().steps[stepIdx];
      if (!step || get().steps.length < 2) return;
      const currentCanvas = vault.get<CanvasNormalized>(step.canvasId);
      const isAudio =
        currentCanvas?.behavior?.includes("audio") ||
        currentCanvas?.items?.some((page) =>
          vault.get(page)?.items?.some((annotation) =>
            vault.get(annotation)?.body?.some((body) => {
              const value = vault.get(body) as any;
              return (value?.type === "SpecificResource" ? vault.get(value.source) : value)?.type === "Sound";
            })
          )
        );
      // Timed audio advances on its ended event, never on the presentation's image timer.
      // This also waits safely when autoplay is blocked or the listener pauses.
      if (isAudio) return;
      const duration = step.duration;
      nextFrameTimer = setTimeout(goToNext, typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration * 1000 : timePerSlide);
    };
    const pause = () => {
      if (nextFrameTimer) {
        clearTimeout(nextFrameTimer);
        nextFrameTimer = null;
      }
    };

    return {
      currentStep: initialStep ?? (startIndex || 0),
      stepVisit: 0,
      steps: allSteps,

      isPlaying: false,
      play() {
        play();
        set({ isPlaying: true });
      },
      pause() {
        pause();
        set({ isPlaying: false });
      },
      playPause() {
        const isPlaying = get().isPlaying;
        if (isPlaying) {
          pause();
        } else {
          play();
        }
        set({ isPlaying: !isPlaying });
      },
      nextStep(loop = false) {
        const currentStep = get().currentStep;
        if (currentStep < get().steps.length - 1) {
          set({ currentStep: currentStep + 1, stepVisit: get().stepVisit + 1 });
        } else {
          if (loop) {
            set({ currentStep: 0, stepVisit: get().stepVisit + 1 });
          }
        }
        if (get().isPlaying) {
          nextTimer();
        }
      },

      previousStep() {
        const currentStep = get().currentStep;
        if (currentStep > 0) {
          if (get().isPlaying) {
            pause();
          }
          set({ currentStep: currentStep - 1, stepVisit: get().stepVisit + 1, isPlaying: false });
        }
      },

      goToStep(step: number) {
        // -1 clears the selection (nothing highlighted).
        if (step >= -1 && step < get().steps.length) {
          set({ currentStep: step, stepVisit: get().stepVisit + 1 });
          if (get().isPlaying) nextTimer();
        }
      },

      goToCanvasIndex(index: number) {
        const stepIndex = get().steps.findIndex((step) => step.canvasIndex === index);
        if (stepIndex !== -1) {
          get().goToStep(stepIndex);
        }
      },
    };
  });
}
