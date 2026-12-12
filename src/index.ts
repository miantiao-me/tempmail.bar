import { initLanguage } from "./shared/lang.ts";
import { langOf, type Env } from "./shared/kit.ts";
import { model } from "./state.ts";
import { clock, notchView, view } from "./views.ts";

let desiredShortcut = "";
let registeredShortcut = "";
let syncingShortcut = false;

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
  model.lang = langOf(env);
  model.notify = env.inputs.notify !== false;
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
  return {
    tray:
      hasSession || model.error
        ? {
            icon: "ri:mail-line",
            title: model.unread ? String(model.unread) : hasSession ? clock(model.remaining) : "",
            tooltip: "TempMail.Best",
            error: model.error || undefined,
          }
        : {
            title: "",
            tooltip: "TempMail.Best",
          },
    panel: view(env.viewport?.width),
    notch: notchView(),
  };
}
export async function event(name: string, payload?: { type?: string }): Promise<void> {
  if (name === "shortcut") {
    await model.handleShortcut();
    return;
  }
  if (name === "outputs") model.syncClock();
  if (name !== "lifecycle") return;
  if (payload?.type === "start") {
    await initLanguage();
    model.activate();
  }
  if (payload?.type === "stop") {
    model.stop();
    await syncShortcut("");
  }
  if (payload?.type === "expand") model.setExpanded(true);
  if (payload?.type === "collapse") model.setExpanded(false);
}
export default { scheduled, render, event };
