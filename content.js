(() => {
  const SESSION_KEY = "threshold_passed_" + window.location.hostname;
  const TICK_MS = 15000;
  const FALLBACK_STATE = { secondsUsed: 0, limitSeconds: 1800, overLimit: false };

  // Timestamp the current visible stretch started, or null while the tab is
  // hidden and nothing should be counted.
  let lastTick = null;

  start();

  async function start() {
    if (sessionStorage.getItem(SESSION_KEY)) {
      const state = await requestState({ type: "THRESHOLD_GET_STATE" });
      paintPage(state.overLimit);
      beginTracking();
      return;
    }

    document.documentElement.style.overflow = "hidden";
    showGate(await requestState({ type: "THRESHOLD_GET_STATE" }));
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
    hint.textContent = "Press Enter to submit";

    card.append(title, subtitle, questionEl, input, hint);
    overlay.appendChild(card);

    const inject = () => {
      document.documentElement.appendChild(overlay);
      input.focus();

      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;

        if (isCorrect(input.value, answer)) {
          input.classList.add("correct");
          setTimeout(() => {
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
