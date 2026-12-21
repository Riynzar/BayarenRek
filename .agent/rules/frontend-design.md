# Frontend Design Rules — BayarenRek!

> Project: **BayarenRek!** — Tagline: *"Tak Talangi Sek, Tapi Bayaren Rek!"*
> Always follow these visual, typography, copywriting, interaction, and UX rules across `apps/web`.

## 1. Visual Style: Soft Neubrutalism / Playful Clean
- **Canvas background:** `#FAF9F6` (warm off-white)
- **Card / surface background:** `#FFFFFF`
- **Borders:** `1.5px` to `2px solid #1E293B` (Slate 800) on cards, buttons, inputs, modals, and badges
- **Hard offset shadow:** `3px 3px 0px #1E293B` on primary interactive surfaces & cards (smaller `2px 2px 0px #1E293B` on badges/chips)
- **Pressed-button micro-interaction:** on `:active` (press), translate down-right (`translate(2px, 2px)`) and reduce shadow to `1px 1px 0px #1E293B` (or `0px 0px`), giving tactile physical feedback.
- **Border radius:** softly rounded (`rounded-xl` / `12px`-`16px` for cards, `rounded-xl` for buttons/inputs, `rounded-full` for pills/badges and floating nav).

## 2. Color Palette
- **Primary Accent:** Butter Yellow `#FDE047` (default primary CTA) and Acid Lime `#A3E635` (secondary highlight / positive action)
- **Ink / Border:** `#1E293B` (Slate 800), muted text `#475569` (Slate 600)
- **Status Badges:**
  - `LUNAS` / `CONFIRMED` / `SETTLED`: Mint `#4ADE80` (with `#1E293B` text & border)
  - `BELUM BAYAR` / `OPEN` / `REJECTED` / debt owed: Coral `#FB7185` (with `#1E293B` or white high-contrast text)
  - `MENUNGGU KONFIRMASI` / `PENDING_CONFIRMATION`: Sky Blue `#38BDF8` and Amber `#FBBF24` (with `#1E293B` text & border)

## 3. Typography
- **Font family:** `Plus Jakarta Sans` (loaded via `next/font/google`).
  - Headings: `font-extrabold` (800) with tight tracking (`tracking-tight`).
  - Body: `font-normal` (400) / `font-medium` (500).
- **Rupiah amounts:** ALWAYS apply `tabular-nums` (`font-variant-numeric: tabular-nums`) on every Rupiah number (`Rp15.000`, `-Rp13.000`, etc.) so columns align cleanly.

## 4. Navigation Layout
- **Desktop (`md` and up):** Floating top pill navbar (`rounded-full`, white surface, `2px solid #1E293B`, hard shadow `3px 3px 0px #1E293B`) containing:
  - Brand logo: **BayarenRek!**
  - Links: Dashboard, Grup, Utang Saya, Teman
  - Right controls: Notification bell (with unread badge & dropdown), User avatar / Settings menu
- **Mobile (`< md`):** Floating bottom bar (`rounded-2xl` / pill) with a prominent centered `+` action button (quick-add expense or create group/event) flanked by Dashboard, Grup, Utang, and Profil/Notif.

## 5. Copywriting & Tone
- Friendly, relaxed Indonesian with light East Javanese (Suroboyoan) touches like **"sek"** (dulu) and **"rek"** (kawan), used sparingly on buttons, empty states, toasts, and email/push titles.
- Never use stiff banking jargon.
- **Reminders must be playful, never harsh or threatening:**
  - Good: `"Rek, utangmu ke Andi Rp15.000 sudah 3 hari nih. Bayaren yuk!"`
  - Bad: `"Segera lunasi tunggakan Anda!"`
- **Form validation and error messages:** keep clear, polite, plain Indonesian (no slang in validation errors so users immediately understand how to fix them).

## 6. Motion & Micro-interactions
- Use `framer-motion` for gentle enter transitions and pressed interactions.
- **Confetti (`canvas-confetti`):** trigger celebration confetti when a settlement is confirmed (`LUNAS`).
- **Receipt OCR scanning animation:** smooth animated scanning line sweeping over the uploaded receipt preview while OCR runs.
- **Accessibility — `prefers-reduced-motion`:** ALWAYS check `prefers-reduced-motion: reduce`; when enabled, disable confetti, scanning-line animation, and non-essential motion transitions.

## 7. Required UI States & Accessibility
- Every list and data-driven page MUST implement:
  1. **Loading state** (skeleton cards / shimmer matching Neubrutalist borders)
  2. **Empty state** (playful Suroboyoan copy + clear CTA button)
  3. **Error state** (plain Indonesian error message + Retry button)
- Every paginated list MUST include working **pagination controls** (Prev / Next + page indicator).
- Accessibility checks:
  - Proper `<label htmlFor>` on all form controls and `aria-label` on icon-only buttons
  - High color contrast (>= 4.5:1 for text against `#FAF9F6`, `#FFFFFF`, `#FDE047`, `#A3E635`, `#4ADE80`, `#FB7185`, `#38BDF8`, `#FBBF24`)
  - Visible keyboard focus rings (`focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E293B]`)
  - Responsive across `360px` (mobile), `768px` (tablet), and `1280px` (desktop) without horizontal overflow.

## 8. Approved Frontend Libraries (pnpm)
- `lucide-react`
- `framer-motion`
- `canvas-confetti`, `@types/canvas-confetti`
- `sonner`
- `zod`
- `react-hook-form`, `@hookform/resolvers`
- `@tanstack/react-query`
