import { useEffect, useRef } from "react";
import { mountAurora } from "./motion-runtime";
import type { AuroraInstance, AuroraOptions } from "./AuroraChristmasTreeEngine.js";

export interface AuroraChristmasTreeProps {
  options?: AuroraOptions;
  className?: string;
}

export function AuroraChristmasTree({
  options,
  className
}: AuroraChristmasTreeProps) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<AuroraInstance | null>(null);
  const latest = useRef(options);

  useEffect(() => {
    latest.current = options;
    instance.current?.update(options);
  }, [options?.height, options?.quality, options?.reducedMotion]);

  useEffect(() => {
    if (!host.current) return;
    const app = mountAurora(host.current, latest.current);
    instance.current = app;
    return () => {
      instance.current = null;
      app.destroy();
    };
  }, []);

  return <div ref={host} className={className} style={{ width: "100%", minWidth: 0 }} />;
}

export default AuroraChristmasTree;
