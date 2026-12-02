import { describe, expect, test } from "bun:test";
import { Vault } from "@iiif/helpers/vault";
import { renderToStaticMarkup } from "react-dom/server";
import { LocaleString } from "react-iiif-vault";
import { describeField, isActiveField, PreviewFieldSelection, PreviewFieldText, previewField, previewMarks, type PreviewSelection } from "../src/components/PreviewFields";
import { getEditableRegions } from "../src/components/shared/AtlasEditTargets";
import { intersect, placeAddButtons, placeCornerButton, placeToolbar, smallest, union, visibleCentre } from "../src/helpers/edit-overlay-layout";
import { getImageDetailItems, getImageDetailSources } from "../src/helpers/image-details";
import { getTextBodyEntries } from "../src/helpers/text-bodies";

const field = { resource: { id: "https://example.org/canvas", type: "Canvas" }, path: "/label" };
const label = { en: ["The exhibition"] };
const selection: PreviewSelection = { enabled: true, outlines: false, active: null, canvasOptions: {}, select: () => {}, chooseOption: () => {} };

function inPreview(children: React.ReactNode, changes: Partial<PreviewSelection> = {}) {
  return renderToStaticMarkup(<PreviewFieldSelection.Provider value={{ ...selection, ...changes }}>{children}</PreviewFieldSelection.Provider>);
}

describe("preview field text", () => {
  const link = <PreviewFieldText as="a" href="#s0" field={field}>{label}</PreviewFieldText>;
  const published = renderToStaticMarkup(<LocaleString as="a" href="#s0">{label}</LocaleString>);

  test("renders exactly as LocaleString when published, or in a preview with editing off", () => {
    expect(renderToStaticMarkup(link)).toBe(published);
    expect(inPreview(link, { enabled: false })).toBe(published);
  });

  test("only adds attributes while editing, so the layout is the published one", () => {
    const html = inPreview(link);
    expect(html.replace(/ data-iiif-[a-z-]+="[^"]*"/g, "")).toBe(published);
    expect(html).toContain("data-iiif-linked");
    expect(html).not.toContain("<button");
  });

  test("leaves blank fields alone, except on surfaces that exist for editing", () => {
    const blank = <PreviewFieldText field={field}>{undefined}</PreviewFieldText>;
    expect(inPreview(blank)).toBe(renderToStaticMarkup(<LocaleString>{undefined}</LocaleString>));
    expect(inPreview(<PreviewFieldText field={field} emptyLabel="Add title">{undefined}</PreviewFieldText>)).toContain(">Add title<");
  });

  test("treats rich text with nothing but a link to click as linked", () => {
    const rich = (value: string) => inPreview(<PreviewFieldText field={field} enableDangerouslySetInnerHTML>{{ en: [value] }}</PreviewFieldText>);
    expect(rich('<p><a href="#a">Source</a></p>')).toContain("data-iiif-linked");
    expect(rich('<p>Read the <a href="#a">source</a></p>')).not.toContain("data-iiif-linked");
  });

  test("marks the field the host is editing", () => {
    const text = <PreviewFieldText field={field}>{label}</PreviewFieldText>;
    expect(inPreview(text)).not.toContain("data-iiif-active");
    expect(inPreview(text, { active: field })).toContain("data-iiif-active");
    expect(inPreview(text, { active: { ...field, path: "/summary" } })).not.toContain("data-iiif-active");
  });

  test("tells alternative images apart", () => {
    const annotation = { resource: { id: "a", type: "Annotation" }, path: "/body" };
    const first = { ...annotation, renderedResource: { id: "one", type: "Image" } };
    expect(isActiveField(first, first)).toBe(true);
    expect(isActiveField(first, { ...annotation, renderedResource: { id: "two", type: "Image" } })).toBe(false);
  });

  test("names fields in plain words", () => {
    expect(describeField(field)).toBe("Slide title");
    expect(describeField({ resource: { id: "m", type: "Manifest" }, path: "/metadata/2/value" })).toBe("Exhibition metadata value");
    expect(describeField({ resource: { id: "b", type: "TextualBody" }, path: "/value" })).toBe("Text");
  });
});

describe("overlay marks", () => {
  const canvas = { id: "c", type: "Canvas", label, summary: { en: [""] } };

  test("offer only blank fields, and nothing unless editing", () => {
    expect(previewMarks(null).missingText(canvas, ["label", "summary"])).toEqual({});
    expect(previewMarks({ ...selection, enabled: false }).missingText(canvas, ["summary"])).toEqual({});
    const offers = JSON.parse((previewMarks(selection).missingText(canvas, ["label", "summary"]) as any)["data-iiif-missing"]);
    expect(offers).toEqual([{ label: "Add summary", field: previewField(canvas, "/summary") }]);
  });

  test("skip actions with nothing to address", () => {
    expect(previewMarks(selection).actions([{ label: "Poster", field: undefined }])).toEqual({});
  });
});

describe("overlay placement", () => {
  const viewport = { width: 1000, height: 800 };

  test("puts toolbars at the top right: above small things, inside large ones", () => {
    expect(placeToolbar({ x: 100, y: 200, width: 200, height: 30 }, viewport)).toEqual({ top: 176, right: 304 });
    expect(placeToolbar({ x: 100, y: 200, width: 400, height: 300 }, viewport)).toEqual({ top: 206, right: 494 });
    expect(placeToolbar({ x: 100, y: 5, width: 200, height: 30 }, viewport).top).toBe(11);
  });

  test("keeps a slide's button in the visible top corner, clear of what is there", () => {
    expect(placeCornerButton({ x: 100, y: -400, width: 600, height: 900 }, viewport, 90, [], 44)).toEqual({ top: 52, right: 692 });
    expect(placeCornerButton({ x: 0, y: 0, width: 1000, height: 500 }, viewport, 90, [{ x: 940, y: 12, width: 44, height: 44 }]).right).toBe(934);
  });

  test("cuts an image down to the block that shows it", () => {
    expect(intersect({ x: -50, y: 0, width: 900, height: 600 }, { x: 10, y: 50, width: 700, height: 500 })).toEqual({ x: 10, y: 50, width: 700, height: 500 });
    expect(intersect({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 20, width: 10, height: 10 })).toEqual({ x: 20, y: 20, width: 0, height: 0 });
  });

  test("stays below a bar fixed to the top of the page", () => {
    expect(placeToolbar({ x: 0, y: -100, width: 600, height: 500 }, viewport, [], 44).top).toBe(46);
    expect(visibleCentre({ x: -200, y: -300, width: 600, height: 500 }, viewport)).toEqual({ x: 200, y: 100 });
  });

  test("keeps clear of a button already in the corner, and inside the window", () => {
    const information = { x: 940, y: 12, width: 44, height: 44 };
    expect(placeToolbar({ x: 0, y: 0, width: 1000, height: 500 }, viewport, [information]).right).toBe(934);
    expect(placeToolbar({ x: 900, y: 300, width: 300, height: 30 }, viewport).right).toBe(996);
  });

  test("places add buttons under a line of text, or in the corner of something large", () => {
    expect(placeAddButtons({ x: 10, y: 20, width: 100, height: 30 }, viewport)).toEqual({ left: 10, top: 54, above: false });
    expect(placeAddButtons({ x: 10, y: 20, width: 500, height: 400 }, viewport)).toEqual({ left: 20, top: 410, above: true });
    expect(placeAddButtons({ x: 10, y: 750, width: 100, height: 40 }, viewport)).toEqual({ left: 10, top: 746, above: true });
    // A tall block of text keeps them underneath, unless there is no room there.
    expect(placeAddButtons({ x: 10, y: 20, width: 300, height: 300 }, viewport, false)).toEqual({ left: 10, top: 324, above: false });
    expect(placeAddButtons({ x: 10, y: 500, width: 300, height: 300 }, viewport, false)).toEqual({ left: 20, top: 790, above: true });
  });

  test("picks the smallest area and covers split rich text", () => {
    const boxes = [{ x: 0, y: 0, width: 50, height: 50 }, { x: 40, y: 40, width: 10, height: 10 }];
    expect(smallest(boxes, (box) => box)).toBe(boxes[1]);
    expect(union(boxes)).toEqual({ x: 0, y: 0, width: 50, height: 50 });
  });
});

describe("editable regions", () => {
  const region = (annotationId: string, spatial: object) => ({ annotationId, selector: { spatial: spatial as any } });
  const images = [{ annotationId: "painting", bounds: { x: 100, y: 100, width: 300, height: 200 } }];

  test("merge tour steps for an image into the image, and skip whole-canvas regions", () => {
    const regions = getEditableRegions(
      [
        region("painting", { x: 100, y: 100, width: 300, height: 200 }),
        region("framing", { x: 101, y: 99, width: 300, height: 201 }),
        region("all", { x: 0, y: 0, width: 800, height: 600 }),
        region("part", { unit: "percent", x: 50, y: 50, width: 25, height: 25 }),
      ],
      images,
      800,
      600,
    );
    expect(regions).toEqual([{ annotationId: "part", bounds: { x: 400, y: 300, width: 200, height: 150 } }]);
  });
});

describe("live viewer data", () => {
  function load() {
    const vault = new Vault();
    vault.loadManifestSync("https://example.org/manifest", {
      id: "https://example.org/manifest",
      type: "Manifest",
      label: { en: ["Manifest"] },
      items: [
        {
          id: "https://example.org/canvas",
          type: "Canvas",
          width: 800,
          height: 600,
          items: [
            {
              id: "https://example.org/page",
              type: "AnnotationPage",
              items: [
                {
                  id: "https://example.org/painting",
                  type: "Annotation",
                  motivation: "painting",
                  target: "https://example.org/canvas",
                  body: { id: "https://example.org/image", type: "Image" },
                },
              ],
            },
          ],
          annotations: [
            {
              id: "https://example.org/comments",
              type: "AnnotationPage",
              items: [
                {
                  id: "https://example.org/comment",
                  type: "Annotation",
                  motivation: "commenting",
                  target: "https://example.org/canvas",
                  body: { id: "https://example.org/text", type: "TextualBody", value: "Hello", language: "en" },
                },
              ],
            },
          ],
        },
      ],
    } as any);
    const canvas = () => vault.get<any>({ id: "https://example.org/canvas", type: "Canvas" });
    const rename = (id: string, type: any) => vault.modifyEntityField({ id, type }, "label", { en: ["Changed"] });
    return { vault, canvas, rename };
  }

  const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((item, index) => item === b[index]);

  // Rebuilding these reset a visitor's zoom on any change to the Vault.
  test("image details only change when their own resources do", () => {
    const { vault, canvas, rename } = load();
    const before = getImageDetailSources(vault, canvas());
    expect(before).toHaveLength(2);

    rename("https://example.org/manifest", "Manifest");
    expect(same(before, getImageDetailSources(vault, canvas()))).toBe(true);

    rename("https://example.org/painting", "Annotation");
    const after = getImageDetailSources(vault, canvas());
    expect(same(before, after)).toBe(false);
    expect(getImageDetailItems(after, "https://example.org/canvas", "Image {index}")[0]!.label).toEqual({ en: ["Changed"] });
  });

  test("text blocks only change when their own resources do", () => {
    const { vault, canvas, rename } = load();
    const before = getTextBodyEntries(vault, canvas().annotations, "en");
    expect(before).toHaveLength(2);

    rename("https://example.org/manifest", "Manifest");
    expect(same(before, getTextBodyEntries(vault, canvas().annotations, "en"))).toBe(true);
  });
});
