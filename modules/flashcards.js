
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitytheog.workers.dev/";

let activeSubjectId = null;
let reviewCards = [];
let reviewIndex = 0;
let showingAnswer = false;
let generatingCards = false;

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

    if (action === "generate-ai") {
      await generateAICards(actionButton);
    }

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
      await putRecord("cards", {
        id: makeId(),
        subjectId: activeSubjectId,
        question,
        answer,
        createdAt: new Date().toISOString(),
        dueDate: getToday(),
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

async function getSubjectReports() {
  const scripts = await getAll("scripts");

  return scripts.filter(script =>
    script.subjectId === activeSubjectId &&
    script.learningReport &&
    script.learningReport.trim()
  );
}

async function askAI(prompt) {
  const response = await fetch(AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prompt })
  });

  const result = await response.json();

  if (!response.ok || result.error) {
    throw new Error(
      result.details || result.error || "Die KI-Anfrage ist fehlgeschlagen."
    );
  }

  if (!result.answer) {
    throw new Error("Die KI hat keine Antwort zurückgegeben.");
  }

  return result.answer;
}

function parseAICards(answer) {
  let cleaned = answer
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBracket = cleaned.indexOf("{");
  const lastBracket = cleaned.lastIndexOf("}");

  if (firstBracket !== -1 && lastBracket !== -1) {
    cleaned = cleaned.slice(firstBracket, lastBracket + 1);
  } else {
    const firstArray = cleaned.indexOf("[");
    const lastArray = cleaned.lastIndexOf("]");

    if (firstArray !== -1 && lastArray !== -1) {
      cleaned = cleaned.slice(firstArray, lastArray + 1);
    }
  }

  const parsed = JSON.parse(cleaned);
  const cards = Array.isArray(parsed) ? parsed : parsed.cards;

  if (!Array.isArray(cards)) {
    throw new Error("Die KI-Antwort enthält keine gültige Kartenliste.");
  }

  return cards.filter(card =>
    card &&
    typeof card.question === "string" &&
    typeof card.answer === "string" &&
    card.question.trim() &&
    card.answer.trim()
  );
}

async function generateAICards(button) {
  if (generatingCards) return;

  generatingCards = true;

  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = "✦ KI erstellt deine Karten ...";

  try {
    const reports = await getSubjectReports();

    if (!reports.length) {
      alert(
        "Für dieses Fach gibt es noch keinen gespeicherten Lernbericht. " +
        "Erstelle zuerst einen AI Summary in deiner Script Library."
      );
      return;
    }

    const reportText = reports.map((script, index) => {
      return `
LERNBERICHT ${index + 1}: ${script.name || "Unbenanntes Skript"}

${script.learningReport}
`;
    }).join("\n\n");

    const limitedText = reportText.slice(0, 30000);

    const language = reports[0].learningReportLanguage || "Deutsch";

    const prompt = `
Du bist ein professioneller Tutor für Medizinische Biotechnologie.

Erstelle aus dem folgenden Lernmaterial hochwertige Karteikarten.

SPRACHE: ${language}

ZIEL:
Die Lernenden sollen den Stoff wirklich verstehen und in einer Klausur anwenden können.

ERSTELLE:
- ungefähr 12 bis 18 Karteikarten
- wichtige Definitionen und Fachbegriffe
- biologische, chemische und biotechnologische Zusammenhänge
- Mechanismen und Abläufe
- Ursache-Wirkungs-Beziehungen
- wichtige Formeln oder Reaktionsgleichungen, falls vorhanden
- Verständnisfragen und Anwendungsfragen

REGELN:
- Eine klare Frage pro Karte.
- Eine präzise, verständliche Antwort.
- Antworten möglichst kompakt, aber vollständig.
- Fachbegriffe korrekt verwenden und kurz erklären.
- Keine unwichtigen Wiederholungen.
- Keine Informationen erfinden.
- Verwende ausschließlich das bereitgestellte Lernmaterial.
- Die Karten sollen für eine Hochschulklausur geeignet sein.

AUSGABE:
Antworte ausschließlich mit gültigem JSON.
Keine Markdown-Codeblöcke und keine zusätzlichen Erklärungen.

Verwende exakt dieses Format:

{
  "cards": [
    {
      "question": "Was versteht man unter ...?",
      "answer": "..."
    }
  ]
}

LERNMATERIAL:

${limitedText}
`;

    const answer = await askAI(prompt);
    const generatedCards = parseAICards(answer);

    if (!generatedCards.length) {
      throw new Error("Es wurden keine gültigen Karteikarten erstellt.");
    }

    const now = new Date().toISOString();

    for (const card of generatedCards) {
      await putRecord("cards", {
        id: makeId(),
        subjectId: activeSubjectId,
        question: card.question.trim(),
        answer: card.answer.trim(),
        createdAt: now,
        dueDate: getToday(),
        interval: 0,
        easeFactor: 2.5,
        repetitions: 0,
        lastReviewed: null,
        source: "AI",
        generatedByAI: true
      });
    }

    alert(
      `${generatedCards.length} neue KI-Karteikarten wurden erstellt!`
    );

    await openFlashcards();

  } catch (error) {
    console.error("AI Flashcards error:", error);
    alert("Die KI-Karteikarten konnten nicht erstellt werden:\n\n" + error.message);

  } finally {
    generatingCards = false;
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function openFlashcards() {
  const workspace = document.getElementById("workspace");
  const cards = await getSubjectCards();
  const reports = await getSubjectReports();

  const today = getToday();
  const dueCards = cards.filter(card =>
    !card.dueDate || card.dueDate <= today
  );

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
        <h3>✦ AI Flashcard Generator</h3>
        <p>
          Lass Nox aus deinen gespeicherten Lernberichten
          automatisch Karteikarten erstellen.
        </p>

        <p>
          <strong>${reports.length}</strong>
          Lernberichte verfügbar
        </p>

        <button class="primary-button"
          data-flash-action="generate-ai"
          ${reports.length && !generatingCards ? "" : "disabled"}>
          ✦ KI-Karteikarten erstellen
        </button>

        ${!reports.length ? `
          <p>
            Erstelle zuerst einen Lernbericht in deiner Script Library.
          </p>
        ` : ""}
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
              <p>
                ${card.generatedByAI ? "✦ KI-Karte · " : ""}
                ${card.dueDate && card.dueDate <= today
                  ? "Wiederholung fällig"
                  : `Nächste Wiederholung: ${escapeHTML(card.dueDate || "Offen")}`
                }
              </p>
            </div>

            <div class="flashcard-actions">
              <button data-flash-action="edit"
                data-id="${escapeHTML(card.id)}">
                Bearbeiten
              </button>

              <button data-flash-action="delete"
                data-id="${escapeHTML(card.id)}">
                Löschen
              </button>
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
