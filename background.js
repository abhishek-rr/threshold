const DEFAULT_SITES = ["youtube.com"];
const DAILY_LIMIT_SECONDS = 30 * 60;

// A single tick can never credit more than this, so a sleeping laptop or a
// long-suspended tab cannot dump hours into the day's total at once.
const MAX_TICK_SECONDS = 120;

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
    registerContentScripts(sites);
  });
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.sites) {
    registerContentScripts(changes.sites.newValue);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "THRESHOLD_GET_STATE") {
    readUsage().then((usage) => sendResponse(toState(usage)));
    return true;
  }

  if (message?.type === "THRESHOLD_ADD_TIME") {
    addTime(message.seconds).then((usage) => sendResponse(toState(usage)));
    return true;
  }

  return false;
});

function toState(usage) {
  return {
    secondsUsed: usage.seconds,
    limitSeconds: DAILY_LIMIT_SECONDS,
    overLimit: usage.seconds >= DAILY_LIMIT_SECONDS,
  };
}

// Local calendar day, so the budget resets at the user's own midnight.
function todayKey() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

async function readUsage() {
  const today = todayKey();
  const { usage } = await chrome.storage.local.get({ usage: null });

  if (!usage || usage.date !== today) {
    return { date: today, seconds: 0 };
  }

  return usage;
}

async function addTime(seconds) {
  const credited = Math.min(Math.max(Math.round(seconds) || 0, 0), MAX_TICK_SECONDS);
  const usage = await readUsage();

  if (credited === 0) {
    // Still write through, so a day rollover is persisted the first time a
    // tab reports in after midnight.
    await chrome.storage.local.set({ usage });
    return usage;
  }

  const updated = { date: usage.date, seconds: usage.seconds + credited };
  await chrome.storage.local.set({ usage: updated });
  return updated;
}

async function registerContentScripts(sites) {
  try {
    await chrome.scripting.unregisterContentScripts();
  } catch (e) {
    // No scripts registered yet
  }

  if (!sites || sites.length === 0) return;

  const matches = sites.flatMap((site) => [
    `*://*.${site}/*`,
    `*://${site}/*`,
  ]);

  try {
    await chrome.scripting.registerContentScripts([
      {
        id: "threshold-guard",
        matches,
        js: ["content.js"],
        css: ["overlay.css"],
        runAt: "document_start",
      },
    ]);
  } catch (e) {
    console.error("Threshold: failed to register scripts", e);
  }
}
