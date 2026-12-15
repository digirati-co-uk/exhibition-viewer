import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import fixture from "../public/slideshow-qa/kitchen-sink.json";
import { DelftPresentation } from "../src/DelftPresentation";

test("still slides with autoplay durations render their splash and editorial content", () => {
  const manifest = { ...fixture, items: fixture.items.slice(0, 2) };
  const html = renderToStaticMarkup(<DelftPresentation manifest={manifest as any} />);
  expect(html).toContain("Generated slideshow QA material");
  expect(html).toContain("End of the long editorial summary.");
});
