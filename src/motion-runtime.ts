import type {
  AuroraInstance,
  AuroraOptions
} from "./AuroraChristmasTreeEngine.js";

export function mountAurora(
  parent: HTMLElement,
  initial: AuroraOptions = {}
): AuroraInstance {
  const host = parent.ownerDocument.createElement("div");
  host.style.cssText = "display:block;width:100%;min-width:0";
  parent.appendChild(host);

  let active = true;
  let options = { ...initial };
  let instance: AuroraInstance | undefined;

  void import("./AuroraChristmasTreeEngine.js")
    .then(({ createAuroraChristmasTree }) => {
      if (active) instance = createAuroraChristmasTree(host, options);
    })
    .catch(() => {
      if (!active) return;
      const message = parent.ownerDocument.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = "冬夜场景加载失败，请检查资源连接，然后重新打开页面。";
      host.replaceWith(message);
      host.replaceChildren();
      instance = {
        update() {},
        destroy() { message.remove(); }
      };
    });

  return {
    update(next = {}) {
      if (!active) return;
      options = { ...next };
      instance?.update(options);
    },
    destroy() {
      if (!active) return;
      active = false;
      instance?.destroy();
      host.remove();
    }
  };
}
