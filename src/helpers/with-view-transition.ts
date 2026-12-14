import { flushSync } from "react-dom";

export function withViewTransition(
  getElement: () => HTMLElement | null,
  update: () => void,
  name: string,
  out = false,
  enabled = false,
) {
  if (!enabled) return update;

  return () => {
    const element = getElement();
    if (!element || typeof document === "undefined" || !document.startViewTransition) {
      update();
      return;
    }

    element.style.viewTransitionName = out ? "" : name;
    const transition = document.startViewTransition(() => {
      flushSync(update);
      element.style.viewTransitionName = out ? name : "";
    });

    transition.finished
      .catch(() => undefined)
      .finally(() => {
        if (element.style.viewTransitionName === name) element.style.viewTransitionName = "";
      });
  };
}
