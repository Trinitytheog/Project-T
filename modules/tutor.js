
import { getAll } from "./database.js";

export function initTutor() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-tutor-action]");
    if (!button) return;

    if (button.dataset.tutorAction === "open") {
      await openTutor(button.dataset.subjectId);
    }
  });
}

async function openTutor(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  workspace.innerHTML = `
    <div class="panel tutor-panel">
      <button id="back-to-subjects">← Back</button>

      <h2>AI Tutor</h2>
      <p>Your personal learning companion for ${escapeHTML(subject.name)}.</p>

      <div class="tutor-welcome">
        <h3>Welcome to your learning space.</h3>
        <p>
          Ask questions, explore difficult concepts
          and build your scientific understanding.
        </p>
      </div>

      <div id="chat-messages" class="chat-messages">
        <div class="chat-message assistant">
          Hello! I'm your learning companion.
          What would you like to understand today?
        </div>
      </div>

      <form id="tutor-form" class="tutor-form">
        <textarea
          id="tutor-input"
          placeholder="Ask your question..."
          required
        ></textarea>

        <button type="submit">Send</button>
      </form>

      <p class="small-note">
        AI connection is not active yet. We will add it in a later step.
      </p>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("tutor-form")
    .addEventListener("submit", (event) => {
      event.preventDefault();

      const input = document.getElementById("tutor-input");
      const messages = document.getElementById("chat-messages");
      const question = input.value.trim();

      if (!question) return;

      const message = document.createElement("div");
      message.className = "chat-message user";
      message.textContent = question;

      messages.appendChild(message);
      input.value = "";

      const notice = document.createElement("div");
      notice.className = "chat-message assistant";
      notice.textContent =
        "Your AI Tutor will be connected here in a later development step.";

      messages.appendChild(notice);
      messages.scrollTop = messages.scrollHeight;
    });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
