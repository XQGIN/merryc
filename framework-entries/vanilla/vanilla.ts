import { mountAurora } from "../../src/motion-runtime";
import type { AuroraOptions } from "../../src/AuroraChristmasTreeEngine.js";

export function mountChristmasPage(element: HTMLElement, options?: AuroraOptions) {
  const scene = mountAurora(element, options);
  return {
    setOptions: scene.update,
    unmount: scene.destroy
  };
}
