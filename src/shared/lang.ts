export type Lang = "zh" | "en";

export interface Env {
  inputs: Record<string, unknown>;
  reason?: string;
  viewport?: {
    width: number;
    height: number;
    titleBar: { height: number; left: number; right: number };
  };
}

const zhLocale = /^zh(?:$|[-_](?:hans|cn|sg)(?:[-_]|$))/i;

export function detectLang(locale?: string): Lang {
  const value =
    locale ??
    (typeof navigator === "object" && typeof navigator.language === "string"
      ? navigator.language
      : "");
  return zhLocale.test(value) ? "zh" : "en";
}

let appLanguage: Lang = detectLang();

export async function initLanguage(): Promise<void> {
  const supported = await $metrix.caniuse?.("app.locale").catch(() => false);
  if (!supported) {
    appLanguage = detectLang();
    return;
  }
  try {
    appLanguage = detectLang(await $metrix.system("app.locale"));
  } catch {
    appLanguage = detectLang();
  }
}

export function defaultLang(): Lang {
  return appLanguage;
}

export function langOf(env: Env): Lang {
  const language = env.inputs.lang;
  return language === "zh" || language === "en" ? language : appLanguage;
}

export function t(lang: Lang, zh: string, en: string): string {
  return lang === "zh" ? zh : en;
}
