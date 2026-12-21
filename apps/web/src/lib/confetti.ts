import confetti from 'canvas-confetti';
import { prefersReducedMotion } from './format';

// Animasi konfeti saat tagihan dikonfirmasi lunas
/**
 * Triggers celebratory confetti when a settlement is confirmed (LUNAS).
 * Automatically skipped if the user prefers reduced motion.
 */
export function triggerLunasConfetti(): void {
  if (prefersReducedMotion()) {
    return;
  }

  confetti({
    particleCount: 75,
    spread: 65,
    origin: { y: 0.65 },
    colors: ['#FDE047', '#A3E635', '#4ADE80', '#38BDF8', '#FBBF24'],
  });
}
