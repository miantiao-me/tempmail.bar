import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";
import type { VNode } from "../src/shared/kit.ts";
import { click, find, host, nodes, requestURL, settled, text } from "./helpers.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function stubClipboard() {
  const copied: string[] = [];
  vi.stubGlobal("navigator", {
    language: "en-US",
    clipboard: {
      writeText: async (value: string) => {
        copied.push(value);
      },
    },
  });
  return copied;
}

function assertUiContract(root: VNode) {
  for (const node of nodes(root)) {
    if (typeof node.props?.widthPercent === "number") {
      assert.ok(Number.isFinite(node.props.widthPercent), "widthPercent must be finite");
    }
    if (node.type === "ButtonBase") {
      if (node.props?.disabled === true) {
        assert.equal(typeof node.props.opacity, "number");
        assert.ok((node.props.opacity as number) < 1);
        assert.equal(node.props.hover, undefined);
        assert.equal(node.props.pressed, undefined);
      } else {
        assert.ok(
          typeof node.props?.focusRingColor === "string",
          `ButtonBase missing focusRingColor: ${String(node.props?.label ?? node.props?.key)}`,
        );
      }
    }
    if (node.type === "SegmentedBase" && node.props?.disabled === true) {
      const track = nodes(node).find(
        (child) => child.type === "Part" && child.props?.name === "track",
      );
      assert.equal(typeof track?.props?.opacity, "number");
      assert.ok((track?.props?.opacity as number) < 1);
      for (const segment of nodes(node).filter(
        (child) => child.type === "Part" && child.props?.name === "segment",
      )) {
        assert.equal(segment.props?.hover, undefined);
        assert.equal(segment.props?.pressed, undefined);
      }
    }
  }
}

test("copies a long address and pages or copies the entire message body", async () => {
  host();
  const copied = stubClipboard();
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
  vi.stubGlobal("fetch", async (url: Parameters<typeof fetch>[0]) => {
    urls.push(requestURL(url));
    return Response.json(
      requestURL(url).endsWith("/messages")
        ? [summary]
        : { ...summary, text: body, html: "<img src='https://invalid.example/tracker'>" },
    );
  });
  const mail = (await import("../src/index.ts")).default;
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
  assertUiContract(opened);
  click(find(opened, "下一页"));
  assert.match(text(mail.render({ inputs: { lang: "zh" } }).panel), /正文结束/);
  click(find(mail.render({ inputs: { lang: "zh" } }).panel, "复制正文"));
  await settled();
  assert.equal(copied.at(-1), body);
  assert.equal(urls.length, 2);
});

test("shows the latest verification code without opening the message", async () => {
  host();
  const copied = stubClipboard();
  const session = {
    email: "a000000" + "a".repeat(32) + "@chuan.info",
    token: "fixture-mailbox-token",
    lifetime: "10m",
    expiresAt: Date.now() + 600_000,
  };
  Object.assign($metrix, { secret: () => JSON.stringify(session) });
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: Parameters<typeof fetch>[0]) => {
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
  });
  const mail = (await import("../src/index.ts")).default;
  await mail.scheduled({ inputs: { lang: "zh" } });
  const panel = mail.render({ inputs: { lang: "zh" } }).panel;
  assert.match(text(panel), /482913/);
  assert.ok(urls.every((url) => url.endsWith("/messages")));
  click(find(panel, "复制验证码 482913"));
  await settled();
  assert.equal(copied.at(-1), "482913");
});

test("previews a code without reading, supports light -> dark -> light roundtrip and keeps its sender", async () => {
  host();
  const copied = stubClipboard();
  let changed: (() => void) | undefined;
  const removeEventListener = vi.fn<(type: string, cb: () => void) => void>();
  const media = {
    matches: false,
    addEventListener: (_: string, callback: () => void) => {
      changed = callback;
    },
    removeEventListener,
  };
  vi.stubGlobal("matchMedia", () => media);
  const invalidate = vi.fn<() => void>();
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
  const app = await import("../src/index.ts");
  const env = { inputs: { lang: "en" } };
  await app.event("lifecycle", { type: "start" });
  await app.scheduled(env);
  const panel = () => app.render(env).panel;
  const light1 = panel();
  assert.equal(light1.props?.preferredWidth, 720);
  assert.equal(light1.props?.preferredHeight, 520);
  for (const [width, height] of [
    [320, 480],
    [560, 300],
  ]) {
    const small = app.render({
      ...env,
      viewport: { width, height, titleBar: { height: 36, left: 84, right: 0 } },
    }).panel;
    assert.ok(find(small, "Copy code 007321"));
    assert.ok(find(small, "Newsletter"));
    assert.ok(find(small, "New inbox"));
  }
  assertUiContract(light1);
  assert.match(text(light1), /2 unread/);
  assert.ok(find(light1, "Read message"));
  click(find(light1, "Copy code 007321"));
  await settled();
  assert.equal(copied.at(-1), "007321");
  assert.match(text(panel()), /2 unread/);
  assert.equal(urls.length, 1);

  // Light -> Dark
  media.matches = true;
  invalidate.mockClear();
  changed?.();
  assert.equal(invalidate.mock.calls.length, 1);
  const dark = panel();
  assertUiContract(dark);
  assert.equal(dark.props?.theme, "vantablack");
  assert.notEqual(dark.props?.background, light1.props?.background);
  assert.notEqual(
    find(dark, "Copy code 007321").props?.background,
    find(light1, "Copy code 007321").props?.background,
  );

  // Dark -> Light full-tree roundtrip
  media.matches = false;
  changed?.();
  const light2 = panel();
  assertUiContract(light2);
  assert.equal(light2.props?.theme, "white");
  assert.equal(light2.props?.background, light1.props?.background);
  assert.equal(
    find(light2, "Copy code 007321").props?.background,
    find(light1, "Copy code 007321").props?.background,
  );

  click(find(panel(), "Newsletter"));
  await settled();
  assert.match(text(panel()), /1 unread/);
  assert.match(text(panel()), /Latest · Orbit/);
  assert.match(text(panel()), /Read online/);
  assert.equal(urls.length, 2);
  assert.equal(nodes(panel()).filter((node) => node.props?.label === "Copy code 007321").length, 1);
  const action = find(panel(), "More actions").props?.popoverMenuButton as {
    label: string;
    disabled: boolean;
    onClick(): void;
  }[];
  const remove = action.find((item) => item.label === "Delete inbox")!;
  assert.equal(remove.disabled, false);
  remove.onClick();
  assert.match(text(panel()), /Delete inbox\?/);
  assertUiContract(panel());
  click(find(panel(), "Cancel"));
  assert.doesNotMatch(text(panel()), /Delete inbox\?/);
  click(find(panel(), "New inbox"));
  assert.match(text(panel()), /Replace inbox\?/);
  const dialog = nodes(panel()).find((node) => node.props?.open)!;
  (dialog.props!.onOpenChange as (open: boolean) => void)(false);
  assert.doesNotMatch(text(panel()), /Replace inbox\?/);
  assert.equal(urls.length, 2);

  // Stop unbinds matchMedia listener.
  await app.event("lifecycle", { type: "stop" });
  assert.equal(removeEventListener.mock.calls.length, 1);
  assert.equal(removeEventListener.mock.calls[0]?.[0], "change");
});

test("holds the chosen lifetime during creation and lets the user cancel before replacement", async () => {
  host();
  stubClipboard();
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
  const app = await import("../src/index.ts");
  const panel = () => app.render({ inputs: { lang: "en" } }).panel;
  const lifetime = () => find(panel(), "Inbox lifetime").props!;
  await app.event("lifecycle", { type: "start" });
  (lifetime().onChange as (index: number) => void)(1);
  click(find(panel(), "New inbox"));
  assert.equal(urls.length, 0);
  click(find(panel(), "Replace inbox"));
  await settled();
  assert.match(urls[1]!, /\/cap\/1h\/example\.test\/challenge$/);
  assert.equal(lifetime().disabled, true);
  assertUiContract(panel());
  (lifetime().onChange as (index: number) => void)(0);
  click(find(panel(), "Cancel"));
  await settled();
  assert.equal(lifetime().disabled, false);
  assert.equal(lifetime().value, 1);
  assert.match(text(panel()), /paper@example.test/);
  assert.equal(urls.length, 2);
});

test("hides the notch on Linux and renders minimal, compact, and expanded states elsewhere", async () => {
  host();
  stubClipboard();
  const setState = vi.fn<(state: string, opts?: unknown) => Promise<void>>(async () => {});
  Object.assign($metrix, {
    platform: "linux",
    caniuse: async () => true,
    notch: { setState },
  });
  const app = await import("../src/index.ts");
  await app.event("lifecycle", { type: "start" });
  assert.equal(app.render({ inputs: { lang: "en" } }).notch, undefined);

  // Switch to darwin: empty session still provides minimal, compact, and expanded notch surfaces.
  Object.assign($metrix, { platform: "darwin" });
  const emptyNotch = app.render({ inputs: { lang: "en" } }).notch!;
  assert.ok(emptyNotch.minimal);
  assert.ok(emptyNotch.compact?.leading);
  assert.ok(emptyNotch.compact?.trailing);
  assert.ok(emptyNotch.expanded);
  assertUiContract(emptyNotch.expanded);

  // Active session with unread message & verification code.
  const { model } = await import("../src/state.ts");
  const email = "notch@example.test";
  model.session = {
    email,
    token: "fixture",
    lifetime: "10m",
    expiresAt: Date.now() + 300_000,
  };
  model.phase = "ready";
  model.messages = [
    {
      id: "m1",
      to: email,
      from: { name: "Acme", address: "no-reply@acme.test" },
      subject: "Your OTP is 654321",
      preview: "Code 654321",
      date: new Date().toISOString(),
    },
  ];
  const codeNotch = app.render({ inputs: { lang: "en" } }).notch!;
  assert.equal(codeNotch.minimal.props?.name, "ri:key-2-line");
  assert.equal(codeNotch.minimal.props?.textColor, "#a7beff");
  assert.ok(codeNotch.compact?.leading);
  assert.ok(codeNotch.compact?.trailing);
  assert.ok(text(codeNotch.compact.trailing).length <= 4);
  assert.match(text(codeNotch.expanded), /654321/);
  assertUiContract(codeNotch.expanded);
  // Ensure notch text nodes use font/textColor props instead of dynamic tw strings.
  for (const node of [...nodes(codeNotch.compact.leading), ...nodes(codeNotch.compact.trailing)]) {
    if (node.type === "Text") {
      assert.equal(node.props?.font, "monospace");
      assert.equal(typeof node.props?.textColor, "string");
    }
  }
});

test("renders em dash for invalid dates, guards NaN progress, and formats collapsed tray countdown in minutes", async () => {
  host();
  stubClipboard();
  const email = "edge@example.test";
  const { model } = await import("../src/state.ts");
  const app = await import("../src/index.ts");
  await app.event("lifecycle", { type: "start" });

  // NaN progress during computing never produces NaN widthPercent.
  model.phase = "computing";
  model.progress = Number.NaN;
  const computing = app.render({ inputs: { lang: "en" } }).panel;
  assertUiContract(computing);

  // Active session collapsed: tray shows minutes (not frozen seconds); expanded: shows MM:SS.
  model.session = {
    email,
    token: "fixture",
    lifetime: "10m",
    expiresAt: Date.now() + 540_000,
  };
  model.phase = "ready";
  model.messages = [];
  const collapsedTray = app.render({ inputs: { lang: "en" } }).tray;
  assert.match(collapsedTray.title, /^\d+m$/);

  await app.event("lifecycle", { type: "expand" });
  const expandedTray = app.render({ inputs: { lang: "en" } }).tray;
  assert.match(expandedTray.title, /^\d{2}:\d{2}$/);

  // Invalid / missing dates show "—" instead of "never" or "从未".
  model.messages = [
    {
      id: "bad-date",
      to: email,
      from: { name: "Sender" },
      subject: "Missing timestamp",
      preview: "Body",
      date: "not-a-date",
    },
  ];
  const enPanel = app.render({ inputs: { lang: "en" } }).panel;
  assert.doesNotMatch(text(enPanel), /\bnever\b/i);
  assert.match(text(enPanel), /—/);
  const zhPanel = app.render({ inputs: { lang: "zh" } }).panel;
  assert.doesNotMatch(text(zhPanel), /从未/);
  assert.match(text(zhPanel), /—/);
});

test("notification click event opens the panel, selects the message, and marks it read", async () => {
  host();
  stubClipboard();
  const open = vi.fn<() => Promise<void>>(async () => {});
  const email = "click@example.test";
  const session = {
    email,
    token: "fixture",
    lifetime: "10m",
    expiresAt: Date.now() + 300_000,
  };
  Object.assign($metrix, {
    secret: () => JSON.stringify(session),
    panel: { open },
  });
  const tags: string[] = [];
  vi.stubGlobal(
    "Notification",
    class {
      tag: string;
      constructor(_title: string, options?: { tag?: string }) {
        this.tag = options?.tag ?? "";
        tags.push(this.tag);
      }
      close() {}
    },
  );
  const first = {
    id: "m1",
    to: email,
    from: { name: "Acme" },
    subject: "Welcome",
    preview: "Hi",
    date: new Date().toISOString(),
  };
  const second = {
    id: "m2",
    to: email,
    from: { name: "Auth" },
    subject: "Your code is 314159",
    preview: "Use 314159",
    date: new Date().toISOString(),
  };
  let list = [first];
  vi.stubGlobal("fetch", async (url: Parameters<typeof fetch>[0]) => {
    const u = requestURL(url);
    return Response.json(u.endsWith("/messages") ? list : { ...second, text: "Code: 314159" });
  });

  const app = await import("../src/index.ts");
  await app.event("lifecycle", { type: "start" });
  await app.scheduled({ inputs: { lang: "en" } });
  list = [second, first];
  await app.scheduled({ inputs: { lang: "en" } });
  assert.deepEqual(tags, ["tempmail-m2"]);

  await app.event("system", { type: "notification.click", tag: "tempmail-m2" });
  assert.equal(open.mock.calls.length, 1);
  const panel = app.render({ inputs: { lang: "en" } }).panel;
  assert.match(text(panel), /1 unread/);
  assert.match(text(panel), /Code: 314159/);
});
