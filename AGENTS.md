# TempMail.Best

## Development

```sh
pnpm install
pnpm check
pnpm test
pnpm build
```

- Use the Node.js and pnpm versions declared in `package.json`. Use `pnpm dev` (`vp build --watch`) during local iteration.
- The build writes the importable bundle to `dist/tempmail.bar`. Validate `dist/tempmail.bar` in Metrix.Bar before publishing and track the rebuilt `.bar` in this project's Git repository with its source.
- Keep development and runtime dependencies local to this project. Keep credentials and development output out of Git.

## Conventions

- Use English for default documentation and UI text. Keep `README.zh-CN.md` and Simplified Chinese UI text current.
- Keep `README.md` and `README.zh-CN.md` focused on end users (what the dashboard can do, previews, installation, settings, privacy and limits, and license). Keep development commands, API links, and internal implementation details in `AGENTS.md` and [DESIGN.md](DESIGN.md).
- Set `homepage` in both `manifest.ts` (rendered into `dist/tempmail.bar`) and `package.json` to `https://github.com/miantiao-me/tempmail.bar`, and keep the GitHub repository Website URL set to `https://metrix.bar`.
- For README preview screenshots in `docs/`, prioritize supported visible UI surfaces (panel, notch, large widget, and other visible UI such as `tray.content`), ordered by rendered area (`width × height`) descending. Render 2x lossless WebP images from isolated mock fixtures in both English and Simplified Chinese, using `<picture>` light/dark sources for theme-aware surfaces and a single dark image for `notch`.
- Keep the dashboard ID, settings keys, and stored data compatible with existing installs. See [DESIGN.md](DESIGN.md) for expected behavior.
- License project code under Apache-2.0 and retain third-party notices.

## Protocol References

- Official TempMail.Best documentation: [Agent Skill](https://tempmail.best/skills/tempmail-best/SKILL.md) · [OpenAPI](https://tempmail.best/api/agent/v1/openapi).
- Active mailbox sessions are persisted automatically via the managed `session` secret in the OS Keychain; message bodies remain in memory only.
