const DEFAULT_SITES = ["youtube.com"];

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
