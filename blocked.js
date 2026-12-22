const CHECK_MS = 30000;
const blockedUrl = new URLSearchParams(window.location.search).get("url");

check();
setInterval(check, CHECK_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") check();
});

// Once a new day brings unlocks back, return to the site and its math gate.
function check() {
  chrome.runtime.sendMessage({ type: "THRESHOLD_GET_STATE" }, (state) => {
    if (chrome.runtime.lastError || !state) return;

    if (state.unlocksLeft > 0 && /^https?:/.test(blockedUrl)) {
      window.location.replace(blockedUrl);
      return;
    }

    document.getElementById("blocked-detail").textContent =
      `You have used all ${state.unlockLimit} of today's unlocks.`;
  });
}
