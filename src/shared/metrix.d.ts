declare const $metrix: {
  readonly appVersion?: string;
  readonly timeZone?: string;
  readonly platform?: string;
  caniuse?(name: string): Promise<boolean>;
  system(command: "app.locale"): Promise<string>;
  invalidate(): void;
  outputs?(): { notch?: string };
  schedule(delayMs: number | null): void;
  log(...args: unknown[]): void;
  openURL(url: string): void;
  toast(message: string): void;
  secret(name: string): string;
  setSecret(name: string, value: string): Promise<void>;
  deleteSecret(name: string): Promise<void>;
  registerShortcut?: (accelerator: string) => Promise<void> | void;
  unregisterShortcut?: (accelerator: string) => Promise<void> | void;
  panel?: {
    open(): Promise<unknown>;
    close(): Promise<unknown>;
    toggle(): Promise<unknown>;
  };
  notch?: {
    setState(
      state: "compact" | "minimal" | "expanded",
      options?: { durationMs?: number },
    ): Promise<void> | void;
  };
};

interface Navigator {
  clipboard: {
    writeText(text: string): Promise<void>;
  };
}

declare class Notification {
  constructor(title: string, options?: { body?: string; tag?: string });
  onclick: (() => void) | null;
  close?: () => void;
}
