import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";

afterEach(() => vi.useRealTimers());
import { messageText, codes } from "../src/api.ts";
import { MailModel } from "../src/state.ts";
import { host, requestURL } from "./helpers.ts";

const email = "fixture@chuan.info";
const session = () => ({
  email,
  token: "mailbox-bearer-fixture",
  expiresAt: Date.now() + 60_000,
  lifetime: "10m" as const,
});
const summary = {
  id: "message-1",
  from: { name: "Example", address: "sender@example.com" },
  to: email,
  subject: "验证邮件",
  preview: "验证码",
  date: "2026-11-10T00:00:00Z",
};
function setup(saved = "") {
  host();
  let secret = saved;
  let failSave = false;
  Object.assign($metrix, {
    secret: () => secret,
    setSecret: async (_name: string, value: string) => {
      if (failSave) throw new Error("keychain unavailable");
      secret = value;
    },
    deleteSecret: async () => {
      secret = "";
    },
  });
  const model = new MailModel();
  model.restore();
  model.activate();
  return {
    model,
    secret: () => secret,
    failSave: (value: boolean) => {
      failSave = value;
    },
  };
}
test("coalesces inbox creation, reuses the solution on retry, and stores the bearer in secrets", async () => {
  const env = setup();
  const bodies: string[] = [];
  let challenges = 0;
  globalThis.fetch = async (url, init) => {
    const path = new URL(requestURL(url)).pathname;
    if (path.endsWith("domains"))
      return Response.json({ domains: ["chuan.info"], defaultDomain: "chuan.info" });
    if (path.endsWith("challenge")) {
      challenges++;
      return Response.json({
        success: true,
        token: "fixture-challenge",
        email,
        expires: Date.now() + 60_000,
        challenge: { c: 1, s: 16, d: 2 },
      });
    }
    if (path.endsWith("redeem")) {
      assert.ok(init && typeof init.body === "string");
      bodies.push(init.body);
      return bodies.length === 1
        ? new Response("{}", { status: 503, headers: { "Retry-After": "0" } })
        : Response.json({ success: true, ...session(), expires: 1 });
    }
    assert.fail(`Unexpected request ${path}`);
  };
  await Promise.all([env.model.create(), env.model.create()]);
  assert.equal(challenges, 1);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);
  assert.deepEqual(JSON.parse(bodies[0]!), { token: "fixture-challenge", solutions: [359] });
  assert.equal(env.model.session?.email, email);
  assert.equal(env.model.phase, "ready");
  assert.equal(JSON.parse(env.secret()).token, "mailbox-bearer-fixture");
  assert.ok(
    !String(localStorage.getItem("tempmail:mailbox:v1")).includes("mailbox-bearer-fixture"),
  );
});
test("retains a new inbox after a save failure so it can retry without creating another", async () => {
  const env = setup();
  env.failSave(true);
  let creates = 0;
  globalThis.fetch = async (url) => {
    if (requestURL(url).endsWith("domains"))
      return Response.json({ domains: ["chuan.info"], defaultDomain: "chuan.info" });
    if (requestURL(url).endsWith("challenge")) {
      creates++;
      return Response.json({
        success: true,
        token: "fixture-challenge",
        email,
        expires: Date.now() + 60_000,
        challenge: { c: 1, s: 16, d: 1 },
      });
    }
    return Response.json({ success: true, ...session() });
  };
  await env.model.create();
  assert.equal(env.model.phase, "save-error");
  assert.equal(env.model.session?.email, email);
  env.failSave(false);
  await env.model.retrySave();
  assert.equal(env.model.phase, "ready");
  assert.equal(creates, 1);
});
test("fetches bodies separately, shows plain text, and marks read after opening", async () => {
  const { model } = setup(JSON.stringify(session()));
  const urls: string[] = [];
  globalThis.fetch = async (url, init) => {
    urls.push(requestURL(url));
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mailbox-bearer-fixture");
    return Response.json(
      requestURL(url).endsWith("/messages")
        ? [summary]
        : {
            ...summary,
            text: "验证码：123456",
            html: "<script>fetch('https://evil.example')</script>",
          },
    );
  };
  await model.refresh();
  assert.equal(model.unread, 1);
  await model.readMessage("message-1");
  assert.equal(model.unread, 0);
  assert.equal(model.body, "验证码：123456");
  assert.deepEqual(codes(model.body), ["123456"]);
  assert.equal(urls.length, 2);
  assert.equal(
    messageText({
      html: "<style>bad</style><script>bad</script><p>One &amp; two</p><p>Next</p>",
      text: null,
    }),
    "One & two\nNext",
  );
});
test("keeps the inbox after a message 404 and requires confirmation before deletion", async () => {
  const { model } = setup(JSON.stringify(session()));
  let deletes = 0;
  globalThis.fetch = async (_url, init) => {
    if (init?.method === "DELETE") {
      deletes++;
      return new Response(null, { status: 204 });
    }
    return new Response("{}", { status: 404 });
  };
  await model.readMessage("gone");
  assert.ok(model.detailError);
  assert.equal(model.session?.email, email);
  model.confirm = "delete";
  model.confirm = "";
  assert.equal(deletes, 0);
  model.confirm = "delete";
  await model.confirmAction();
  assert.equal(deletes, 1);
  assert.equal(model.session, null);
});
test("stops polling at expiry and ignores stale responses", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000 });
  const { model } = setup(JSON.stringify(session()));
  let release!: (response: Response) => void;
  globalThis.fetch = async () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const pending = model.refresh();
  model.confirm = "replace";
  vi.advanceTimersByTime(61_000);
  model.tick();
  release(Response.json([summary]));
  await pending;
  assert.equal(model.session, null);
  assert.equal(model.phase, "expired");
  assert.equal(model.confirm, "");
  assert.equal(model.messages.length, 0);
});

test("keeps the current inbox and polling after a replacement hits a rate limit", async () => {
  const { model } = setup(JSON.stringify(session()));
  const schedules: (number | null)[] = [];
  Object.assign($metrix, {
    schedule: (delay: number | null) => {
      schedules.push(delay);
    },
  });
  globalThis.fetch = async (url) =>
    requestURL(url).endsWith("domains")
      ? Response.json({ domains: ["chuan.info"], defaultDomain: "chuan.info" })
      : new Response("{}", { status: 429, headers: { "Retry-After": "120" } });
  await model.create(true);
  assert.equal(model.session?.email, email);
  assert.equal(model.phase, "ready");
  assert.equal(schedules.at(-1), 60_000);
  globalThis.fetch = async () => Response.json([summary]);
  await model.refresh();
  assert.equal(model.messages.length, 1);
});

test("finishes deleting the old secret before saving the new session for restart", async () => {
  host();
  let secret = JSON.stringify({ ...session(), expiresAt: 1 });
  let release!: () => void;
  Object.assign($metrix, {
    secret: () => secret,
    deleteSecret: async () => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      secret = "";
    },
    setSecret: async (_key: string, value: string) => {
      secret = value;
    },
  });
  const model = new MailModel();
  model.restore();
  model.activate();
  await new Promise((resolve) => setImmediate(resolve));
  model.session = {
    email: "new@chuan.info",
    token: "new-fixture-token",
    expiresAt: Date.now() + 60_000,
    lifetime: "10m",
  };
  model.phase = "save-error";
  const save = model.retrySave();
  await new Promise((resolve) => setImmediate(resolve));
  release();
  await save;
  await new Promise((resolve) => setImmediate(resolve));
  const restored = new MailModel();
  restored.restore();
  assert.equal(restored.session?.email, "new@chuan.info");
});

test("allows saving again after deleting an unsaved inbox fails", async () => {
  const env = setup();
  env.failSave(true);
  env.model.session = {
    email,
    token: "pending-fixture-token",
    expiresAt: Date.now() + 60_000,
    lifetime: "10m",
  };
  env.model.phase = "save-error";
  globalThis.fetch = async () => {
    throw new Error("network unavailable");
  };
  env.model.confirm = "delete";
  await env.model.confirmAction();
  assert.equal(env.model.phase, "save-error");
  env.failSave(false);
  await env.model.retrySave();
  assert.equal(env.model.phase, "ready");
  assert.equal(JSON.parse(env.secret()).token, "pending-fixture-token");
});

test("preserves verification links and renders messages as plain text", () => {
  const html =
    '<p>请<a href="https://verify.example/activate?token=abc&amp;next=%2F">验证邮箱</a></p><img src="https://tracker.example/x"><script>bad()</script>';
  for (const value of [
    messageText({ html, text: null }),
    messageText({ html, text: "请验证邮箱" }),
  ]) {
    assert.ok(value.includes("https://verify.example/activate?token=abc&next=%2F"));
    assert.ok(!value.includes("tracker.example"));
    assert.ok(!value.includes("bad()"));
  }
});

test("notifies only for mail arriving after the first list and includes the code", async () => {
  const { model } = setup(JSON.stringify(session()));
  model.lang = "zh";
  const sent: string[] = [];
  vi.stubGlobal(
    "Notification",
    class {
      constructor(title: string) {
        sent.push(title);
      }
      close() {}
    },
  );
  const messages = [summary];
  globalThis.fetch = async () => Response.json(messages);
  await model.refresh();
  messages.unshift({ ...summary, id: "2", subject: "Your code is 482913" });
  await model.refresh();
  assert.deepEqual(sent, ["验证码 482913"]);
  vi.unstubAllGlobals();
});

test("copies the new address and only the most recent incoming code, including body-only codes", async () => {
  const { model } = setup();
  const writeText = vi.fn<(value: string) => Promise<void>>(async () => {});
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  model.autoCopyCode = true;
  globalThis.fetch = async (url) => {
    const path = requestURL(url);
    if (path.endsWith("domains"))
      return Response.json({ domains: ["chuan.info"], defaultDomain: "chuan.info" });
    if (path.endsWith("challenge"))
      return Response.json({
        success: true,
        token: "fixture-challenge",
        email,
        expires: Date.now() + 60000,
        challenge: { c: 1, s: 16, d: 1 },
      });
    if (path.endsWith("redeem")) return Response.json({ success: true, ...session() });
    if (path.endsWith("/messages"))
      return Response.json([summary, { ...summary, id: "older", subject: "Code 123456" }]);
    return Response.json({ ...summary, text: "Verification code: 482913" });
  };
  await model.handleShortcut();
  await model.refresh();
  await model.refresh();
  assert.deepEqual(writeText.mock.calls, [[email], ["482913"]]);
  assert.equal(model.unread, 2);
  assert.equal(model.latestCode()?.code, "482913");
  assert.equal(model.body, "");
  vi.unstubAllGlobals();
});

test("ticks the visible notch without rescheduling mail requests", () => {
  vi.useFakeTimers();
  const { model } = setup(JSON.stringify(session()));
  const invalidate = vi.fn<() => void>();
  const schedule = vi.fn<(delay: number | null) => void>();
  let notch = "compact";
  Object.assign($metrix, { outputs: () => ({ notch }), invalidate, schedule });
  model.syncClock();
  vi.advanceTimersByTime(2000);
  assert.equal(invalidate.mock.calls.length, 2);
  assert.equal(schedule.mock.calls.length, 0);
  notch = "";
  model.syncClock();
  vi.advanceTimersByTime(2000);
  assert.equal(invalidate.mock.calls.length, 2);
  // Collapsed background timer still refreshes on a minute-safe cadence.
  vi.advanceTimersByTime(28_000);
  assert.equal(invalidate.mock.calls.length, 3);
  model.stop();
});

test("merges burst notifications, caps at 30, protects UTF-16 pairs, clicks to read, and withdraws on opt-out/expiry/delete/stop", async () => {
  const { model } = setup(JSON.stringify(session()));
  model.lang = "en";
  const open = vi.fn<() => Promise<void>>(async () => {});
  const writeText = vi.fn<(value: string) => Promise<void>>(async () => {});
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  Object.assign($metrix, { panel: { open }, platform: "windows" });

  const active: { title: string; body: string; tag: string; onclick: (() => void) | null }[] = [];
  vi.stubGlobal(
    "Notification",
    class {
      tag: string;
      onclick: (() => void) | null = null;
      constructor(title: string, options?: { body?: string; tag?: string }) {
        this.tag = options?.tag ?? "";
        active.push({ title, body: options?.body ?? "", tag: this.tag, onclick: null });
      }
      close() {
        const idx = active.findIndex((item) => item.tag === this.tag);
        if (idx >= 0) active.splice(idx, 1);
      }
    },
  );

  let messages = [summary];
  globalThis.fetch = async (url, init) => {
    if (init?.method === "DELETE") return new Response(null, { status: 204 });
    if (requestURL(url).endsWith("/messages")) return Response.json(messages);
    const id = requestURL(url).split("/").at(-1)!;
    const hit = messages.find((m) => m.id === id) ?? summary;
    return Response.json({ ...hit, text: "Full text for " + id });
  };

  // Baseline load stays silent.
  await model.refresh();
  assert.equal(active.length, 0);

  // Burst of 2 messages merges into one notification and protects Windows 63 UTF-16 limit + surrogate pairs.
  messages = [
    { ...summary, id: "long-emoji", subject: "🚀".repeat(40), preview: "No code" },
    { ...summary, id: "m2", subject: "Second mail", preview: "No code" },
    ...messages,
  ];
  await model.refresh();
  assert.equal(active.length, 1);
  assert.ok(active[0]!.title.length <= 63);
  assert.match(active[0]!.title, /^2 new messages · 🚀+…$/u);
  assert.ok(!/[\uD800-\uDBFF]…$/.test(active[0]!.title));

  // Click notification opens panel, selects the message, marks read, and withdraws notification.
  await model.openNotification(active[0]!.tag);
  assert.equal(open.mock.calls.length, 1);
  assert.equal(model.selectedId, "long-emoji");
  assert.ok(model.readIds.has("long-emoji"));
  assert.equal(active.length, 0);

  // Cap active notifications at 30 so host quota (64) is never hit.
  for (let i = 1; i <= 35; i++) {
    messages = [
      { ...summary, id: `burst-${i}`, subject: `Code ${100000 + i}`, preview: "" },
      ...messages.slice(0, 19),
    ];
    await model.refresh();
    assert.ok(active.length <= 30);
  }
  assert.ok(active.length > 0);

  // Opt-out closes all pending notifications immediately.
  model.setNotify(false);
  assert.equal(active.length, 0);

  // Expiry withdraws notifications.
  model.setNotify(true);
  messages = [{ ...summary, id: "exp-1", subject: "Code 999888", preview: "" }, ...messages];
  await model.refresh();
  assert.equal(active.length, 1);
  model.session!.expiresAt = Date.now() - 1000;
  model.tick();
  assert.equal(active.length, 0);

  // Delete & stop withdraw notifications.
  model.session = session();
  model.phase = "ready";
  await model.refresh();
  messages = [{ ...summary, id: "del-1", subject: "Code 777666", preview: "" }, ...messages];
  await model.refresh();
  assert.equal(active.length, 1);
  model.confirm = "delete";
  await model.confirmAction();
  assert.equal(active.length, 0);

  model.session = session();
  model.phase = "ready";
  await model.refresh();
  messages = [{ ...summary, id: "stop-1", subject: "Code 555444", preview: "" }, ...messages];
  await model.refresh();
  assert.equal(active.length, 1);
  model.stop();
  assert.equal(active.length, 0);
  vi.unstubAllGlobals();
});

test("aborts in-flight deleteMailbox on stop and skips notch expansion on Linux", async () => {
  const { model } = setup(JSON.stringify(session()));
  const setState = vi.fn<(state: string) => Promise<void>>(async () => {});
  Object.assign($metrix, {
    platform: "linux",
    caniuse: async () => true,
    notch: { setState },
  });

  // Linux skips expandNotch even when a code arrives.
  let messages = [summary];
  let aborted = false;
  globalThis.fetch = async (url, init) => {
    if (init?.method === "DELETE") {
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      });
    }
    return Response.json(requestURL(url).endsWith("/messages") ? messages : summary);
  };
  await model.refresh();
  messages = [{ ...summary, id: "code-linux", subject: "Code 246810" }, ...messages];
  await model.refresh();
  assert.equal(setState.mock.calls.length, 0);

  // lifecycle stop aborts in-flight deleteMailbox request.
  model.confirm = "delete";
  const deleting = model.confirmAction();
  await new Promise((resolve) => setImmediate(resolve));
  model.stop();
  await deleting;
  assert.equal(aborted, true);
});

test("preheats default language from locale with hyphen and underscore support", async () => {
  const { detectLang } = await import("../src/shared/lang.ts");
  assert.equal(detectLang("en-US"), "en");
  assert.equal(detectLang("zh-CN"), "zh");
  assert.equal(detectLang("zh_CN"), "zh");
  assert.equal(detectLang("zh_Hans_SG"), "zh");
  assert.equal(detectLang("zh-TW"), "en");
});
