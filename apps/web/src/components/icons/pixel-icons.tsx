'use client';

import type { SVGProps } from 'react';

export interface PixelIconProps extends SVGProps<SVGSVGElement> {
  className?: string;
}

const INK = '#1E293B';
const ORANGE = '#F97316';
const ORANGE_LT = '#FB923C';
const BUTTER = '#FDE047';
const LIME = '#A3E635';
const SKY = '#38BDF8';
const CORAL = '#FB7185';
const WHITE = '#FFFFFF';
const SLATE = '#CBD5E1';

function Svg({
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

/* ============================================================================
 * COLORFUL PIXEL-ART FEATURE & NAV ICONS (matches Oyen's #1E293B pixel style)
 * ========================================================================== */

export function PixelDashboard(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="1" width="6" height="6" fill={INK} />
      <rect x="2" y="2" width="4" height="4" fill={BUTTER} />
      <rect x="9" y="1" width="6" height="6" fill={INK} />
      <rect x="10" y="2" width="4" height="4" fill={LIME} />
      <rect x="1" y="9" width="6" height="6" fill={INK} />
      <rect x="2" y="10" width="4" height="4" fill={SKY} />
      <rect x="9" y="9" width="6" height="6" fill={INK} />
      <rect x="10" y="10" width="4" height="4" fill={ORANGE} />
    </Svg>
  );
}

export function PixelUsers(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Back buddy (right) */}
      <rect x="9" y="2" width="4" height="4" fill={INK} />
      <rect x="10" y="3" width="2" height="2" fill={BUTTER} />
      <rect x="8" y="7" width="7" height="6" fill={INK} />
      <rect x="9" y="8" width="5" height="4" fill={SKY} />
      {/* Front buddy (left) */}
      <rect x="3" y="3" width="5" height="5" fill={INK} />
      <rect x="4" y="4" width="3" height="3" fill={ORANGE_LT} />
      <rect x="1" y="9" width="9" height="6" fill={INK} />
      <rect x="2" y="10" width="7" height="4" fill={BUTTER} />
    </Svg>
  );
}

export function PixelUserPlus(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="2" width="5" height="5" fill={INK} />
      <rect x="4" y="3" width="3" height="3" fill={ORANGE_LT} />
      <rect x="1" y="8" width="9" height="6" fill={INK} />
      <rect x="2" y="9" width="7" height="4" fill={SKY} />
      {/* Lime pixel + badge */}
      <rect x="11" y="3" width="3" height="7" fill={INK} />
      <rect x="9" y="5" width="7" height="3" fill={INK} />
      <rect x="12" y="4" width="1" height="5" fill={LIME} />
      <rect x="10" y="6" width="5" height="1" fill={LIME} />
    </Svg>
  );
}

export function PixelUserCheck(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="2" width="5" height="5" fill={INK} />
      <rect x="4" y="3" width="3" height="3" fill={ORANGE_LT} />
      <rect x="1" y="8" width="9" height="6" fill={INK} />
      <rect x="2" y="9" width="7" height="4" fill={LIME} />
      {/* Check badge */}
      <rect x="10" y="5" width="5" height="5" fill={INK} />
      <rect x="11" y="7" width="1" height="1" fill={LIME} />
      <rect x="12" y="8" width="1" height="1" fill={LIME} />
      <rect x="13" y="6" width="1" height="2" fill={LIME} />
    </Svg>
  );
}

export function PixelUserMinus(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="2" width="5" height="5" fill={INK} />
      <rect x="4" y="3" width="3" height="3" fill={ORANGE_LT} />
      <rect x="1" y="8" width="9" height="6" fill={INK} />
      <rect x="2" y="9" width="7" height="4" fill={SLATE} />
      <rect x="9" y="5" width="6" height="3" fill={INK} />
      <rect x="10" y="6" width="4" height="1" fill={CORAL} />
    </Svg>
  );
}

export function PixelUserX(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="2" width="5" height="5" fill={INK} />
      <rect x="3" y="3" width="3" height="3" fill={ORANGE_LT} />
      <rect x="1" y="8" width="8" height="6" fill={INK} />
      <rect x="2" y="9" width="6" height="4" fill={CORAL} />
      <rect x="10" y="5" width="1" height="1" fill={INK} />
      <rect x="14" y="5" width="1" height="1" fill={INK} />
      <rect x="11" y="6" width="3" height="3" fill={INK} />
      <rect x="10" y="9" width="1" height="1" fill={INK} />
      <rect x="14" y="9" width="1" height="1" fill={INK} />
      <rect x="12" y="7" width="1" height="1" fill={CORAL} />
    </Svg>
  );
}

export function PixelWallet(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="3" width="13" height="11" fill={INK} />
      <rect x="2" y="2" width="11" height="1" fill={INK} />
      <rect x="2" y="4" width="11" height="9" fill={ORANGE} />
      <rect x="2" y="4" width="11" height="2" fill={ORANGE_LT} />
      {/* Clasp + pixel gold coin */}
      <rect x="9" y="7" width="6" height="4" fill={INK} />
      <rect x="10" y="8" width="4" height="2" fill={BUTTER} />
      <rect x="11" y="8" width="1" height="2" fill={INK} />
    </Svg>
  );
}

export function PixelReceipt(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="1" width="12" height="13" fill={INK} />
      <rect x="3" y="2" width="10" height="11" fill={WHITE} />
      {/* Jagged pixel receipt bottom */}
      <rect x="2" y="14" width="2" height="1" fill={INK} />
      <rect x="6" y="14" width="2" height="1" fill={INK} />
      <rect x="10" y="14" width="2" height="1" fill={INK} />
      <rect x="13" y="14" width="1" height="1" fill={INK} />
      {/* Printed lines + orange total bar */}
      <rect x="4" y="4" width="8" height="1" fill={INK} />
      <rect x="4" y="6" width="5" height="1" fill={SLATE} />
      <rect x="10" y="6" width="2" height="1" fill={INK} />
      <rect x="4" y="8" width="5" height="1" fill={SLATE} />
      <rect x="10" y="8" width="2" height="1" fill={INK} />
      <rect x="4" y="10" width="8" height="2" fill={BUTTER} />
    </Svg>
  );
}

export function PixelSparkles(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Big pixel star */}
      <rect x="6" y="1" width="2" height="12" fill={INK} />
      <rect x="1" y="6" width="12" height="2" fill={INK} />
      <rect x="5" y="4" width="4" height="6" fill={INK} />
      <rect x="4" y="5" width="6" height="4" fill={INK} />
      <rect x="6" y="2" width="2" height="10" fill={BUTTER} />
      <rect x="2" y="6" width="10" height="2" fill={BUTTER} />
      <rect x="5" y="5" width="4" height="4" fill={WHITE} />
      {/* Mini sparkle */}
      <rect x="12" y="10" width="2" height="5" fill={ORANGE} />
      <rect x="11" y="12" width="4" height="1" fill={ORANGE} />
    </Svg>
  );
}

export function PixelBell(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="1" width="2" height="2" fill={INK} />
      <rect x="4" y="3" width="8" height="7" fill={INK} />
      <rect x="3" y="6" width="10" height="5" fill={INK} />
      <rect x="2" y="10" width="12" height="2" fill={INK} />
      <rect x="5" y="4" width="6" height="6" fill={BUTTER} />
      <rect x="4" y="7" width="8" height="3" fill={BUTTER} />
      <rect x="5" y="5" width="1" height="3" fill={WHITE} />
      <rect x="6" y="12" width="4" height="2" fill={INK} />
      <rect x="7" y="13" width="2" height="1" fill={ORANGE} />
    </Svg>
  );
}

export function PixelBellOff(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="3" width="8" height="7" fill={INK} />
      <rect x="2" y="10" width="12" height="2" fill={INK} />
      <rect x="5" y="4" width="6" height="6" fill={SLATE} />
      <rect x="6" y="12" width="4" height="2" fill={INK} />
      {/* Coral pixel slash */}
      <rect x="2" y="2" width="2" height="2" fill={CORAL} />
      <rect x="4" y="4" width="2" height="2" fill={CORAL} />
      <rect x="6" y="6" width="2" height="2" fill={CORAL} />
      <rect x="8" y="8" width="2" height="2" fill={CORAL} />
      <rect x="10" y="10" width="2" height="2" fill={CORAL} />
      <rect x="12" y="12" width="2" height="2" fill={CORAL} />
    </Svg>
  );
}

export function PixelCalendar(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="1" width="2" height="2" fill={INK} />
      <rect x="10" y="1" width="2" height="2" fill={INK} />
      <rect x="1" y="2" width="14" height="13" fill={INK} />
      <rect x="2" y="3" width="12" height="3" fill={CORAL} />
      <rect x="2" y="6" width="12" height="8" fill={WHITE} />
      <rect x="4" y="8" width="2" height="2" fill={INK} />
      <rect x="7" y="8" width="2" height="2" fill={BUTTER} />
      <rect x="10" y="8" width="2" height="2" fill={INK} />
      <rect x="4" y="11" width="2" height="2" fill={INK} />
      <rect x="7" y="11" width="2" height="2" fill={INK} />
      <rect x="10" y="11" width="2" height="2" fill={LIME} />
    </Svg>
  );
}

export function PixelCamera(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="2" width="6" height="2" fill={INK} />
      <rect x="6" y="3" width="4" height="1" fill={ORANGE} />
      <rect x="1" y="4" width="14" height="10" fill={INK} />
      <rect x="2" y="5" width="12" height="8" fill={WHITE} />
      <rect x="11" y="6" width="2" height="1" fill={CORAL} />
      {/* Pixel lens */}
      <rect x="5" y="6" width="6" height="6" fill={INK} />
      <rect x="6" y="7" width="4" height="4" fill={SKY} />
      <rect x="7" y="8" width="1" height="1" fill={WHITE} />
    </Svg>
  );
}

export function PixelScan(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Four corner brackets */}
      <rect x="1" y="1" width="4" height="2" fill={INK} />
      <rect x="1" y="1" width="2" height="4" fill={INK} />
      <rect x="11" y="1" width="4" height="2" fill={INK} />
      <rect x="13" y="1" width="2" height="4" fill={INK} />
      <rect x="1" y="13" width="4" height="2" fill={INK} />
      <rect x="1" y="11" width="2" height="4" fill={INK} />
      <rect x="11" y="13" width="4" height="2" fill={INK} />
      <rect x="13" y="11" width="2" height="4" fill={INK} />
      {/* Mini receipt inside + laser line */}
      <rect x="4" y="4" width="8" height="8" fill={WHITE} />
      <rect x="5" y="5" width="6" height="1" fill={SLATE} />
      <rect x="5" y="10" width="4" height="1" fill={SLATE} />
      <rect x="1" y="7" width="14" height="2" fill={INK} />
      <rect x="2" y="7" width="12" height="1" fill={LIME} />
    </Svg>
  );
}

export function PixelCrown(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="4" width="2" height="8" fill={INK} />
      <rect x="13" y="4" width="2" height="8" fill={INK} />
      <rect x="7" y="2" width="2" height="4" fill={INK} />
      <rect x="1" y="5" width="14" height="8" fill={INK} />
      <rect x="2" y="5" width="2" height="6" fill={BUTTER} />
      <rect x="12" y="5" width="2" height="6" fill={BUTTER} />
      <rect x="7" y="3" width="2" height="8" fill={BUTTER} />
      <rect x="3" y="7" width="10" height="4" fill={BUTTER} />
      <rect x="2" y="11" width="12" height="1" fill={ORANGE} />
      <rect x="7" y="8" width="2" height="2" fill={CORAL} />
      <rect x="4" y="9" width="1" height="1" fill={SKY} />
      <rect x="11" y="9" width="1" height="1" fill={SKY} />
    </Svg>
  );
}

export function PixelShield(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="1" width="12" height="8" fill={INK} />
      <rect x="3" y="9" width="10" height="3" fill={INK} />
      <rect x="5" y="12" width="6" height="2" fill={INK} />
      <rect x="7" y="14" width="2" height="1" fill={INK} />
      <rect x="3" y="2" width="10" height="7" fill={SKY} />
      <rect x="4" y="9" width="8" height="2" fill={SKY} />
      <rect x="6" y="11" width="4" height="2" fill={SKY} />
      <rect x="8" y="2" width="5" height="7" fill={BUTTER} />
      <rect x="8" y="9" width="4" height="2" fill={BUTTER} />
      <rect x="8" y="11" width="2" height="2" fill={BUTTER} />
    </Svg>
  );
}

export function PixelShieldCheck(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="1" width="12" height="8" fill={INK} />
      <rect x="3" y="9" width="10" height="3" fill={INK} />
      <rect x="5" y="12" width="6" height="2" fill={INK} />
      <rect x="7" y="14" width="2" height="1" fill={INK} />
      <rect x="3" y="2" width="10" height="7" fill={LIME} />
      <rect x="4" y="9" width="8" height="2" fill={LIME} />
      <rect x="6" y="11" width="4" height="2" fill={LIME} />
      {/* Checkmark */}
      <rect x="5" y="7" width="1" height="2" fill={INK} />
      <rect x="6" y="8" width="2" height="2" fill={INK} />
      <rect x="8" y="6" width="2" height="2" fill={INK} />
      <rect x="10" y="5" width="1" height="2" fill={INK} />
    </Svg>
  );
}

export function PixelShieldAlert(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="1" width="12" height="8" fill={INK} />
      <rect x="3" y="9" width="10" height="3" fill={INK} />
      <rect x="5" y="12" width="6" height="2" fill={INK} />
      <rect x="7" y="14" width="2" height="1" fill={INK} />
      <rect x="3" y="2" width="10" height="7" fill={CORAL} />
      <rect x="4" y="9" width="8" height="2" fill={CORAL} />
      <rect x="6" y="11" width="4" height="2" fill={CORAL} />
      <rect x="7" y="4" width="2" height="4" fill={WHITE} />
      <rect x="7" y="9" width="2" height="2" fill={WHITE} />
    </Svg>
  );
}

export function PixelShieldOff(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="1" width="12" height="8" fill={INK} />
      <rect x="3" y="9" width="10" height="3" fill={INK} />
      <rect x="5" y="12" width="6" height="2" fill={INK} />
      <rect x="3" y="2" width="10" height="7" fill={SLATE} />
      <rect x="4" y="9" width="8" height="2" fill={SLATE} />
      <rect x="2" y="2" width="2" height="2" fill={CORAL} />
      <rect x="5" y="5" width="2" height="2" fill={CORAL} />
      <rect x="8" y="8" width="2" height="2" fill={CORAL} />
      <rect x="11" y="11" width="2" height="2" fill={CORAL} />
    </Svg>
  );
}

export function PixelMail(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="3" width="14" height="10" fill={INK} />
      <rect x="2" y="4" width="12" height="8" fill={WHITE} />
      {/* Flap */}
      <rect x="2" y="4" width="2" height="2" fill={INK} />
      <rect x="4" y="6" width="2" height="2" fill={INK} />
      <rect x="6" y="7" width="4" height="2" fill={INK} />
      <rect x="10" y="6" width="2" height="2" fill={INK} />
      <rect x="12" y="4" width="2" height="2" fill={INK} />
      <rect x="7" y="7" width="2" height="2" fill={ORANGE} />
    </Svg>
  );
}

export function PixelMailOpen(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="1" width="6" height="2" fill={INK} />
      <rect x="3" y="2" width="10" height="3" fill={INK} />
      <rect x="1" y="4" width="14" height="11" fill={INK} />
      <rect x="3" y="3" width="10" height="5" fill={BUTTER} />
      <rect x="4" y="4" width="8" height="4" fill={WHITE} />
      <rect x="5" y="5" width="6" height="1" fill={LIME} />
      <rect x="2" y="7" width="12" height="7" fill={ORANGE_LT} />
      <rect x="2" y="7" width="2" height="1" fill={INK} />
      <rect x="12" y="7" width="2" height="1" fill={INK} />
      <rect x="4" y="8" width="2" height="2" fill={INK} />
      <rect x="10" y="8" width="2" height="2" fill={INK} />
      <rect x="6" y="10" width="4" height="1" fill={INK} />
    </Svg>
  );
}

export function PixelKey(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="4" width="7" height="7" fill={INK} />
      <rect x="2" y="5" width="5" height="5" fill={BUTTER} />
      <rect x="4" y="7" width="1" height="1" fill={INK} />
      <rect x="8" y="6" width="7" height="3" fill={INK} />
      <rect x="8" y="7" width="6" height="1" fill={BUTTER} />
      <rect x="11" y="9" width="2" height="2" fill={INK} />
      <rect x="13" y="9" width="2" height="3" fill={INK} />
      <rect x="14" y="9" width="1" height="2" fill={BUTTER} />
    </Svg>
  );
}

export function PixelSettings(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="6" y="1" width="4" height="14" fill={INK} />
      <rect x="1" y="6" width="14" height="4" fill={INK} />
      <rect x="3" y="3" width="10" height="10" fill={INK} />
      <rect x="7" y="2" width="2" height="12" fill={SLATE} />
      <rect x="2" y="7" width="12" height="2" fill={SLATE} />
      <rect x="4" y="4" width="8" height="8" fill={WHITE} />
      <rect x="6" y="6" width="4" height="4" fill={INK} />
      <rect x="7" y="7" width="2" height="2" fill={SKY} />
    </Svg>
  );
}

export function PixelImage(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="2" width="14" height="12" fill={INK} />
      <rect x="2" y="3" width="12" height="10" fill={SKY} />
      <rect x="4" y="5" width="2" height="2" fill={BUTTER} />
      <rect x="2" y="10" width="12" height="3" fill={LIME} />
      <rect x="7" y="8" width="5" height="2" fill={LIME} />
      <rect x="9" y="7" width="2" height="1" fill={LIME} />
    </Svg>
  );
}

export function PixelImagePlus(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="3" width="12" height="11" fill={INK} />
      <rect x="2" y="4" width="10" height="9" fill={SKY} />
      <rect x="4" y="6" width="2" height="2" fill={BUTTER} />
      <rect x="2" y="10" width="10" height="3" fill={LIME} />
      <rect x="11" y="1" width="3" height="7" fill={INK} />
      <rect x="9" y="3" width="7" height="3" fill={INK} />
      <rect x="12" y="2" width="1" height="5" fill={LIME} />
      <rect x="10" y="4" width="5" height="1" fill={LIME} />
    </Svg>
  );
}

export function PixelEdit(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="10" y="1" width="5" height="5" fill={INK} />
      <rect x="11" y="2" width="3" height="3" fill={CORAL} />
      <rect x="7" y="4" width="5" height="5" fill={INK} />
      <rect x="8" y="5" width="3" height="3" fill={BUTTER} />
      <rect x="4" y="7" width="5" height="5" fill={INK} />
      <rect x="5" y="8" width="3" height="3" fill={BUTTER} />
      <rect x="2" y="10" width="4" height="4" fill={INK} />
      <rect x="3" y="11" width="2" height="2" fill={WHITE} />
      <rect x="1" y="13" width="2" height="2" fill={INK} />
    </Svg>
  );
}

export function PixelTrash(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="1" width="6" height="2" fill={INK} />
      <rect x="2" y="3" width="12" height="2" fill={INK} />
      <rect x="3" y="5" width="10" height="10" fill={INK} />
      <rect x="4" y="5" width="8" height="9" fill={CORAL} />
      <rect x="6" y="7" width="1" height="5" fill={INK} />
      <rect x="9" y="7" width="1" height="5" fill={INK} />
    </Svg>
  );
}

export function PixelSave(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Classic pixel floppy disk! */}
      <rect x="1" y="1" width="12" height="14" fill={INK} />
      <rect x="13" y="3" width="2" height="12" fill={INK} />
      <rect x="2" y="2" width="11" height="12" fill={SKY} />
      <rect x="12" y="4" width="2" height="10" fill={SKY} />
      <rect x="4" y="2" width="7" height="4" fill={WHITE} />
      <rect x="8" y="3" width="2" height="2" fill={INK} />
      <rect x="4" y="8" width="8" height="6" fill={BUTTER} />
      <rect x="5" y="10" width="6" height="1" fill={INK} />
      <rect x="5" y="12" width="4" height="1" fill={INK} />
    </Svg>
  );
}

export function PixelClock(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="1" width="8" height="14" fill={INK} />
      <rect x="1" y="4" width="14" height="8" fill={INK} />
      <rect x="2" y="2" width="12" height="12" fill={INK} />
      <rect x="4" y="2" width="8" height="12" fill={BUTTER} />
      <rect x="2" y="4" width="12" height="8" fill={BUTTER} />
      <rect x="4" y="4" width="8" height="8" fill={WHITE} />
      <rect x="7" y="4" width="2" height="5" fill={INK} />
      <rect x="7" y="7" width="4" height="2" fill={ORANGE} />
    </Svg>
  );
}

export function PixelAlertTriangle(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="1" width="2" height="2" fill={INK} />
      <rect x="6" y="3" width="4" height="2" fill={INK} />
      <rect x="5" y="5" width="6" height="2" fill={INK} />
      <rect x="3" y="7" width="10" height="3" fill={INK} />
      <rect x="1" y="10" width="14" height="4" fill={INK} />
      <rect x="7" y="3" width="2" height="2" fill={BUTTER} />
      <rect x="6" y="5" width="4" height="2" fill={BUTTER} />
      <rect x="4" y="7" width="8" height="3" fill={BUTTER} />
      <rect x="2" y="10" width="12" height="3" fill={BUTTER} />
      <rect x="7" y="6" width="2" height="4" fill={INK} />
      <rect x="7" y="11" width="2" height="2" fill={INK} />
    </Svg>
  );
}

export function PixelCheckCircle(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="1" width="8" height="14" fill={INK} />
      <rect x="1" y="4" width="14" height="8" fill={INK} />
      <rect x="2" y="2" width="12" height="12" fill={INK} />
      <rect x="4" y="2" width="8" height="12" fill={LIME} />
      <rect x="2" y="4" width="12" height="8" fill={LIME} />
      <rect x="4" y="8" width="2" height="2" fill={INK} />
      <rect x="6" y="9" width="2" height="2" fill={INK} />
      <rect x="8" y="7" width="2" height="2" fill={INK} />
      <rect x="10" y="5" width="2" height="2" fill={INK} />
    </Svg>
  );
}

export function PixelOffset(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Top arrow right (lime) */}
      <rect x="2" y="3" width="9" height="4" fill={INK} />
      <rect x="9" y="1" width="3" height="8" fill={INK} />
      <rect x="12" y="3" width="2" height="4" fill={INK} />
      <rect x="3" y="4" width="9" height="2" fill={LIME} />
      <rect x="10" y="2" width="1" height="6" fill={LIME} />
      {/* Bottom arrow left (sky) */}
      <rect x="5" y="9" width="9" height="4" fill={INK} />
      <rect x="4" y="7" width="3" height="8" fill={INK} />
      <rect x="2" y="9" width="2" height="4" fill={INK} />
      <rect x="4" y="10" width="9" height="2" fill={SKY} />
      <rect x="5" y="8" width="1" height="6" fill={SKY} />
    </Svg>
  );
}

export function PixelSearch(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="1" width="6" height="2" fill={INK} />
      <rect x="1" y="3" width="2" height="6" fill={INK} />
      <rect x="9" y="3" width="2" height="6" fill={INK} />
      <rect x="3" y="9" width="6" height="2" fill={INK} />
      <rect x="3" y="3" width="6" height="6" fill={SKY} />
      <rect x="4" y="4" width="2" height="2" fill={WHITE} />
      <rect x="9" y="9" width="2" height="2" fill={INK} />
      <rect x="10" y="10" width="3" height="3" fill={INK} />
      <rect x="12" y="12" width="3" height="3" fill={INK} />
      <rect x="11" y="11" width="2" height="2" fill={ORANGE} />
    </Svg>
  );
}

export function PixelSend(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="2" width="14" height="3" fill={INK} />
      <rect x="3" y="5" width="11" height="3" fill={INK} />
      <rect x="5" y="8" width="8" height="3" fill={INK} />
      <rect x="7" y="11" width="5" height="3" fill={INK} />
      <rect x="2" y="3" width="11" height="2" fill={SKY} />
      <rect x="4" y="5" width="8" height="2" fill={WHITE} />
      <rect x="6" y="8" width="5" height="2" fill={SKY} />
      <rect x="8" y="10" width="3" height="2" fill={SKY} />
    </Svg>
  );
}

export function PixelUpload(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="6" y="1" width="4" height="9" fill={INK} />
      <rect x="4" y="3" width="8" height="3" fill={INK} />
      <rect x="7" y="2" width="2" height="7" fill={ORANGE} />
      <rect x="5" y="4" width="6" height="1" fill={ORANGE} />
      <rect x="1" y="10" width="14" height="5" fill={INK} />
      <rect x="2" y="11" width="12" height="3" fill={BUTTER} />
    </Svg>
  );
}

/* ============================================================================
 * HIGH-CONTRAST PIXEL GLYPHS (uses currentColor so buttons on any bg stay crisp)
 * ========================================================================== */

export function PixelPlus(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="2" width="2" height="12" fill="currentColor" />
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelX(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="2" height="2" fill="currentColor" />
      <rect x="11" y="3" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="5" width="2" height="2" fill="currentColor" />
      <rect x="7" y="7" width="2" height="2" fill="currentColor" />
      <rect x="5" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="9" width="2" height="2" fill="currentColor" />
      <rect x="3" y="11" width="2" height="2" fill="currentColor" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelCheck(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="8" width="2" height="2" fill="currentColor" />
      <rect x="4" y="10" width="2" height="2" fill="currentColor" />
      <rect x="6" y="11" width="2" height="2" fill="currentColor" />
      <rect x="8" y="9" width="2" height="2" fill="currentColor" />
      <rect x="10" y="7" width="2" height="2" fill="currentColor" />
      <rect x="12" y="5" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelCheckDouble(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="8" width="2" height="2" fill="currentColor" />
      <rect x="3" y="10" width="2" height="2" fill="currentColor" />
      <rect x="5" y="8" width="2" height="2" fill="currentColor" />
      <rect x="7" y="6" width="2" height="2" fill="currentColor" />
      <rect x="7" y="10" width="2" height="2" fill="currentColor" />
      <rect x="9" y="8" width="2" height="2" fill="currentColor" />
      <rect x="11" y="6" width="2" height="2" fill="currentColor" />
      <rect x="13" y="4" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelArrowLeft(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
      <rect x="4" y="5" width="2" height="2" fill="currentColor" />
      <rect x="6" y="3" width="2" height="2" fill="currentColor" />
      <rect x="4" y="9" width="2" height="2" fill="currentColor" />
      <rect x="6" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelArrowRight(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="7" width="12" height="2" fill="currentColor" />
      <rect x="10" y="5" width="2" height="2" fill="currentColor" />
      <rect x="8" y="3" width="2" height="2" fill="currentColor" />
      <rect x="10" y="9" width="2" height="2" fill="currentColor" />
      <rect x="8" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelChevronLeft(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="9" y="3" width="2" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="5" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelChevronRight(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="3" width="2" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="9" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="5" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelChevronDown(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="5" width="2" height="2" fill="currentColor" />
      <rect x="5" y="7" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
      <rect x="9" y="7" width="2" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelEye(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="8" height="2" fill="currentColor" />
      <rect x="2" y="6" width="2" height="4" fill="currentColor" />
      <rect x="12" y="6" width="2" height="4" fill="currentColor" />
      <rect x="4" y="10" width="8" height="2" fill="currentColor" />
      <rect x="6" y="6" width="4" height="4" fill="currentColor" />
      <rect x="7" y="7" width="1" height="1" fill={WHITE} />
    </Svg>
  );
}

export function PixelEyeOff(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="8" height="2" fill="currentColor" />
      <rect x="2" y="6" width="2" height="4" fill="currentColor" />
      <rect x="12" y="6" width="2" height="4" fill="currentColor" />
      <rect x="4" y="10" width="8" height="2" fill="currentColor" />
      <rect x="2" y="2" width="2" height="2" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="currentColor" />
      <rect x="8" y="8" width="2" height="2" fill="currentColor" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelLogIn(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Door frame right */}
      <rect x="9" y="2" width="5" height="2" fill="currentColor" />
      <rect x="12" y="2" width="2" height="12" fill="currentColor" />
      <rect x="9" y="12" width="5" height="2" fill="currentColor" />
      {/* Arrow pointing right into door */}
      <rect x="2" y="7" width="8" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="2" fill="currentColor" />
      <rect x="7" y="9" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelLogOut(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Door frame left */}
      <rect x="2" y="2" width="5" height="2" fill="currentColor" />
      <rect x="2" y="2" width="2" height="12" fill="currentColor" />
      <rect x="2" y="12" width="5" height="2" fill="currentColor" />
      {/* Arrow pointing right out */}
      <rect x="6" y="7" width="8" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="2" fill="currentColor" />
      <rect x="11" y="9" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelRotateCcw(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="2" y="2" width="2" height="5" fill="currentColor" />
      <rect x="2" y="5" width="5" height="2" fill="currentColor" />
      <rect x="5" y="3" width="6" height="2" fill="currentColor" />
      <rect x="11" y="5" width="2" height="6" fill="currentColor" />
      <rect x="5" y="11" width="6" height="2" fill="currentColor" />
      <rect x="3" y="9" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelRotateCw(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="12" y="2" width="2" height="5" fill="currentColor" />
      <rect x="9" y="5" width="5" height="2" fill="currentColor" />
      <rect x="5" y="3" width="6" height="2" fill="currentColor" />
      <rect x="3" y="5" width="2" height="6" fill="currentColor" />
      <rect x="5" y="11" width="6" height="2" fill="currentColor" />
      <rect x="11" y="9" width="2" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelRefresh(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="2" width="6" height="2" fill="currentColor" />
      <rect x="11" y="2" width="2" height="4" fill="currentColor" />
      <rect x="9" y="4" width="4" height="2" fill="currentColor" />
      <rect x="3" y="4" width="2" height="4" fill="currentColor" />
      <rect x="11" y="8" width="2" height="4" fill="currentColor" />
      <rect x="5" y="12" width="6" height="2" fill="currentColor" />
      <rect x="3" y="10" width="2" height="4" fill="currentColor" />
      <rect x="3" y="10" width="4" height="2" fill="currentColor" />
    </Svg>
  );
}

export function PixelSpinner(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="1" width="2" height="3" fill="currentColor" />
      <rect x="11" y="3" width="2" height="2" fill="currentColor" opacity="0.85" />
      <rect x="12" y="7" width="3" height="2" fill="currentColor" opacity="0.7" />
      <rect x="11" y="11" width="2" height="2" fill="currentColor" opacity="0.55" />
      <rect x="7" y="12" width="2" height="3" fill="currentColor" opacity="0.4" />
      <rect x="3" y="11" width="2" height="2" fill="currentColor" opacity="0.3" />
      <rect x="1" y="7" width="3" height="2" fill="currentColor" opacity="0.2" />
    </Svg>
  );
}

export function PixelActivity(props: PixelIconProps) {
  return (
    <Svg {...props}>
      <rect x="1" y="1" width="14" height="14" fill={INK} />
      <rect x="2" y="2" width="12" height="12" fill={WHITE} />
      <rect x="2" y="8" width="3" height="2" fill={LIME} />
      <rect x="4" y="6" width="2" height="2" fill={LIME} />
      <rect x="5" y="4" width="2" height="2" fill={LIME} />
      <rect x="7" y="5" width="2" height="6" fill={INK} />
      <rect x="9" y="10" width="2" height="2" fill={ORANGE} />
      <rect x="10" y="8" width="4" height="2" fill={LIME} />
    </Svg>
  );
}

export function PixelBellRing(props: PixelIconProps) {
  return (
    <Svg {...props}>
      {/* Sound waves */}
      <rect x="1" y="3" width="1" height="3" fill={ORANGE} />
      <rect x="2" y="2" width="1" height="2" fill={ORANGE} />
      <rect x="14" y="3" width="1" height="3" fill={ORANGE} />
      <rect x="13" y="2" width="1" height="2" fill={ORANGE} />
      {/* Bell */}
      <rect x="7" y="1" width="2" height="2" fill={INK} />
      <rect x="4" y="3" width="8" height="7" fill={INK} />
      <rect x="3" y="6" width="10" height="5" fill={INK} />
      <rect x="2" y="10" width="12" height="2" fill={INK} />
      <rect x="5" y="4" width="6" height="6" fill={BUTTER} />
      <rect x="4" y="7" width="8" height="3" fill={BUTTER} />
      <rect x="5" y="5" width="1" height="3" fill={WHITE} />
      <rect x="6" y="12" width="4" height="2" fill={INK} />
      <rect x="7" y="13" width="2" height="1" fill={ORANGE} />
    </Svg>
  );
}

/* ============================================================================
 * DROP-IN ALIASES (same names across every BayarenRek! page & component)
 * ========================================================================== */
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

