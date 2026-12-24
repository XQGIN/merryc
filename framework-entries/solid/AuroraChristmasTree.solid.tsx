import { createEffect, onMount, onCleanup } from "solid-js";
import { mountAurora } from "../../src/motion-runtime";
import type { AuroraOptions, AuroraInstance } from "../../src/AuroraChristmasTreeEngine.js";

export function AuroraChristmasTree(props: { options?: AuroraOptions }) {
  let host!: HTMLDivElement;
  let app: AuroraInstance | undefined;
  onMount(() => { app = mountAurora(host, props.options); });
  createEffect(() => {
    const options = { ...props.options };
    app?.update(options);
  });
  onCleanup(() => app?.destroy());
  return <div ref={host} style={{ width: "100%", minWidth: 0 }} />;
}
