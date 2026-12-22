const DEFAULT_SITES = ["youtube.com"];

document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("site-list");
  const input = document.getElementById("new-site");
  const addBtn = document.getElementById("add-btn");
  const usageText = document.getElementById("usage-text");
  const unlockText = document.getElementById("unlock-text");
  const usageBar = document.getElementById("usage-bar-fill");
  const usageSection = document.getElementById("usage");

  loadSites();
  loadUsage();

  addBtn.addEventListener("click", addSite);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addSite();
  });

  function loadUsage() {
    chrome.runtime.sendMessage({ type: "THRESHOLD_GET_STATE" }, (state) => {
      if (chrome.runtime.lastError || !state) {
        usageText.textContent = "Today's usage unavailable";
        return;
      }

      const used = Math.round(state.secondsUsed / 60);
      const limit = Math.round(state.limitSeconds / 60);
      usageText.textContent = `${used} of ${limit} min used today`;
      unlockText.textContent =
        state.unlocksLeft === 0
          ? "No unlocks left. Blocked until midnight."
          : `${state.unlocksLeft} of ${state.unlockLimit} unlocks left today`;
      usageBar.style.width =
        Math.min(100, (state.secondsUsed / state.limitSeconds) * 100) + "%";
      usageSection.classList.toggle("over-limit", state.overLimit);
    });
  }

  function loadSites() {
    chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
      renderSites(sites);
    });
  }

  function renderSites(sites) {
    list.textContent = "";
    sites.forEach((site) => {
      const li = document.createElement("li");

      const domain = document.createElement("span");
      domain.className = "domain";
      domain.textContent = site;

      const remove = document.createElement("button");
      remove.textContent = "×";
      remove.addEventListener("click", () => removeSite(site));

      li.append(domain, remove);
      list.appendChild(li);
    });
  }

  function addSite() {
    let site = input.value.trim().toLowerCase();
    if (!site) return;

    site = site.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

    chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
      if (!sites.includes(site)) {
        sites.push(site);
        // The service worker re-registers the content scripts from its own
        // chrome.storage.onChanged listener, so this write is all that is needed.
        chrome.storage.sync.set({ sites }, () => {
          renderSites(sites);
          input.value = "";
        });
      }
    });
  }

  function removeSite(site) {
    chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
      sites = sites.filter((s) => s !== site);
      chrome.storage.sync.set({ sites }, () => {
        renderSites(sites);
      });
    });
  }
});
