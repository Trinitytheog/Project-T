
import {
  getAll,
  putRecord,
  makeId
} from "./database.js";

export function initProgress() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest("[data-progress-action]");
    if (!button) return;

    if (button.dataset.progressAction === "open") {
      await openProgress(button.dataset.subjectId);
    }

    if (button.dataset.progressAction === "back") {
      workspace.innerHTML = "";
    }
  });

  workspace.addEventListener("change", async event => {
    if (event.target.matches("[data-progress-goal]")) {
      const subjectId = event.target.dataset.subjectId;
      const goal = Number(event.target.value);

      await saveDailyGoal(subjectId, goal);
      await openProgress(subjectId);
    }
  });
}

/* =====================================
   DATE HELPER
===================================== */

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/* =====================================
   SAVE DAILY GOAL
===================================== */

async function saveDailyGoal(subjectId, goal) {
  const records = await getAll("progress");

  let record = records.find(item => item.subjectId === subjectId);

  if (!record) {
    record = {
      id: makeId(),
      subjectId,
      dailyGoal: goal,
      dailyXP: 0,
      dailyDate: null,
      lastStudyDate: null,
      streak: 0,
      studiedDates: []
    };
  } else {
    record.dailyGoal = goal;
  }

  await putRecord("progress", record);
}

/* =====================================
   OPEN PROGRESS DASHBOARD
===================================== */

async function openProgress(subjectId) {
  const workspace = document.getElementById("workspace");

  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const courses = (await getAll("courses"))
    .filter(item => item.subjectId === subjectId);

  const courseIds = courses.map(item => item.id);

  const checkpoints = (await getAll("checkpoints"))
    .filter(item => courseIds.includes(item.courseId));

  const completed = checkpoints.filter(item => item.completed).length;

  const total = checkpoints.length;

  const percentage = total
    ? Math.round(completed / total * 100)
    : 0;

  const xp = courses.reduce(
    (sum, course) => sum + (course.xp || 0),
    0
  );

  const level = Math.floor(xp / 100) + 1;
  const levelXP = xp % 100;

  const progressRecords = await getAll("progress");

  let progressRecord = progressRecords.find(
    item => item.subjectId === subjectId
  );

  if (!progressRecord) {
    progressRecord = {
      id: makeId(),
      subjectId,
      dailyGoal: 20,
      dailyXP: 0,
      dailyDate: null,
      lastStudyDate: null,
      streak: 0,
      studiedDates: []
    };

    await putRecord("progress", progressRecord);
  }

  const today = getLocalDateKey();

  const dailyXP = progressRecord.dailyDate === today
    ? progressRecord.dailyXP || 0
    : 0;

  const dailyGoal = progressRecord.dailyGoal || 20;

  const dailyPercentage = Math.min(
    100,
    Math.round(dailyXP / dailyGoal * 100)
  );

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const yesterdayKey = getLocalDateKey(yesterday);

  const lastStudyDate = progressRecord.lastStudyDate;

  const streak = (
    lastStudyDate === today || lastStudyDate === yesterdayKey
  )
    ? progressRecord.streak || 0
    : 0;

  const attempts = (await getAll("attempts"))
    .filter(item => courseIds.includes(item.courseId));

  const examResults = attempts.filter(item =>
    typeof item.score === "number"
  );

  const averageExam = examResults.length
    ? Math.round(
        examResults.reduce((sum, item) => sum + item.score, 0) /
        examResults.length
      )
    : null;

  const passedExams = examResults.filter(item => item.passed).length;

  const perfectExams = examResults.filter(item =>
    item.passed && item.score === 100
  ).length;

  const achievements = [
    {
      title: "First Steps",
      description: "Deinen ersten Checkpoint abgeschlossen",
      unlocked: completed >= 1,
      icon: "✦"
    },
    {
      title: "Knowledge Seeker",
      description: "10 Checkpoints gemeistert",
      unlocked: completed >= 10,
      icon: "◈"
    },
    {
      title: "Exam Warrior",
      description: "Dein erstes Exam Gate bestanden",
      unlocked: passedExams >= 1,
      icon: "⚔"
    },
    {
      title: "Century Club",
      description: "100 XP gesammelt",
      unlocked: xp >= 100,
      icon: "★"
    },
    {
      title: "Perfect Focus",
      description: "Eine Prüfung mit 100 % bestanden",
      unlocked: perfectExams >= 1,
      icon: "◎"
    },
    {
      title: "Knowledge Master",
      description: "Alle Checkpoints abgeschlossen",
      unlocked: total > 0 && completed === total,
      icon: "✧"
    }
  ];

  const unlockedAchievements = achievements.filter(
    item => item.unlocked
  ).length;

  workspace.innerHTML = `
    <section class="panel journey-panel progress-dashboard">

      <button class="secondary-button"
        data-progress-action="back">
        ← Zurück
      </button>

      <div class="journey-header">
        <p class="journey-eyebrow">PROJECT T. / YOUR PROGRESS</p>
        <h2>${escapeHTML(subject.name)} Progress</h2>
        <p class="muted">
          Dein Wissen wächst mit jedem Lernschritt.
        </p>
      </div>

      <div class="journey-stats">
        <div>
          <strong>${xp}</strong>
          <span>Gesamt-XP</span>
        </div>

        <div>
          <strong>${level}</strong>
          <span>Level</span>
        </div>

        <div>
          <strong>${streak} 🔥</strong>
          <span>Tage Streak</span>
        </div>
      </div>

      <div class="journey-current">

        <div class="journey-section-heading">
          <span>01</span>
          <h3>Dein Level</h3>
        </div>

        <div class="progress-level-row">
          <strong>LEVEL ${level}</strong>
          <span>${levelXP}/100 XP</span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${levelXP}%"></div>
        </div>

        <p class="muted">
          Noch ${100 - levelXP} XP bis zum nächsten Level.
        </p>

      </div>

      <div class="journey-current">

        <div class="journey-section-heading">
          <span>02</span>
          <h3>Dein tägliches Lernziel</h3>
        </div>

        <label for="daily-goal">Tagesziel auswählen</label>

        <select
          id="daily-goal"
          data-progress-goal
          data-subject-id="${subjectId}">

          <option value="10" ${dailyGoal === 10 ? "selected" : ""}>
            10 XP – entspannt
          </option>

          <option value="20" ${dailyGoal === 20 ? "selected" : ""}>
            20 XP – ausgewogen
          </option>

          <option value="30" ${dailyGoal === 30 ? "selected" : ""}>
            30 XP – fokussiert
          </option>

          <option value="50" ${dailyGoal === 50 ? "selected" : ""}>
            50 XP – intensiv
          </option>

        </select>

        <div class="progress-level-row">
          <strong>${dailyXP}/${dailyGoal} XP</strong>
          <span>${dailyPercentage}%</span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${dailyPercentage}%"></div>
        </div>

        <p class="muted">
          ${
            dailyXP >= dailyGoal
              ? "✦ Tagesziel erreicht. Stark gemacht!"
              : `Noch ${dailyGoal - dailyXP} XP bis zu deinem Tagesziel.`
          }
        </p>

      </div>

      <div class="journey-current">

        <div class="journey-section-heading">
          <span>03</span>
          <h3>Deine Knowledge World</h3>
        </div>

        <div class="progress-level-row">
          <strong>${completed} von ${total} Checkpoints</strong>
          <span>${percentage}%</span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${percentage}%"></div>
        </div>

        <p class="muted">
          ${percentage === 100 && total > 0
            ? "Alle Checkpoints abgeschlossen!"
            : "Jeder abgeschlossene Checkpoint bringt dich weiter."}
        </p>

      </div>

      <div class="journey-current">

        <div class="journey-section-heading">
          <span>04</span>
          <h3>Prüfungsergebnisse</h3>
        </div>

        ${
          averageExam === null
            ? `
              <p class="muted">
                Noch keine Prüfungsergebnisse vorhanden.
                Sobald du ein Exam Gate absolvierst, erscheinen sie hier.
              </p>
            `
            : `
              <div class="journey-stats">
                <div>
                  <strong>${averageExam}%</strong>
                  <span>Durchschnitt</span>
                </div>

                <div>
                  <strong>${passedExams}</strong>
                  <span>Bestanden</span>
                </div>

                <div>
                  <strong>${examResults.length}</strong>
                  <span>Versuche</span>
                </div>
              </div>
            `
        }

      </div>

      <div class="journey-current">

        <div class="journey-section-heading">
          <span>05</span>
          <h3>Achievements</h3>
        </div>

        <p class="muted">
          ${unlockedAchievements} von ${achievements.length} Erfolgen freigeschaltet
        </p>

        <div class="progress-achievements">

          ${achievements.map(item => `
            <div class="journey-material ${
              item.unlocked ? "achievement-unlocked" : "achievement-locked"
            }">

              <strong>
                ${item.icon} ${escapeHTML(item.title)}
              </strong>

              <span>
                ${item.unlocked ? "Freigeschaltet" : "Noch gesperrt"}
              </span>

              <p>${escapeHTML(item.description)}</p>

            </div>
          `).join("")}

        </div>

      </div>

    </section>
  `;
}

/* =====================================
   HTML HELPER
===================================== */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
