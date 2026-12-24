export interface AuroraOptions {
  /** 数字为 CSS 像素，也可传入 "70svh"、"min(800px, 100svh)" 等。 */
  height?: number | string;
  /** 不传时使用 prefers-reduced-motion。 */
  reducedMotion?: boolean;
  quality?: "standard" | "ultra";
  /** 需要新语录时调用（打开页面、打开卡片、「换一句」、重播），参数是卡片里显示语录的元素；传入后不再生成内置祝福。 */
  onWish?: (element: HTMLElement) => void;
}

export interface AuroraInstance {
  update(options?: AuroraOptions): void;
  destroy(): void;
}

export function createAuroraChristmasTree(
  host: HTMLElement,
  options?: AuroraOptions
): AuroraInstance;
