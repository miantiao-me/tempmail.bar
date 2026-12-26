import { defaultLang, langOf, type Env } from "./shared/kit.ts";
import { initLanguage } from "./shared/lang.ts";
import { model } from "./state.ts";
import { startThemeListener, stopThemeListener } from "./theme.ts";
import { clock, notchView, trayClock, view } from "./views.ts";

let desiredShortcut = "";
let registeredShortcut = "";
let syncingShortcut = false;
let fixedLang = false;

async function syncShortcut(next: string): Promise<void> {
  desiredShortcut = next.trim();
  if (syncingShortcut || !$metrix.registerShortcut) return;
  syncingShortcut = true;
  try {
    while (registeredShortcut !== desiredShortcut) {
      if (registeredShortcut) {
        await $metrix.unregisterShortcut?.(registeredShortcut);
        registeredShortcut = "";
      }
      const target = desiredShortcut;
      if (!target) break;
      try {
        await $metrix.registerShortcut(target);
        registeredShortcut = target;
      } catch {
        // A conflict can clear before the next input sync.
        if (target === desiredShortcut) break;
      }
    }
  } catch {
    // Keep ownership until the host confirms unregistration.
  } finally {
    syncingShortcut = false;
  }
}

function syncInputs(env: Env): void {
  fixedLang = env.inputs.lang === "zh" || env.inputs.lang === "en";
  model.lang = langOf(env);
  model.setNotify(env.inputs.notify !== false);
  model.autoCopyCode = env.inputs.autoCopyCode === true;
  void syncShortcut(typeof env.inputs.shortcut === "string" ? env.inputs.shortcut : "");
}

export async function scheduled(env: Env): Promise<void> {
  syncInputs(env);
  model.restore();
  await model.refresh();
}
export function render(env: Env) {
  syncInputs(env);
  model.restore();
  const hasSession = Boolean(model.session);
  const title = model.unread
    ? String(model.unread)
    : hasSession
      ? model.liveClock
        ? clock(model.remaining)
        : trayClock(model.remaining)
      : "";
  return {
    tray:
      hasSession || model.error
        ? {
            icon: "ri:mail-line",
            title,
            tooltip: "TempMail.Best",
            error: model.error || undefined,
          }
        : {
            title: "",
            tooltip: "TempMail.Best",
          },
    panel: view(
      env.viewport?.width,
      env.viewport && env.viewport.height - (env.viewport.titleBar?.height ?? 0),
    ),
    notch: notchView(),
  };
}
export async function event(
  name: string,
  payload?: { type?: string; tag?: string },
): Promise<void> {
  if (name === "shortcut") {
    await model.handleShortcut();
    return;
  }
  if (name === "system" && payload?.type === "notification.click" && payload.tag) {
    await model.openNotification(payload.tag);
    return;
  }
  if (name === "outputs") model.syncClock();
  if (name !== "lifecycle") return;
  if (payload?.type === "start") {
    startThemeListener();
    await initLanguage();
    if (!fixedLang) model.lang = defaultLang();
    model.activate();
  }
  if (payload?.type === "stop") {
    stopThemeListener();
    model.stop();
    await syncShortcut("");
  }
  if (payload?.type === "expand") model.setExpanded(true);
  if (payload?.type === "collapse") model.setExpanded(false);
}
export default { scheduled, render, event };
