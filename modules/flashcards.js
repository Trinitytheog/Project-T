
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

let activeSubjectId = null;
let reviewCards = [];
let reviewIndex = 0;
let showingAnswer = false;

export function initFlashcards() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const openButton = event.target.closest("[data-card-action='open']");

    if (openButton) {
      activeSubjectId = openButton.dataset.subjectId;
      await openFlashcards();
      return;
    }

    const actionButton = event.target.closest("[data-flash-action]");
    if (!actionButton) return;

    const action = actionButton.dataset.flashAction;
    const id = actionButton.dataset.id;

    if (action === "back") {
      workspace.innerHTML = "";
    }

    if (action === "show-answer") {
      showingAnswer = true;
      renderReview();
    }

    if (action === "review-again") await rateCard("again");
    if (action === "review-hard") await rateCard("hard");
    if (action === "review-good") await rateCard("good");

    if (action === "start-review") await startReview();

    if (action === "delete") {
      if (confirm("Diese Karte wirklich löschen?")) {
        await deleteRecord("cards", id);
        await openFlashcards();
      }
    }

    if (action === "edit") {
      await editCard(id);
    }
  });

  workspace.addEventListener("submit", async (event) => {
    const form = event.target.closest("#flashcard-form");
    if (!form) return;

    event.preventDefault();

    const question = form.querySelector("#flash-question").value.trim();
    const answer = form.querySelector("#flash-answer").value.trim();

    if (!question || !answer) return;

    const editId = form.querySelector("#flash-edit-id").value;

    if (editId) {
      const cards = await getAll("cards");
      const oldCard = cards.find(card => card.id === editId);

      if (oldCard) {
        await putRecord("cards", {
          ...oldCard,
          question,
          answer,
          updatedAt: new Date().toISOString()
        });
      }
    } else {
      const today = getToday();

      await putRecord("cards", {
        id: makeId(),
        subjectId: activeSubjectId,
        question,
        answer,
        createdAt: new Date().toISOString(),
        dueDate: today,
        interval: 0,
        easeFactor: 2.5,
        repetitions: 0,
        lastReviewed: null
      });
    }

    await openFlashcards();
  });
}

function getToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

async function getSubjectCards() {
  const allCards = await getAll("cards");

  return allCards
    .filter(card => card.subjectId === activeSubjectId)
    .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
}

async function openFlashcards() {
  const workspace = document.getElementById("workspace");
  const cards = await getSubjectCards();
  const today = getToday();
  const dueCards = cards.filter(card => !card.dueDate || card.dueDate <= today);

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <button class="secondary-button" data-flash-action="back">
        ← Zurück
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <p class="eyebrow">PROJECT T. / MEMORY LAB</p>
        <h2>Flashcards</h2>
        <p>Trainiere dein Wissen. Eine Karte nach der anderen.</p>
      </div>

      <div class="journey-stats">
        <div>
          <strong>${cards.length}</strong>
          <span>Karten gesamt</span>
        </div>
        <div>
          <strong>${dueCards.length}</strong>
          <span>Heute fällig</span>
        </div>
      </div>

      <div class="panel">
        <h3>Neue Karte erstellen</h3>
        <form id="flashcard-form">
          <input type="hidden" id="flash-edit-id" value="">

          <label for="flash-question">Frage / Begriff</label>
          <textarea id="flash-question" rows="2"
            placeholder="z. B. Was ist eine Säure?" required></textarea>

          <label for="flash-answer">Antwort / Erklärung</label>
          <textarea id="flash-answer" rows="4"
            placeholder="Schreibe hier die Erklärung ..." required></textarea>

          <button type="submit" class="primary-button">
            Karte speichern
          </button>
        </form>
      </div>

      <div class="panel">
        <h3>Deine Lernrunde</h3>
        <p>${dueCards.length
          ? `${dueCards.length} Karten warten auf Wiederholung.`
          : "Heute sind keine Karten zur Wiederholung fällig."
        }</p>

        <button class="primary-button"
          data-flash-action="start-review"
          ${dueCards.length ? "" : "disabled"}>
          Lernrunde starten →
        </button>
      </div>

      <div class="panel">
        <h3>Deine Karten</h3>
        ${cards.length ? cards.map(card => `
          <div class="flashcard-list-item">
            <div>
              <strong>${escapeHTML(card.question)}</strong>
              <p>${card.dueDate && card.dueDate <= today
                ? "Wiederholung fällig"
                : `Nächste Wiederholung: ${escapeHTML(card.dueDate || "Offen")}`
              }</p>
            </div>
            <div class="flashcard-actions">
              <button data-flash-action="edit"
                data-id="${escapeHTML(card.id)}">Bearbeiten</button>
              <button data-flash-action="delete"
                data-id="${escapeHTML(card.id)}">Löschen</button>
            </div>
          </div>
        `).join("") : `
          <p>Noch keine Karten vorhanden. Erstelle deine erste Karte!</p>
        `}
      </div>
    </section>
  `;
}

async function editCard(id) {
  const cards = await getSubjectCards();
  const card = cards.find(item => item.id === id);
  if (!card) return;

  document.getElementById("flash-edit-id").value = card.id;
  document.getElementById("flash-question").value = card.question;
  document.getElementById("flash-answer").value = card.answer;

  const form = document.getElementById("flashcard-form");
  form.scrollIntoView({ behavior: "smooth", block: "start" });

  form.querySelector("button[type='submit']").textContent =
    "Änderungen speichern";
}

async function startReview() {
  const today = getToday();
  const cards = await getSubjectCards();

  reviewCards = cards.filter(card =>
    !card.dueDate || card.dueDate <= today
  );

  reviewIndex = 0;
  showingAnswer = false;

  renderReview();
}

function renderReview() {
  const workspace = document.getElementById("workspace");

  if (reviewIndex >= reviewCards.length) {
    workspace.innerHTML = `
      <section class="panel journey-panel">
        <div class="journey-intro">
          <div class="journey-orb">✦</div>
          <h2>Lernrunde abgeschlossen!</h2>
          <p>Du hast alle fälligen Karten bearbeitet.</p>
        </div>

        <button class="primary-button" data-flash-action="back">
          Zurück zu Flashcards
        </button>
      </section>
    `;
    return;
  }

  const card = reviewCards[reviewIndex];

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <button class="secondary-button" data-flash-action="back">
        ← Zurück
      </button>

      <p class="eyebrow">MEMORY LAB / LERNRUNDE</p>
      <h2>Karte ${reviewIndex + 1} von ${reviewCards.length}</h2>

      <div class="progress-track">
        <div class="progress-fill"
          style="width:${((reviewIndex + 1) / reviewCards.length) * 100}%">
        </div>
      </div>

      <div class="flashcard-study-card">
        <span>${showingAnswer ? "ANTWORT" : "FRAGE"}</span>
        <h2>${escapeHTML(showingAnswer ? card.answer : card.question)}</h2>
      </div>

      ${!showingAnswer ? `
        <button class="primary-button"
          data-flash-action="show-answer">
          Antwort anzeigen
        </button>
      ` : `
        <p>Wie gut konntest du die Antwort erinnern?</p>

        <div class="flashcard-rating">
          <button data-flash-action="review-again">
            Nochmal
          </button>
          <button data-flash-action="review-hard">
            Schwer
          </button>
          <button data-flash-action="review-good">
            Gewusst
          </button>
        </div>
      `}
    </section>
  `;
}

async function rateCard(rating) {
  const card = reviewCards[reviewIndex];
  if (!card) return;

  let repetitions = card.repetitions || 0;
  let interval = card.interval || 0;
  let easeFactor = card.easeFactor || 2.5;

  if (rating === "again") {
    repetitions = 0;
    interval = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  }

  if (rating === "hard") {
    interval = Math.max(1, Math.ceil((interval || 1) * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.15);
    repetitions += 1;
  }

  if (rating === "good") {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 3;
    else interval = Math.ceil(interval * easeFactor);

    repetitions += 1;
  }

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + interval);

  const dueDate = [
    nextDate.getFullYear(),
    String(nextDate.getMonth() + 1).padStart(2, "0"),
    String(nextDate.getDate()).padStart(2, "0")
  ].join("-");

  await putRecord("cards", {
    ...card,
    repetitions,
    interval,
    easeFactor,
    dueDate,
    lastReviewed: new Date().toISOString()
  });

  reviewIndex += 1;
  showingAnswer = false;
  renderReview();
}
