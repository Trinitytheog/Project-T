
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

let activeSubjectId = null;
let activeCourseId = null;
let feedback = null;

export function initJourney() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest("[data-journey-action], [data-answer-index]");

    if (!button) return;

    if (button.dataset.journeyAction === "open") {
      activeSubjectId = button.dataset.subjectId;
      feedback = null;
      await openJourney(activeSubjectId);
      return;
    }

    if (button.dataset.journeyAction === "generate") {
      await generateJourney();
      return;
    }

    if (button.dataset.journeyAction === "continue") {
      feedback = null;
      await renderJourney();
      return;
    }

    if (button.dataset.journeyAction === "back") {
      workspace.innerHTML = "";
      return;
    }

    if (button.dataset.answerIndex !== undefined) {
      await answerCheckpoint(Number(button.dataset.answerIndex));
    }
  });

  workspace.addEventListener("submit", async event => {
    if (event.target.id === "exam-form") {
      event.preventDefault();
      await submitExam(event.target);
    }
  });
}

async function openJourney(subjectId) {
  if (!subjectId) return;

  activeSubjectId = subjectId;

  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const courses = await getAll("courses");
  let course = courses.find(item => item.subjectId === subjectId);

  if (!course) {
    course = {
      id: makeId(),
      subjectId,
      title: subject.name + " Learning Journey",
      xp: 0,
      createdAt: new Date().toISOString()
    };

    await putRecord("courses", course);
  }

  activeCourseId = course.id;

  const lessons = (await getAll("lessons"))
    .filter(item => item.courseId === course.id);

  const checkpoints = (await getAll("checkpoints"))
    .filter(item => item.courseId === course.id);

  if (!lessons.length || !checkpoints.length) {
    await showGenerationScreen(subject);
    return;
  }

  await renderJourney();
}

async function showGenerationScreen(subject) {
  const workspace = document.getElementById("workspace");
  const scripts = (await getAll("scripts"))
    .filter(item => item.subjectId === subject.id);

  const readyScripts = scripts.filter(item =>
    item.learningReport || item.extractedText
  );

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <button data-journey-action="back">← Zurück</button>

      <h2>Deine Learning Journey</h2>
      <p>Willkommen in deiner ${escapeHTML(subject.name)} Knowledge World.</p>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <h3>Deine Lernreise beginnt hier.</h3>
        <p>
          Project T. verwandelt deine Vorlesungsskripte
          in interaktive Lektionen und Prüfungen.
        </p>
      </div>

      <h3>Dein Lernmaterial</h3>

      ${
        readyScripts.length
          ? readyScripts.map(script => `
              <div class="journey-material">
                <strong>${escapeHTML(script.name)}</strong>
                <span>${script.learningReport ? "AI Summary vorhanden" : "PDF-Text vorhanden"}</span>
              </div>
            `).join("")
          : `<p>Noch kein auslesbares Skript vorhanden. Lade zuerst ein PDF in deiner Script Library hoch und lies den Text aus.</p>`
      }

      <button
        class="primary-button"
        data-journey-action="generate"
        ${readyScripts.length ? "" : "disabled"}>
        ✦ Learning Journey erstellen
      </button>

      <p class="journey-note">
        Die KI erstellt deine Lektionen auf Grundlage deiner vorhandenen Lernmaterialien.
      </p>
    </section>
  `;
}

async function generateJourney() {
  const workspace = document.getElementById("workspace");

  const scripts = (await getAll("scripts"))
    .filter(item => item.subjectId === activeSubjectId);

  const usableScripts = scripts.filter(item =>
    item.learningReport || item.extractedText
  );

  if (!usableScripts.length) {
    alert("Bitte lade zuerst ein PDF hoch und lies den Text aus.");
    return;
  }

  let source = usableScripts.map(script => `
DOKUMENT: ${script.name}

${script.learningReport || script.extractedText}
  `).join("\n\n");

  if (source.length > 65000) {
    source = source.slice(0, 65000);
    alert("Das Material ist sehr umfangreich. Für diese erste Version wird ein Teil des Textes verwendet.");
  }

  const button = workspace.querySelector(
    '[data-journey-action="generate"]'
  );

  if (button) {
    button.disabled = true;
    button.textContent = "Deine Lernwelt entsteht ...";
  }

  const prompt = `
Du bist der wissenschaftliche Lerncoach von Project T., einer interaktiven Lernplattform für MINT-Fächer.

Erstelle aus dem bereitgestellten Lernmaterial eine interaktive Learning Journey.

WICHTIG:
- Verwende ausschließlich die Inhalte des Materials.
- Erfinde keine wissenschaftlichen Fakten.
- Erkläre schwierige Inhalte einfach, aber fachlich korrekt.
- Verwende die korrekten Fachbegriffe.
- Die Lernreise soll logisch vom Grundwissen zu anspruchsvolleren Anwendungen führen.

ERSTELLE 3 bis 6 LEKTIONEN.

Jede Lektion benötigt:
- einen kurzen, interessanten Titel
- eine verständliche Einführung
- eine ausführliche, aber kompakte Erklärung
- drei Lern-Checkpoints mit jeweils einer Multiple-Choice-Frage
- einen Exam Gate mit drei Multiple-Choice-Fragen

Jede Frage benötigt:
- eine klare Frage
- genau vier Antwortmöglichkeiten
- den Index der richtigen Antwort (0 bis 3)
- eine Erklärung, warum die richtige Antwort stimmt

Die Fragen sollen Verständnis und Anwendung testen, nicht nur auswendig gelerntes Wissen.

Gib ausschließlich gültiges JSON zurück. Kein Markdown und keine zusätzlichen Erklärungen.

Verwende exakt diese Struktur:

{
  "lessons": [
    {
      "title": "Titel",
      "introduction": "Einführung",
      "content": "Erklärung des Themas",
      "checkpoints": [
        {
          "title": "Checkpoint-Titel",
          "question": "Frage",
          "options": ["Antwort A", "Antwort B", "Antwort C", "Antwort D"],
          "correctIndex": 0,
          "explanation": "Erklärung"
        }
      ],
      "examQuestions": [
        {
          "question": "Prüfungsfrage",
          "options": ["Antwort A", "Antwort B", "Antwort C", "Antwort D"],
          "correctIndex": 0,
          "explanation": "Erklärung"
        }
      ]
    }
  ]
}

LERNMATERIAL:
${source}
`;

  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt })
    });

    const result = await response.json();

    if (!response.ok || !result.answer) {
      throw new Error(result.error || result.details || "Keine KI-Antwort erhalten.");
    }

    const generated = parseAIJSON(result.answer);

    if (!Array.isArray(generated.lessons) || !generated.lessons.length) {
      throw new Error("Die KI hat keine gültigen Lektionen erstellt.");
    }

    const existingLessons = (await getAll("lessons"))
      .filter(item => item.courseId === activeCourseId);

    const existingCheckpoints = (await getAll("checkpoints"))
      .filter(item => item.courseId === activeCourseId);

    for (const item of existingCheckpoints) {
      await deleteRecord("checkpoints", item.id);
    }

    for (const item of existingLessons) {
      await deleteRecord("lessons", item.id);
    }

    const course = (await getAll("courses"))
      .find(item => item.id === activeCourseId);

    course.xp = course.xp || 0;
    course.generatedAt = new Date().toISOString();
    await putRecord("courses", course);

    let globalOrder = 0;

    for (let lessonIndex = 0; lessonIndex < generated.lessons.length; lessonIndex++) {
      const item = generated.lessons[lessonIndex];

      if (!item.title || !item.content || !Array.isArray(item.checkpoints)) {
        throw new Error("Eine Lektion enthält unvollständige Daten.");
      }

      const lessonId = makeId();

      await putRecord("lessons", {
        id: lessonId,
        courseId: activeCourseId,
        subjectId: activeSubjectId,
        order: lessonIndex,
        title: item.title,
        introduction: item.introduction || "",
        content: item.content,
        createdAt: new Date().toISOString()
      });

      for (let i = 0; i < item.checkpoints.length; i++) {
        const question = item.checkpoints[i];

        validateQuestion(question);

        await putRecord("checkpoints", {
          id: makeId(),
          courseId: activeCourseId,
          lessonId,
          lessonOrder: lessonIndex,
          order: globalOrder++,
          type: "learning",
          title: question.title || `Checkpoint ${i + 1}`,
          question: question.question,
          options: question.options,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          xp: 10,
          status: globalOrder === 1 ? "available" : "locked",
          completed: false
        });
      }

      if (!Array.isArray(item.examQuestions) || item.examQuestions.length < 2) {
        throw new Error(`Die Abschlussprüfung für "${item.title}" ist unvollständig.`);
      }

      item.examQuestions.forEach(validateQuestion);

      await putRecord("checkpoints", {
        id: makeId(),
        courseId: activeCourseId,
        lessonId,
        lessonOrder: lessonIndex,
        order: globalOrder++,
        type: "exam",
        title: "Exam Gate",
        description: "Bestehe die Abschlussprüfung, um die nächste Lektion freizuschalten.",
        questions: item.examQuestions,
        xp: 50,
        status: "locked",
        completed: false
      });
    }

    feedback = null;
    await renderJourney();

  } catch (error) {
    console.error(error);
    alert("Die Learning Journey konnte nicht erstellt werden: " + error.message);

    if (button) {
      button.disabled = false;
      button.textContent = "✦ Erneut versuchen";
    }
  }
}

async function renderJourney() {
  const workspace = document.getElementById("workspace");

  const course = (await getAll("courses"))
    .find(item => item.id === activeCourseId);

  const lessons = (await getAll("lessons"))
    .filter(item => item.courseId === activeCourseId)
    .sort((a, b) => a.order - b.order);

  const checkpoints = (await getAll("checkpoints"))
    .filter(item => item.courseId === activeCourseId)
    .sort((a, b) => a.order - b.order);

  const completed = checkpoints.filter(item => item.completed).length;
  const progress = checkpoints.length
    ? Math.round(completed / checkpoints.length * 100)
    : 0;

  const current = checkpoints.find(item => item.status === "available");

  const currentLesson = current
    ? lessons.find(item => item.id === current.lessonId)
    : null;

  workspace.innerHTML = `
    <section class="panel journey-panel">
      <button data-journey-action="back">← Zurück</button>

      <h2>Knowledge World</h2>
      <p>${escapeHTML(course?.title || "Deine Lernreise")}</p>

      <div class="journey-stats">
        <div><strong>${course?.xp || 0}</strong><span>XP</span></div>
        <div><strong>${progress}%</strong><span>Fortschritt</span></div>
        <div><strong>${completed}/${checkpoints.length}</strong><span>Aufgaben</span></div>
      </div>

      <div class="progress-track">
        <div class="progress-fill" style="width:${progress}%"></div>
      </div>

      <div class="journey-map">
        ${lessons.map((lesson, index) => {
          const lessonCheckpoints = checkpoints.filter(
            item => item.lessonId === lesson.id
          );

          const lessonDone = lessonCheckpoints.every(item => item.completed);
          const lessonActive = lessonCheckpoints.some(item => item.status === "available");

          return `
            <div class="journey-lesson ${lessonDone ? "completed" : lessonActive ? "active" : "locked"}">
              <div class="journey-node">
                ${lessonDone ? "✓" : index + 1}
              </div>
              <div class="journey-lesson-info">
                <strong>${escapeHTML(lesson.title)}</strong>
                <span>
                  ${lessonDone ? "Abgeschlossen" :
                    lessonActive ? "Aktuelle Lektion" : "Noch gesperrt"}
                </span>
                <div class="journey-mini-progress">
                  ${lessonCheckpoints.filter(item => item.completed).length}
                  /${lessonCheckpoints.length} Checkpoints
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      ${current && currentLesson ? renderCurrentCheckpoint(current, currentLesson) : `
        <div class="journey-intro">
          <div class="journey-orb">✦</div>
          <h3>Learning Journey abgeschlossen!</h3>
          <p>Du hast alle Lektionen dieser Lernreise gemeistert.</p>
        </div>
      `}
    </section>

    <style>
      .journey-panel { color: inherit; }
      .journey-stats {
        display: flex;
        justify-content: space-around;
        gap: 12px;
        margin: 22px 0;
        text-align: center;
      }
      .journey-stats div {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .journey-stats strong {
        color: #75e5b4;
        font-size: 23px;
      }
      .journey-stats span, .journey-lesson-info span {
        opacity: .7;
        font-size: 12px;
      }
      .journey-map {
        margin: 28px 0;
        display: flex;
        flex-direction: column;
        gap: 0;
      }
      .journey-lesson {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 14px;
        border-left: 2px solid #244c3c;
        margin-left: 20px;
      }
      .journey-node {
        width: 42px;
        height: 42px;
        margin-left: -36px;
        border-radius: 50%;
        background: #19382c;
        border: 2px solid #426d58;
        display: grid;
        place-items: center;
        color: #c8ffe2;
        font-weight: bold;
        flex-shrink: 0;
      }
      .journey-lesson.active .journey-node {
        border-color: #75e5b4;
        box-shadow: 0 0 18px #42c98a66;
      }
      .journey-lesson.completed .journey-node {
        background: #286d50;
        border-color: #75e5b4;
      }
      .journey-lesson.locked { opacity: .45; }
      .journey-lesson-info {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .journey-mini-progress { font-size: 12px; opacity: .65; }
      .journey-current {
        margin-top: 28px;
        padding: 20px;
        border-radius: 18px;
        background: rgba(31, 75, 55, .28);
        border: 1px solid #3e7359;
      }
      .journey-current h3 { margin-top: 8px; }
      .journey-option {
        display: block;
        width: 100%;
        text-align: left;
        margin: 10px 0;
        padding: 13px;
        border-radius: 12px;
        border: 1px solid #426d58;
        background: #10251c;
        color: inherit;
      }
      .journey-option:active { background: #24543d; }
      .journey-feedback {
        margin-top: 16px;
        padding: 14px;
        border-radius: 12px;
        background: #183c2b;
      }
      .journey-intro {
        text-align: center;
        padding: 24px 12px;
      }
      .journey-orb {
        font-size: 42px;
        color: #75e5b4;
        text-shadow: 0 0 24px #75e5b4;
      }
      .journey-material {
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding: 12px;
        margin: 8px 0;
        border: 1px solid #426d58;
        border-radius: 12px;
      }
      .journey-material span, .journey-note {
        opacity: .7;
        font-size: 12px;
      }
      .journey-question { margin: 20px 0; }
      .journey-current button { cursor: pointer; }
    </style>
  `;
}

function renderCurrentCheckpoint(checkpoint, lesson) {
  const isExam = checkpoint.type === "exam";

  return `
    <div class="journey-current">
      <span>${isExam ? "✦ EXAM GATE" : "LEARNING CHECKPOINT"}</span>
      <h3>${escapeHTML(lesson.title)}</h3>

      <p>${escapeHTML(lesson.introduction)}</p>

      <details>
        <summary>Lektion lernen</summary>
        <div style="white-space:pre-wrap;line-height:1.6;padding-top:12px">
          ${escapeHTML(lesson.content)}
        </div>
      </details>

      <h3>${escapeHTML(checkpoint.title)}</h3>
      ${
        isExam
          ? renderExam(checkpoint)
          : renderQuestion(checkpoint)
      }
    </div>
  `;
}

function renderQuestion(checkpoint) {
  if (feedback?.checkpointId === checkpoint.id) {
    return `
      <div class="journey-feedback">
        <h3>${feedback.correct ? "✓ Richtig!" : "Noch nicht ganz!"}</h3>
        <p>${escapeHTML(checkpoint.explanation)}</p>
        ${
          feedback.correct
            ? `<button class="primary-button" data-journey-action="continue">Weiter</button>`
            : `<button class="primary-button" data-journey-action="continue">Noch einmal versuchen</button>`
        }
      </div>
    `;
  }

  return `
    <div class="journey-question">
      <p>${escapeHTML(checkpoint.question)}</p>
      ${checkpoint.options.map((option, index) => `
        <button class="journey-option" data-answer-index="${index}">
          ${String.fromCharCode(65 + index)}. ${escapeHTML(option)}
        </button>
      `).join("")}
    </div>
  `;
}

function renderExam(checkpoint) {
  if (feedback?.checkpointId === checkpoint.id) {
    return `
      <div class="journey-feedback">
        <h3>${feedback.passed ? "✓ Prüfung bestanden!" : "Prüfung noch nicht bestanden"}</h3>
        <p>${feedback.score}% richtig. ${escapeHTML(feedback.message)}</p>
        <button class="primary-button" data-journey-action="continue">
          ${feedback.passed ? "Weiter zur nächsten Lektion" : "Prüfung wiederholen"}
        </button>
      </div>
    `;
  }

  return `
    <p>Beantworte alle Fragen. Du brauchst mindestens 80 %, um die nächste Lektion freizuschalten.</p>
    <form id="exam-form">
      ${(checkpoint.questions || []).map((question, index) => `
        <div class="journey-question">
          <strong>${index + 1}. ${escapeHTML(question.question)}</strong>
          <select name="answer-${index}" required>
            <option value="">Antwort auswählen</option>
            ${question.options.map((option, optionIndex) => `
              <option value="${optionIndex}">
                ${escapeHTML(option)}
              </option>
            `).join("")}
          </select>
        </div>
      `).join("")}
      <button class="primary-button" type="submit">Prüfung abgeben</button>
    </form>
  `;
}

async function answerCheckpoint(answerIndex) {
  const checkpoints = await getAll("checkpoints");

  const checkpoint = checkpoints.find(item =>
    item.courseId === activeCourseId &&
    item.status === "available" &&
    item.type === "learning"
  );

  if (!checkpoint || feedback) return;

  const correct = answerIndex === checkpoint.correctIndex;

  await putRecord("attempts", {
    id: makeId(),
    courseId: activeCourseId,
    checkpointId: checkpoint.id,
    answer: answerIndex,
    correct,
    createdAt: new Date().toISOString()
  });

  if (correct) {
    checkpoint.completed = true;
    checkpoint.status = "completed";
    await putRecord("checkpoints", checkpoint);

    const course = (await getAll("courses"))
      .find(item => item.id === activeCourseId);

    course.xp = (course.xp || 0) + (checkpoint.xp || 10);
    await putRecord("courses", course);

    await unlockNext(checkpoint);
  }

  feedback = {
    checkpointId: checkpoint.id,
    correct
  };

  await renderJourney();
}

async function submitExam(form) {
  const checkpoints = await getAll("checkpoints");

  const checkpoint = checkpoints.find(item =>
    item.courseId === activeCourseId &&
    item.status === "available" &&
    item.type === "exam"
  );

  if (!checkpoint) return;

  const questions = checkpoint.questions || [];
  const answers = questions.map((question, index) => {
    const value = form.elements[`answer-${index}`]?.value;
    return value === "" || value === undefined ? -1 : Number(value);
  });

  if (answers.some(answer => answer < 0)) {
    alert("Bitte beantworte alle Fragen.");
    return;
  }

  const correctCount = questions.filter(
    (question, index) => answers[index] === question.correctIndex
  ).length;

  const score = Math.round(correctCount / questions.length * 100);
  const passed = score >= 80;

  await putRecord("attempts", {
    id: makeId(),
    courseId: activeCourseId,
    checkpointId: checkpoint.id,
    answers,
    score,
    passed,
    createdAt: new Date().toISOString()
  });

  for (let i = 0; i < questions.length; i++) {
    await putRecord("attempts", {
      id: makeId(),
      courseId: activeCourseId,
      checkpointId: checkpoint.id,
      answer: answers[i],
      correct: answers[i] === questions[i].correctIndex,
      createdAt: new Date().toISOString()
    });
  }

  if (passed) {
    checkpoint.completed = true;
    checkpoint.status = "completed";
    await putRecord("checkpoints", checkpoint);

    const course = (await getAll("courses"))
      .find(item => item.id === activeCourseId);

    course.xp = (course.xp || 0) + (checkpoint.xp || 50);
    await putRecord("courses", course);

    await unlockNext(checkpoint);
  }

  feedback = {
    checkpointId: checkpoint.id,
    passed,
    score,
    message: passed
      ? "Die nächste Lektion wurde freigeschaltet."
      : "Wiederhole die Lektion und versuche es erneut."
  };

  await renderJourney();
}

async function unlockNext(current) {
  const checkpoints = (await getAll("checkpoints"))
    .filter(item => item.courseId === current.courseId);

  const next = checkpoints.find(item =>
    item.order === current.order + 1
  );

  if (next && next.status === "locked") {
    next.status = "available";
    await putRecord("checkpoints", next);
  }
}

function validateQuestion(question) {
  if (
    !question ||
    typeof question.question !== "string" ||
    !Array.isArray(question.options) ||
    question.options.length !== 4 ||
    !Number.isInteger(question.correctIndex) ||
    question.correctIndex < 0 ||
    question.correctIndex > 3
  ) {
    throw new Error("Eine KI-Frage hat ein ungültiges Format.");
  }
}

function parseAIJSON(answer) {
  let cleaned = answer.trim();

  cleaned = cleaned
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("Die KI hat kein gültiges JSON zurückgegeben.");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
