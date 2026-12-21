// Scroll halus ke elemen target dengan jarak aman dari header
/**
 * Smoothly scrolls the window to an element with a cubic ease-in-out glide,
 * leaving breathing room below the sticky header. Respects prefers-reduced-motion.
 */
export function smoothScrollToElement(
  el: HTMLElement | null | undefined,
  topOffset = 92,
): void {
  if (!el || typeof window === 'undefined') {
    return;
  }

  const prefersReduced = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  const targetY = Math.max(
    0,
    el.getBoundingClientRect().top + window.scrollY - topOffset,
  );

  if (prefersReduced) {
    window.scrollTo({ top: targetY, behavior: 'auto' });
    return;
  }

  const startY = window.scrollY;
  const distance = targetY - startY;
  if (Math.abs(distance) < 2) {
    return;
  }

  const duration = Math.min(620, Math.max(360, Math.abs(distance) * 0.7));
  const startTime = performance.now();

  const step = (now: number) => {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    window.scrollTo({
      top: startY + distance * eased,
      behavior: 'instant' as ScrollBehavior,
    });
    if (t < 1) {
      window.requestAnimationFrame(step);
    }
  };

  window.requestAnimationFrame(step);
}

// Tunggu form tampil lalu scroll halus dan fokuskan inputnya
/**
 * Waits for newly rendered inline forms to mount, then smoothly scrolls
 * to the target container and optionally focuses an input without jumping.
 */
export function scrollToFormAndFocus(
  getEl: () => HTMLElement | null | undefined,
  focusElementId?: string,
  topOffset = 92,
): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      smoothScrollToElement(getEl(), topOffset);
      if (focusElementId) {
        const input = document.getElementById(focusElementId);
        if (input instanceof HTMLElement) {
          input.focus({ preventScroll: true });
        }
      }
    });
  });
}
