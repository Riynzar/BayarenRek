'use client';

import type { SVGProps } from 'react';

export interface PixelIconProps extends SVGProps<SVGSVGElement> {
  className?: string;
}

// Palet warna pixel art khas maskot Oyen & UI BayarenRek!
const INK = '#1E293B';
const ORANGE = '#F97316';
const ORANGE_LT = '#FB923C';
const ORANGE_DK = '#C2410C';
const BUTTER = '#FDE047';
const LIME = '#A3E635';
const SKY = '#38BDF8';
const CORAL = '#FB7185';
const PINK = '#FDA4AF';
const WHITE = '#FFFFFF';
const SLATE = '#CBD5E1';

// Kanvas SVG pixel art 20x20 untuk ikon fitur utama
function Svg20({
  className = 'w-5 h-5',
  children,
  ...rest
}: PixelIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </svg>
  );
}

// Kanvas SVG pixel art 16x16 untuk kontrol UI ringkas
function Svg16({
  className = 'w-4 h-4',
  children,
  ...rest
}: PixelIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </svg>
  );
}

// Stempel kepala Oyen 12x10 yang dipakai ulang di banyak ikon
/**
 * Reusable 12x10 compact pixel Oyen head stamp (ears + goofy big eyes + pink nose).
 * Placed at (dx, dy) inside a 20x20 icon so Oyen is always unmistakable!
 */
function OyenHeadStamp({
  dx = 4,
  dy = 1,
  fur = ORANGE,
  furLight = ORANGE_LT,
  mood = 'normal',
}: {
  dx?: number | string;
  dy?: number | string;
  fur?: string;
  furLight?: string;
  mood?: 'normal' | 'happy' | 'shocked' | 'sleepy' | 'visor';
}) {
  return (
    <g transform={`translate(${dx} ${dy})`}>
      {/* Ears */}
      <rect x="1" y="0" width="3" height="3" fill={INK} />
      <rect x="2" y="1" width="1" height="2" fill={PINK} />
      <rect x="8" y="0" width="3" height="3" fill={INK} />
      <rect x="9" y="1" width="1" height="2" fill={PINK} />

      {/* Head outline + orange fill */}
      <rect x="1" y="2" width="10" height="8" fill={INK} />
      <rect x="0" y="3" width="12" height="6" fill={INK} />
      <rect x="2" y="3" width="8" height="6" fill={fur} />
      <rect x="1" y="4" width="10" height="4" fill={furLight} />

      {/* Tabby forehead stripe */}
      <rect x="5" y="3" width="2" height="1" fill={ORANGE_DK} />

      {/* Eyes */}
      {mood === 'sleepy' ? (
        <>
          <rect x="2" y="5" width="3" height="1" fill={INK} />
          <rect x="7" y="5" width="3" height="1" fill={INK} />
        </>
      ) : mood === 'happy' ? (
        <>
          <rect x="2" y="4" width="3" height="2" fill={WHITE} />
          <rect x="3" y="4" width="2" height="2" fill={INK} />
          <rect x="3" y="4" width="1" height="1" fill={BUTTER} />
          <rect x="7" y="4" width="3" height="2" fill={WHITE} />
          <rect x="7" y="4" width="2" height="2" fill={INK} />
          <rect x="8" y="4" width="1" height="1" fill={BUTTER} />
        </>
      ) : mood === 'shocked' ? (
        <>
          <rect x="2" y="4" width="3" height="3" fill={WHITE} />
          <rect x="3" y="5" width="1" height="1" fill={INK} />
          <rect x="7" y="4" width="3" height="3" fill={WHITE} />
          <rect x="8" y="5" width="1" height="1" fill={INK} />
        </>
      ) : (
        <>
          {/* Classic giant goofy Oyen eyes */}
          <rect x="2" y="4" width="3" height="3" fill={WHITE} />
          <rect x="3" y="5" width="2" height="2" fill={INK} />
          <rect x="3" y="5" width="1" height="1" fill={WHITE} />
          <rect x="7" y="4" width="3" height="3" fill={WHITE} />
          <rect x="7" y="5" width="2" height="2" fill={INK} />
          <rect x="7" y="5" width="1" height="1" fill={WHITE} />
        </>
      )}

      {/* Optional scanner visor */}
      {mood === 'visor' ? (
        <>
          <rect x="1" y="4" width="5" height="3" fill={SKY} fillOpacity="0.55" />
          <rect x="6" y="4" width="5" height="3" fill={LIME} fillOpacity="0.55" />
          <rect x="1" y="4" width="10" height="1" fill={INK} />
        </>
      ) : null}

      {/* White muzzle + pink nose */}
      <rect x="4" y="7" width="4" height="2" fill={WHITE} />
      <rect x="5" y="7" width="2" height="1" fill={CORAL} />
      <rect x="5" y="8" width="2" height="1" fill={INK} />
    </g>
  );
}

// Stempel wajah Oyen versi mini 10x8 untuk ruang sempit
/**
 * Tiny 10x8 Oyen face for compact corners or multi-Oyen scenes.
 */
function MiniOyenStamp({
  dx = 0,
  dy = 0,
  fur = ORANGE_LT,
}: {
  dx?: number | string;
  dy?: number | string;
  fur?: string;
}) {
  return (
    <g transform={`translate(${dx} ${dy})`}>
      <rect x="1" y="0" width="2" height="2" fill={INK} />
      <rect x="7" y="0" width="2" height="2" fill={INK} />
      <rect x="1" y="1" width="8" height="7" fill={INK} />
      <rect x="0" y="2" width="10" height="5" fill={INK} />
      <rect x="2" y="2" width="6" height="5" fill={fur} />
      <rect x="1" y="3" width="8" height="3" fill={fur} />
      <rect x="2" y="3" width="2" height="2" fill={WHITE} />
      <rect x="3" y="4" width="1" height="1" fill={INK} />
      <rect x="6" y="3" width="2" height="2" fill={WHITE} />
      <rect x="6" y="4" width="1" height="1" fill={INK} />
      <rect x="4" y="5" width="2" height="2" fill={WHITE} />
      <rect x="4" y="5" width="2" height="1" fill={CORAL} />
    </g>
  );
}

/* ============================================================================
 * OYEN-THEMED PIXEL-ART ICONS (20x20 grid — Oyen inside every feature icon!)
 * ========================================================================== */

// Kelompok ikon navigasi utama & manajemen pengguna
export function PixelDashboard(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Top tiles */}
      <rect x="1" y="1" width="8" height="7" fill={INK} />
      <rect x="2" y="2" width="6" height="5" fill={BUTTER} />
      <rect x="11" y="1" width="8" height="7" fill={INK} />
      <rect x="12" y="2" width="6" height="5" fill={LIME} />
      {/* Bottom left sky tile */}
      <rect x="1" y="10" width="7" height="8" fill={INK} />
      <rect x="2" y="11" width="5" height="6" fill={SKY} />
      {/* Oyen popping out bottom-right! */}
      <OyenHeadStamp dx="7" dy="9" mood="happy" />
    </Svg20>
  );
}

export function PixelUsers(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Back buddy Oyen (butter fur) */}
      <MiniOyenStamp dx="9" dy="1" fur={BUTTER} />
      <rect x="10" y="9" width="8" height="6" fill={INK} />
      <rect x="11" y="10" width="6" height="4" fill={SKY} />
      {/* Front main Oyen */}
      <OyenHeadStamp dx="1" dy="3" />
      <rect x="2" y="13" width="10" height="6" fill={INK} />
      <rect x="3" y="14" width="8" height="4" fill={BUTTER} />
      <rect x="5" y="14" width="4" height="3" fill={WHITE} />
    </Svg20>
  );
}

export function PixelUserPlus(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="1" dy="2" />
      <rect x="2" y="12" width="10" height="6" fill={INK} />
      <rect x="3" y="13" width="8" height="4" fill={SKY} />
      <rect x="5" y="13" width="4" height="3" fill={WHITE} />
      {/* Bold lime + badge */}
      <rect x="14" y="6" width="3" height="9" fill={INK} />
      <rect x="11" y="9" width="9" height="3" fill={INK} />
      <rect x="15" y="7" width="1" height="7" fill={LIME} />
      <rect x="12" y="10" width="7" height="1" fill={LIME} />
    </Svg20>
  );
}

export function PixelUserCheck(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="1" dy="2" mood="happy" />
      <rect x="2" y="12" width="10" height="6" fill={INK} />
      <rect x="3" y="13" width="8" height="4" fill={LIME} />
      <rect x="12" y="10" width="7" height="7" fill={INK} />
      <rect x="13" y="11" width="5" height="5" fill={LIME} />
      <rect x="14" y="13" width="1" height="2" fill={INK} />
      <rect x="15" y="14" width="1" height="1" fill={INK} />
      <rect x="16" y="12" width="1" height="2" fill={INK} />
    </Svg20>
  );
}

export function PixelUserMinus(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="1" dy="2" mood="shocked" />
      <rect x="2" y="12" width="10" height="6" fill={INK} />
      <rect x="3" y="13" width="8" height="4" fill={SLATE} />
      <rect x="11" y="10" width="8" height="4" fill={INK} />
      <rect x="12" y="11" width="6" height="2" fill={CORAL} />
    </Svg20>
  );
}

export function PixelUserX(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="1" dy="2" mood="shocked" />
      <rect x="2" y="12" width="10" height="6" fill={INK} />
      <rect x="3" y="13" width="8" height="4" fill={CORAL} />
      <rect x="12" y="9" width="7" height="7" fill={INK} />
      <rect x="13" y="10" width="5" height="5" fill={CORAL} />
      <rect x="14" y="11" width="1" height="1" fill={WHITE} />
      <rect x="16" y="11" width="1" height="1" fill={WHITE} />
      <rect x="15" y="12" width="1" height="1" fill={WHITE} />
      <rect x="14" y="13" width="1" height="1" fill={WHITE} />
      <rect x="16" y="13" width="1" height="1" fill={WHITE} />
    </Svg20>
  );
}

// Kelompok ikon dompet, nota, notifikasi & kalender
export function PixelWallet(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen peeking out of the wallet! */}
      <OyenHeadStamp dx="4" dy="0" />
      {/* Chunky pixel wallet + golden clasp */}
      <rect x="1" y="8" width="17" height="11" fill={INK} />
      <rect x="2" y="9" width="15" height="9" fill={ORANGE_DK} />
      <rect x="2" y="9" width="15" height="2" fill={ORANGE} />
      {/* Little white paws resting on wallet rim */}
      <rect x="3" y="8" width="3" height="2" fill={WHITE} />
      <rect x="13" y="8" width="3" height="2" fill={WHITE} />
      {/* Gold coin clasp */}
      <rect x="12" y="12" width="7" height="5" fill={INK} />
      <rect x="13" y="13" width="5" height="3" fill={BUTTER} />
      <rect x="14" y="14" width="1" height="1" fill={INK} />
    </Svg20>
  );
}

export function PixelReceipt(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen peeking over the top of a receipt */}
      <OyenHeadStamp dx="4" dy="0" />
      {/* Jagged white paper receipt */}
      <rect x="2" y="8" width="16" height="10" fill={INK} />
      <rect x="3" y="9" width="14" height="8" fill={WHITE} />
      <rect x="2" y="18" width="3" height="1" fill={INK} />
      <rect x="7" y="18" width="3" height="1" fill={INK} />
      <rect x="12" y="18" width="3" height="1" fill={INK} />
      <rect x="16" y="18" width="2" height="1" fill={INK} />
      {/* White paws holding the receipt */}
      <rect x="3" y="8" width="3" height="2" fill={WHITE} />
      <rect x="14" y="8" width="3" height="2" fill={WHITE} />
      {/* Printed receipt lines + butter total */}
      <rect x="5" y="11" width="6" height="1" fill={SLATE} />
      <rect x="12" y="11" width="3" height="1" fill={INK} />
      <rect x="5" y="13" width="6" height="1" fill={SLATE} />
      <rect x="12" y="13" width="3" height="1" fill={INK} />
      <rect x="5" y="15" width="10" height="2" fill={BUTTER} />
    </Svg20>
  );
}

export function PixelSparkles(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Sparkly stars around happy Oyen! */}
      <rect x="1" y="2" width="3" height="1" fill={BUTTER} />
      <rect x="2" y="1" width="1" height="3" fill={BUTTER} />
      <rect x="16" y="3" width="3" height="1" fill={LIME} />
      <rect x="17" y="2" width="1" height="3" fill={LIME} />
      <rect x="15" y="15" width="3" height="1" fill={BUTTER} />
      <rect x="16" y="14" width="1" height="3" fill={BUTTER} />
      <OyenHeadStamp dx="4" dy="5" mood="happy" />
    </Svg20>
  );
}

export function PixelBell(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen peeking above golden cat collar bell */}
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="4" y="9" width="12" height="7" fill={INK} />
      <rect x="3" y="14" width="14" height="3" fill={INK} />
      <rect x="5" y="10" width="10" height="5" fill={BUTTER} />
      <rect x="4" y="15" width="12" height="1" fill={BUTTER} />
      <rect x="6" y="11" width="2" height="2" fill={WHITE} />
      <rect x="8" y="17" width="4" height="2" fill={INK} />
      <rect x="9" y="17" width="2" height="1" fill={ORANGE} />
    </Svg20>
  );
}

export function PixelBellRing(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Sound waves */}
      <rect x="1" y="4" width="1" height="4" fill={ORANGE} />
      <rect x="2" y="3" width="1" height="2" fill={BUTTER} />
      <rect x="18" y="4" width="1" height="4" fill={ORANGE} />
      <rect x="17" y="3" width="1" height="2" fill={BUTTER} />
      <OyenHeadStamp dx="4" dy="0" mood="happy" />
      <rect x="4" y="9" width="12" height="7" fill={INK} />
      <rect x="3" y="14" width="14" height="3" fill={INK} />
      <rect x="5" y="10" width="10" height="5" fill={BUTTER} />
      <rect x="8" y="17" width="4" height="2" fill={INK} />
      <rect x="9" y="17" width="2" height="1" fill={CORAL} />
    </Svg20>
  );
}

export function PixelBellOff(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="4" dy="0" mood="sleepy" />
      <rect x="4" y="9" width="12" height="7" fill={INK} />
      <rect x="5" y="10" width="10" height="5" fill={SLATE} />
      {/* Coral mute slash */}
      <rect x="2" y="2" width="2" height="2" fill={CORAL} />
      <rect x="5" y="5" width="2" height="2" fill={CORAL} />
      <rect x="8" y="8" width="2" height="2" fill={CORAL} />
      <rect x="11" y="11" width="2" height="2" fill={CORAL} />
      <rect x="14" y="14" width="2" height="2" fill={CORAL} />
    </Svg20>
  );
}

export function PixelCalendar(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen peeking over the calendar! */}
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="2" y="8" width="16" height="11" fill={INK} />
      <rect x="3" y="9" width="14" height="3" fill={CORAL} />
      <rect x="3" y="12" width="14" height="6" fill={WHITE} />
      {/* Paws on calendar top */}
      <rect x="3" y="8" width="3" height="2" fill={WHITE} />
      <rect x="14" y="8" width="3" height="2" fill={WHITE} />
      {/* Date squares */}
      <rect x="5" y="13" width="2" height="2" fill={INK} />
      <rect x="9" y="13" width="2" height="2" fill={BUTTER} />
      <rect x="13" y="13" width="2" height="2" fill={LIME} />
      <rect x="5" y="16" width="2" height="1" fill={SLATE} />
      <rect x="9" y="16" width="2" height="1" fill={SLATE} />
      <rect x="13" y="16" width="2" height="1" fill={SLATE} />
    </Svg20>
  );
}

// Kelompok ikon kamera, scanner OCR, admin & perisai keamanan
export function PixelCamera(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Photographer Oyen peeking behind retro camera! */}
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="1" y="8" width="18" height="11" fill={INK} />
      <rect x="2" y="9" width="16" height="9" fill={WHITE} />
      <rect x="14" y="10" width="3" height="2" fill={CORAL} />
      {/* Big shiny sky lens */}
      <rect x="6" y="10" width="7" height="7" fill={INK} />
      <rect x="7" y="11" width="5" height="5" fill={SKY} />
      <rect x="8" y="12" width="2" height="2" fill={WHITE} />
    </Svg20>
  );
}

export function PixelScan(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Scan corner brackets */}
      <rect x="1" y="1" width="4" height="2" fill={INK} />
      <rect x="1" y="1" width="2" height="4" fill={INK} />
      <rect x="15" y="1" width="4" height="2" fill={INK} />
      <rect x="17" y="1" width="2" height="4" fill={INK} />
      <rect x="1" y="17" width="4" height="2" fill={INK} />
      <rect x="1" y="15" width="2" height="4" fill={INK} />
      <rect x="15" y="17" width="4" height="2" fill={INK} />
      <rect x="17" y="15" width="2" height="4" fill={INK} />
      {/* Oyen wearing scanner visor! */}
      <OyenHeadStamp dx="4" dy="3" mood="visor" />
      {/* Glowing lime scan laser */}
      <rect x="1" y="14" width="18" height="2" fill={INK} />
      <rect x="2" y="14" width="16" height="1" fill={LIME} />
    </Svg20>
  );
}

export function PixelCrown(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Gleaming pixel gold crown ON Oyen's head! */}
      <rect x="4" y="1" width="2" height="6" fill={INK} />
      <rect x="9" y="0" width="2" height="6" fill={INK} />
      <rect x="14" y="1" width="2" height="6" fill={INK} />
      <rect x="4" y="3" width="12" height="5" fill={INK} />
      <rect x="5" y="2" width="1" height="4" fill={BUTTER} />
      <rect x="9" y="1" width="2" height="5" fill={BUTTER} />
      <rect x="14" y="2" width="1" height="4" fill={BUTTER} />
      <rect x="5" y="4" width="10" height="3" fill={BUTTER} />
      <rect x="9" y="5" width="2" height="1" fill={CORAL} />
      {/* Royal Oyen wearing the crown */}
      <OyenHeadStamp dx="4" dy="8" mood="happy" />
    </Svg20>
  );
}

export function PixelShield(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Admin Shield crest with Oyen face right in the center! */}
      <rect x="2" y="1" width="16" height="12" fill={INK} />
      <rect x="4" y="13" width="12" height="3" fill={INK} />
      <rect x="6" y="16" width="8" height="2" fill={INK} />
      <rect x="8" y="18" width="4" height="1" fill={INK} />
      <rect x="3" y="2" width="7" height="11" fill={SKY} />
      <rect x="10" y="2" width="7" height="11" fill={BUTTER} />
      <rect x="5" y="13" width="5" height="2" fill={SKY} />
      <rect x="10" y="13" width="5" height="2" fill={BUTTER} />
      <rect x="7" y="15" width="6" height="2" fill={BUTTER} />
      <MiniOyenStamp dx="5" dy="4" fur={ORANGE} />
    </Svg20>
  );
}

export function PixelShieldCheck(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <rect x="2" y="1" width="16" height="12" fill={INK} />
      <rect x="4" y="13" width="12" height="3" fill={INK} />
      <rect x="6" y="16" width="8" height="2" fill={INK} />
      <rect x="3" y="2" width="14" height="11" fill={LIME} />
      <rect x="5" y="13" width="10" height="2" fill={LIME} />
      <MiniOyenStamp dx="5" dy="3" fur={ORANGE} />
      <rect x="7" y="13" width="2" height="2" fill={INK} />
      <rect x="9" y="14" width="2" height="2" fill={INK} />
      <rect x="11" y="12" width="2" height="2" fill={INK} />
    </Svg20>
  );
}

export function PixelShieldAlert(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <rect x="2" y="1" width="16" height="12" fill={INK} />
      <rect x="4" y="13" width="12" height="3" fill={INK} />
      <rect x="6" y="16" width="8" height="2" fill={INK} />
      <rect x="3" y="2" width="14" height="11" fill={CORAL} />
      <rect x="5" y="13" width="10" height="2" fill={CORAL} />
      <MiniOyenStamp dx="5" dy="4" fur={BUTTER} />
    </Svg20>
  );
}

export function PixelShieldOff(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <rect x="2" y="1" width="16" height="12" fill={INK} />
      <rect x="4" y="13" width="12" height="3" fill={INK} />
      <rect x="3" y="2" width="14" height="11" fill={SLATE} />
      <MiniOyenStamp dx="5" dy="4" fur={ORANGE_LT} />
      <rect x="2" y="2" width="2" height="2" fill={CORAL} />
      <rect x="6" y="6" width="2" height="2" fill={CORAL} />
      <rect x="10" y="10" width="2" height="2" fill={CORAL} />
      <rect x="14" y="14" width="2" height="2" fill={CORAL} />
    </Svg20>
  );
}

// Kelompok ikon surat, pengaturan, media & aksi transaksi
export function PixelMail(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="1" y="8" width="18" height="11" fill={INK} />
      <rect x="2" y="9" width="16" height="9" fill={WHITE} />
      <rect x="2" y="10" width="3" height="2" fill={INK} />
      <rect x="5" y="12" width="3" height="2" fill={INK} />
      <rect x="8" y="13" width="4" height="2" fill={INK} />
      <rect x="12" y="12" width="3" height="2" fill={INK} />
      <rect x="15" y="10" width="3" height="2" fill={INK} />
      <rect x="9" y="13" width="2" height="2" fill={CORAL} />
    </Svg20>
  );
}

export function PixelMailOpen(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen popping right out of an open invitation envelope! */}
      <OyenHeadStamp dx="4" dy="0" mood="happy" />
      <rect x="1" y="9" width="18" height="10" fill={INK} />
      <rect x="2" y="10" width="16" height="8" fill={BUTTER} />
      <rect x="3" y="9" width="3" height="2" fill={WHITE} />
      <rect x="14" y="9" width="3" height="2" fill={WHITE} />
      <rect x="2" y="11" width="4" height="2" fill={INK} />
      <rect x="14" y="11" width="4" height="2" fill={INK} />
      <rect x="6" y="13" width="8" height="2" fill={INK} />
      <rect x="9" y="13" width="2" height="2" fill={LIME} />
    </Svg20>
  );
}

export function PixelKey(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="1" dy="1" />
      {/* Gleaming golden key held underneath */}
      <rect x="2" y="11" width="6" height="6" fill={INK} />
      <rect x="3" y="12" width="4" height="4" fill={BUTTER} />
      <rect x="4" y="13" width="2" height="2" fill={INK} />
      <rect x="8" y="12" width="11" height="4" fill={INK} />
      <rect x="8" y="13" width="10" height="2" fill={BUTTER} />
      <rect x="13" y="16" width="2" height="3" fill={INK} />
      <rect x="17" y="16" width="2" height="3" fill={INK} />
      <rect x="17" y="16" width="1" height="2" fill={BUTTER} />
    </Svg20>
  );
}

export function PixelSettings(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Chunky pixel gear framing Oyen's face! */}
      <rect x="7" y="1" width="6" height="18" fill={INK} />
      <rect x="1" y="7" width="18" height="6" fill={INK} />
      <rect x="3" y="3" width="14" height="14" fill={INK} />
      <rect x="8" y="2" width="4" height="16" fill={SLATE} />
      <rect x="2" y="8" width="16" height="4" fill={SLATE} />
      <rect x="4" y="4" width="12" height="12" fill={SKY} />
      <MiniOyenStamp dx="5" dy="6" fur={ORANGE} />
    </Svg20>
  );
}

export function PixelImage(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Polaroid picture of Oyen! */}
      <rect x="1" y="2" width="18" height="16" fill={INK} />
      <rect x="2" y="3" width="16" height="14" fill={WHITE} />
      <rect x="3" y="4" width="14" height="10" fill={SKY} />
      <MiniOyenStamp dx="5" dy="5" fur={ORANGE} />
      <rect x="3" y="12" width="14" height="2" fill={LIME} />
    </Svg20>
  );
}

export function PixelImagePlus(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <rect x="1" y="4" width="15" height="14" fill={INK} />
      <rect x="2" y="5" width="13" height="12" fill={SKY} />
      <MiniOyenStamp dx="3" dy="7" fur={ORANGE} />
      <rect x="13" y="1" width="3" height="9" fill={INK} />
      <rect x="10" y="4" width="9" height="3" fill={INK} />
      <rect x="14" y="2" width="1" height="7" fill={LIME} />
      <rect x="11" y="5" width="7" height="1" fill={LIME} />
    </Svg20>
  );
}

export function PixelEdit(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <MiniOyenStamp dx="1" dy="1" fur={ORANGE_LT} />
      {/* Bold pixel yellow pencil */}
      <rect x="13" y="3" width="5" height="5" fill={INK} />
      <rect x="14" y="4" width="3" height="3" fill={CORAL} />
      <rect x="10" y="6" width="5" height="5" fill={INK} />
      <rect x="11" y="7" width="3" height="3" fill={BUTTER} />
      <rect x="7" y="9" width="5" height="5" fill={INK} />
      <rect x="8" y="10" width="3" height="3" fill={BUTTER} />
      <rect x="4" y="12" width="5" height="5" fill={INK} />
      <rect x="5" y="13" width="3" height="3" fill={WHITE} />
      <rect x="3" y="16" width="2" height="2" fill={INK} />
    </Svg20>
  );
}

export function PixelTrash(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <rect x="6" y="1" width="8" height="2" fill={INK} />
      <rect x="2" y="3" width="16" height="3" fill={INK} />
      <rect x="3" y="4" width="14" height="1" fill={SLATE} />
      <rect x="4" y="6" width="12" height="13" fill={INK} />
      <rect x="5" y="6" width="10" height="12" fill={CORAL} />
      <rect x="7" y="8" width="2" height="8" fill={INK} />
      <rect x="11" y="8" width="2" height="8" fill={INK} />
    </Svg20>
  );
}

export function PixelSave(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Retro floppy disk with mini Oyen sticker! */}
      <rect x="1" y="1" width="16" height="18" fill={INK} />
      <rect x="17" y="3" width="2" height="16" fill={INK} />
      <rect x="2" y="2" width="15" height="16" fill={SKY} />
      <rect x="16" y="4" width="2" height="14" fill={SKY} />
      <rect x="5" y="2" width="9" height="5" fill={WHITE} />
      <rect x="10" y="3" width="2" height="3" fill={INK} />
      <rect x="4" y="8" width="12" height="10" fill={BUTTER} />
      <MiniOyenStamp dx="5" dy="9" fur={ORANGE} />
    </Svg20>
  );
}

export function PixelClock(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen ears on top of butter clock! */}
      <rect x="3" y="1" width="3" height="3" fill={INK} />
      <rect x="4" y="2" width="1" height="2" fill={ORANGE} />
      <rect x="14" y="1" width="3" height="3" fill={INK} />
      <rect x="15" y="2" width="1" height="2" fill={ORANGE} />
      <rect x="4" y="3" width="12" height="16" fill={INK} />
      <rect x="2" y="5" width="16" height="12" fill={INK} />
      <rect x="5" y="4" width="10" height="14" fill={BUTTER} />
      <rect x="3" y="6" width="14" height="10" fill={BUTTER} />
      <rect x="5" y="6" width="10" height="10" fill={WHITE} />
      <rect x="9" y="7" width="2" height="5" fill={INK} />
      <rect x="9" y="10" width="5" height="2" fill={ORANGE} />
    </Svg20>
  );
}

export function PixelAlertTriangle(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Shocked Oyen peeking above warning triangle! */}
      <OyenHeadStamp dx="4" dy="0" mood="shocked" />
      <rect x="7" y="9" width="6" height="2" fill={INK} />
      <rect x="5" y="11" width="10" height="2" fill={INK} />
      <rect x="3" y="13" width="14" height="2" fill={INK} />
      <rect x="1" y="15" width="18" height="4" fill={INK} />
      <rect x="6" y="11" width="8" height="2" fill={BUTTER} />
      <rect x="4" y="13" width="12" height="2" fill={BUTTER} />
      <rect x="2" y="15" width="16" height="3" fill={BUTTER} />
      <rect x="9" y="11" width="2" height="4" fill={INK} />
      <rect x="9" y="16" width="2" height="2" fill={INK} />
    </Svg20>
  );
}

export function PixelCheckCircle(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Happy Oyen inside a lime OK badge */}
      <rect x="4" y="1" width="12" height="18" fill={INK} />
      <rect x="1" y="4" width="18" height="12" fill={INK} />
      <rect x="2" y="2" width="16" height="16" fill={INK} />
      <rect x="4" y="2" width="12" height="16" fill={LIME} />
      <rect x="2" y="4" width="16" height="12" fill={LIME} />
      <MiniOyenStamp dx="5" dy="3" fur={ORANGE} />
      {/* Bold check beneath Oyen */}
      <rect x="6" y="13" width="2" height="2" fill={INK} />
      <rect x="8" y="14" width="2" height="2" fill={INK} />
      <rect x="10" y="12" width="2" height="2" fill={INK} />
      <rect x="12" y="11" width="2" height="2" fill={INK} />
    </Svg20>
  );
}

export function PixelOffset(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen peeking above opposing swap arrows */}
      <OyenHeadStamp dx="4" dy="0" mood="happy" />
      <rect x="2" y="10" width="12" height="3" fill={INK} />
      <rect x="12" y="9" width="3" height="5" fill={INK} />
      <rect x="3" y="11" width="11" height="1" fill={LIME} />
      <rect x="6" y="15" width="12" height="3" fill={INK} />
      <rect x="5" y="14" width="3" height="5" fill={INK} />
      <rect x="6" y="16" width="11" height="1" fill={SKY} />
    </Svg20>
  );
}

export function PixelSearch(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Detective magnifying glass with Oyen peering right through! */}
      <rect x="3" y="1" width="9" height="2" fill={INK} />
      <rect x="1" y="3" width="2" height="9" fill={INK} />
      <rect x="12" y="3" width="2" height="9" fill={INK} />
      <rect x="3" y="12" width="9" height="2" fill={INK} />
      <rect x="3" y="3" width="9" height="9" fill={SKY} />
      <MiniOyenStamp dx="3" dy="4" fur={ORANGE} />
      <rect x="12" y="12" width="3" height="3" fill={INK} />
      <rect x="14" y="14" width="3" height="3" fill={INK} />
      <rect x="16" y="16" width="3" height="3" fill={INK} />
      <rect x="14" y="14" width="2" height="2" fill={ORANGE} />
      <rect x="16" y="16" width="2" height="2" fill={BUTTER} />
    </Svg20>
  );
}

export function PixelSend(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <MiniOyenStamp dx="1" dy="1" fur={ORANGE_LT} />
      <rect x="5" y="8" width="14" height="3" fill={INK} />
      <rect x="7" y="11" width="10" height="3" fill={INK} />
      <rect x="9" y="14" width="6" height="3" fill={INK} />
      <rect x="6" y="9" width="11" height="2" fill={SKY} />
      <rect x="8" y="11" width="7" height="2" fill={WHITE} />
      <rect x="10" y="14" width="4" height="2" fill={BUTTER} />
    </Svg20>
  );
}

export function PixelUpload(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="8" y="9" width="4" height="5" fill={INK} />
      <rect x="9" y="10" width="2" height="4" fill={LIME} />
      <rect x="2" y="13" width="16" height="6" fill={INK} />
      <rect x="3" y="14" width="14" height="4" fill={BUTTER} />
      <rect x="8" y="15" width="4" height="2" fill={ORANGE} />
    </Svg20>
  );
}

export function PixelActivity(props: PixelIconProps) {
  return (
    <Svg20 {...props}>
      {/* Oyen monitoring live service heartbeat! */}
      <OyenHeadStamp dx="4" dy="0" />
      <rect x="1" y="9" width="18" height="10" fill={INK} />
      <rect x="2" y="10" width="16" height="8" fill={WHITE} />
      <rect x="2" y="14" width="4" height="2" fill={LIME} />
      <rect x="6" y="12" width="2" height="2" fill={LIME} />
      <rect x="8" y="11" width="2" height="6" fill={INK} />
      <rect x="10" y="15" width="2" height="2" fill={ORANGE} />
      <rect x="12" y="14" width="6" height="2" fill={LIME} />
    </Svg20>
  );
}

/* ============================================================================
 * HIGH-CONTRAST PIXEL GLYPHS (uses currentColor for clean UI micro-controls)
 * ========================================================================== */

// Kelompok ikon kontrol UI kecil 16x16 (aksi, panah, mata, putar, loader)
export function PixelPlus(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="7" y="2" width="2" height="12" fill="currentColor" />
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelX(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="3" y="3" width="2" height="2" fill="currentColor" />
      <rect x="11" y="3" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="5" width="2" height="2" fill="currentColor" />
      <rect x="7" y="7" width="2" height="2" fill="currentColor" />
      <rect x="5" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="9" width="2" height="2" fill="currentColor" />
      <rect x="3" y="11" width="2" height="2" fill="currentColor" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelCheck(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="2" y="8" width="2" height="2" fill="currentColor" />
      <rect x="4" y="10" width="2" height="2" fill="currentColor" />
      <rect x="6" y="11" width="2" height="2" fill="currentColor" />
      <rect x="8" y="9" width="2" height="2" fill="currentColor" />
      <rect x="10" y="7" width="2" height="2" fill="currentColor" />
      <rect x="12" y="5" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelCheckDouble(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="1" y="8" width="2" height="2" fill="currentColor" />
      <rect x="3" y="10" width="2" height="2" fill="currentColor" />
      <rect x="5" y="8" width="2" height="2" fill="currentColor" />
      <rect x="7" y="6" width="2" height="2" fill="currentColor" />
      <rect x="7" y="10" width="2" height="2" fill="currentColor" />
      <rect x="9" y="8" width="2" height="2" fill="currentColor" />
      <rect x="11" y="6" width="2" height="2" fill="currentColor" />
      <rect x="13" y="4" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelArrowLeft(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
      <rect x="4" y="5" width="2" height="2" fill="currentColor" />
      <rect x="6" y="3" width="2" height="2" fill="currentColor" />
      <rect x="4" y="9" width="2" height="2" fill="currentColor" />
      <rect x="6" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelArrowRight(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
      <rect x="10" y="5" width="2" height="2" fill="currentColor" />
      <rect x="8" y="3" width="2" height="2" fill="currentColor" />
      <rect x="10" y="9" width="2" height="2" fill="currentColor" />
      <rect x="8" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelChevronLeft(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="9" y="3" width="2" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="5" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelChevronRight(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="5" y="3" width="2" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="5" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelChevronDown(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="3" y="5" width="2" height="2" fill="currentColor" />
      <rect x="5" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="7" width="2" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelEye(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="4" y="4" width="8" height="2" fill="currentColor" />
      <rect x="2" y="6" width="2" height="4" fill="currentColor" />
      <rect x="12" y="6" width="2" height="4" fill="currentColor" />
      <rect x="4" y="10" width="8" height="2" fill="currentColor" />
      <rect x="6" y="6" width="4" height="4" fill="currentColor" />
      <rect x="7" y="7" width="1" height="1" fill={WHITE} />
    </Svg16>
  );
}

export function PixelEyeOff(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="4" y="4" width="8" height="2" fill="currentColor" />
      <rect x="2" y="6" width="2" height="4" fill="currentColor" />
      <rect x="12" y="6" width="2" height="4" fill="currentColor" />
      <rect x="4" y="10" width="8" height="2" fill="currentColor" />
      <rect x="2" y="2" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="8" y="8" width="2" height="2" fill="currentColor" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelLogIn(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="9" y="2" width="5" height="2" fill="currentColor" />
      <rect x="12" y="2" width="2" height="12" fill="currentColor" />
      <rect x="9" y="12" width="5" height="2" fill="currentColor" />
      <rect x="2" y="7" width="8" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelLogOut(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="2" y="2" width="5" height="2" fill="currentColor" />
      <rect x="2" y="2" width="2" height="12" fill="currentColor" />
      <rect x="2" y="12" width="5" height="2" fill="currentColor" />
      <rect x="6" y="7" width="8" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="2" fill="currentColor" />
      <rect x="11" y="9" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelRotateCcw(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="2" y="2" width="2" height="5" fill="currentColor" />
      <rect x="2" y="5" width="5" height="2" fill="currentColor" />
      <rect x="5" y="3" width="6" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="6" fill="currentColor" />
      <rect x="5" y="11" width="6" height="2" fill="currentColor" />
      <rect x="3" y="9" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelRotateCw(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="12" y="2" width="2" height="5" fill="currentColor" />
      <rect x="9" y="5" width="5" height="2" fill="currentColor" />
      <rect x="5" y="3" width="6" height="2" fill="currentColor" />
      <rect x="3" y="5" width="2" height="6" fill="currentColor" />
      <rect x="5" y="11" width="6" height="2" fill="currentColor" />
      <rect x="11" y="9" width="2" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelRefresh(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="5" y="2" width="6" height="2" fill="currentColor" />
      <rect x="11" y="2" width="2" height="4" fill="currentColor" />
      <rect x="9" y="4" width="4" height="2" fill="currentColor" />
      <rect x="3" y="4" width="2" height="4" fill="currentColor" />
      <rect x="11" y="8" width="2" height="4" fill="currentColor" />
      <rect x="5" y="12" width="6" height="2" fill="currentColor" />
      <rect x="3" y="10" width="2" height="4" fill="currentColor" />
      <rect x="3" y="10" width="4" height="2" fill="currentColor" />
    </Svg16>
  );
}

export function PixelSpinner(props: PixelIconProps) {
  return (
    <Svg16 {...props}>
      <rect x="7" y="1" width="2" height="3" fill="currentColor" />
      <rect x="11" y="3" width="2" height="2" fill="currentColor" opacity="0.85" />
      <rect x="12" y="7" width="3" height="2" fill="currentColor" opacity="0.7" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" opacity="0.55" />
      <rect x="7" y="12" width="2" height="3" fill="currentColor" opacity="0.4" />
      <rect x="3" y="11" width="2" height="2" fill="currentColor" opacity="0.3" />
      <rect x="1" y="7" width="3" height="2" fill="currentColor" opacity="0.2" />
    </Svg16>
  );
}

/* ============================================================================
 * DROP-IN ALIASES (same names across every BayarenRek! page & component)
 * ========================================================================== */
// Alias nama ikon agar seragam dan mudah diimpor di seluruh halaman
export {
  PixelActivity as Activity,
  PixelAlertTriangle as AlertTriangle,
  PixelArrowLeft as ArrowLeft,
  PixelArrowRight as ArrowRight,
  PixelBell as Bell,
  PixelBellOff as BellOff,
  PixelBellRing as BellRing,
  PixelCalendar as Calendar,
  PixelCamera as Camera,
  PixelCheck as Check,
  PixelCheckDouble as CheckCheck,
  PixelCheckCircle as CheckCircle2,
  PixelChevronDown as ChevronDown,
  PixelChevronLeft as ChevronLeft,
  PixelChevronRight as ChevronRight,
  PixelClock as Clock,
  PixelCrown as Crown,
  PixelDashboard as LayoutDashboard,
  PixelEdit as Edit3,
  PixelEye as Eye,
  PixelEyeOff as EyeOff,
  PixelImage as Image,
  PixelImagePlus as ImagePlus,
  PixelKey as KeyRound,
  PixelLogIn as LogIn,
  PixelLogOut as LogOut,
  PixelMail as Mail,
  PixelMailOpen as MailOpen,
  PixelOffset as ArrowLeftRight,
  PixelPlus as Plus,
  PixelReceipt as Receipt,
  PixelRefresh as RefreshCw,
  PixelRotateCcw as RotateCcw,
  PixelRotateCw as RotateCw,
  PixelSave as Save,
  PixelScan as ScanLine,
  PixelSearch as Search,
  PixelSend as Send,
  PixelSettings as Settings,
  PixelShield as Shield,
  PixelShieldAlert as ShieldAlert,
  PixelShieldCheck as ShieldCheck,
  PixelShieldOff as ShieldOff,
  PixelSparkles as Sparkles,
  PixelSpinner as Loader2,
  PixelTrash as Trash2,
  PixelUpload as Upload,
  PixelUserCheck as UserCheck,
  PixelUserMinus as UserMinus,
  PixelUserPlus as UserPlus,
  PixelUsers as Users,
  PixelUserX as UserX,
  PixelWallet as Wallet,
  PixelX as X,
};
