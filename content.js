(() => {
  const SESSION_KEY = "threshold_passed_" + window.location.hostname;
  const TICK_MS = 15000;
  const FALLBACK_STATE = {
    secondsUsed: 0,
    limitSeconds: 1800,
    overLimit: false,
    unlocksLeft: null, // unknown; the service worker still enforces the limit
  };

  // Timestamp the current visible stretch started, or null while the tab is
  // hidden and nothing should be counted.
  let lastTick = null;

  // Chrome can load a page in the background before it is actually opened.
  if (document.prerendering) {
    document.addEventListener("prerenderingchange", start, { once: true });
  } else {
    start();
  }

  async function start() {
    if (sessionStorage.getItem(SESSION_KEY)) {
      const state = await requestState({ type: "THRESHOLD_GET_STATE" });
      paintPage(state.overLimit);
      beginTracking();
      return;
    }

    document.documentElement.style.overflow = "hidden";
    const state = await requestState({ type: "THRESHOLD_GET_STATE" });
    if (state.unlocksLeft === 0) {
      block();
    } else {
      showGate(state);
    }
  }

  // Out of unlocks: cover the page, then have the service worker swap the tab
  // to blocked.html. The cover stays if the tab cannot be moved.
  function block() {
    document.getElementById("threshold-overlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "threshold-overlay";

    const card = document.createElement("div");
    card.id = "threshold-card";

    const title = document.createElement("h1");
    title.textContent = "Blocked for today";

    const subtitle = document.createElement("p");
    subtitle.className = "subtitle";
    subtitle.textContent = "You have used all of today's unlocks.";

    card.append(title, subtitle);
    overlay.appendChild(card);
    document.documentElement.appendChild(overlay);

    chrome.runtime.sendMessage({ type: "THRESHOLD_BLOCK" });
  }

  function showGate(state) {
    const { question, answer } = generateQuestion(state.overLimit);

    const overlay = document.createElement("div");
    overlay.id = "threshold-overlay";
    if (state.overLimit) overlay.classList.add("over-limit");

    const card = document.createElement("div");
    card.id = "threshold-card";

    if (state.overLimit) {
      const warning = document.createElement("div");
      warning.id = "threshold-warning";

      const headline = document.createElement("p");
      headline.className = "headline";
      headline.textContent = "DAILY LIMIT EXCEEDED";

      const detail = document.createElement("p");
      detail.className = "detail";
      detail.textContent =
        `${formatMinutes(state.secondsUsed)} spent today on a ` +
        `${formatMinutes(state.limitSeconds)} budget.`;

      warning.append(headline, detail);
      card.appendChild(warning);
    }

    const title = document.createElement("h1");
    title.textContent = "Threshold";

    const subtitle = document.createElement("p");
    subtitle.className = "subtitle";
    subtitle.textContent = state.overLimit
      ? "You are past your limit. Solve to continue anyway."
      : "Solve to continue";

    const questionEl = document.createElement("p");
    questionEl.id = "threshold-question";
    questionEl.textContent = question;

    const input = document.createElement("input");
    input.id = "threshold-input";
    input.type = "text";
    input.autocomplete = "off";
    input.placeholder = "?";

    const hint = document.createElement("p");
    hint.id = "threshold-hint";
    hint.textContent =
      state.unlocksLeft === null
        ? "Press Enter to submit"
        : `Press Enter to submit · ${state.unlocksLeft} of ${state.unlockLimit} unlocks left today`;

    card.append(title, subtitle, questionEl, input, hint);
    overlay.appendChild(card);

    // Set on the first correct answer, so a second Enter can't spend another unlock.
    let solved = false;

    const inject = () => {
      document.documentElement.appendChild(overlay);
      input.focus();

      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || solved) return;

        if (isCorrect(input.value, answer)) {
          input.classList.add("correct");
          solved = true;
          setTimeout(async () => {
            const result = await requestUnlock();
            if (!result) {
              hint.textContent = "Threshold did not respond. Reload the page to try again.";
              return;
            }
            if (!result.granted) {
              block();
              return;
            }

            overlay.remove();
            document.documentElement.style.overflow = "";
            sessionStorage.setItem(SESSION_KEY, "true");
            paintPage(state.overLimit);
            beginTracking();
          }, 300);
        } else {
          input.classList.add("wrong");
          input.value = "";
          setTimeout(() => input.classList.remove("wrong"), 400);
        }
      });
    };

    if (document.documentElement) {
      inject();
    } else {
      document.addEventListener("DOMContentLoaded", inject);
    }
  }

  // A thin red frame that stays up for the rest of the visit once the day's
  // budget is gone. Purely decorative and click-through.
  function paintPage(overLimit) {
    const existing = document.getElementById("threshold-frame");
    if (!overLimit) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;

    const frame = document.createElement("div");
    frame.id = "threshold-frame";

    const attach = () => document.documentElement.appendChild(frame);
    if (document.documentElement) {
      attach();
    } else {
      document.addEventListener("DOMContentLoaded", attach);
    }
  }

  function isCorrect(value, answer) {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return false;
    return Number(trimmed) === answer;
  }

  function formatMinutes(seconds) {
    const minutes = Math.round(seconds / 60);
    return `${minutes} min`;
  }

  // --- time tracking -------------------------------------------------------

  function beginTracking() {
    lastTick = document.visibilityState === "visible" ? Date.now() : null;

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        lastTick = Date.now();
      } else {
        flush();
      }
    });

    window.addEventListener("pagehide", flush);
    setInterval(flush, TICK_MS);
  }

  function flush() {
    if (lastTick === null) return;

    const seconds = Math.round((Date.now() - lastTick) / 1000);
    lastTick = document.visibilityState === "visible" ? Date.now() : null;

    if (seconds <= 0) return;
    requestState({ type: "THRESHOLD_ADD_TIME", seconds });
  }

  // --- messaging -----------------------------------------------------------

  function requestState(message) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (state) => {
        if (settled) return;
        settled = true;
        resolve(state || FALLBACK_STATE);
      };

      // Never let a dozing service worker hold the gate back.
      setTimeout(() => finish(null), 1500);

      try {
        chrome.runtime.sendMessage(message, (response) => {
          finish(chrome.runtime.lastError ? null : response);
        });
      } catch (e) {
        finish(null);
      }
    });
  }

  // No timeout here, unlike requestState: giving up early could spend an unlock
  // without opening the page. Resolves to null if the extension is unreachable.
  function requestUnlock() {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "THRESHOLD_UNLOCK" }, (response) => {
          resolve(chrome.runtime.lastError ? null : response);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  // --- question generation -------------------------------------------------

  function generateQuestion(hard) {
    const type = Math.floor(Math.random() * 3);
    let a, b;

    switch (type) {
      case 0: // addition
        a = hard ? randInt(100, 999) : randInt(10, 99);
        b = hard ? randInt(100, 999) : randInt(10, 99);
        return { question: `${a} + ${b}`, answer: a + b };
      case 1: // subtraction
        a = hard ? randInt(300, 999) : randInt(30, 99);
        b = hard ? randInt(100, a) : randInt(10, a);
        return { question: `${a} − ${b}`, answer: a - b };
      default: // multiplication
        a = hard ? randInt(12, 29) : randInt(3, 12);
        b = hard ? randInt(6, 19) : randInt(3, 12);
        return { question: `${a} × ${b}`, answer: a * b };
    }
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
})();
