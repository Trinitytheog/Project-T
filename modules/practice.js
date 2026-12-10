
import { getAll, putRecord, makeId } from "./database.js";

export function initPractice() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-practice-action]");
    if (!button) return;

    if (button.dataset.practiceAction === "open") {
      await openPractice(button.dataset.subjectId);
    }
  });
}

async function openPractice(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>
      <h2>Practice Lab</h2>
      <p>${escapeHTML(subject.name)}</p>

      <h3>Create a practice question</h3>

      <form id="practice-form">
        <input id="practice-question" placeholder="Your question" required>
        <input id="practice-answer" placeholder="Correct answer" required>
        <button type="submit">Save question</button>
      </form>

      <h3>Your questions</h3>
      <div id="practice-list"></div>
    </div>
  `;

  await renderPracticeQuestions(subjectId);

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("practice-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();

      const question = document.getElementById("practice-question").value.trim();
      const answer = document.getElementById("practice-answer").value.trim();

      if (!question || !answer) return;

      await putRecord("attempts", {
        id: makeId(),
        subjectId,
        question,
        answer,
        createdAt: new Date().toISOString(),
        type: "practice-question"
      });

      await renderPracticeQuestions(subjectId);
      event.target.reset();
    });
}

async function renderPracticeQuestions(subjectId) {
  const list = document.getElementById("practice-list");
  const attempts = await getAll("attempts");

  const questions = attempts.filter(item =>
    item.subjectId === subjectId &&
    item.type === "practice-question"
  );

  list.innerHTML = questions.length
    ? questions.map(item => `
        <div class="script-item">
          <strong>${escapeHTML(item.question)}</strong>
          <details>
            <summary>Show answer</summary>
            <p>${escapeHTML(item.answer)}</p>
          </details>
        </div>
      `).join("")
    : "<p>No practice questions yet.</p>";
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
