'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

// Daftar ekspresi mood yang bisa ditampilkan maskot Oyen
export type OyenMood =
  | 'curious'
  | 'derp'
  | 'cover-eyes'
  | 'celebrate'
  | 'begging'
  | 'shocked'
  | 'scanner'
  | 'waving'
  | 'alert'
  | 'sleepy';

// Kumpulan celotehan acak saat maskot Oyen dielus/diklik
const PET_QUIPS = [
  'Meow~ talangi sek, tapi bayaren rek!',
  'Hehe, ojo lali dicatet ben gak lali!',
  'Senggol dikit langsung meong~',
  'Utangmu lunas durung, rek?',
  'Makan bareng enak, split bill-e kudu adil!',
  'Kucing oren gak pernah salah hitung rupiah!',
];

interface OyenMascotProps {
  mood?: OyenMood;
  size?: number;
  speech?: string;
  trackCursor?: boolean;
  interactive?: boolean;
  className?: string;
  bubblePosition?: 'top' | 'right' | 'bottom';
}

// Maskot kucing oren pixel interaktif dengan mata ikut kursor
/**
 * Oyen: BayarenRek!'s goofy pixel-art orange tabby mascot.
 * Built on a crisp 28x28 pixel grid (`shapeRendering="crispEdges"`) with
 * `#1E293B` Soft Neubrutalism outlines, oversized expressive eyes that track
 * the pointer in discrete pixel steps, wagging tail, and interactive petting.
 */
export function OyenMascot({
  mood = 'curious',
  size = 104,
  speech,
  trackCursor = true,
  interactive = true,
  className = '',
  bubblePosition = 'top',
}: OyenMascotProps) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLButtonElement>(null);

  const [pupilOffset, setPupilOffset] = useState({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [petCount, setPetCount] = useState(0);
  const [isPetted, setIsPetted] = useState(false);

  const effectiveMood: OyenMood = isPetted ? 'derp' : mood;
  const shouldTrack =
    trackCursor &&
    !reducedMotion &&
    effectiveMood !== 'cover-eyes' &&
    effectiveMood !== 'sleepy' &&
    effectiveMood !== 'celebrate';

  // Gerakkan pupil mata Oyen mengikuti posisi kursor mouse
  // Smooth discrete pixel eye tracking following the user's cursor.
  useEffect(() => {
    if (!shouldTrack) {
      setPupilOffset({ x: 0, y: 0 });
      return;
    }

    const handleMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const maxX = 1.4;
      const maxY = 1.1;
      const clampedScale = Math.min(1, dist / 140);
      // Snap to 0.5-pixel steps so eyes keep a charming pixel-art feel.
      const nx = Math.round(((dx / dist) * maxX * clampedScale) * 2) / 2;
      const ny = Math.round(((dy / dist) * maxY * clampedScale) * 2) / 2;
      setPupilOffset({ x: nx, y: ny });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [shouldTrack]);

  // Animasi kedip mata berkala biar Oyen terasa hidup
  // Occasional natural pixel blink.
  useEffect(() => {
    if (
      reducedMotion ||
      effectiveMood === 'sleepy' ||
      effectiveMood === 'cover-eyes'
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setIsBlinking(true);
      window.setTimeout(() => setIsBlinking(false), 150);
    }, 4200);

    return () => window.clearInterval(interval);
  }, [reducedMotion, effectiveMood]);

  // Reaksi loncat dan ganti dialog saat Oyen diklik/dielus
  const handlePet = () => {
    if (!interactive) return;
    setPetCount((c) => c + 1);
    setIsPetted(true);
    window.setTimeout(() => setIsPetted(false), 1200);
  };

  const activeSpeech =
    petCount > 0 ? PET_QUIPS[(petCount - 1) % PET_QUIPS.length] : speech;

  const isDerp = effectiveMood === 'derp';
  const isCover = effectiveMood === 'cover-eyes';
  const isCelebrate = effectiveMood === 'celebrate';
  const isShocked = effectiveMood === 'shocked' || effectiveMood === 'begging';
  const isScanner = effectiveMood === 'scanner';
  const isWaving = effectiveMood === 'waving';
  const isAlert = effectiveMood === 'alert';
  const isSleepy = effectiveMood === 'sleepy';

  // Goofy cross-eyed offset in derp mode, otherwise cursor-tracking offset.
  const leftPupilX = isDerp ? 9.5 : 8.5 + pupilOffset.x;
  const leftPupilY = isDerp ? 10.5 : 10 + pupilOffset.y;
  const rightPupilX = isDerp ? 15.5 : 16.5 + pupilOffset.x;
  const rightPupilY = isDerp ? 10.5 : 10 + pupilOffset.y;

  const wrapperLayout =
    bubblePosition === 'right'
      ? 'flex-row items-center gap-3'
      : bubblePosition === 'bottom'
        ? 'flex-col-reverse items-center gap-2'
        : 'flex-col items-center gap-2';

  return (
    <div className={`inline-flex ${wrapperLayout} ${className}`}>
      {activeSpeech ? (
        <motion.div
          key={activeSpeech}
          initial={reducedMotion ? false : { opacity: 0, y: 4, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="relative px-3 py-1.5 rounded-xl bg-white border-2 border-ink shadow-brutal-sm text-xs font-extrabold text-ink max-w-[230px] text-center leading-snug"
        >
          {activeSpeech}
        </motion.div>
      ) : null}

      <motion.button
        ref={containerRef}
        type="button"
        onClick={handlePet}
        disabled={!interactive}
        aria-label="Sapa Oyen, maskot kucing oren BayarenRek!"
        title={interactive ? 'Klik buat nyapa Oyen, rek!' : undefined}
        animate={
          reducedMotion
            ? undefined
            : isPetted
              ? { y: [0, -10, 0], rotate: [0, -5, 5, 0] }
              : isCelebrate
                ? { y: [0, -6, 0] }
                : { y: [0, -2, 0] }
        }
        transition={
          reducedMotion
            ? undefined
            : isPetted
              ? { duration: 0.45 }
              : isCelebrate
                ? { repeat: Infinity, duration: 0.85, ease: 'easeInOut' }
                : { repeat: Infinity, duration: 2.6, ease: 'easeInOut' }
        }
        whileHover={reducedMotion || !interactive ? undefined : { scale: 1.06 }}
        whileTap={reducedMotion || !interactive ? undefined : { scale: 0.94 }}
        className={`relative shrink-0 bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-2xl ${
          interactive ? 'cursor-pointer' : 'cursor-default'
        }`}
        style={{ width: size, height: size }}
      >
        <svg
          viewBox="0 0 28 28"
          width={size}
          height={size}
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="overflow-visible drop-shadow-[2px_2px_0px_#1E293B]"
        >
          {/* Palette: Ink #1E293B, Orange #F97316, Light Orange #FB923C, Tabby Stripe #C2410C, White #FFFFFF, Pink #FDA4AF, Nose #FB7185 */}

          {/* === WAGGING PIXEL TAIL (right side, orange striped + white tip) === */}
          <motion.g
            style={{ transformOrigin: '21px 23px' }}
            animate={
              reducedMotion
                ? undefined
                : isSleepy
                  ? { rotate: [0, 3, 0] }
                  : { rotate: [-6, 10, -6] }
            }
            transition={
              reducedMotion
                ? undefined
                : { repeat: Infinity, duration: isCelebrate ? 0.55 : 1.7, ease: 'easeInOut' }
            }
          >
            {/* Tail outline */}
            <rect x="21" y="21" width="3" height="4" fill="#1E293B" />
            <rect x="22" y="18" width="4" height="6" fill="#1E293B" />
            <rect x="23" y="16" width="4" height="4" fill="#1E293B" />
            {/* Tail fill + stripes + white tip */}
            <rect x="22" y="22" width="2" height="2" fill="#F97316" />
            <rect x="23" y="19" width="2" height="4" fill="#F97316" />
            <rect x="23" y="20" width="2" height="1" fill="#C2410C" />
            <rect x="24" y="17" width="2" height="2" fill="#FFFFFF" />
          </motion.g>

          {/* === BODY SILHOUETTE & TABBY FILL === */}
          <rect x="6" y="17" width="16" height="9" fill="#1E293B" />
          <rect x="5" y="19" width="18" height="6" fill="#1E293B" />
          <rect x="7" y="18" width="14" height="7" fill="#F97316" />
          <rect x="6" y="20" width="16" height="4" fill="#F97316" />

          {/* Body side tabby stripes */}
          <rect x="6" y="20" width="2" height="1" fill="#C2410C" />
          <rect x="6" y="22" width="2" height="1" fill="#C2410C" />
          <rect x="20" y="20" width="2" height="1" fill="#C2410C" />
          <rect x="20" y="22" width="2" height="1" fill="#C2410C" />

          {/* Fluffy white chest bib (signature reference detail!) */}
          <rect x="11" y="18" width="6" height="5" fill="#FFFFFF" />
          <rect x="10" y="19" width="8" height="3" fill="#FFFFFF" />

          {/* Seated white pixel paws + toe lines */}
          <rect x="7" y="24" width="4" height="2" fill="#FFFFFF" />
          <rect x="8" y="25" width="1" height="1" fill="#1E293B" />
          <rect x="17" y="24" width="4" height="2" fill="#FFFFFF" />
          <rect x="19" y="25" width="1" height="1" fill="#1E293B" />
          {/* Bottom ink border */}
          <rect x="6" y="26" width="16" height="1" fill="#1E293B" />

          {/* === EARS (tall pixel ears with pink inner triangles) === */}
          {/* Left ear */}
          <rect x="6" y="2" width="2" height="5" fill="#1E293B" />
          <rect x="7" y="3" width="3" height="4" fill="#1E293B" />
          <rect x="8" y="4" width="3" height="3" fill="#1E293B" />
          <rect x="7" y="4" width="2" height="3" fill="#F97316" />
          <rect x="7" y="5" width="2" height="2" fill="#FDA4AF" />

          {/* Right ear */}
          <rect x="20" y="2" width="2" height="5" fill="#1E293B" />
          <rect x="18" y="3" width="3" height="4" fill="#1E293B" />
          <rect x="17" y="4" width="3" height="3" fill="#1E293B" />
          <rect x="19" y="4" width="2" height="3" fill="#F97316" />
          <rect x="19" y="5" width="2" height="2" fill="#FDA4AF" />

          {/* === HEAD SILHOUETTE (chunky cute pixel head) === */}
          <rect x="6" y="6" width="16" height="11" fill="#1E293B" />
          <rect x="5" y="7" width="18" height="9" fill="#1E293B" />
          <rect x="7" y="7" width="14" height="9" fill="#F97316" />
          <rect x="6" y="8" width="16" height="7" fill="#FB923C" />

          {/* Forehead tabby "M" stripes */}
          <rect x="12" y="7" width="1" height="2" fill="#C2410C" />
          <rect x="15" y="7" width="1" height="2" fill="#C2410C" />
          <rect x="13" y="7" width="2" height="1" fill="#C2410C" />
          {/* Cheek tabby whiskers/stripes */}
          <rect x="6" y="13" width="2" height="1" fill="#C2410C" />
          <rect x="20" y="13" width="2" height="1" fill="#C2410C" />

          {/* White muzzle & chin */}
          <rect x="10" y="13" width="8" height="3" fill="#FFFFFF" />
          <rect x="11" y="12" width="6" height="2" fill="#FFFFFF" />

          {/* Cute pink pixel nose & goofy cat mouth */}
          <rect x="13" y="13" width="2" height="1" fill="#FB7185" />
          <rect x="13" y="14" width="2" height="1" fill="#1E293B" />
          <rect x="12" y="15" width="1" height="1" fill="#1E293B" />
          <rect x="15" y="15" width="1" height="1" fill="#1E293B" />

          {/* Goofy pink blep tongue in derp / waving / celebrate mode! */}
          {isDerp || isCelebrate ? (
            <>
              <rect x="13" y="15" width="2" height="2" fill="#FB7185" />
              <rect x="13" y="17" width="2" height="1" fill="#1E293B" />
            </>
          ) : null}

          {/* Shocked / begging open "o" mouth */}
          {isShocked ? (
            <>
              <rect x="13" y="14" width="2" height="2" fill="#1E293B" />
              <rect x="13" y="15" width="2" height="1" fill="#FB7185" />
            </>
          ) : null}

          {/* === HUGE GOOFY PIXEL EYES === */}
          {isSleepy ? (
            /* Snoozing pixel eyes (-_-) */
            <>
              <rect x="7" y="11" width="5" height="1" fill="#1E293B" />
              <rect x="16" y="11" width="5" height="1" fill="#1E293B" />
            </>
          ) : isBlinking && !isCover && !isShocked ? (
            /* Blink frame (^ ^) */
            <>
              <rect x="7" y="11" width="5" height="1" fill="#1E293B" />
              <rect x="16" y="11" width="5" height="1" fill="#1E293B" />
            </>
          ) : (
            /* Giant white goofy sclera (5x4 pixels each!) */
            <>
              {/* Left giant eye white */}
              <rect x="7" y="9" width="5" height="4" fill="#FFFFFF" />
              <rect x="7" y="8" width="5" height="1" fill="#1E293B" />
              {/* Right giant eye white */}
              <rect x="16" y="9" width="5" height="4" fill="#FFFFFF" />
              <rect x="16" y="8" width="5" height="1" fill="#1E293B" />

              {isCelebrate ? (
                /* Butter-yellow star/sparkle eyes! */
                <>
                  <rect x="8" y="9" width="3" height="3" fill="#1E293B" />
                  <rect x="9" y="10" width="1" height="1" fill="#FDE047" />
                  <rect x="17" y="9" width="3" height="3" fill="#1E293B" />
                  <rect x="18" y="10" width="1" height="1" fill="#FDE047" />
                </>
              ) : isShocked ? (
                /* Tiny pinpoint shocked pupils inside HUGE eyes! */
                <>
                  <rect x={9 + pupilOffset.x * 0.6} y={10.5 + pupilOffset.y * 0.5} width="1.5" height="1.5" fill="#1E293B" />
                  <rect x={18 + pupilOffset.x * 0.6} y={10.5 + pupilOffset.y * 0.5} width="1.5" height="1.5" fill="#1E293B" />
                </>
              ) : (
                /* Moving cursor-tracking pupils with goofy catchlights */
                <>
                  <rect x={leftPupilX} y={leftPupilY} width="2.5" height="2.5" fill="#1E293B" />
                  <rect x={leftPupilX} y={leftPupilY} width="1" height="1" fill="#FFFFFF" />

                  <rect x={rightPupilX} y={rightPupilY} width="2.5" height="2.5" fill="#1E293B" />
                  <rect x={rightPupilX} y={rightPupilY} width="1" height="1" fill="#FFFFFF" />
                </>
              )}
            </>
          )}

          {/* === SCANNER VISOR GLASSES (OCR / Settings) === */}
          {isScanner ? (
            <g>
              <rect x="6" y="8" width="7" height="5" fill="#38BDF8" fillOpacity="0.45" />
              <rect x="15" y="8" width="7" height="5" fill="#A3E635" fillOpacity="0.45" />
              <rect x="6" y="8" width="7" height="1" fill="#1E293B" />
              <rect x="6" y="12" width="7" height="1" fill="#1E293B" />
              <rect x="6" y="8" width="1" height="5" fill="#1E293B" />
              <rect x="12" y="8" width="1" height="5" fill="#1E293B" />
              <rect x="13" y="10" width="2" height="1" fill="#1E293B" />
              <rect x="15" y="8" width="7" height="1" fill="#1E293B" />
              <rect x="15" y="12" width="7" height="1" fill="#1E293B" />
              <rect x="15" y="8" width="1" height="5" fill="#1E293B" />
              <rect x="21" y="8" width="1" height="5" fill="#1E293B" />
            </g>
          ) : null}

          {/* === COVER-EYES PAWS (raised over eyes when typing password!) === */}
          {isCover ? (
            <motion.g
              initial={reducedMotion ? false : { y: 6, opacity: 0.7 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.18 }}
            >
              {/* Left raised paw covering left eye */}
              <rect x="6" y="8" width="6" height="6" fill="#1E293B" />
              <rect x="7" y="9" width="4" height="4" fill="#FFFFFF" />
              <rect x="8" y="9" width="1" height="1" fill="#FDA4AF" />
              {/* Right raised paw slightly lower so Oyen cheekily peeks! */}
              <rect x="16" y="9" width="6" height="5" fill="#1E293B" />
              <rect x="17" y="10" width="4" height="3" fill="#FFFFFF" />
              <rect x="19" y="10" width="1" height="1" fill="#FDA4AF" />
            </motion.g>
          ) : null}

          {/* === WAVING PAW (Friends / Groups / Register) === */}
          {isWaving ? (
            <motion.g
              style={{ transformOrigin: '6px 19px' }}
              animate={reducedMotion ? undefined : { rotate: [-12, 18, -12] }}
              transition={
                reducedMotion
                  ? undefined
                  : { repeat: Infinity, duration: 0.85, ease: 'easeInOut' }
              }
            >
              <rect x="1" y="13" width="5" height="5" fill="#1E293B" />
              <rect x="2" y="14" width="3" height="3" fill="#FFFFFF" />
              <rect x="3" y="14" width="1" height="1" fill="#FDA4AF" />
            </motion.g>
          ) : null}

          {/* === FLOATING ACCENTS (Alert !, Sleepy zZz, Celebrate Sparkles, Begging Coin) === */}
          {isAlert ? (
            <motion.g
              animate={reducedMotion ? undefined : { y: [0, -2, 0] }}
              transition={
                reducedMotion
                  ? undefined
                  : { repeat: Infinity, duration: 0.7, ease: 'easeInOut' }
              }
            >
              <rect x="12" y="0" width="4" height="5" fill="#1E293B" />
              <rect x="13" y="1" width="2" height="2" fill="#FB7185" />
              <rect x="13" y="4" width="2" height="1" fill="#FDE047" />
            </motion.g>
          ) : null}

          {isSleepy ? (
            <motion.g
              animate={reducedMotion ? undefined : { y: [0, -2, 0], opacity: [0.6, 1, 0.6] }}
              transition={
                reducedMotion
                  ? undefined
                  : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' }
              }
            >
              <rect x="22" y="3" width="4" height="1" fill="#1E293B" />
              <rect x="24" y="4" width="1" height="1" fill="#1E293B" />
              <rect x="23" y="5" width="1" height="1" fill="#1E293B" />
              <rect x="22" y="6" width="4" height="1" fill="#1E293B" />
            </motion.g>
          ) : null}

          {isCelebrate ? (
            <motion.g
              animate={reducedMotion ? undefined : { scale: [0.9, 1.15, 0.9] }}
              style={{ transformOrigin: '14px 4px' }}
              transition={
                reducedMotion
                  ? undefined
                  : { repeat: Infinity, duration: 0.9, ease: 'easeInOut' }
              }
            >
              <rect x="2" y="4" width="2" height="2" fill="#FDE047" />
              <rect x="24" y="5" width="2" height="2" fill="#A3E635" />
              <rect x="13" y="1" width="2" height="2" fill="#4ADE80" />
            </motion.g>
          ) : null}

          {effectiveMood === 'begging' ? (
            <motion.g
              animate={reducedMotion ? undefined : { y: [0, -2, 0] }}
              transition={
                reducedMotion
                  ? undefined
                  : { repeat: Infinity, duration: 1.1, ease: 'easeInOut' }
              }
            >
              {/* Floating pixel gold coin */}
              <rect x="1" y="5" width="5" height="5" fill="#1E293B" />
              <rect x="2" y="6" width="3" height="3" fill="#FDE047" />
              <rect x="3" y="7" width="1" height="1" fill="#FBBF24" />
            </motion.g>
          ) : null}
        </svg>
      </motion.button>
    </div>
  );
}

// Ikon kepala Oyen ukuran mini untuk logo navbar
/**
 * Compact 28px pixel-art Oyen head badge for navbar branding and inline icons.
 */
export function OyenMiniIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 18 18"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Ears */}
      <rect x="2" y="1" width="3" height="4" fill="#1E293B" />
      <rect x="3" y="2" width="2" height="3" fill="#F97316" />
      <rect x="3" y="3" width="1" height="2" fill="#FDA4AF" />

      <rect x="13" y="1" width="3" height="4" fill="#1E293B" />
      <rect x="13" y="2" width="2" height="3" fill="#F97316" />
      <rect x="14" y="3" width="1" height="2" fill="#FDA4AF" />

      {/* Head */}
      <rect x="2" y="4" width="14" height="11" fill="#1E293B" />
      <rect x="1" y="5" width="16" height="9" fill="#1E293B" />
      <rect x="3" y="5" width="12" height="9" fill="#F97316" />
      <rect x="2" y="6" width="14" height="7" fill="#FB923C" />

      {/* Forehead stripe */}
      <rect x="8" y="5" width="2" height="2" fill="#C2410C" />

      {/* Huge goofy eyes */}
      <rect x="3" y="7" width="4" height="3" fill="#FFFFFF" />
      <rect x="5" y="8" width="2" height="2" fill="#1E293B" />
      <rect x="5" y="8" width="1" height="1" fill="#FFFFFF" />

      <rect x="11" y="7" width="4" height="3" fill="#FFFFFF" />
      <rect x="11" y="8" width="2" height="2" fill="#1E293B" />
      <rect x="11" y="8" width="1" height="1" fill="#FFFFFF" />

      {/* White muzzle + nose + mini blep */}
      <rect x="6" y="11" width="6" height="3" fill="#FFFFFF" />
      <rect x="8" y="11" width="2" height="1" fill="#FB7185" />
      <rect x="8" y="12" width="2" height="1" fill="#1E293B" />
      <rect x="8" y="13" width="2" height="1" fill="#FB7185" />
    </svg>
  );
}
