import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import mail from "../src/index.ts";
import { click, find, host, nodes, requestURL, settled, text } from "./helpers.ts";

host();
const copied: string[] = [];
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    clipboard: {
      writeText: async (value: string) => {
        copied.push(value);
      },
    },
  },
});

test("copies a long address and pages or copies the entire message body", async () => {
  const email = "a000000" + "a".repeat(32) + "@chuan.info";
  const session = {
    email,
    token: "fixture-mailbox-token",
    lifetime: "10m",
    expiresAt: Date.now() + 600_000,
  };
  Object.assign($metrix, { secret: () => JSON.stringify(session) });
  const body = "验证码：123456\n" + "长正文".repeat(6000) + "正文结束";
  const summary = {
    id: "long",
    from: { name: "Example", address: "sender@example.com" },
    to: email,
    subject: "长邮件",
    preview: "验证码",
    date: new Date().toISOString(),
  };
  const urls: string[] = [];
  globalThis.fetch = async (url) => {
    urls.push(requestURL(url));
    return Response.json(
      requestURL(url).endsWith("/messages")
        ? [summary]
        : { ...summary, text: body, html: "<img src='https://invalid.example/tracker'>" },
    );
  };
  await mail.scheduled({ inputs: { lang: "zh" } });
  click(find(mail.render({ inputs: { lang: "zh" } }).panel, "复制邮箱地址"));
  await settled();
  assert.equal(copied.at(-1), email);
  const row = find(mail.render({ inputs: { lang: "zh" } }).panel, "长邮件");
  click(row);
  click(row);
  await settled();
  const opened = mail.render({ inputs: { lang: "zh" } }).panel;
  assert.match(text(opened), /长正文/);
  assert.doesNotMatch(text(opened), /1 封未读/);
  assert.doesNotMatch(text(opened), /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  click(find(opened, "下一页"));
  assert.match(text(mail.render({ inputs: { lang: "zh" } }).panel), /正文结束/);
  click(find(mail.render({ inputs: { lang: "zh" } }).panel, "复制正文"));
  await settled();
  assert.equal(copied.at(-1), body);
  assert.equal(urls.length, 2);
});

test("shows the latest verification code without opening the message", async () => {
  // Same mailbox as the previous test; the model keeps its restored session.
  const session = {
    email: "a000000" + "a".repeat(32) + "@chuan.info",
    token: "fixture-mailbox-token",
    lifetime: "10m",
    expiresAt: Date.now() + 600_000,
  };
  Object.assign($metrix, { secret: () => JSON.stringify(session) });
  const urls: string[] = [];
  globalThis.fetch = async (url) => {
    urls.push(requestURL(url));
    return Response.json([
      {
        id: "otp",
        from: { address: "noreply@example.com" },
        to: session.email,
        subject: "Your verification code is 482913",
        preview: "Use it within 10 minutes",
        date: new Date().toISOString(),
      },
    ]);
  };
  await mail.scheduled({ inputs: { lang: "zh" } });
  const panel = mail.render({ inputs: { lang: "zh" } }).panel;
  assert.match(text(panel), /482913/);
  assert.ok(urls.every((url) => url.endsWith("/messages")));
  click(find(panel, "复制验证码 482913"));
  await settled();
  assert.equal(copied.at(-1), "482913");
});

test("previews a code without reading, respects theme changes and keeps its sender on another message", async () => {
  vi.resetModules();
  host();
  let changed: (() => void) | undefined;
  const media = {
    matches: false,
    addEventListener: (_: string, callback: () => void) => {
      changed = callback;
    },
  };
  vi.stubGlobal("matchMedia", () => media);
  const invalidate = vi.fn();
  const email = "paper@example.test";
  Object.assign($metrix, {
    invalidate,
    secret: () =>
      JSON.stringify({ email, token: "fixture", lifetime: "1h", expiresAt: Date.now() + 60_000 }),
  });
  const entry = {
    id: "otp",
    to: email,
    from: { name: "Orbit", address: "mail@example.test" },
    date: new Date().toISOString(),
    subject: "Sign in",
    preview: "Verification code: 007321",
  };
  const news = {
    ...entry,
    id: "news",
    from: { name: "Studio" },
    subject: "Newsletter",
    preview: "New issue",
  };
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    urls.push(url);
    return Response.json(
      url.endsWith("/messages") ? [entry, news] : { ...news, text: "Read online" },
    );
  });
  try {
    const app = await import("../src/index.ts");
    const env = { inputs: { lang: "en" } };
    await app.event("lifecycle", { type: "start" });
    await app.scheduled(env);
    const panel = () => app.render(env).panel;
    const light = panel();
    assert.match(text(light), /2 unread/);
    assert.ok(find(light, "Read message"));
    click(find(light, "Copy code 007321"));
    await settled();
    assert.equal(copied.at(-1), "007321");
    assert.match(text(panel()), /2 unread/);
    assert.equal(urls.length, 1);
    media.matches = true;
    invalidate.mockClear();
    changed?.();
    assert.equal(invalidate.mock.calls.length, 1);
    assert.notEqual(panel().props?.background, light.props?.background);
    assert.notEqual(
      find(panel(), "Copy code 007321").props?.background,
      find(light, "Copy code 007321").props?.background,
    );
    click(find(panel(), "Newsletter"));
    await settled();
    assert.match(text(panel()), /1 unread/);
    assert.match(text(panel()), /Latest · Orbit/);
    assert.match(text(panel()), /Read online/);
    assert.equal(urls.length, 2);
    assert.equal(
      nodes(panel()).filter((node) => node.props?.label === "Copy code 007321").length,
      1,
    );
    const action = find(panel(), "More actions").props?.popoverMenuButton as {
      label: string;
      disabled: boolean;
      onClick(): void;
    }[];
    const remove = action.find((item) => item.label === "Delete inbox")!;
    assert.equal(remove.disabled, false);
    remove.onClick();
    assert.match(text(panel()), /Delete inbox\?/);
    click(find(panel(), "Cancel"));
    assert.doesNotMatch(text(panel()), /Delete inbox\?/);
    click(find(panel(), "New inbox"));
    assert.match(text(panel()), /Replace inbox\?/);
    const dialog = nodes(panel()).find((node) => node.props?.open)!;
    (dialog.props!.onOpenChange as (open: boolean) => void)(false);
    assert.doesNotMatch(text(panel()), /Replace inbox\?/);
    assert.equal(urls.length, 2);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("holds the chosen lifetime during creation and lets the user cancel before replacement", async () => {
  vi.resetModules();
  host();
  const email = "paper@example.test";
  Object.assign($metrix, {
    secret: () =>
      JSON.stringify({ email, token: "fixture", lifetime: "10m", expiresAt: Date.now() + 600_000 }),
  });
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    urls.push(url);
    if (url.endsWith("/domains"))
      return Response.json({ domains: ["example.test"], defaultDomain: "example.test" });
    return new Promise<Response>((_, reject) => {
      init.signal!.addEventListener("abort", () => reject(new Error("cancelled")));
    });
  });
  try {
    const app = await import("../src/index.ts");
    const panel = () => app.render({ inputs: { lang: "en" } }).panel;
    const lifetime = () => find(panel(), "Inbox lifetime").props!;
    await app.event("lifecycle", { type: "start" });
    (lifetime().onChange as (index: number) => void)(1);
    click(find(panel(), "New inbox"));
    assert.equal(urls.length, 0);
    click(find(panel(), "Replace inbox"));
    await settled();
    assert.match(urls[1], /\/cap\/1h\/example\.test\/challenge$/);
    assert.equal(lifetime().disabled, true);
    (lifetime().onChange as (index: number) => void)(0);
    click(find(panel(), "Cancel"));
    await settled();
    assert.equal(lifetime().disabled, false);
    assert.equal(lifetime().value, 1);
    assert.match(text(panel()), /paper@example.test/);
    assert.equal(urls.length, 2);
  } finally {
    vi.unstubAllGlobals();
  }
});
