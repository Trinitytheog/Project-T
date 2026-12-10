
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

let activeSubjectId = null;
let feedbackMessage = "";

export function initPractice() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const openButton = event.target.closest("[data-practice-action='open']");

    if (openButton) {
      activeSubjectId = openButton.dataset.subjectId;
      await openPractice(activeSubjectId);
      return;
    }

    const button = event.target.closest("[data-practice-action]");
    if (!button) return;

    const action = button.dataset.practiceAction;
    const id = button.dataset.id;

    if (action === "back") {
      workspace.innerHTML = "";
    }

    if (action === "generate") {
      await generateTasks();
    }

    if (action === "reveal") {
      const solution = document.getElementById("solution-" + id);
      if (solution) solution.hidden = false;
    }

    if (action === "complete") {
      await markCompleted(id);
    }

    if (action === "delete") {
      if (confirm("Diese Aufgabe wirklich löschen?")) {
        await deleteRecord("attempts", id);
        await openPractice(activeSubjectId);
      }
    }
  });

  workspace.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-practice-form]");
    if (!form) return;

    event.preventDefault();

    const id = form.dataset.id;
    const answer = form.querySelector("textarea").value.trim();

    const records = await getAll("attempts");
    const task = records.find(item => item.id === id);

    if (!task || !answer) return;

    await putRecord("attempts", {
      ...task,
      userAnswer: answer,
      answeredAt: new Date().toISOString()
    });

    feedbackMessage = "Deine Antwort wurde gespeichert.";
    await openPractice(activeSubjectId);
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

async function openPractice(subjectId) {
  activeSubjectId = subjectId;

  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) {
    workspace.innerHTML = `
      <div class="panel">
        <p>Dieses Fach konnte nicht gefunden werden.</p>
      </div>
    `;
    return;
  }

  const records = await getAll("attempts");

  const tasks = records
    .filter(item =>
      item.subjectId === subjectId &&
      item.type === "practice-question"
    )
    .sort((a, b) =>
      new Date(b.createdAt) - new Date(a.createdAt)
    );

  const completed = tasks.filter(task => task.completed).length;

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button"
        data-practice-action="back">
        ← Zurück
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <p class="eyebrow">PROJECT T. / PRACTICE LAB</p>
        <h2>Practice Lab</h2>
        <p>${escapeHTML(subject.name)} – Wissen aktiv anwenden.</p>
      </div>

      <div class="journey-stats">
        <div>
          <strong>${tasks.length}</strong>
          <span>Aufgaben</span>
        </div>
        <div>
          <strong>${completed}</strong>
          <span>Erledigt</span>
        </div>
        <div>
          <strong>${tasks.length ? Math.round(completed / tasks.length * 100) : 0}%</strong>
          <span>Fortschritt</span>
        </div>
      </div>

      <div class="progress-track">
        <div class="progress-fill"
          style="width:${tasks.length ? completed / tasks.length * 100 : 0}%">
        </div>
      </div>

      <div class="panel practice-generator">
        <p class="eyebrow">AI TASK GENERATOR</p>
        <h3>Neue Übungsaufgaben</h3>
        <p>
          Die KI erstellt Aufgaben auf Grundlage deiner hochgeladenen
          Skripte und Lernberichte.
        </p>

        <label for="practice-difficulty">Schwierigkeitsgrad</label>
        <select id="practice-difficulty">
          <option value="gemischt">Gemischt</option>
          <option value="leicht">Leicht – Grundlagen verstehen</option>
          <option value="mittel">Mittel – Wissen anwenden</option>
          <option value="schwer">Schwer – Klausurniveau</option>
        </select>

        <label for="practice-count">Anzahl der Aufgaben</label>
        <select id="practice-count">
          <option value="5">5 Aufgaben</option>
          <option value="10">10 Aufgaben</option>
          <option value="15">15 Aufgaben</option>
        </select>

        <button class="primary-button"
          data-practice-action="generate">
          ✦ Aufgaben mit KI erstellen
        </button>

        <p id="practice-status" aria-live="polite"></p>
      </div>

      <div class="panel">
        <h3>Deine Übungsaufgaben</h3>

        ${feedbackMessage ? `
          <p class="practice-feedback">${escapeHTML(feedbackMessage)}</p>
        ` : ""}

        ${tasks.length ? tasks.map((task, index) => `
          <article class="practice-task">
            <div class="practice-task-heading">
              <span class="eyebrow">AUFGABE ${tasks.length - index}</span>
              <span class="practice-difficulty">
                ${escapeHTML(task.difficulty || "Gemischt")}
              </span>
            </div>

            <h3>${escapeHTML(task.question)}</h3>

            ${task.taskType ? `
              <p class="practice-task-type">
                ${escapeHTML(task.taskType)}
              </p>
            ` : ""}

            <form data-practice-form data-id="${escapeHTML(task.id)}">
              <label for="answer-${escapeHTML(task.id)}">
                Deine Antwort
              </label>
              <textarea
                id="answer-${escapeHTML(task.id)}"
                rows="3"
                placeholder="Schreibe deine Lösung hier ..."
              >${escapeHTML(task.userAnswer || "")}</textarea>

              <button type="submit" class="secondary-button">
                Antwort speichern
              </button>
            </form>

            <button class="secondary-button"
              data-practice-action="reveal"
              data-id="${escapeHTML(task.id)}">
              Musterlösung anzeigen
            </button>

            <div id="solution-${escapeHTML(task.id)}"
              class="practice-solution" hidden>
              <strong>Musterlösung</strong>
              <p>${escapeHTML(task.solution)}</p>

              ${task.explanation ? `
                <strong>Erklärung</strong>
                <p>${escapeHTML(task.explanation)}</p>
              ` : ""}
            </div>

            <div class="practice-task-actions">
              ${task.completed ? `
                <span class="practice-completed">✓ Erledigt</span>
              ` : `
                <button data-practice-action="complete"
                  data-id="${escapeHTML(task.id)}">
                  Als erledigt markieren
                </button>
              `}

              <button data-practice-action="delete"
                data-id="${escapeHTML(task.id)}">
                Löschen
              </button>
            </div>
          </article>
        `).join("") : `
          <p>Noch keine Aufgaben vorhanden. Erstelle deine erste Lernrunde!</p>
        `}
      </div>
    </section>
  `;

  feedbackMessage = "";
}

async function generateTasks() {
  const status = document.getElementById("practice-status");
  const button = document.querySelector(
    "[data-practice-action='generate']"
  );

  const difficulty = document.getElementById("practice-difficulty").value;
  const count = Number(document.getElementById("practice-count").value);

  status.textContent = "Deine Skripte werden analysiert ...";
  button.disabled = true;

  try {
    const scripts = await getAll("scripts");

    const subjectScripts = scripts.filter(script =>
      script.subjectId === activeSubjectId
    );

    if (!subjectScripts.length) {
      throw new Error("Bitte lade zuerst ein Skript in deiner Bibliothek hoch.");
    }

    const source = subjectScripts.map((script, index) => {
      return `
        QUELLE ${index + 1}: ${script.name}

        ${script.learningReport || script.extractedText || ""}
      `;
    }).join("\n\n");

    const usableSource = source.slice(0, 65000);

    if (!usableSource.trim()) {
      throw new Error("In deinen Skripten wurde kein verwendbarer Text gefunden.");
    }

    const prompt = `
Du bist ein wissenschaftlicher Prüfungstrainer für Medizinische Biotechnologie.

Erstelle genau ${count} abwechslungsreiche Übungsaufgaben.

Schwierigkeitsgrad: ${difficulty}

VERWENDE AUSSCHLIESSLICH DIE INFORMATIONEN AUS DEN QUELLEN.
Erfinde keine Fakten. Wenn eine Information nicht in den Quellen steht,
darf sie nicht als Prüfungswissen abgefragt werden.

Die Aufgaben sollen:
- Fachbegriffe korrekt verwenden.
- Verständnis und Anwendung prüfen.
- unterschiedliche Aufgabentypen enthalten.
- für eine Hochschulklausur geeignet sein.
- verständlich und präzise formuliert sein.

Mögliche Aufgabentypen:
- Verständnisfrage
- Definition
- Ursache und Wirkung
- Rechenaufgabe, falls Formeln vorhanden sind
- Prozess oder Mechanismus erklären
- Vergleich
- Anwendung auf ein Beispiel

Gib ausschließlich gültiges JSON zurück, ohne Markdown-Codeblock.

Format:
{
  "tasks": [
    {
      "question": "Aufgabenstellung",
      "solution": "Ausführliche Musterlösung",
      "explanation": "Kurze Erklärung, warum die Lösung richtig ist",
      "difficulty": "Leicht, Mittel oder Schwer",
      "taskType": "Aufgabentyp"
    }
  ]
}

QUELLEN:
${usableSource}
`;

    const response = await fetch(AI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      throw new Error("Die KI-Anfrage ist fehlgeschlagen: " + response.status);
    }

    const result = await response.json();

    if (!result.answer) {
      throw new Error("Die KI hat keine Antwort zurückgegeben.");
    }

    const cleaned = result.answer
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start === -1 || end === -1) {
      throw new Error("Die KI-Antwort konnte nicht gelesen werden.");
    }

    const data = JSON.parse(cleaned.slice(start, end + 1));

    if (!Array.isArray(data.tasks) || !data.tasks.length) {
      throw new Error("Es wurden keine Aufgaben erstellt.");
    }

    for (const task of data.tasks) {
      if (!task.question || !task.solution) continue;

      await putRecord("attempts", {
        id: makeId(),
        subjectId: activeSubjectId,
        type: "practice-question",
        question: task.question,
        solution: task.solution,
        explanation: task.explanation || "",
        difficulty: task.difficulty || difficulty,
        taskType: task.taskType || "Übungsaufgabe",
        userAnswer: "",
        completed: false,
        createdAt: new Date().toISOString()
      });
    }

    feedbackMessage = `${data.tasks.length} neue Aufgaben wurden erstellt.`;
    await openPractice(activeSubjectId);

  } catch (error) {
    status.textContent = error.message;
  } finally {
    const currentButton = document.querySelector(
      "[data-practice-action='generate']"
    );
    if (currentButton) currentButton.disabled = false;
  }
}

async function markCompleted(id) {
  const records = await getAll("attempts");
  const task = records.find(item => item.id === id);

  if (!task) return;

  await putRecord("attempts", {
    ...task,
    completed: true,
    completedAt: new Date().toISOString()
  });

  feedbackMessage = "Aufgabe als erledigt gespeichert.";
  await openPractice(activeSubjectId);
}
