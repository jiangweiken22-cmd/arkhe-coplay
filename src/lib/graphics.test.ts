import { describe, expect, it } from "vitest";
import { graphicsRequirement } from "@/hooks/useGraphicsCapability";

describe("graphics capability requirements", () => {
  it("only labels explicit WebGPU and WebGL2 engines with those requirements", () => {
    expect(graphicsRequirement("WebGPU")).toBe("webgpu");
    expect(graphicsRequirement("Three.js / WebGL2")).toBe("webgl2");
    expect(graphicsRequirement("webgl 2 custom renderer")).toBe("webgl2");
    expect(graphicsRequirement("Canvas / HTML5")).toBe("html5");
    expect(graphicsRequirement("WebGL")).toBe("html5");
  });
});
