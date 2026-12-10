
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

export function initFlashcards() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-card-action]");
    if (!button) return;

    const action = button.dataset.cardAction;
    const subjectId = button.dataset.subjectId;

    if (action === "open") {
      await openFlashcards(subjectId);
    }
  });
}

async function openFlashcards(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const cards = await getAll("cards");
  const subjectCards = cards.filter(card => card.subjectId === subjectId);

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>
      <h2>Flashcards</h2>
      <p>${escapeHTML(subject.name)}</p>

      <div id="card-form">
        <input id="card-question" placeholder="Question">
        <textarea id="card-answer" placeholder="Answer"></textarea>
        <button id="save-card">Create flashcard</button>
      </div>

      <div id="flashcard-list">
        ${subjectCards.map(card => `
          <div class="script-item">
            <strong>${escapeHTML(card.question)}</strong>
            <p>${escapeHTML(card.answer)}</p>
            <button data-delete-card="${card.id}">Delete</button>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("save-card")
    .addEventListener("click", async () => {
      const question = document.getElementById("card-question").value.trim();
      const answer = document.getElementById("card-answer").value.trim();

      if (!question || !answer) {
        alert("Please enter a question and an answer.");
        return;
      }

      await putRecord("cards", {
        id: makeId(),
        subjectId,
        question,
        answer,
        createdAt: new Date().toISOString(),
        dueDate: new Date().toISOString(),
        interval: 0,
        repetitions: 0
      });

      await openFlashcards(subjectId);
    });

  document.getElementById("flashcard-list")
    .addEventListener("click", async (event) => {
      const button = event.target.closest("[data-delete-card]");
      if (!button) return;

      await deleteRecord("cards", button.dataset.deleteCard);
      await openFlashcards(subjectId);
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
