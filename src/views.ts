import { textPage, type Message } from "./api.ts";
import { ICON_NAMES } from "./shared/icons.ts";
import { ago, h, Icon, t, T, when, type IconName, type VNode } from "./shared/kit.ts";
import { copyText } from "./shared/service.ts";
import { model as m, type Phase } from "./state.ts";
import { brandMark, mailTheme, NOTCH_INK, notchTheme } from "./theme.ts";

const label = (zh: string, en: string) => t(m.lang, zh, en);
const PAGE = 16_000;
const sender = (item: Message) => item.from?.name || item.from?.address || "—";
const subject = (item: Message) => item.subject || label("无主题", "No subject");
const target = "shrink-0 cursor-pointer hover:bg-text/5 active:bg-text/10 focus-visible:bg-text/10";

function clampPercent(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
}

function iconButton(
  name: IconName,
  onClick: () => void,
  options: { tooltip: string; disabled?: boolean; color?: string; notch?: boolean },
): VNode {
  const c = options.notch ? notchTheme : mailTheme();
  const { tooltip, disabled = false, color = c.muted } = options;
  return h(
    "ButtonBase",
    {
      width: 30,
      height: 30,
      center: true,
      radius: 6,
      borderWidth: 1,
      borderColor: "transparent",
      label: tooltip,
      disabled,
      tooltip,
      tw: disabled ? "shrink-0" : target,
      ...(disabled
        ? { opacity: 0.45 }
        : {
            focusVisible: { borderColor: c.accent },
            focusRingColor: c.accent,
            onClick,
          }),
    },
    Icon(name, 16, color),
  );
}

function copyCode(code: string, source?: string, notch = false): VNode {
  const c = notch ? notchTheme : mailTheme();
  const action = label("复制验证码", "Copy code");
  return h(
    "ButtonBase",
    {
      key: "code-" + code,
      label: action + " " + code,
      tooltip: action,
      background: c.wash,
      borderWidth: 1,
      borderColor: "transparent",
      focusVisible: { borderColor: c.accent },
      focusRingColor: c.accent,
      height: notch ? 44 : 54,
      radius: 6,
      fillWidth: true,
      tw: "flex-row items-center gap-3 px-3 min-w-0 shrink-0 cursor-pointer hover:opacity-85 active:opacity-70 focus-visible:opacity-80",
      onClick: () => void copyText(code, m.lang),
    },
    T(code, {
      font: "monospace",
      fontSize: notch ? 18 : 22,
      fontWeight: 600,
      letterSpacing: 1.3,
      textColor: c.code,
      dragData: { text: code },
      tw: "shrink-0",
    }),
    source
      ? T(source, {
          textColor: notch ? "#c7cbd7" : c.muted,
          tooltip: source,
          tw: "flex-1 min-w-0 truncate text-[11px]",
        })
      : h("Spacer"),
    Icon("copy", 16, c.code),
  );
}

function durations(): VNode {
  const c = mailTheme();
  const value = m.lifetime === "1h" ? 1 : 0;
  const choices = [label("10 分钟", "10 minutes"), label("1 小时", "1 hour")];
  return h(
    "SegmentedBase",
    {
      key: "lifetime",
      label: label("邮箱有效期", "Inbox lifetime"),
      value,
      disabled: m.busy,
      onChange: (index: number) => {
        if (m.busy) return;
        m.lifetime = index === 1 ? "1h" : "10m";
        $metrix.invalidate();
      },
    },
    h(
      "Part",
      {
        name: "track",
        height: 34,
        radius: 6,
        padding: 3,
        gap: 2,
        background: c.sidebar,
        ...(m.busy ? { opacity: 0.45 } : {}),
      },
      choices.map((text, index) => {
        const selected = index === value;
        return h(
          "Part",
          {
            name: "segment",
            index,
            label: text,
            height: 28,
            paddingX: 11,
            radius: 4,
            borderWidth: 1,
            borderColor: selected ? c.line : "transparent",
            background: selected ? c.paper : "transparent",
            ...(!m.busy && {
              cursor: "pointer",
              hover: { background: selected ? c.paper : c.hover },
              pressed: { background: c.selected },
              focusVisible: { borderColor: c.accent },
              focusRingColor: c.accent,
            }),
          },
          T(text, { fontSize: 12, fontWeight: 550, textColor: selected ? c.code : c.muted }),
        );
      }),
    ),
  );
}

function actionButton(
  text: string,
  onClick: () => void,
  {
    tone = "plain",
    disabled = false,
    width,
    icon,
    notch = false,
    autoFocus,
  }: {
    tone?: "plain" | "primary" | "danger";
    disabled?: boolean;
    width?: number;
    icon?: IconName;
    notch?: boolean;
    autoFocus?: boolean;
  } = {},
): VNode {
  const c = notch ? notchTheme : mailTheme();
  const fill = tone === "primary" ? c.ink : tone === "danger" ? c.danger : c.paper;
  const ink = tone === "plain" ? c.ink : c.paper;
  return h(
    "ButtonBase",
    {
      label: text,
      ...(autoFocus && { autoFocus }),
      disabled,
      height: 34,
      radius: 6,
      gap: 6,
      ...(width ? { width } : { paddingX: 13 }),
      background: fill,
      borderWidth: 1,
      borderColor: tone === "plain" ? c.line : fill,
      ...(disabled
        ? { opacity: 0.45 }
        : {
            cursor: "pointer",
            onClick,
            hover: tone === "plain" ? { background: c.hover } : { opacity: 0.85 },
            pressed: { opacity: 0.7 },
            focusVisible: { borderColor: c.accent },
            focusRingColor: c.accent,
          }),
    },
    icon && Icon(icon, 15, ink),
    T(text, { textColor: ink, fontSize: 12.5, fontWeight: 550 }),
  );
}

function createButton(replace: boolean): VNode {
  if (m.phase === "preparing" || m.phase === "computing")
    return actionButton(label("取消", "Cancel"), () => m.cancelCreate(), { width: 116 });
  const text = replace ? label("换新邮箱", "New inbox") : label("创建邮箱", "Create inbox");
  return actionButton(
    text,
    () => {
      if (!replace) return void m.create();
      m.confirm = "replace";
      $metrix.invalidate();
    },
    {
      tone: replace ? "plain" : "primary",
      disabled: !m.active || m.busy || m.phase === "save-error",
      width: 116,
      icon: "plus",
    },
  );
}

export function clock(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(safe / 60)
    .toString()
    .padStart(2, "0")}:${(safe % 60).toString().padStart(2, "0")}`;
}

export function trayClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return "<1m";
  return `${Math.ceil(seconds / 60)}m`;
}

const STAGES: Partial<Record<Phase, [string, string]>> = {
  preparing: ["准备中…", "Preparing…"],
  computing: ["正在完成官方计算挑战…", "Solving the official challenge…"],
  creating: ["正在创建邮箱…", "Creating inbox…"],
  saving: ["正在保存会话…", "Saving session…"],
  deleting: ["正在删除…", "Deleting…"],
};

function ttlRatio(): number {
  if (!m.session) return 0;
  const total = m.session.lifetime === "1h" ? 3600 : 600;
  const ratio = m.remaining / total;
  return Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
}

function ttlColor(ratio: number, c = mailTheme()): string {
  return ratio < 0.15 ? c.danger : ratio < 0.3 ? c.warning : c.accent;
}

function topHeader(narrow: boolean): VNode {
  const c = mailTheme();
  const stage = STAGES[m.phase];
  const status = stage ? label(...stage) : m.error;
  const ratio = ttlRatio();
  const more = label("更多操作", "More actions");
  return h(
    "Row",
    { height: 50, background: c.sidebar, tw: "items-center gap-2 px-4 shrink-0" },
    brandMark(21),
    (!narrow || !m.session) &&
      T("TempMail.Best", { textColor: c.ink, tw: "text-[13px] font-semibold shrink-0" }),
    status
      ? T(status, {
          tooltip: status,
          textColor: stage ? c.code : c.warning,
          tw: "flex-1 min-w-0 truncate text-end text-[12px]",
        })
      : h("Spacer"),
    !status &&
      m.session &&
      T(clock(m.remaining), {
        font: "monospace",
        fontSize: 13,
        fontWeight: 550,
        textColor: ratio < 0.3 ? ttlColor(ratio) : c.ink,
        tw: "shrink-0",
      }),
    !status &&
      m.session &&
      T(label("后过期", "left"), { textColor: c.muted, tw: "shrink-0 text-[11px]" }),
    m.session &&
      iconButton("refresh", () => void m.refresh(), {
        tooltip: label("刷新收件箱", "Refresh inbox"),
        disabled: m.loading || m.busy || m.phase === "save-error",
      }),
    h(
      "ButtonBase",
      {
        key: "actions",
        width: 30,
        height: 30,
        center: true,
        radius: 6,
        borderWidth: 1,
        borderColor: "transparent",
        focusVisible: { borderColor: c.accent },
        focusRingColor: c.accent,
        label: more,
        tooltip: more,
        tw: target,
        popoverMenuButton: [
          {
            label: label("打开官网", "Open website"),
            icon: ICON_NAMES.external,
            onClick: () => $metrix.openURL("https://tempmail.best"),
          },
          ...(m.session
            ? [
                {
                  label: label("删除邮箱", "Delete inbox"),
                  icon: ICON_NAMES.trash,
                  danger: true,
                  disabled: m.busy || !m.active,
                  onClick: () => {
                    m.confirm = "delete";
                    $metrix.invalidate();
                  },
                },
              ]
            : []),
        ],
      },
      Icon("more", 16, c.ink),
    ),
  );
}

function address(): VNode {
  const c = mailTheme();
  const email = m.session!.email;
  const copyLabel = label("复制邮箱地址", "Copy email address");
  return h(
    "ButtonBase",
    {
      label: copyLabel,
      tooltip: copyLabel + " · " + email,
      height: 30,
      radius: 6,
      borderWidth: 1,
      borderColor: "transparent",
      focusVisible: { borderColor: c.accent },
      focusRingColor: c.accent,
      tw: "flex-row items-center gap-2 min-w-0 " + target,
      onClick: () => void copyText(email, m.lang),
    },
    T(email, {
      textColor: c.muted,
      dragData: { text: email },
      truncateMiddle: true,
      tw: "min-w-0 truncate text-[12.5px] shrink",
    }),
    Icon("copy", 15, c.accent),
  );
}

function messageRow(message: Message, selected: boolean): VNode {
  const c = mailTheme();
  const unread = !m.readIds.has(message.id);
  return h(
    "ButtonBase",
    {
      key: message.id,
      label: subject(message),
      tooltip: sender(message) + " · " + subject(message),
      height: 61,
      radius: 6,
      fillWidth: true,
      background: selected ? c.selected : "transparent",
      hover: { background: selected ? c.selected : c.hover },
      pressed: { background: c.selected },
      focusVisible: { background: c.wash, borderColor: c.accent },
      focusRingColor: c.accent,
      borderWidth: 1,
      borderColor: "transparent",
      tw: "flex-row items-start gap-2 px-2 py-2.5 min-w-0 shrink-0 cursor-pointer",
      onClick: () => void m.readMessage(message.id),
    },
    h("Box", {
      width: 6,
      height: 6,
      radius: 3,
      background: unread ? c.accent : "transparent",
      tw: "mt-1.5 shrink-0",
    }),
    h(
      "Column",
      { tw: "flex-1 min-w-0 gap-1" },
      h(
        "Row",
        { tw: "items-center gap-1 min-w-0" },
        T(sender(message), {
          textColor: c.ink,
          fontWeight: unread ? 600 : 450,
          tw: "flex-1 min-w-0 text-[13px] truncate",
        }),
        T(ago(Date.parse(message.date), m.lang), {
          textColor: c.muted,
          tw: "text-[11px] shrink-0 tabular-nums",
        }),
      ),
      T(subject(message), { textColor: c.muted, tw: "text-[12px] truncate" }),
    ),
  );
}

function formatDate(raw: string): string {
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? when(ts, m.lang) : "—";
}

function pageControls(): VNode | null {
  const pages = Math.ceil(m.body.length / PAGE);
  if (pages <= 1) return null;
  const page = (step: number) => {
    m.bodyPage = Math.max(0, Math.min(pages - 1, m.bodyPage + step));
    $metrix.invalidate();
  };
  return h(
    "Row",
    { tw: "items-center gap-2 shrink-0" },
    iconButton("prev", () => page(-1), {
      tooltip: label("上一页", "Previous page"),
      disabled: m.bodyPage === 0,
    }),
    T(`${m.bodyPage + 1} / ${pages}`, {
      font: "monospace",
      textColor: mailTheme().muted,
      tw: "flex-1 text-center text-[11px]",
    }),
    iconButton("next", () => page(1), {
      tooltip: label("下一页", "Next page"),
      disabled: m.bodyPage + 1 >= pages,
    }),
  );
}

function reader(item: Message | undefined, found: ReturnType<typeof m.latestCode>): VNode {
  const c = mailTheme();
  const pinnedHere = found && item?.id === found.message.id;
  const otherCodes = m.candidateCodes.filter((code) => code !== found?.code);
  const summary = item && !m.detail;
  const readLabel = m.detailError ? label("重试", "Retry") : label("阅读邮件", "Read message");
  const from = item ? sender(item) : "";
  return h(
    "Column",
    { tw: "flex-1 min-w-0 min-h-0 gap-3 px-5 py-4" },
    address(),
    found &&
      !pinnedHere &&
      copyCode(found.code, label("最新 · ", "Latest · ") + sender(found.message)),
    item &&
      h(
        "Column",
        { tw: "shrink-0 min-w-0 gap-1" },
        T(subject(item), {
          textColor: c.ink,
          tooltip: subject(item),
          fontSize: 21,
          fontWeight: 650,
          letterSpacing: -0.45,
          lineHeight: 1.24,
          wrap: true,
          maxLines: 2,
          ellipsis: "…",
        }),
        h(
          "Row",
          { height: 30, tw: "items-center gap-2 min-w-0" },
          T(from, {
            textColor: c.muted,
            tooltip: item.from?.address || from,
            tw: "min-w-0 text-[11.5px] truncate shrink",
          }),
          T("·  " + formatDate(item.date), {
            textColor: c.muted,
            tw: "shrink-0 text-[11.5px] tabular-nums",
          }),
          h("Spacer"),
          m.detail &&
            iconButton("copy", () => void copyText(m.body, m.lang), {
              tooltip: label("复制正文", "Copy message"),
            }),
        ),
      ),
    pinnedHere && copyCode(found.code),
    h(
      "Scroll",
      { key: (item?.id || "empty") + "-" + m.bodyPage, tw: "flex-1 min-h-0 min-w-0" },
      h(
        "Column",
        { tw: "gap-2 min-w-0" },
        ...otherCodes.map((code) => copyCode(code)),
        !!m.detailError && T(m.detailError, { textColor: c.warning, tw: "text-[12px]" }),
        m.detail &&
          T(textPage(m.body, m.bodyPage) || label("空正文", "Empty message"), {
            wrap: true,
            selectable: true,
            textColor: c.ink,
            tw: "text-[13.5px] leading-relaxed",
          }),
        summary &&
          !!item.preview &&
          T(item.preview, { wrap: true, textColor: c.ink, tw: "text-[13.5px] leading-relaxed" }),
        summary &&
          !m.detailLoading &&
          h(
            "ButtonBase",
            {
              radius: 6,
              borderWidth: 1,
              borderColor: "transparent",
              focusVisible: { borderColor: c.accent },
              focusRingColor: c.accent,
              label: readLabel,
              tw: "self-start py-1.5 " + target,
              onClick: () => void m.readMessage(item.id),
            },
            T(readLabel, {
              textColor: c.code,
              tw: "text-[12px] font-medium",
            }),
          ),
        m.detailLoading &&
          T(label("读取中…", "Loading…"), { textColor: c.muted, tw: "text-[12px]" }),
        !item &&
          T(label("收到邮件后，正文会显示在这里。", "Incoming messages will appear here."), {
            textColor: c.muted,
            tw: "text-[13px] leading-relaxed",
          }),
      ),
    ),
    pageControls(),
  );
}

function inbox(width: number, short: boolean): VNode {
  const stacked = width < 520;
  const c = mailTheme();
  const found = m.latestCode();
  const item =
    m.detail ??
    m.messages.find((entry) => entry.id === m.selectedId) ??
    found?.message ??
    m.messages[0];
  const content = h(
    stacked ? "Column" : "Row",
    stacked || short
      ? { fillWidth: true, height: stacked ? 520 : 360 }
      : { tw: "flex-1 min-h-0 items-stretch" },
    h(
      "Column",
      {
        ...(stacked ? { height: 160, fillWidth: true } : { width: width < 650 ? 190 : 220 }),
        background: c.sidebar,
        tw: "min-h-0 shrink-0 pt-3",
      },
      h(
        "Row",
        { height: 38, tw: "items-center px-4 shrink-0" },
        T(label("收件箱", "Inbox"), { textColor: c.ink, tw: "font-semibold text-[13px]" }),
        h("Spacer"),
        T(label(`${m.unread} 封未读`, `${m.unread} unread`), {
          textColor: c.muted,
          tw: "tabular-nums text-[11px]",
        }),
      ),
      h(
        "Scroll",
        { tw: "flex-1 min-h-0" },
        h(
          "Column",
          { tw: "px-1.5 pb-2" },
          m.messages.length
            ? m.messages.map((message) => messageRow(message, message.id === item?.id))
            : T(m.loading ? label("读取中…", "Loading…") : label("暂无邮件", "No messages"), {
                textColor: c.muted,
                tw: "px-2.5 py-3 text-[12px]",
              }),
        ),
      ),
    ),
    h("Box", {
      ...(stacked ? { height: 1, fillWidth: true } : { width: 1 }),
      background: c.line,
      tw: "shrink-0",
    }),
    reader(item, found),
  );
  return stacked || short
    ? h("Scroll", { grow: 1, minHeight: 0, fillWidth: true }, content)
    : content;
}

function empty(narrow: boolean): VNode {
  const c = mailTheme();
  return h(
    "Column",
    { tw: "flex-1 min-h-0 items-center justify-center gap-5 pb-6", paddingX: narrow ? 12 : 32 },
    h(
      "Column",
      { tw: "items-center justify-center gap-2.5" },
      Icon("mail", 32, c.accent),
      T(
        m.phase === "expired"
          ? label("邮箱已到期", "Inbox expired")
          : label("需要一个临时邮箱？", "Need a throwaway address?"),
        { textColor: c.ink, tw: "text-[21px] font-semibold text-center" },
      ),
      T(
        label(
          "限时收件，到期自动停止。验证码可一键复制。",
          "Receive mail and copy codes until the address expires.",
        ),
        { textColor: c.muted, tw: "text-[13px] text-center leading-relaxed" },
      ),
    ),
    h("Row", { tw: "items-center gap-3" }, durations(), createButton(false)),
    h(
      "Box",
      {
        width: 240,
        height: 4,
        radius: 2,
        background: m.phase === "computing" ? c.line : "transparent",
      },
      m.phase === "computing" &&
        h("Box", {
          height: 4,
          radius: 2,
          widthPercent: clampPercent(m.progress * 100),
          background: c.accent,
        }),
    ),
  );
}

function confirmation(width: number): VNode {
  const c = mailTheme();
  const replace = m.confirm === "replace";
  const title = replace
    ? label("换新邮箱？", "Replace inbox?")
    : label("删除当前邮箱？", "Delete inbox?");
  const cancel = () => {
    m.confirm = "";
    $metrix.invalidate();
  };
  return h(
    "DialogBase",
    {
      key: m.confirm,
      open: true,
      onOpenChange: (open: boolean) => {
        if (!open) cancel();
      },
    },
    h("Part", { name: "backdrop", background: "#00000066" }),
    h(
      "Part",
      {
        name: "panel",
        role: "alertDialog",
        label: title,
        width: Math.min(336, width - 24),
        padding: 20,
        gap: 10,
        radius: 8,
        background: c.paper,
        borderWidth: 1,
        borderColor: c.line,
      },
      T(title, { fontSize: 17, fontWeight: 600, textColor: c.ink }),
      T(
        label(
          "当前地址与邮件将无法继续使用。",
          "The current address and messages will no longer be available.",
        ),
        { fontSize: 13, textColor: c.muted, wrap: true, lineHeight: 1.4 },
      ),
      h(
        "Row",
        { tw: "pt-2 gap-2 items-center" },
        h("Spacer"),
        actionButton(label("取消", "Cancel"), cancel, { autoFocus: true }),
        actionButton(
          replace ? label("换新邮箱", "Replace inbox") : label("删除邮箱", "Delete inbox"),
          () => void m.confirmAction(),
          { tone: "danger", icon: replace ? "refresh" : "trash" },
        ),
      ),
    ),
  );
}

const preferredWidth = 720;

export function view(width = preferredWidth, height = 520): VNode {
  const c = mailTheme();
  const ratio = ttlRatio();
  return h(
    "Themed",
    {
      theme: c.theme,
      preferredWidth,
      preferredHeight: 520,

      background: c.paper,
      tw: "size-full min-w-0 min-h-0",
    },
    h(
      "Column",
      { safeArea: true, tw: "size-full min-w-0 min-h-0" },
      topHeader(width < 360),
      h(
        "Box",
        { height: m.session ? 2 : 1, background: c.line, fillWidth: true, shrink: 0 },
        m.session &&
          h("Box", {
            height: 2,
            widthPercent: clampPercent(ratio * 100),
            background: ttlColor(ratio),
          }),
      ),
      m.phase === "save-error" &&
        h(
          "Row",
          { tw: "px-4 py-2 shrink-0" },
          actionButton(label("重试保存会话", "Retry saving session"), () => void m.retrySave(), {
            icon: "refresh",
          }),
        ),
      m.session ? inbox(width, height < 460) : empty(width < 360),
      m.session && h("Box", { height: 1, background: c.line, fillWidth: true, shrink: 0 }),
      m.session &&
        h(
          "Row",
          { height: 52, paddingX: width < 360 ? 10 : 16, tw: "items-center gap-2 shrink-0" },
          durations(),
          h("Spacer"),
          createButton(true),
        ),
      m.session && !!m.confirm && confirmation(width),
    ),
  );
}

export function notchView() {
  if ($metrix.platform === "linux") return undefined;
  const session = m.session;
  const found = m.latestCode();
  if (!session) {
    return {
      minimal: Icon("mail", 14, "#ffffff88"),
      compact: {
        leading: Icon("mail", 13, "#ffffff99"),
        trailing: T(label("邮箱", "Mail"), {
          fontSize: 11.5,
          fontWeight: 550,
          textColor: "#ffffff99",
        }),
      },
      expanded: h(
        "Themed",
        {
          theme: notchTheme.theme,
          background: "transparent",
          tw: "flex-row items-center gap-3 px-4 py-3",
        },
        Icon("mail", 20, NOTCH_INK),
        T(label("暂无可用邮箱", "No active inbox"), {
          fontSize: 13,
          textColor: notchTheme.ink,
          tw: "flex-1 min-w-0 truncate",
        }),
        actionButton(label("创建邮箱", "Create inbox"), () => void m.create(), {
          tone: "primary",
          notch: true,
          disabled: !m.active || m.busy,
        }),
      ),
    };
  }

  const ratio = ttlRatio();
  const accent = ttlColor(ratio, notchTheme);
  const countdown = clock(m.remaining);
  const unread = m.unread > 99 ? "99+" : String(m.unread);

  return {
    activity: { id: String(session.expiresAt), expiresAt: session.expiresAt },
    minimal: found
      ? Icon("key", 14, NOTCH_INK)
      : Icon("mail", 14, m.unread ? NOTCH_INK : ratio < 0.3 ? accent : "#ffffff"),
    compact: {
      leading: found ? Icon("key", 14, NOTCH_INK) : Icon("mail", 14, accent),
      trailing: T(m.unread ? unread : trayClock(m.remaining), {
        font: "monospace",
        fontSize: 11.5,
        fontWeight: 600,
        fontFeatures: "tnum",
        textColor: found ? NOTCH_INK : notchTheme.ink,
      }),
    },
    expanded: h(
      "Themed",
      { theme: notchTheme.theme, background: "transparent", tw: "gap-2.5 px-4 py-3" },
      h(
        "Row",
        { tw: "items-center gap-2.5 min-w-0" },
        brandMark(22),
        h(
          "ButtonBase",
          {
            label: label("复制邮箱地址", "Copy email address"),
            radius: 6,
            borderWidth: 1,
            borderColor: "transparent",
            focusVisible: { background: "#ffffff26", borderColor: notchTheme.accent },
            focusRingColor: notchTheme.accent,
            tw: "flex-1 min-w-0 items-start justify-start px-1.5 py-0.5 cursor-pointer hover:bg-[#ffffff14] active:bg-[#ffffff26] focus-visible:bg-[#ffffff26]",
            onClick: () => void copyText(session.email, m.lang),
          },
          h(
            "Column",
            { tw: "min-w-0 gap-0.5" },
            T(session.email, {
              font: "monospace",
              fontSize: 12.5,
              fontWeight: 500,
              textColor: "#ffffff",
              tw: "truncate",
            }),
            T(
              `${label(`剩 ${countdown}`, `${countdown} left`)}${m.unread ? label(` · ${m.unread} 封未读`, ` · ${m.unread} unread`) : ""}`,
              {
                fontSize: 11,
                fontFeatures: "tnum",
                textColor: "#ffffff99",
                tw: "truncate",
              },
            ),
          ),
        ),
        iconButton("refresh", () => void m.refresh(), {
          tooltip: label("刷新收件箱", "Refresh inbox"),
          disabled: m.loading || m.busy || m.phase === "save-error",
          color: "#ffffffcc",
          notch: true,
        }),
      ),
      found && copyCode(found.code, sender(found.message), true),
    ),
  };
}
