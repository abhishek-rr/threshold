(() => {
  const SESSION_KEY = "threshold_passed_" + window.location.hostname;

  if (sessionStorage.getItem(SESSION_KEY)) return;

  document.documentElement.style.overflow = "hidden";

  const { question, answer } = generateQuestion();

  const overlay = document.createElement("div");
  overlay.id = "threshold-overlay";
  overlay.innerHTML = `
    <div id="threshold-card">
      <h1>Threshold</h1>
      <p class="subtitle">Solve to continue</p>
      <p id="threshold-question">${question}</p>
      <input id="threshold-input" type="text" autocomplete="off" placeholder="?" autofocus />
      <p id="threshold-hint">Press Enter to submit</p>
    </div>
  `;

  const inject = () => {
    document.documentElement.appendChild(overlay);
    const input = document.getElementById("threshold-input");
    input.focus();

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const value = input.value.trim();
        if (parseInt(value, 10) === answer) {
          input.classList.add("correct");
          setTimeout(() => {
            overlay.remove();
            document.documentElement.style.overflow = "";
            sessionStorage.setItem(SESSION_KEY, "true");
          }, 300);
        } else {
          input.classList.add("wrong");
          input.value = "";
          setTimeout(() => input.classList.remove("wrong"), 400);
        }
      }
    });
  };

  if (document.documentElement) {
    inject();
  } else {
    document.addEventListener("DOMContentLoaded", inject);
  }

  function generateQuestion() {
    const type = Math.floor(Math.random() * 3);
    let a, b, question, answer;

    switch (type) {
      case 0: // addition
        a = randInt(10, 99);
        b = randInt(10, 99);
        question = `${a} + ${b}`;
        answer = a + b;
        break;
      case 1: // subtraction
        a = randInt(30, 99);
        b = randInt(10, a);
        question = `${a} − ${b}`;
        answer = a - b;
        break;
      case 2: // multiplication
        a = randInt(3, 12);
        b = randInt(3, 12);
        question = `${a} × ${b}`;
        answer = a * b;
        break;
    }

    return { question, answer };
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }
})();
