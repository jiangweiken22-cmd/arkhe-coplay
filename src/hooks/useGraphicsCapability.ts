import { useEffect, useState } from "react";

type GpuNavigator = Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } };
export type GraphicsRequirement = "webgpu" | "webgl2" | "html5";

export function graphicsRequirement(engine: string): GraphicsRequirement {
  if (/webgpu/i.test(engine)) return "webgpu";
  if (/webgl\s*2/i.test(engine)) return "webgl2";
  return "html5";
}

export function useGraphicsCapability() {
  const [capability, setCapability] = useState({ checked: false, webgpu: false, webgl2: false });
  useEffect(() => {
    let active = true;
    let webgl2 = false;
    try { webgl2 = Boolean(document.createElement("canvas").getContext("webgl2")); } catch { webgl2 = false; }
    const gpu = (navigator as GpuNavigator).gpu;
    const adapter = gpu ? gpu.requestAdapter().then(value => Boolean(value)).catch(() => false) : Promise.resolve(false);
    void adapter.then(webgpu => { if (active) setCapability({ checked: true, webgpu, webgl2 }); });
    return () => { active = false; };
  }, []);
  return capability;
}
