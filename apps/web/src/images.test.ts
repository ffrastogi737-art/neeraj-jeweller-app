import { describe, expect, it } from "vitest";
import { fitWithin, FULL_PX, THUMB_PX } from "./images";

describe("fitWithin", () => {
  it("scales a large landscape photo to 2048 px on the long side", () => {
    expect(fitWithin(4000, 3000, FULL_PX)).toEqual({ width: 2048, height: 1536 });
  });
  it("scales a portrait photo to a 480 px thumbnail", () => {
    expect(fitWithin(3000, 4000, THUMB_PX)).toEqual({ width: 360, height: 480 });
  });
  it("never enlarges a small photo", () => {
    expect(fitWithin(800, 600, FULL_PX)).toEqual({ width: 800, height: 600 });
  });
});
