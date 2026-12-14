import { expect, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import { renderToStaticMarkup } from "react-dom/server";
import { CanvasContext, VaultProvider } from "react-iiif-vault";
import { InfoBlockContentsInner } from "../src/components/shared/InfoBlockContents";

function render(value: string) {
  const vault = new Vault();
  const id = "https://example.org/credits";
  const canvas = id + "/canvas";
  vault.loadManifestSync(id, {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id, type: "Manifest", label: { en: ["Archive"] },
    items: [{
      id: canvas, type: "Canvas", width: 100, height: 100, items: [],
      annotations: [{
        id: id + "/page", type: "AnnotationPage",
        items: [{
          id: id + "/tag", type: "Annotation", motivation: "tagging", target: canvas,
          body: { type: "TextualBody", format: "text/html", value },
        }],
      }],
    }],
  } as any);
  return renderToStaticMarkup(
    <VaultProvider vault={vault}>
      <CanvasContext canvas={canvas}>
        <InfoBlockContentsInner fallback={<span>Painted credits</span>} />
      </CanvasContext>
    </VaultProvider>
  );
}

test("blank supplementary HTML leaves the painted credits visible", () => {
  for (const value of ["<p></p>", "<p>&nbsp;<br></p>", "  ", "<p>\u200b</p>"]) {
    expect(render(value)).toContain("Painted credits");
  }
});

test("supplementary content takes precedence when present", () => {
  expect(render("<p>Archive notes</p>")).toContain("Archive notes");
  expect(render("<p>Archive notes</p>")).not.toContain("Painted credits");
  expect(render('<img src="https://example.org/image.jpg">')).not.toContain("Painted credits");
});
