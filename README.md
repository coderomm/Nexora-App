# Nexora

An open-source Chrome extension that drafts replies and quotes on X with your own Gemini API key. **You review, edit and post everything yourself.**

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

`content.js` runs on X, `background.js` calls Gemini and `popup.js` runs the side panel. X changes its page often. If the icons or drafts stop working, open an issue with your Chrome version and what you clicked. Never include an API key.

## License

[MIT](LICENSE). Not affiliated with X or Google.
