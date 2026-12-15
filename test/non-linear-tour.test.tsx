import { expect, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import type { Manifest } from "@iiif/presentation-3";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VaultProvider } from "react-iiif-vault";
import fixture from "../public/mock-non-linear-tour.json";
import { NonLinearTourPanel } from "../src/components/shared/NonLinearTourCanvas";
import { createExhibitionStore } from "../src/helpers/exhibition-store";

const vault = new Vault();
vault.loadManifestSync(fixture.id, structuredClone(fixture) as Manifest);
const canvas = vault.get(fixture.items.find((item) => item.behavior?.includes("non-linear-tour"))!.id);
const { steps } = createExhibitionStore({ vault, canvases: [canvas], objectLinks: [], firstStep: false }).getState();

function panel(currentStep: number, stepCount = 3, showNavigation?: boolean) {
  return renderToStaticMarkup(
    <VaultProvider vault={vault}>
      <NonLinearTourPanel
        canvas={canvas}
        step={steps[currentStep]}
        currentStep={currentStep}
        stepCount={stepCount}
        showNavigation={showNavigation}
        goToStep={() => {}}
        panelRef={createRef<HTMLElement>()}
      />
    </VaultProvider>
  );
}

test("tour arrows disable only the direction beyond the first or last marker", () => {
  for (const index of [0, 1, 2]) {
    const markup = panel(index);
    const buttons = markup.match(/<button [^>]*aria-label="(?:Previous|Next) tour stop"[^>]*>/g) || [];
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain("Previous tour stop");
    expect(buttons[0].includes(" disabled=")).toBe(index === 0);
    expect(buttons[1].includes(" disabled=")).toBe(index === 2);
  }
});

test("hidden navigation and single-marker tours keep only the close button", () => {
  for (const markup of [panel(1, 3, false), panel(0, 1)]) {
    expect(markup).toContain("Close tour stop");
    expect(markup).not.toMatch(/(Previous|Next) tour stop/);
  }
});
