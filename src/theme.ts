import { h, Icon, type VNode } from "./shared/kit.ts";

interface AppearanceMedia {
  matches: boolean;
  addEventListener?: (type: "change", handler: () => void) => void;
  removeEventListener?: (type: "change", handler: () => void) => void;
}

let appearance: AppearanceMedia | undefined;
let listening = false;
const onThemeChange = () => $metrix.invalidate();

function queryAppearance(): AppearanceMedia | undefined {
  appearance ??= (globalThis as { matchMedia?: (query: string) => AppearanceMedia }).matchMedia?.(
    "(prefers-color-scheme: dark)",
  );
  return appearance;
}

export function startThemeListener(): void {
  const current = queryAppearance();
  if (!current || listening) return;
  current.addEventListener?.("change", onThemeChange);
  listening = true;
}

export function stopThemeListener(): void {
  if (!listening) return;
  appearance?.removeEventListener?.("change", onThemeChange);
  listening = false;
}

startThemeListener();

export const MAIL_ACCENT = "#4062e7";
export const NOTCH_INK = "#a7beff";
const light = {
  theme: "white",
  paper: "#ffffff",
  sidebar: "#f7f6f3",
  line: "#e5e3de",
  ink: "#37352f",
  muted: "#6e6d68",
  hover: "#efede8",
  selected: "#e9e7e2",
  accent: MAIL_ACCENT,
  wash: "#f0f3ff",
  code: "#2946ab",
  warning: "#94590a",
  danger: "#be3030",
};
const dark = {
  theme: "vantablack",
  paper: "#202020",
  sidebar: "#282827",
  line: "#414140",
  ink: "#f0efeb",
  muted: "#b7b6ae",
  hover: "#363633",
  selected: "#42423e",
  accent: "#6989f2",
  wash: "#18203a",
  code: NOTCH_INK,
  warning: "#f7c050",
  danger: "#ff8585",
};

export const mailTheme = () => (queryAppearance()?.matches ? dark : light);
export const notchTheme = dark;

// Native Box-composed brand mark matching tempmail.best Header:
// black rounded badge, white mail glyph, and restrained mail-accent dot.
export function brandMark(size = 28): VNode {
  const glyph = Math.round(size * 0.52);
  const dot = size >= 36 ? 9 : 7;
  return h(
    "Box",
    {
      width: size,
      height: size,
      radius: Math.round(size * 0.25),
      background: "#09090b",
      borderWidth: 1,
      borderColor: "border",
      center: true,
      tw: "shrink-0",
    },
    Icon("mail", glyph, "#ffffff"),
    h("Box", {
      absolute: true,
      top: size - dot + 1,
      left: size - dot + 1,
      width: dot,
      height: dot,
      radius: dot / 2,
      background: MAIL_ACCENT,
      borderWidth: 1.5,
      borderColor: "background",
    }),
  );
}

// Color SVG data URI for manifest metadata (rendered as an image, not a monochrome mask).
// White mail path from Remix Icon (Remix Icon License).
const MAIL_SVG_BODY =
  '<path fill="#ffffff" d="M3 3h18a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1m17 4.238l-7.928 7.1L4 7.216V19h16zM4.511 5l7.55 6.662L19.502 5z"/>';

export function brandIconUri(): string {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
    '<rect x="1" y="1" width="22" height="22" rx="6" fill="#09090b" stroke="#27272a" stroke-width="1"/>' +
    `<g transform="translate(5 5) scale(0.583)">${MAIL_SVG_BODY}</g>` +
    `<circle cx="19.5" cy="19.5" r="3" fill="${MAIL_ACCENT}" stroke="#09090b" stroke-width="1.5"/>` +
    "</svg>";
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
