import { describe, expect, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import type { Manifest } from "@iiif/presentation-3";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasContext, ManifestContext, VaultProvider } from "react-iiif-vault";
import { ImageBlock } from "../src/components/exhibition/ImageBlock";
import { TableOfContentsHeader } from "../src/components/shared/TableOfContentsHeader";
import { createExhibitionStore } from "../src/helpers/exhibition-store";
import { type ExhibitionThemePreset, getThemePreset } from "../src/theme/exhibition-theme";
import { ExhibitionThemeProvider } from "../src/theme/exhibition-theme-context";

const manifestId = "https://example.org/parity";
const canvasId = `${manifestId}/canvas/1`;
const manifest: Manifest = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: manifestId,
  type: "Manifest",
  label: { en: ["Exhibition"] },
  items: [
    {
      id: canvasId,
      type: "Canvas",
      label: { en: ["Image"] },
      summary: { en: ["Beside the image"] },
      behavior: ["left"],
      width: 1000,
      height: 1000,
      items: [{ id: `${canvasId}/painting`, type: "AnnotationPage", items: [] }],
      annotations: [
        {
          id: `${canvasId}/annotations`,
          type: "AnnotationPage",
          items: [1, 2].map((n) => ({
            id: `${canvasId}/note/${n}`,
            type: "Annotation" as const,
            motivation: "commenting",
            label: { en: [`Note ${n}`] },
            target: `${canvasId}#xywh=${n * 10},10,100,100`,
          })),
        },
      ],
    },
  ],
};

const vault = new Vault();
vault.loadManifestSync(manifestId, manifest);
const canvas = vault.get<any>(canvasId);

function render(preset: ExhibitionThemePreset, children: React.ReactNode) {
  return renderToStaticMarkup(
    <VaultProvider vault={vault}>
      <ManifestContext manifest={manifestId}>
        <ExhibitionThemeProvider theme={getThemePreset(preset)}>
          <CanvasContext canvas={canvasId}>{children}</CanvasContext>
        </ExhibitionThemeProvider>
      </ManifestContext>
    </VaultProvider>,
  );
}

describe("image details popup", () => {
  const popupStore = () => createExhibitionStore({ vault, canvases: [canvas], initialStep: -1 });

  test("opens with no annotation selected", () => {
    const state = popupStore().getState();
    expect(state.steps).toHaveLength(2);
    expect(state.currentStep).toBe(-1);
  });

  test("closing clears the selection, so reopening does not restore it", () => {
    const store = popupStore();
    store.getState().goToStep(1);
    store.getState().goToStep(-1);
    expect(store.getState().currentStep).toBe(-1);
    store.getState().goToStep(-2);
    expect(store.getState().currentStep).toBe(-1);
    store.getState().nextStep();
    expect(store.getState().currentStep).toBe(0);
  });

  test("tour and presentation stores still start on their first step", () => {
    expect(createExhibitionStore({ vault, canvases: [canvas] }).getState().currentStep).toBe(0);
  });
});

describe("Delft-only presentation", () => {
  const imageBlock = <ImageBlock canvas={canvas} index={0} objectLinks={[]} />;

  test("makes the text beside an image open its popup", () => {
    expect(render("delft", imageBlock)).toContain("exhibition-summary-click-target");
    expect(render("minimal", imageBlock)).not.toContain("exhibition-summary-click-target");
    expect(render("delft", <ImageBlock canvas={canvas} index={0} disablePopup />)).not.toContain(
      "exhibition-summary-click-target",
    );
  });

  test("uses the title-only header", () => {
    const header = <TableOfContentsHeader label={manifest.label} content={{ exhibition: "Exhibition kicker" }} />;
    expect(render("delft", header)).not.toContain("Exhibition kicker");
    expect(render("delft", header)).toContain("font-medium");
    expect(render("minimal", header)).toContain("Exhibition kicker");
  });
});
