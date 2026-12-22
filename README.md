# Threshold

A Chrome extension that makes you solve a math question before accessing distracting websites.

## Install

1. Clone this repo
2. Open `chrome://extensions` in Chrome
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select the `Threshold` folder

## Adding websites

**From the extension popup:**

Click the Threshold icon in your Chrome toolbar, type a domain (e.g. `reddit.com`), and click Add. The change takes effect immediately — the service worker re-registers the content script whenever the list changes, so there is no need to reload the extension.

**From the code:**

Edit the `DEFAULT_SITES` array in `background.js` and `popup.js`:

```js
const DEFAULT_SITES = ["youtube.com", "reddit.com", "twitter.com"];
```

Then reload the extension from `chrome://extensions`.

## How it works

When you navigate to a blocked site, a full-screen overlay asks you to solve a random math problem (addition, subtraction, or multiplication). Once solved, the session is unlocked until you close the tab.

## The unlock limit

You can solve your way past the gate **5 times a day**, counted across all blocked sites. Wrong answers don't count. After the fifth unlock, opening a blocked site shows a "Blocked for today" page with no math problem until your local midnight.

Each tab and hostname is unlocked separately, so opening the same site in a new tab uses another unlock. Tabs you have already unlocked stay open.

To change the limit, edit `DAILY_UNLOCK_LIMIT` at the top of `background.js`.

## The daily time limit

You get **30 minutes a day** across all blocked sites. Time is counted only while a blocked tab is actually visible, and the budget resets at your local midnight.

Once the 30 minutes are gone, every new math question gets harder and the gate turns red:

- A blaring red banner above the question says how long you have spent today.
- The overlay switches to a pulsing red and the question uses larger numbers — three-digit addition and subtraction, and two-digit multiplication.
- After you answer, a thin red frame stays around the page for the rest of the visit.

The popup shows how much of the budget you have used today, and how many unlocks are left.

To change the limit, edit `DAILY_LIMIT_SECONDS` at the top of `background.js`.

## License

MIT
