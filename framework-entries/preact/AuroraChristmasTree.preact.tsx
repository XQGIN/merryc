import { useEffect, useRef } from "preact/hooks";
import { mountAurora } from "../../src/motion-runtime";
import type { AuroraOptions, AuroraInstance } from "../../src/AuroraChristmasTreeEngine.js";

export function AuroraChristmasTree({ options }: { options?: AuroraOptions }) {
  const host = useRef<HTMLDivElement>(null);
  const app = useRef<AuroraInstance | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const instance = mountAurora(host.current, options);
    app.current = instance;
    return () => { app.current = null; instance.destroy(); };
  }, []);
  useEffect(() => { app.current?.update(options); },
    [options?.height, options?.quality, options?.reducedMotion]);
  return <div ref={host} style={{ width: "100%", minWidth: 0 }} />;
}
