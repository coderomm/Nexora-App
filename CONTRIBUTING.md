# Contributing to Nexora

Thanks for helping. Bug reports, fixes for X layout changes and clearer docs are the most useful.

## Before you start

- **Nexora only drafts.** It never posts, likes, reposts or follows for the user, and changes that add this won't be merged. A test checks for it.
- For anything bigger than a small fix, [open an issue](https://github.com/coderomm/Nexora-App/issues/new/choose) first, so you don't spend time on something that won't be merged.
- Never put an API key or a private post in code, an issue, a screenshot or a commit.
- Report security problems [privately](SECURITY.md), not in an issue.

## Set up

1. Fork and clone the repository. There is nothing to install.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the folder.
3. After each change, click the reload icon on the Nexora card, then refresh X.

Run the tests with Node 22:

```sh
npm test
```

## Where things are

| File | What it does |
|---|---|
| `content.js` | Runs on X: adds the icons, reads the clicked post and fills the reply box |
| `background.js` | Calls Gemini and loads the post's images |
| `popup.html`, `popup.js` | The side panel |
| `styles/` | Styles for the icons and the side panel |
| `tests/` | Node tests that don't need a browser |

## When X changes its page

Most breakage is a selector near the top of `content.js`. Prefer `data-testid` or `aria-label` to X's generated class names, and add or update a test if you can.

## Pull requests

- Keep each one to a single change, and say what you tested on X.
- Use plain JavaScript, with no dependencies or build step.
- Don't add a permission unless the feature can't work without it. Explain why in the pull request.
- If users will notice the change, add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).

Contributions are released under the [MIT License](LICENSE). Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
