const DEFAULT_SITES = ["youtube.com"];
const DAILY_LIMIT_SECONDS = 30 * 60;
const DAILY_UNLOCK_LIMIT = 5;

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

  if (message?.type === "THRESHOLD_UNLOCK") {
    spendUnlock().then(({ granted, usage }) =>
      sendResponse({ ...toState(usage), granted })
    );
    return true;
  }

  if (message?.type === "THRESHOLD_BLOCK" && sender.tab) {
    // Leaving the site, rather than covering it, also stops any video or audio.
    const page = chrome.runtime.getURL("blocked.html");
    chrome.tabs
      .update(sender.tab.id, { url: `${page}?url=${encodeURIComponent(sender.url)}` })
      .catch((e) => console.error("Threshold: failed to block tab", e));
  }

  return false;
});

function toState(usage) {
  return {
    secondsUsed: usage.seconds,
    limitSeconds: DAILY_LIMIT_SECONDS,
    overLimit: usage.seconds >= DAILY_LIMIT_SECONDS,
    unlockLimit: DAILY_UNLOCK_LIMIT,
    unlocksLeft: Math.max(0, DAILY_UNLOCK_LIMIT - usage.unlocks),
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
    return { date: today, seconds: 0, unlocks: 0 };
  }

  // Usage saved before the unlock limit existed has no count.
  return { ...usage, unlocks: usage.unlocks ?? 0 };
}

// Tabs report in independently, so updates run one at a time. Otherwise two
// overlapping read-then-write cycles could lose an unlock.
let pendingUpdate = Promise.resolve();

function updateUsage(change) {
  const result = pendingUpdate.then(async () => {
    const usage = change(await readUsage());
    await chrome.storage.local.set({ usage });
    return usage;
  });
  pendingUpdate = result.catch(() => {});
  return result;
}

async function spendUnlock() {
  let granted = false;
  const usage = await updateUsage((current) => {
    granted = current.unlocks < DAILY_UNLOCK_LIMIT;
    return granted ? { ...current, unlocks: current.unlocks + 1 } : current;
  });
  return { granted, usage };
}

function addTime(seconds) {
  const credited = Math.min(Math.max(Math.round(seconds) || 0, 0), MAX_TICK_SECONDS);
  return updateUsage((usage) => ({ ...usage, seconds: usage.seconds + credited }));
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
