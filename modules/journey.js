
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitytheog.workers.dev/";

let activeSubjectId = null;
let activeCourseId = null;
let feedback = null;

/* =====================================
   INITIALIZE
===================================== */

export function initJourney() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest(
      "[data-journey-action], [data-answer-index]"
    );

    if (!button) return;

    try {
      const action = button.dataset.journeyAction;

      if (action === "open") {
        activeSubjectId = button.dataset.subjectId;
        feedback = null;
        await openJourney(activeSubjectId);
      }

      if (action === "generate") {
        await generateJourney();
      }

      if (action === "regenerate") {
        const confirmed = confirm(
          "Möchtest du diese Lernreise wirklich neu erstellen?\n\n" +
          "Dein bisheriger Lernfortschritt und deine XP in dieser Lernreise " +
          "werden zurückgesetzt. Deine Skripte und Karteikarten bleiben erhalten."
        );

        if (confirmed) {
          feedback = null;
          await showGenerationScreen(
            (await getAll("subjects")).find(
              item => item.id === activeSubjectId
            ),
            true
          );
        }
      }

      if (action === "continue") {
        feedback = null;
        await renderJourney();
      }

      if (action === "back" || action === "back-to-subjects") {
        feedback = null;
        workspace.innerHTML = "";
      }

      if (action === "back-to-map") {
        feedback = null;
        await renderJourney();
      }

      if (action === "open-lesson") {
        await openLessonOverview(button.dataset.lessonId);
      }

      if (button.dataset.answerIndex !== undefined) {
        await answerCheckpoint(
          Number(button.dataset.answerIndex),
          button.dataset.checkpointId
        );
      }
    } catch (error) {
      console.error(error);
      alert("Es ist ein Fehler aufgetreten: " + error.message);
    }
  });

  workspace.addEventListener("submit", async event => {
    if (event.target.id === "exam-form") {
      event.preventDefault();

      try {
        await submitExam(event.target);
      } catch (error) {
        console.error(error);
        alert("Die Prüfung konnte nicht ausgewertet werden: " + error.message);
      }
    }
  });
}

/* =====================================
   DATE + DAILY XP + STREAK
===================================== */

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

async function recordStudyXP(subjectId, amount) {
  const today = getLocalDateKey();

  let record = (await getAll("progress"))
    .find(item => item.subjectId === subjectId);

  if (!record) {
    record = {
      id: makeId(),
      subjectId,
      dailyGoal: 20,
      dailyXP: 0,
      dailyDate: null,
      lastStudyDate: null,
      streak: 0,
      studiedDates: []
    };
  }

  if (!Array.isArray(record.studiedDates)) {
    record.studiedDates = [];
  }

  if (record.dailyDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const yesterdayKey = getLocalDateKey(yesterday);

    if (record.lastStudyDate === yesterdayKey) {
      record.streak = (record.streak || 0) + 1;
    } else if (record.lastStudyDate !== today) {
      record.streak = 1;
    }

    record.dailyXP = 0;
    record.dailyDate = today;
  }

  record.dailyXP = (record.dailyXP || 0) + amount;
  record.lastStudyDate = today;

  if (!record.studiedDates.includes(today)) {
    record.studiedDates.push(today);
  }

  await putRecord("progress", record);
}

/* =====================================
   OPEN LEARNING JOURNEY
===================================== */

async function openJourney(subjectId) {
  if (!subjectId) return;

  activeSubjectId = subjectId;
  feedback = null;

  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const courses = await getAll("courses");
  let course = courses.find(item => item.subjectId === subjectId);

  if (!course) {
    course = {
      id: makeId(),
      subjectId,
      title: subject.name + " Knowledge World",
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

/* =====================================
   GENERATION SCREEN
===================================== */

async function showGenerationScreen(subject, isRegeneration = false) {
  if (!subject) return;

  const workspace = document.getElementById("workspace");

  const scripts = (await getAll("scripts"))
    .filter(item => item.subjectId === subject.id);

  const readyScripts = scripts.filter(item =>
    item.learningReport || item.extractedText
  );

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button"
        data-journey-action="back">
        ← Zurück
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>

        <p class="journey-eyebrow">PROJECT T. / KNOWLEDGE WORLD</p>

        <h2>${isRegeneration ? "Lernreise erneuern" : "Deine Learning Journey"}</h2>

        <h3>Willkommen in deiner ${escapeHTML(subject.name)} Knowledge World.</h3>

        <p>
          Deine Vorlesungsskripte werden zu einer interaktiven Lernreise.
          Entdecke neue Themen, trainiere dein Wissen und meistere deine Prüfungen.
        </p>
      </div>

      <div class="journey-section-heading">
        <span>01</span>
        <h3>Dein Lernmaterial</h3>
      </div>

      ${
        readyScripts.length
          ? readyScripts.map(script => `
              <div class="journey-material">
                <strong>${escapeHTML(script.name)}</strong>
                <span>
                  ${script.learningReport
                    ? "✦ AI Summary vorhanden"
                    : "PDF-Text vorhanden"}
                </span>
              </div>
            `).join("")
          : `
            <p class="muted">
              Noch kein auslesbares Skript vorhanden.
              Lade zuerst ein PDF in deiner Script Library hoch.
            </p>
          `
      }

      <button
        class="primary-button journey-generate"
        data-journey-action="generate"
        ${readyScripts.length ? "" : "disabled"}>
        ✦ ${isRegeneration ? "Neue Lernreise erstellen" : "Meine Lernwelt erschaffen"}
      </button>

      <p class="journey-note">
        Die KI erstellt deine Lektionen auf Grundlage deiner Lernmaterialien.
        ${isRegeneration ? "Dein bisheriger Fortschritt wird nach erfolgreicher Erstellung zurückgesetzt." : ""}
      </p>

    </section>
  `;
}

/* =====================================
   GENERATE LESSONS WITH AI
===================================== */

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
    alert(
      "Dein Material ist sehr umfangreich. " +
      "Für diese erste Lernreise wird ein Teil des Textes verwendet."
    );
  }

  const button = workspace.querySelector(
    '[data-journey-action="generate"]'
  );

  if (button) {
    button.disabled = true;
    button.innerHTML = "◌ Deine Lernwelt entsteht ...";
  }

  const languageScript = usableScripts.find(
    script => script.learningReportLanguage
  );

  const language = languageScript
    ? languageScript.learningReportLanguage
    : "Deutsch";

  const prompt = `
Du bist der wissenschaftliche Lerncoach von Project T.
Du entwickelst hochwertige, fachlich präzise Lernreisen
für Studierende der Medizinischen Biotechnologie.

SPRACHE:
Schreibe die gesamte Lernreise auf ${language}.
Behalte wichtige wissenschaftliche Fachbegriffe korrekt bei.

GRUNDREGELN:
- Verwende ausschließlich Informationen aus dem Lernmaterial.
- Erfinde keine wissenschaftlichen Fakten.
- Lasse wichtige Inhalte und Zusammenhänge nicht weg.
- Erkläre schwierige Inhalte zuerst einfach und danach fachlich präzise.
- Verwende korrekte Fachbegriffe und erkläre sie.
- Erkläre Ursache und Wirkung Schritt für Schritt.
- Zeige Zusammenhänge zwischen den einzelnen Themen.
- Verwende Formeln, Reaktionsgleichungen und Beispiele, wenn sie im Material vorkommen.
- Unterscheide wichtige Definitionen, Prozesse und Anwendungen.
- Schreibe kompakt, aber vollständig.
- Vermeide unnötige Wiederholungen.
- Die Fragen müssen sich auf das Material beziehen.
- Prüfe nicht nur Auswendiglernen, sondern auch Verständnis und Anwendung.

AUFBAU DER LERNREISE:

Erstelle 3 bis 6 logisch aufeinander aufbauende Lektionen.
Beginne mit den Grundlagen und steigere den Schwierigkeitsgrad sinnvoll.

JEDE LEKTION MUSS ENTHALTEN:

1. title:
   Ein kurzer, aussagekräftiger Titel.

2. introduction:
   Eine verständliche Einführung.
   Erkläre, worum es geht und warum das Thema wichtig ist.

3. content:
   Eine strukturierte, fachlich vollständige Erklärung.
   Verwende sinnvolle Absätze und Aufzählungen.
   Erkläre Definitionen, Fachbegriffe, Abläufe, Mechanismen,
   Formeln, Reaktionen und Zusammenhänge, soweit im Material vorhanden.

4. checkpoints:
   Genau 3 unterschiedliche Verständnisfragen.
   Die Fragen sollen den Inhalt der Lektion schrittweise prüfen.

5. examQuestions:
   Mindestens 3 anspruchsvolle Klausurfragen.
   Prüfe auch Transfer, Anwendung und Zusammenhänge,
   sofern das Lernmaterial diese Inhalte abdeckt.

REGELN FÜR JEDE FRAGE:
- Eine eindeutige Fragestellung.
- Genau vier Antwortmöglichkeiten.
- Nur eine richtige Antwort.
- correctIndex muss der Index der richtigen Antwort sein (0 bis 3).
- Eine verständliche Erklärung, warum die richtige Antwort korrekt ist.
- Falsche Antwortmöglichkeiten sollen fachlich plausibel sein.
- Keine doppelten oder nahezu identischen Fragen.

Gib ausschließlich gültiges JSON zurück.
Kein Markdown und keine zusätzlichen Erklärungen.

VERWENDE EXAKT DIESE STRUKTUR:

{
  "lessons": [
    {
      "title": "Titel",
      "introduction": "Einführung",
      "content": "Strukturierte Erklärung",
      "checkpoints": [
        {
          "title": "Checkpoint 1",
          "question": "Frage",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 0,
          "explanation": "Erklärung"
        },
        {
          "title": "Checkpoint 2",
          "question": "Frage",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 1,
          "explanation": "Erklärung"
        },
        {
          "title": "Checkpoint 3",
          "question": "Frage",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 2,
          "explanation": "Erklärung"
        }
      ],
      "examQuestions": [
        {
          "question": "Prüfungsfrage 1",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 0,
          "explanation": "Erklärung"
        },
        {
          "question": "Prüfungsfrage 2",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 1,
          "explanation": "Erklärung"
        },
        {
          "question": "Prüfungsfrage 3",
          "options": [
            "Antwort A",
            "Antwort B",
            "Antwort C",
            "Antwort D"
          ],
          "correctIndex": 2,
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
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt })
    });

    const result = await response.json();

    if (!response.ok || !result.answer) {
      throw new Error(
        result.error ||
        result.details ||
        "Keine KI-Antwort erhalten."
      );
    }

    const generated = parseAIJSON(result.answer);

    validateJourney(generated);

    // Erst nach erfolgreicher KI-Erstellung werden alte Daten ersetzt.
    const existingLessons = (await getAll("lessons"))
      .filter(item => item.courseId === activeCourseId);

    const existingCheckpoints = (await getAll("checkpoints"))
      .filter(item => item.courseId === activeCourseId);

    const oldCheckpointIds = existingCheckpoints.map(item => item.id);
    const attempts = await getAll("attempts");

    for (const attempt of attempts) {
      if (oldCheckpointIds.includes(attempt.checkpointId)) {
        await deleteRecord("attempts", attempt.id);
      }
    }

    for (const item of existingCheckpoints) {
      await deleteRecord("checkpoints", item.id);
    }

    for (const item of existingLessons) {
      await deleteRecord("lessons", item.id);
    }

    const course = (await getAll("courses"))
      .find(item => item.id === activeCourseId);

    course.xp = 0;
    course.generatedAt = new Date().toISOString();

    await putRecord("courses", course);

    let globalOrder = 0;

    for (let lessonIndex = 0; lessonIndex < generated.lessons.length; lessonIndex++) {
      const item = generated.lessons[lessonIndex];
      const lessonId = makeId();

      await putRecord("lessons", {
        id: lessonId,
        courseId: activeCourseId,
        subjectId: activeSubjectId,
        order: lessonIndex,
        title: item.title,
        introduction: item.introduction,
        content: item.content,
        createdAt: new Date().toISOString()
      });

      for (let i = 0; i < item.checkpoints.length; i++) {
        const question = item.checkpoints[i];
        const order = globalOrder++;

        await putRecord("checkpoints", {
          id: makeId(),
          courseId: activeCourseId,
          lessonId,
          lessonOrder: lessonIndex,
          order,
          type: "learning",
          title: question.title || `Learning Checkpoint ${i + 1}`,
          question: question.question,
          options: question.options,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          xp: 10,
          status: order === 0 ? "available" : "locked",
          completed: false
        });
      }

      const examOrder = globalOrder++;

      await putRecord("checkpoints", {
        id: makeId(),
        courseId: activeCourseId,
        lessonId,
        lessonOrder: lessonIndex,
        order: examOrder,
        type: "exam",
        title: "Exam Gate",
        description: "Bestehe die Prüfung, um die nächste Lektion freizuschalten.",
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
    alert("Die Learning Journey konnte nicht erstellt werden:\n" + error.message);

    if (button) {
      button.disabled = false;
      button.innerHTML = "✦ Erneut versuchen";
    }
  }
}

/* =====================================
   VALIDATE AI RESPONSE
===================================== */

function validateJourney(data) {
  if (
    !data ||
    !Array.isArray(data.lessons) ||
    data.lessons.length < 3 ||
    data.lessons.length > 6
  ) {
    throw new Error(
      "Die KI muss zwischen 3 und 6 Lektionen erstellen. Bitte versuche es erneut."
    );
  }

  for (const lesson of data.lessons) {
    if (
      typeof lesson.title !== "string" ||
      !lesson.title.trim() ||
      typeof lesson.introduction !== "string" ||
      !lesson.introduction.trim() ||
      typeof lesson.content !== "string" ||
      !lesson.content.trim() ||
      !Array.isArray(lesson.checkpoints) ||
      lesson.checkpoints.length !== 3 ||
      !Array.isArray(lesson.examQuestions) ||
      lesson.examQuestions.length < 3
    ) {
      throw new Error(
        "Eine Lektion enthält unvollständige Daten. Bitte erstelle die Lernreise erneut."
      );
    }

    for (const question of lesson.checkpoints) {
      validateQuestion(question);
    }

    for (const question of lesson.examQuestions) {
      validateQuestion(question);
    }
  }
}

function validateQuestion(question) {
  if (
    !question ||
    typeof question.question !== "string" ||
    !question.question.trim() ||
    !Array.isArray(question.options) ||
    question.options.length !== 4 ||
    question.options.some(
      option => typeof option !== "string" || !option.trim()
    ) ||
    !Number.isInteger(question.correctIndex) ||
    question.correctIndex < 0 ||
    question.correctIndex > 3 ||
    typeof question.explanation !== "string" ||
    !question.explanation.trim()
  ) {
    throw new Error("Eine KI-Frage hat ein ungültiges Format.");
  }
}

/* =====================================
   RENDER KNOWLEDGE WORLD MAP
===================================== */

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

      <button class="secondary-button"
        data-journey-action="back">
        ← Zurück
      </button>

      <div class="journey-header">
        <p class="journey-eyebrow">PROJECT T. / LEARNING WORLD</p>
        <h2>${escapeHTML(course?.title || "Knowledge World")}</h2>
        <p class="muted">Dein Weg vom Wissen zum Verständnis.</p>
      </div>

      <div class="journey-stats">
        <div><strong>${course?.xp || 0}</strong><span>XP</span></div>
        <div><strong>${progress}%</strong><span>Fortschritt</span></div>
        <div><strong>${completed}/${checkpoints.length}</strong><span>Checkpoints</span></div>
      </div>

      <div class="progress-track">
        <div class="progress-fill" style="width:${progress}%"></div>
      </div>

      <div class="journey-map">
        <div class="journey-map-heading">
          <span>YOUR LEARNING PATH</span>
          <span>${lessons.length} LEVELS</span>
        </div>

        ${lessons.map((lesson, index) => {
          const lessonCheckpoints = checkpoints.filter(item => item.lessonId === lesson.id);

          const lessonDone =
            lessonCheckpoints.length > 0 &&
            lessonCheckpoints.every(item => item.completed);

          const lessonActive = lessonCheckpoints.some(item =>
            item.status === "available"
          );

          const unlocked = lessonDone || lessonActive;

          return `
            <div class="journey-lesson ${
              lessonDone ? "completed" : lessonActive ? "active" : "locked"
            }">

              <button
                class="journey-node"
                data-journey-action="open-lesson"
                data-lesson-id="${lesson.id}"
                ${unlocked ? "" : "disabled"}
                aria-label="Lektion ${index + 1} öffnen">
                ${lessonDone ? "✓" : index + 1}
              </button>

              <div class="journey-lesson-info">
                <strong>${escapeHTML(lesson.title)}</strong>
                <span>
                  ${
                    lessonDone
                      ? "✦ Abgeschlossen"
                      : lessonActive
                        ? "◉ Aktuelle Lektion"
                        : "◇ Noch gesperrt"
                  }
                </span>
                <div class="journey-mini-progress">
                  ${lessonCheckpoints.filter(item => item.completed).length}/${lessonCheckpoints.length} Checkpoints
                </div>
              </div>

            </div>
          `;
        }).join("")}
      </div>

      ${
        feedback && (feedback.correct || feedback.passed)
          ? renderSuccessFeedback(feedback)
          : current && currentLesson
            ? renderCurrentCheckpoint(current, currentLesson)
            : `
              <div class="journey-intro journey-complete">
                <div class="journey-orb">✦</div>
                <p class="journey-eyebrow">MISSION COMPLETED</p>
                <h3>Learning Journey abgeschlossen!</h3>
                <p>Du hast alle Lektionen dieser Knowledge World gemeistert.</p>
                <strong>Gesammelte XP: ${course?.xp || 0}</strong>
              </div>
            `
      }

      <button class="secondary-button"
        data-journey-action="regenerate">
        ↻ Lernreise neu erstellen
      </button>

    </section>
  `;
}

/* =====================================
   OPEN LESSON OVERVIEW
===================================== */

async function openLessonOverview(lessonId) {
  const workspace = document.getElementById("workspace");

  const lessons = (await getAll("lessons"))
    .filter(item => item.courseId === activeCourseId);

  const lesson = lessons.find(item => item.id === lessonId);

  if (!lesson) return;

  const checkpoints = (await getAll("checkpoints"))
    .filter(item => item.lessonId === lessonId)
    .sort((a, b) => a.order - b.order);

  const isUnlocked = checkpoints.some(item =>
    item.status === "available" || item.completed
  );

  if (!isUnlocked) {
    alert("Dieses Lerngebiet ist noch gesperrt. Bestehe zuerst das vorherige Exam Gate.");
    return;
  }

  const completed = checkpoints.filter(item => item.completed).length;

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button"
        data-journey-action="back-to-map">
        ← Zurück zur Knowledge Map
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <p class="journey-eyebrow">KNOWLEDGE WORLD / LESSON</p>
        <h2>${escapeHTML(lesson.title)}</h2>
        <p>${escapeHTML(lesson.introduction)}</p>
      </div>

      <div class="journey-current">
        <h3>Dein Lernmaterial</h3>

        <div class="journey-content-text">
          ${escapeHTML(lesson.content)}
        </div>

        <div class="progress-track">
          <div class="progress-fill"
            style="width:${checkpoints.length ? completed / checkpoints.length * 100 : 0}%">
          </div>
        </div>

        <p>${completed} von ${checkpoints.length} Checkpoints abgeschlossen</p>

        <h3>Deine Missionen</h3>

        ${checkpoints.map(item => `
          <div class="journey-material">
            <strong>
              ${item.completed ? "✓" : item.status === "available" ? "◉" : "◇"}
              ${escapeHTML(item.title)}
            </strong>
            <span>
              ${
                item.completed
                  ? "Abgeschlossen"
                  : item.status === "available"
                    ? "Bereit"
                    : "Gesperrt"
              }
            </span>
          </div>
        `).join("")}
      </div>

      <button class="primary-button"
        data-journey-action="back-to-map">
        Zurück zur Lernreise
      </button>

    </section>
  `;
}

/* =====================================
   CURRENT CHECKPOINT
===================================== */

function renderCurrentCheckpoint(checkpoint, lesson) {
  const isExam = checkpoint.type === "exam";

  return `
    <div class="journey-current">

      <span class="journey-checkpoint-label">
        ${isExam ? "✦ EXAM GATE" : "◉ LEARNING CHECKPOINT"}
      </span>

      <h3>${escapeHTML(lesson.title)}</h3>
      <p>${escapeHTML(lesson.introduction)}</p>

      <details class="journey-learning-content">
        <summary>✦ Lektion lernen und Erklärung öffnen</summary>
        <div class="journey-content-text">${escapeHTML(lesson.content)}</div>
      </details>

      <h3>${escapeHTML(checkpoint.title)}</h3>

      ${isExam ? renderExam(checkpoint) : renderQuestion(checkpoint)}

    </div>
  `;
}

/* =====================================
   SUCCESS SCREEN
===================================== */

function renderSuccessFeedback(result) {
  return `
    <div class="journey-feedback journey-success">

      <div class="journey-orb">✦</div>
      <p class="journey-eyebrow">CHECKPOINT COMPLETED</p>

      <h3>✓ ${escapeHTML(result.title || "Geschafft!")}</h3>

      ${
        result.score !== undefined
          ? `<p>Dein Prüfungsergebnis: <strong>${result.score}%</strong></p>`
          : ""
      }

      ${
        result.explanation
          ? `<p>${escapeHTML(result.explanation)}</p>`
          : ""
      }

      ${
        result.message
          ? `<p>${escapeHTML(result.message)}</p>`
          : ""
      }

      <div class="journey-earned-xp">+${result.xp || 0} XP</div>

      <button class="primary-button"
        data-journey-action="continue">
        Weiter auf deiner Lernreise →
      </button>

    </div>
  `;
}

/* =====================================
   LEARNING QUESTION
===================================== */

function renderQuestion(checkpoint) {
  if (feedback?.checkpointId === checkpoint.id) {
    return `
      <div class="journey-feedback">
        <h3>Noch nicht ganz!</h3>
        <p>${escapeHTML(checkpoint.explanation)}</p>
        <button class="primary-button" data-journey-action="continue">
          Noch einmal versuchen
        </button>
      </div>
    `;
  }

  return `
    <div class="journey-question">
      <p>${escapeHTML(checkpoint.question)}</p>

      ${checkpoint.options.map((option, index) => `
        <button
          class="journey-option"
          data-answer-index="${index}"
          data-checkpoint-id="${checkpoint.id}">

          <span class="journey-option-letter">
            ${String.fromCharCode(65 + index)}
          </span>

          ${escapeHTML(option)}
        </button>
      `).join("")}
    </div>
  `;
}

/* =====================================
   EXAM GATE
===================================== */

function renderExam(checkpoint) {
  if (feedback?.checkpointId === checkpoint.id) {
    return `
      <div class="journey-feedback">
        <h3>Prüfung noch nicht bestanden</h3>
        <p>
          ${feedback.score}% richtig.
          ${escapeHTML(feedback.message)}
        </p>
        <button class="primary-button" data-journey-action="continue">
          Prüfung wiederholen
        </button>
      </div>
    `;
  }

  return `
    <p>
      Beantworte alle Fragen.
      Du brauchst mindestens 80 %, um die nächste Lektion freizuschalten.
    </p>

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

      <button class="primary-button" type="submit">
        Prüfung abgeben
      </button>

    </form>
  `;
}

/* =====================================
   CHECKPOINT ANSWERS
===================================== */

async function answerCheckpoint(answerIndex, checkpointId) {
  const checkpoints = await getAll("checkpoints");

  const checkpoint = checkpoints.find(item =>
    item.id === checkpointId &&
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

    const earnedXP = checkpoint.xp || 10;

    course.xp = (course.xp || 0) + earnedXP;
    await putRecord("courses", course);

    await recordStudyXP(activeSubjectId, earnedXP);
    await unlockNext(checkpoint);
  }

  feedback = {
    checkpointId: checkpoint.id,
    correct,
    title: checkpoint.title,
    explanation: checkpoint.explanation,
    xp: correct ? (checkpoint.xp || 10) : 0
  };

  await renderJourney();
}

/* =====================================
   EXAM SUBMISSION
===================================== */

async function submitExam(form) {
  const checkpoints = await getAll("checkpoints");

  const checkpoint = checkpoints.find(item =>
    item.courseId === activeCourseId &&
    item.status === "available" &&
    item.type === "exam"
  );

  if (!checkpoint) return;

  const questions = checkpoint.questions || [];

  if (!questions.length) {
    throw new Error("Dieses Exam Gate enthält keine Fragen.");
  }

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

  if (passed) {
    checkpoint.completed = true;
    checkpoint.status = "completed";

    await putRecord("checkpoints", checkpoint);

    const course = (await getAll("courses"))
      .find(item => item.id === activeCourseId);

    const earnedXP = checkpoint.xp || 50;

    course.xp = (course.xp || 0) + earnedXP;
    await putRecord("courses", course);

    await recordStudyXP(activeSubjectId, earnedXP);
    await unlockNext(checkpoint);
  }

  feedback = {
    checkpointId: checkpoint.id,
    passed,
    score,
    title: checkpoint.title,
    xp: passed ? (checkpoint.xp || 50) : 0,
    message: passed
      ? "Die nächste Lektion wurde freigeschaltet."
      : "Wiederhole die Lektion und versuche es erneut."
  };

  await renderJourney();
}

/* =====================================
   UNLOCK NEXT CHECKPOINT
===================================== */

async function unlockNext(current) {
  const checkpoints = (await getAll("checkpoints"))
    .filter(item => item.courseId === current.courseId)
    .sort((a, b) => a.order - b.order);

  const next = checkpoints.find(item => item.order === current.order + 1);

  if (next && next.status === "locked") {
    next.status = "available";
    await putRecord("checkpoints", next);
  }
}

/* =====================================
   HELPERS
===================================== */

function parseAIJSON(answer) {
  let cleaned = String(answer).trim();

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
