# Security policy

Only the latest version of Nexora gets security fixes.

## Report a problem

Please don't open a public issue. Instead:

1. Open this repository's [Security tab](https://github.com/coderomm/Nexora-App/security) and click **Report a vulnerability**, if you see it.
2. Otherwise, message [@1omsharma](https://x.com/1omsharma) on X or use the contact details on [omsharma.tech](https://www.omsharma.tech/). Say that you have a Nexora security report, and wait for a reply before sending details.

Include the Nexora version, the steps to reproduce it and what an attacker could do. Never include a real API key.

## What matters most

- A saved Gemini API key leaking
- Nexora sending anything other than the post the user clicked
- Nexora posting or acting without the user
- A post making the extension run code or contact a site not listed in [PRIVACY.md](PRIVACY.md)

A post's text can influence the wording of a draft. That is a known limit of AI drafting, and one reason you review every draft before posting.

## If your API key was exposed

Delete it in [Google AI Studio](https://aistudio.google.com/api-keys) and create a new one.
