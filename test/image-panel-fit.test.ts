import { expect, test } from "bun:test";
import { shouldCoverPanel } from "../src/helpers/exhibition";

test("theme cover fits the whole multi-image canvas while respecting explicit cover", () => {
  expect(shouldCoverPanel(["w-12", "h-4", "multi-image"], true)).toBe(false);
  expect(shouldCoverPanel(["multi-image", "cover"], true)).toBe(true);
  expect(shouldCoverPanel(["multi-image", "image-cover"], false)).toBe(true);
  expect(shouldCoverPanel(["image"], true)).toBe(true);
  expect(shouldCoverPanel(["image"], false)).toBe(false);
});
