import { describe, expect, mock, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import type { Manifest } from "@iiif/presentation-3";
import { renderToStaticMarkup } from "react-dom/server";
import { ManifestContext, VaultProvider } from "react-iiif-vault";
import { ObjectLinks } from "../src/components/shared/ObjectLinks";
import { TableOfContents } from "../src/components/shared/TableOfContents";
import { createExhibitionStore } from "../src/helpers/exhibition-store";
import { scrollElementIntoViewInstantly } from "../src/helpers/instant-scroll";
import { normalizeImageServiceId, type ObjectLink } from "../src/helpers/object-links";

const manifestId = "https://example.org/exhibition";
const imageService = "https://images.example.org/iiif-img/v3/42";
const canvasIds = [`${manifestId}/canvas/1`, `${manifestId}/canvas/2`];
const manifest: Manifest = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: manifestId,
  type: "Manifest",
  label: { en: ["Exhibition"] },
  items: canvasIds.map((id) => ({
    id,
    type: "Canvas",
    label: { en: ["Repeated image"] },
    width: 1000,
    height: 1000,
    items: [{
      id: `${id}/painting`,
      type: "AnnotationPage",
      items: [{
        id: `${id}/photo`,
        type: "Annotation",
        motivation: "painting",
        target: `${id}#xywh=25,25,500,500`,
        body: {
          id: `${imageService}/full/max/0/default.jpg`,
          type: "Image",
          service: [{ id: imageService, type: "ImageService3", profile: "level1" }],
        },
      }],
    }],
    annotations: [{
      id: `${id}/annotations`,
      type: "AnnotationPage",
      items: [{
        id: `${id}/description`,
        type: "Annotation",
        motivation: "commenting",
        target: { type: "SpecificResource", source: { id: `${id}/photo`, type: "Annotation" } },
        body: { type: "TextualBody", value: "Photo details" },
      }],
    }],
  })),
};

const vault = new Vault();
vault.loadManifestSync(manifestId, manifest);

function objectLink(canvasId: string, targetCanvasId: string, service = imageService): ObjectLink {
  return {
    canvasId,
    targetCanvasId,
    service,
    slug: "objects/example",
    component: <a href={`/objects/example?c=${targetCanvasId}`}>View object</a>,
  };
}

describe("Delft object relationships", () => {
  test("matches DLCS thumbnail and version variants symmetrically", () => {
    const canonicalId = "https://images.example.org/iiif-img/42";
    for (const path of ["/iiif-img/v2/42/", "/iiif-img/v3/42", "/thumbs/42", "/thumbs/v3/42"]) {
      expect(normalizeImageServiceId(`https://images.example.org${path}`)).toBe(canonicalId);
    }
    expect(normalizeImageServiceId("https://images.example.org/other/42")).not.toBe(canonicalId);
  });

  test("keeps repeated images scoped to their own canvas and retains distinct target canvases", () => {
    const secondCanvasLink = objectLink(canvasIds[1], "object-second");
    const firstCanvasLink = objectLink(canvasIds[0], "object-first", "https://images.example.org/thumbs/42/");
    const firstCanvasAlternative = objectLink(canvasIds[0], "object-alternative", "https://images.example.org/iiif-img/v2/42");
    const wrongService = objectLink(canvasIds[0], "wrong-service", "https://images.example.org/iiif-img/43");
    const { steps } = createExhibitionStore({
      vault,
      manifest,
      objectLinks: [secondCanvasLink, firstCanvasLink, firstCanvasAlternative, wrongService],
    }).getState();

    expect(steps.map((step) => step.canvasId)).toEqual(canvasIds);
    expect(steps[0].objectLink).toBe(firstCanvasLink);
    expect(steps[0].objectLinks).toEqual([firstCanvasLink, firstCanvasAlternative]);
    expect(steps[1].objectLink).toBe(secondCanvasLink);
    expect(steps[1].objectLinks).toBeUndefined();

    const html = renderToStaticMarkup(<ObjectLinks step={steps[0]} />);
    expect(html).toContain("c=object-first");
    expect(html).toContain("c=object-alternative");
    expect(html).not.toContain("c=object-second");
  });

  test("renders standalone destinations with padding and deduplicates identical destinations", () => {
    const first = objectLink(canvasIds[0], "first");
    const second = objectLink(canvasIds[0], "second");
    const html = renderToStaticMarkup(<ObjectLinks links={[first, first, second]} className="px-8 pb-8" />);
    expect(html).toStartWith('<div class="px-8 pb-8">');
    expect(html.match(/View object/g)).toHaveLength(2);
    expect(renderToStaticMarkup(<ObjectLinks links={[]} className="px-8 pb-8" />)).toBe("");
  });
});

describe("Delft contents navigation", () => {
  test("uses heading fragments for ranges and preserves the canvas fragments used by presentations", () => {
    const items = canvasIds.map((canvasId) => ({ canvasId, label: { en: ["Canvas"] } }));
    const rangeItems = [
      { id: "root", type: "Range" as const, label: { en: ["Heading"] }, canvasId: canvasIds[0], canvasIndex: 0, targetId: "heading", depth: 0 },
      { id: "child", type: "Range" as const, label: { en: ["Nested"] }, canvasId: canvasIds[0], canvasIndex: 0, targetId: "heading-nested", depth: 1 },
    ];
    const html = renderToStaticMarkup(
      <VaultProvider vault={vault}>
        <ManifestContext manifest={manifestId}>
          <TableOfContents items={items} rangeItems={rangeItems} instantNavigation />
          <TableOfContents items={items} enabledCanvasId={canvasIds[1]} />
        </ManifestContext>
      </VaultProvider>,
    );
    expect(html).toContain('href="#heading"');
    expect(html).toContain('href="#heading-nested"');
    expect(html).toContain('href="#s1"');
    expect(html).not.toContain('href="#s0"');
  });

  test("retries against the current target and cancels stale jumps when a new selection is made", () => {
    const savedWindow = globalThis.window;
    const frames = new Map<number, () => void>();
    const timers = new Map<number, () => void>();
    let nextId = 0;
    const defer = (queue: Map<number, () => void>, callback: () => void) => {
      queue.set(++nextId, callback);
      return nextId;
    };
    const flush = (queue: Map<number, () => void>) => {
      const callbacks = Array.from(queue.values());
      queue.clear();
      callbacks.forEach((callback) => callback());
    };
    const original = { isConnected: true, scrollIntoView: mock() };
    const replacement = { isConnected: true, scrollIntoView: mock() };
    const next = { isConnected: true, scrollIntoView: mock() };
    let target = original;
    globalThis.window = {
      requestAnimationFrame: (callback: () => void) => defer(frames, callback),
      cancelAnimationFrame: (id: number) => frames.delete(id),
      setTimeout: (callback: () => void) => defer(timers, callback),
      clearTimeout: (id: number) => timers.delete(id),
    } as unknown as Window & typeof globalThis;

    try {
      scrollElementIntoViewInstantly(() => target as unknown as HTMLElement, { block: "start" }, { frameCount: 1 });
      expect(original.scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "instant" });

      target = replacement;
      flush(frames);
      expect(replacement.scrollIntoView).toHaveBeenCalledTimes(1);
      expect(timers.size).toBe(1);

      scrollElementIntoViewInstantly(next as unknown as HTMLElement, {}, { frameCount: 1 });
      expect(timers.size).toBe(0);
      flush(frames);
      flush(timers);
      expect(next.scrollIntoView).toHaveBeenCalledTimes(3);
      expect(replacement.scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      if (savedWindow === undefined) Reflect.deleteProperty(globalThis, "window");
      else globalThis.window = savedWindow;
    }
  });
});
