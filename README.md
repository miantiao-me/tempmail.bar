English | [简体中文](README.zh-CN.md)

# TempMail.Best for Metrix.Bar

Create a 10-minute or 1-hour disposable [TempMail.Best](https://tempmail.best) inbox right from your menu bar in [Metrix.Bar](https://metrix.bar/) — read messages in a native split window and copy verification codes in one click, with no API key required.

|                                                                                                                   Inbox & Code Copy                                                                                                                   |                                                                                                                  Create Inbox                                                                                                                   |                          Notch                          |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/inbox-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/inbox-light.webp" /><img alt="Split inbox with pinned code" src="docs/inbox-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/empty-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/empty-light.webp" /><img alt="Create temporary inbox" src="docs/empty-light.webp" /></picture> | <img alt="TempMail.Best notch" src="docs/notch.webp" /> |

## What You Can Do

Drag the address or the pinned verification code into another app. Marking a message as read keeps the sender aligned.

- **Create a throwaway address in one click**: Choose a 10-minute or 1-hour lifetime without configuring any API key. The official TempMail.Best challenge runs locally inside Metrix.Bar and can be canceled at any time.
- **Copy verification codes instantly**: Incoming verification codes are detected automatically from the latest message, pinned at the top of the window for one-click copy, and shown right in new-mail desktop notifications.
- **Glance from the notch (macOS & Windows)**: Keep track of remaining lifetime, unread count, and the newest verification code directly from the notch. When a message with a verification code arrives, the notch expands briefly so you can copy it without opening the window. The notch is hidden on Linux.
- **Read messages safely**: Browse the latest 20 messages in a native two-column window. Mail is rendered as plain text (no scripts or remote tracking images), preserves verification links, and pages long messages with full-text copy.
- **Stay in control**: Refreshes every 15s while open and 60s when closed, and stops automatically on expiry without creating unsolicited addresses. Replacing or deleting an inbox requires confirmation, and failed replacements keep your current address.

## Install

1. Requires **Metrix.Bar 0.4.7+**. Download [tempmail.bar](dist/tempmail.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open the TempMail.Best window, pick **10 minutes** or **1 hour**, and click **Create inbox**.

## Settings

| Setting                          | Default           | What it controls                                                                         |
| -------------------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| **Language**                     | Follow Metrix.Bar | Follow the app, English, or Simplified Chinese. Restart after changing the app language. |
| **New mail alerts**              | On                | Desktop notifications on new mail with detected codes in title.                          |
| **Auto-copy verification codes** | Off               | Copy the newest code when several messages arrive together.                              |
| **Quick inbox shortcut**         | Unassigned        | Create an inbox and copy its address, or copy the latest code or active address.         |

## Privacy & Limits

- **Verification code visibility**: Detected verification codes may appear in desktop notifications and the expanded notch. Disable **New mail alerts** or hide the notch during screen sharing if you prefer to keep codes off-screen. Pending notifications are automatically withdrawn when an inbox expires, is replaced, or is deleted.
- **Body inspection**: When a subject and preview contain no code, the dashboard checks the body of up to three new messages per refresh without marking them as read.
- **Network**: Only connects to `https://tempmail.best`.
- **Receive-only**: No sending, replies, forwarding, attachments, single-message deletion, or cross-device sync.
- **Local storage**: Active mailbox credentials stay in your OS Keychain; message bodies remain in memory only.

## License

[Apache-2.0](LICENSE)
