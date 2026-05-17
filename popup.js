const DEFAULT_SITES = ["youtube.com"];

document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("site-list");
  const input = document.getElementById("new-site");
  const addBtn = document.getElementById("add-btn");

  loadSites();

  addBtn.addEventListener("click", addSite);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addSite();
  });

  function loadSites() {
    chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
      renderSites(sites);
    });
  }

  function renderSites(sites) {
    list.innerHTML = "";
    sites.forEach((site) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span class="domain">${site}</span>
        <button data-site="${site}">&times;</button>
      `;
      li.querySelector("button").addEventListener("click", () => removeSite(site));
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
        chrome.storage.sync.set({ sites }, () => {
          renderSites(sites);
          input.value = "";
          updateContentScripts(sites);
        });
      }
    });
  }

  function removeSite(site) {
    chrome.storage.sync.get({ sites: DEFAULT_SITES }, ({ sites }) => {
      sites = sites.filter((s) => s !== site);
      chrome.storage.sync.set({ sites }, () => {
        renderSites(sites);
        updateContentScripts(sites);
      });
    });
  }

  function updateContentScripts(sites) {
    // Note: Dynamic content script registration requires the scripting permission
    // and a background service worker. For simplicity, users need to reload the extension
    // after adding new sites. A future version could use declarativeContent or a service worker.
  }
});
