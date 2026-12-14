let cancelPendingScroll: (() => void) | undefined;

export function scrollElementIntoViewInstantly(
  target: HTMLElement | (() => HTMLElement | null),
  options: ScrollIntoViewOptions = {},
  { frameCount = 8, settleDelayMs = 250 }: { frameCount?: number; settleDelayMs?: number } = {},
) {
  cancelPendingScroll?.();

  let frame = 0;
  let settleTimer = 0;
  cancelPendingScroll = () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(settleTimer);
  };

  const scroll = () => {
    const element = typeof target === "function" ? target() : target;
    if (element?.isConnected) {
      element.scrollIntoView({ ...options, behavior: "instant" });
    }
  };

  // Dialog focus restoration and scroll lock release can move the page after the initial jump.
  const retry = (framesLeft: number) => {
    if (framesLeft > 0) {
      frame = window.requestAnimationFrame(() => {
        scroll();
        retry(framesLeft - 1);
      });
    } else {
      settleTimer = window.setTimeout(() => {
        cancelPendingScroll = undefined;
        scroll();
      }, settleDelayMs);
    }
  };

  scroll();
  retry(frameCount);
}
