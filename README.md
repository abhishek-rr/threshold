# Threshold

A Chrome extension that makes you solve a math question before accessing distracting websites.

## Install

1. Clone this repo
2. Open `chrome://extensions` in Chrome
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select the `Threshold` folder

## Adding websites

**From the extension popup:**

Click the Threshold icon in your Chrome toolbar, type a domain (e.g. `reddit.com`), and click Add.

**From the code:**

Edit the `DEFAULT_SITES` array in `background.js` and `popup.js`:

```js
const DEFAULT_SITES = ["youtube.com", "reddit.com", "twitter.com"];
```

Then reload the extension from `chrome://extensions`.

## How it works

When you navigate to a blocked site, a full-screen overlay asks you to solve a random math problem (addition, subtraction, or multiplication). Once solved, the session is unlocked until you close the tab.

## License

MIT
