# Nexora

[![Tests](https://github.com/coderomm/Nexora-App/actions/workflows/test.yml/badge.svg)](https://github.com/coderomm/Nexora-App/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff9969)](LICENSE)

An open-source Chrome extension that drafts replies and quotes on X with your own Gemini API key. **You review, edit and post everything yourself.**

![A post with an AI-drafted reply already typed into the reply box. Nexora's button says "Review & post", and the Reply button is left for the user to click.](docs/images/reply.png)

| AI Quote | Icons and side panel |
|---|---|
| ![X's post composer holding a drafted quote and a link to the original post](docs/images/quote.png) | ![A timeline with Nexora's orange icons under each post, next to the side panel with key and tone settings](docs/images/settings.png) |

<sub>The real extension running on a demo page, with made-up accounts and sample drafts.</sub>

## Features

- **AI Reply** puts a draft in X's reply box
- **AI Quote** prepares a quote for you to open and edit
- Reads the text and images of the post you click
- Two tones: normal and banger
- No server, account, tracking or build step

Nexora does not auto-post, like, repost or follow, and pull requests adding that won't be accepted. [X's automation rules](https://help.x.com/en/rules-and-policies/x-automation) restrict it, and it puts users' accounts at risk. You are responsible for what you post.

## Install

Requires Chrome 116 or later.

1. Download or clone this repository.
2. Open `chrome://extensions`, turn on **Developer mode** and click **Load unpacked**.
3. Select this folder.
4. Click the Nexora toolbar icon and add a [Gemini API key](https://aistudio.google.com/api-keys). Google may charge for usage.
5. Open X (refresh it if it was already open) and click an orange icon under a post.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Save your keys and tone in this browser |
| `sidePanel` | Show settings |
| `x.com`, `twitter.com` | Add the icons, read the post you click and fill the reply box |
| `pbs.twimg.com` | Load that post's images |
| `generativelanguage.googleapis.com` | Ask Gemini for a draft |

See [PRIVACY.md](PRIVACY.md) for what is sent and stored.

## Development

Plain JavaScript with no dependencies.

```sh
npm test        # Node 22
npm run build   # nexora.zip for the Chrome Web Store
```

`content.js` runs on X, `background.js` calls Gemini and `popup.js` runs the side panel. X changes its page often. If the icons or drafts stop working, [open an issue](https://github.com/coderomm/Nexora-App/issues/new/choose). Never include an API key.

## Contributing

Bug reports and small pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md). See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## Author

Built by **[Om Sharma](https://www.omsharma.tech/)**, a full-stack developer working on web apps, Shopify apps and SaaS products.

[Website](https://www.omsharma.tech/) · [X](https://x.com/1omsharma) · [LinkedIn](https://www.linkedin.com/in/1omsharma/) · [GitHub](https://github.com/coderomm) · [YouTube](https://www.youtube.com/@coder_om) · [Instagram](https://www.instagram.com/coder.om/) · [Telegram](https://t.me/coder_om) · [Medium](https://medium.com/@1omsharma) · [DEV](https://dev.to/coderom)

## License

[MIT](LICENSE). The lobster logo comes from [OpenClaw](https://github.com/openclaw/openclaw) under its own MIT license, included in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Nexora is not affiliated with X, Google or OpenClaw.
