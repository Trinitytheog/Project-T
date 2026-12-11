
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

let activeSubjectId = null;
let activeExam = null;
let selectedAnswers = {};
let timerInterval = null;
let remainingSeconds = 0;

export function initExams() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-exam-action]");
    if (!button) return;

    const action = button.dataset.examAction;

    if (action === "open") {
      activeSubjectId = button.dataset.subjectId;
      await openExams();
    }

    if (action === "back") {
      stopTimer();
      activeExam = null;
      await openExams();
    }

    if (action === "generate") {
      await generateExam();
    }

    if (action === "start") {
      await startExam(button.dataset.id);
    }

    if (action === "finish") {
      await finishExam();
    }

    if (action === "solution") {
      const element = document.getElementById(
        "exam-solution-" + button.dataset.index
      );
      if (element) element.hidden = !element.hidden;
    }

    if (action === "errors") {
      stopTimer();
      activeExam = null;
      await openErrorArchive();
    }

    if (action === "master") {
      await markErrorMastered(button.dataset.id);
    }

    if (action === "unmaster") {
      await markErrorUnmastered(button.dataset.id);
    }

    if (action === "delete") {
      if (confirm("Diese Prüfung wirklich löschen?")) {
        await deleteRecord("attempts", button.dataset.id);
        await openExams();
      }
    }
  });

  workspace.addEventListener("change", (event) => {
    const answer = event.target.closest("[data-exam-question]");
    if (!answer || !activeExam) return;

    selectedAnswers[answer.dataset.examQuestion] =
      Number(answer.value);
  });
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

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

async function openExams() {
  stopTimer();
  activeExam = null;

  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === activeSubjectId);

  if (!subject) return;

  const records = await getAll("attempts");

  const templates = records.filter(item =>
    item.subjectId === activeSubjectId &&
    item.type === "exam-template"
  );

  const results = records.filter(item =>
    item.subjectId === activeSubjectId &&
    item.type === "exam-result"
  );

  const errors = records.filter(item =>
    item.subjectId === activeSubjectId &&
    item.type === "exam-error" &&
    !item.mastered
  );

  const average = results.length
    ? Math.round(results.reduce((sum, item) => sum + item.percentage, 0) / results.length)
    : 0;

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button" data-exam-action="back">
        ← Zurück
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <p class="eyebrow">PROJECT T. / EXAM LAB</p>
        <h2>Prüfungssimulation</h2>
        <p>${escapeHTML(subject.name)} – teste dein Wissen unter Klausurbedingungen.</p>
      </div>

      <div class="journey-stats">
        <div>
          <strong>${results.length}</strong>
          <span>Prüfungen</span>
        </div>
        <div>
          <strong>${average}%</strong>
          <span>Durchschnitt</span>
        </div>
        <div>
          <strong>${results.filter(item => item.passed).length}</strong>
          <span>Bestanden</span>
        </div>
      </div>

      <div class="panel">
        <p class="eyebrow">AI EXAM GENERATOR</p>
        <h3>Neue Prüfung erstellen</h3>
        <p>Die Fragen werden anhand deiner hochgeladenen Skripte erstellt.</p>

        <label for="exam-count">Anzahl der Fragen</label>
        <select id="exam-count">
          <option value="5">5 Fragen – Kurztest</option>
          <option value="10" selected>10 Fragen – Standardklausur</option>
          <option value="15">15 Fragen – Intensivtest</option>
        </select>

        <label for="exam-duration">Bearbeitungszeit</label>
        <select id="exam-duration">
          <option value="10">10 Minuten</option>
          <option value="20" selected>20 Minuten</option>
          <option value="30">30 Minuten</option>
          <option value="45">45 Minuten</option>
        </select>

        <button class="primary-button" data-exam-action="generate">
          ✦ Prüfung generieren
        </button>
        <p id="exam-status" aria-live="polite"></p>
      </div>

      <div class="panel error-archive-preview">
        <p class="eyebrow">YOUR KNOWLEDGE ARCHIVE</p>
        <h3>Dein Fehlerarchiv</h3>
        <p>${errors.length} offene Fehler warten auf Wiederholung.</p>
        <button class="primary-button" data-exam-action="errors">
          Fehlerarchiv öffnen →
        </button>
      </div>

      <div class="panel">
        <h3>Deine Prüfungen</h3>
        ${templates.length ? templates.map((exam, index) => `
          <div class="exam-list-item">
            <div>
              <strong>Prüfung ${templates.length - index}</strong>
              <p>${exam.questions.length} Fragen · ${exam.duration} Minuten</p>
              <p>${new Date(exam.createdAt).toLocaleDateString("de-DE")}</p>
            </div>
            <div class="exam-buttons">
              <button data-exam-action="start"
                data-id="${escapeHTML(exam.id)}">
                Starten
              </button>
              <button data-exam-action="delete"
                data-id="${escapeHTML(exam.id)}">
                Löschen
              </button>
            </div>
          </div>
        `).join("") : "<p>Du hast noch keine Prüfung erstellt.</p>"}
      </div>

      <div class="panel">
        <h3>Deine Ergebnisse</h3>
        ${results.length ? results.slice().reverse().map(result => `
          <div class="exam-result-item">
            <strong>${result.percentage}% – ${result.passed ? "Bestanden" : "Nicht bestanden"}</strong>
            <p>${result.correct} von ${result.total} Fragen richtig</p>
            <p>${new Date(result.completedAt).toLocaleDateString("de-DE")}</p>
          </div>
        `).join("") : "<p>Nach deiner ersten Prüfung erscheinen hier deine Ergebnisse.</p>"}
      </div>
    </section>
  `;
}

async function generateExam() {
  const status = document.getElementById("exam-status");
  const button = document.querySelector("[data-exam-action='generate']");

  const count = Number(document.getElementById("exam-count").value);
  const duration = Number(document.getElementById("exam-duration").value);

  button.disabled = true;
  status.textContent = "Deine Skripte werden analysiert ...";

  try {
    const scripts = await getAll("scripts");
    const subjectScripts = scripts.filter(script =>
      script.subjectId === activeSubjectId
    );

    if (!subjectScripts.length) {
      throw new Error("Bitte lade zuerst ein Skript in deiner Bibliothek hoch.");
    }

    const source = subjectScripts.map(script => `
      QUELLE: ${script.name}
      ${script.learningReport || script.extractedText || ""}
    `).join("\n\n").slice(0, 65000);

    if (!source.trim()) {
      throw new Error("In deinen Skripten wurde kein verwendbarer Text gefunden.");
    }

    const prompt = `
Du bist ein Hochschulprüfer für Medizinische Biotechnologie.

Erstelle genau ${count} anspruchsvolle Multiple-Choice-Prüfungsfragen.

REGELN:
- Verwende ausschließlich die bereitgestellten Quellen.
- Erfinde keine Informationen.
- Jede Frage hat genau vier Antwortmöglichkeiten.
- Genau eine Antwort ist richtig.
- Die Fragen sollen Verständnis, Anwendung und Zusammenhänge prüfen.
- Verwende korrekte wissenschaftliche Fachbegriffe.
- Verteile die richtigen Antwortpositionen abwechslungsreich.
- Keine doppelten Fragen.

Gib ausschließlich gültiges JSON zurück:

{
  "questions": [
    {
      "question": "Frage",
      "options": ["Antwort A", "Antwort B", "Antwort C", "Antwort D"],
      "correctIndex": 0,
      "explanation": "Erklärung der richtigen Antwort"
    }
  ]
}

QUELLEN:
${source}
`;

    const response = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      throw new Error("KI-Anfrage fehlgeschlagen: " + response.status);
    }

    const result = await response.json();

    if (!result.answer) {
      throw new Error("Die KI hat keine Antwort geliefert.");
    }

    const cleaned = result.answer
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start === -1 || end === -1) {
      throw new Error("Die KI-Antwort enthält kein gültiges JSON.");
    }

    const data = JSON.parse(cleaned.slice(start, end + 1));

    if (!Array.isArray(data.questions) || !data.questions.length) {
      throw new Error("Die Prüfung konnte nicht erstellt werden.");
    }

    const questions = data.questions.filter(question =>
      question.question &&
      Array.isArray(question.options) &&
      question.options.length === 4 &&
      Number.isInteger(question.correctIndex) &&
      question.correctIndex >= 0 &&
      question.correctIndex <= 3
    );

    if (!questions.length) {
      throw new Error("Die KI hat keine gültigen Fragen erstellt.");
    }

    await putRecord("attempts", {
      id: makeId(),
      subjectId: activeSubjectId,
      type: "exam-template",
      questions,
      duration,
      createdAt: new Date().toISOString()
    });

    await openExams();

  } catch (error) {
    status.textContent = error.message;
    button.disabled = false;
  }
}

async function startExam(id) {
  const records = await getAll("attempts");
  const exam = records.find(item =>
    item.id === id &&
    item.type === "exam-template"
  );

  if (!exam) return;

  activeExam = exam;
  selectedAnswers = {};
  remainingSeconds = exam.duration * 60;

  renderExam();
  stopTimer();

  timerInterval = setInterval(() => {
    remainingSeconds--;

    const timer = document.getElementById("exam-timer");
    if (timer) timer.textContent = formatTime(remainingSeconds);

    if (remainingSeconds <= 0) {
      finishExam();
    }
  }, 1000);
}

function renderExam() {
  const workspace = document.getElementById("workspace");

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <p class="eyebrow">PROJECT T. / EXAM IN PROGRESS</p>
      <h2>Deine Prüfung</h2>

      <div class="exam-timer" id="exam-timer">
        ${formatTime(remainingSeconds)}
      </div>

      <p>Beantworte alle Fragen. Du kannst deine Auswahl bis zum Ende ändern.</p>

      <form id="exam-answer-form">
        ${activeExam.questions.map((question, index) => `
          <article class="exam-question">
            <span class="eyebrow">FRAGE ${index + 1} / ${activeExam.questions.length}</span>
            <h3>${escapeHTML(question.question)}</h3>

            ${question.options.map((option, optionIndex) => `
              <label class="exam-option">
                <input
                  type="radio"
                  name="question-${index}"
                  data-exam-question="${index}"
                  value="${optionIndex}"
                  ${selectedAnswers[index] === optionIndex ? "checked" : ""}
                >
                <span>${escapeHTML(option)}</span>
              </label>
            `).join("")}
          </article>
        `).join("")}

        <button type="button" class="primary-button"
          data-exam-action="finish">
          Prüfung abgeben
        </button>
      </form>
    </section>
  `;
}

async function finishExam() {
  if (!activeExam) return;

  stopTimer();

  const questions = activeExam.questions;
  let correct = 0;

  questions.forEach((question, index) => {
    if (selectedAnswers[index] === question.correctIndex) {
      correct++;
    }
  });

  const percentage = Math.round(correct / questions.length * 100);
  const passed = percentage >= 60;

  const result = {
    id: makeId(),
    subjectId: activeSubjectId,
    type: "exam-result",
    examId: activeExam.id,
    total: questions.length,
    correct,
    percentage,
    passed,
    answers: { ...selectedAnswers },
    completedAt: new Date().toISOString()
  };

  await putRecord("attempts", result);

  // Fehler aus dieser Prüfung ins Fehlerarchiv übernehmen.
  const allRecords = await getAll("attempts");

  for (let index = 0; index < questions.length; index++) {
    if (selectedAnswers[index] === questions[index].correctIndex) {
      continue;
    }

    const question = questions[index];

    const previousError = allRecords.find(item =>
      item.type === "exam-error" &&
      item.subjectId === activeSubjectId &&
      item.question === question.question
    );

    await putRecord("attempts", {
      id: previousError?.id || makeId(),
      subjectId: activeSubjectId,
      type: "exam-error",
      question: question.question,
      options: question.options,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      mistakes: (previousError?.mistakes || 0) + 1,
      mastered: false,
      updatedAt: new Date().toISOString()
    });
  }

  const workspace = document.getElementById("workspace");

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <div class="journey-intro">
        <div class="journey-orb">${passed ? "✦" : "↻"}</div>
        <p class="eyebrow">EXAM RESULT</p>
        <h2>${passed ? "Prüfung bestanden!" : "Weiter üben!"}</h2>
        <div class="exam-score">${percentage}%</div>
        <p>${correct} von ${questions.length} Fragen richtig.</p>
        <p>${passed
          ? "Sehr gut! Du hast die Bestehensgrenze von 60 % erreicht."
          : "Du hast die Bestehensgrenze von 60 % noch nicht erreicht."
        }</p>
      </div>

      <div class="panel">
        <h3>Deine Antworten</h3>
        ${questions.map((question, index) => {
          const isCorrect =
            selectedAnswers[index] === question.correctIndex;

          return `
            <article class="exam-review-question">
              <strong>${index + 1}. ${escapeHTML(question.question)}</strong>
              <p>${isCorrect ? "✓ Richtig" : "✗ Falsch oder nicht beantwortet"}</p>
              <p>Richtige Antwort: ${escapeHTML(
                question.options[question.correctIndex]
              )}</p>

              <button data-exam-action="solution"
                data-index="${index}">
                Erklärung anzeigen
              </button>

              <div id="exam-solution-${index}" hidden>
                <p>${escapeHTML(question.explanation)}</p>
              </div>
            </article>
          `;
        }).join("")}
      </div>

      <button class="primary-button" data-exam-action="errors">
        Fehler im Archiv ansehen →
      </button>

      <button class="secondary-button" data-exam-action="back">
        Zurück zum Exam Lab
      </button>
    </section>
  `;

  activeExam = null;
}

async function openErrorArchive() {
  const workspace = document.getElementById("workspace");
  const records = await getAll("attempts");

  const errors = records.filter(item =>
    item.subjectId === activeSubjectId &&
    item.type === "exam-error"
  );

  const openErrors = errors.filter(item => !item.mastered);
  const masteredErrors = errors.filter(item => item.mastered);

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button" data-exam-action="back">
        ← Zurück zum Exam Lab
      </button>

      <div class="journey-intro">
        <div class="journey-orb">↻</div>
        <p class="eyebrow">PROJECT T. / ERROR ARCHIVE</p>
        <h2>Dein Fehlerarchiv</h2>
        <p>Jeder Fehler ist eine Chance, etwas wirklich zu verstehen.</p>
      </div>

      <div class="journey-stats">
        <div>
          <strong>${openErrors.length}</strong>
          <span>Offene Fehler</span>
        </div>
        <div>
          <strong>${masteredErrors.length}</strong>
          <span>Verstanden</span>
        </div>
        <div>
          <strong>${errors.length}</strong>
          <span>Gesamt</span>
        </div>
      </div>

      <h3>Noch zu wiederholen</h3>

      ${openErrors.length ? openErrors.map(error => `
        <article class="practice-task">
          <span class="eyebrow">BEREITS ${error.mistakes}× FALSCH</span>
          <h3>${escapeHTML(error.question)}</h3>

          <div class="error-options">
            ${error.options.map((option, index) => `
              <p class="${index === error.correctIndex ? "error-correct" : ""}">
                ${String.fromCharCode(65 + index)}.
                ${escapeHTML(option)}
                ${index === error.correctIndex ? " ✓" : ""}
              </p>
            `).join("")}
          </div>

          <div class="practice-solution">
            <strong>Richtige Antwort</strong>
            <p>${escapeHTML(error.options[error.correctIndex])}</p>
            <strong>Erklärung</strong>
            <p>${escapeHTML(error.explanation)}</p>
          </div>

          <button class="primary-button"
            data-exam-action="master"
            data-id="${escapeHTML(error.id)}">
            ✓ Als verstanden markieren
          </button>
        </article>
      `).join("") : `
        <div class="panel">
          <p>Keine offenen Fehler! Sehr gut. ✦</p>
        </div>
      `}

      <h3>Bereits verstanden</h3>

      ${masteredErrors.length ? masteredErrors.map(error => `
        <article class="practice-task">
          <p>✓ ${escapeHTML(error.question)}</p>
          <button class="secondary-button"
            data-exam-action="unmaster"
            data-id="${escapeHTML(error.id)}">
            Erneut wiederholen
          </button>
        </article>
      `).join("") : `
        <p>Hier erscheinen Fragen, die du als verstanden markiert hast.</p>
      `}

    </section>
  `;
}

async function markErrorMastered(id) {
  const records = await getAll("attempts");
  const error = records.find(item => item.id === id);

  if (!error) return;

  await putRecord("attempts", {
    ...error,
    mastered: true,
    masteredAt: new Date().toISOString()
  });

  await openErrorArchive();
}

async function markErrorUnmastered(id) {
  const records = await getAll("attempts");
  const error = records.find(item => item.id === id);

  if (!error) return;

  await putRecord("attempts", {
    ...error,
    mastered: false,
    masteredAt: null
  });

  await openErrorArchive();
}
