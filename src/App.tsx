import { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AuroraChristmasTree } from "./AuroraChristmasTree";
import { fetchSaying, SayingError, type Saying } from "./api/saying";

type SayingState =
  | { status: "loading" }
  | { status: "ready"; item: Saying }
  | { status: "error"; message: string };

export default function App() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [state, setState] = useState<SayingState>({ status: "loading" });
  const requestId = useRef(0);

  // 卡片每次需要新语录时由引擎调用：打开页面、打开卡片、「换一句」、重播
  const load = useCallback((element: HTMLElement) => {
    const id = ++requestId.current;
    setSlot(element);
    setState({ status: "loading" });
    fetchSaying({ mode: "random" })
      .then(({ item }) => {
        if (id === requestId.current) setState({ status: "ready", item });
      })
      .catch((err: unknown) => {
        if (id !== requestId.current) return;
        setState({
          status: "error",
          message: err instanceof SayingError ? err.message : "请稍后重试。",
        });
      });
  }, []);

  const options = useMemo(() => ({ onWish: load }), [load]);

  const text =
    state.status === "loading"
      ? "正在加载语录…"
      : state.status === "ready"
        ? state.item.content
        : `语录加载失败：${state.message}`;

  return (
    <>
      <AuroraChristmasTree options={options} />
      {slot && createPortal(text, slot)}
    </>
  );
}
