import { expect, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasContext, ManifestContext, VaultProvider } from "react-iiif-vault";
import { CanvasPreviewBlock } from "../src/components/CanvasPreviewBlock";
import { sketchfabEmbed } from "../src/helpers/sketchfab";
import { getThemePreset } from "../src/theme/exhibition-theme";
import { ExhibitionThemeProvider } from "../src/theme/exhibition-theme-context";

const id = "https://example.org/irrigation";
const model = {
  id: "https://sketchfab.com/models/507dd34aec0147f9951a12d48d439f9f/embed",
  type: "Model",
  format: "text/html",
} as const;

test("only accepts Sketchfab model players, without arbitrary parameters", () => {
  expect(sketchfabEmbed({ ...model, id: model.id + "?autostart=1" })).toBe(model.id);
  expect(sketchfabEmbed({ ...model, id: model.id.replace(".com", ".com.example.org") })).toBeUndefined();
  expect(sketchfabEmbed({ ...model, type: "Image" })).toBeUndefined();
  expect(sketchfabEmbed({ ...model, format: "model/gltf+json" })).toBeUndefined();
});

test("a Romijn Weir placeholder renders its poster without loading the third-party player inline", () => {
  const vault = new Vault();
  const canvas = id + "/weir";
  const poster = id + "/poster.jpg";
  vault.loadManifestSync(id, {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id, type: "Manifest", label: { en: ["Irrigation"] },
    items: [{
      id: canvas, type: "Canvas", width: 1920, height: 1080,
      label: { en: ["Animation of a Romijn Weir"] }, behavior: ["placeholder"],
      rendering: [model], thumbnail: [{ id: poster, type: "Image" }], items: [],
    }],
  });
  const html = renderToStaticMarkup(
    <VaultProvider vault={vault}>
      <ManifestContext manifest={id}>
        <ExhibitionThemeProvider theme={getThemePreset("delft")}>
          <CanvasContext canvas={canvas}><CanvasPreviewBlock index={0} /></CanvasContext>
        </ExhibitionThemeProvider>
      </ManifestContext>
    </VaultProvider>,
  );
  expect(html).toContain(`src="${poster}"`);
  expect(html).not.toContain("<iframe");
});
