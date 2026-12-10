
import { getAll, putRecord } from "./database.js";

let activeSubjectId = null;

const DEFAULT_DAILY_GOAL = 30;

const ACHIEVEMENTS = [
  {
    id: "first-step",
    icon: "🌱",
    title: "First Steps",
    description: "Schließe deinen ersten Checkpoint ab.",
    condition: data => data.completed >= 1
  },
  {
    id: "five-checkpoints",
    icon: "🧠",
    title: "Knowledge Builder",
    description: "Schließe fünf Checkpoints ab.",
    condition: data => data.completed >= 5
  },
  {
    id: "first-exam",
    icon: "🎓",
    title: "Exam Ready",
    description: "Bestehe deine erste Prüfung.",
    condition: data => data.passedExams >= 1
  },
  {
    id: "hundred-xp",
    icon: "⚡",
    title: "Energy Boost",
    description: "Sammle 100 XP.",
    condition: data => data.xp >= 100
  },
  {
    id: "three-day-streak",
    icon: "🔥",
    title: "On Fire",
    description: "Lerne drei Tage hintereinander.",
    condition: data => data.streak >= 3
  },
  {
    id: "seven-day-streak",
    icon: "🏆",
    title: "Unstoppable",
    description: "Lerne sieben Tage hintereinander.",
    condition: data => data.streak >= 7
  },
  {
    id: "five-exams",
    icon: "🔬",
    title: "Science Master",
    description: "Bestehe fünf Prüfungen.",
    condition: data => data.passedExams >= 5
  },
  {
    id: "five-hundred-xp",
    icon: "💎",
    title: "Knowledge Collector",
    description: "Sammle 500 XP.",
    condition: data => data.xp >= 500
  }
];

export function initProgress() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest("[data-progress-action]");
    if (!button) return;

    if (button.dataset.progressAction === "open") {
      activeSubjectId = button.dataset.subjectId;
      await openProgress(activeSubjectId);
    }
  });

  workspace.addEventListener("change", async event => {
    if (event.target.id === "daily-goal-select") {
      await saveDailyGoal(Number(event.target.value));
      await openProgress(activeSubjectId);
    }
  });
}

/* =====================================
   OPEN PROGRESS CENTER
===================================== */

async function openProgress(subjectId) {
  if (!subjectId) return;

  activeSubjectId = subjectId;

  const workspace = document.getElementById("workspace");

  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const courses = (await getAll("courses"))
    .filter(item => item.subjectId === subjectId);

  const courseIds = courses.map(item => item.id);

  const xp = courses.reduce(
    (sum, course) => sum + (Number(course.xp) || 0),
    0
  );

  const level = Math.floor(xp / 100) + 1;
  const levelXP = xp % 100;
  const levelProgress = levelXP;

  const allCheckpoints = await getAll("checkpoints");

  const checkpoints = allCheckpoints.filter(item =>
    courseIds.includes(item.courseId)
  );

  const completedCheckpoints = checkpoints.filter(
    item => item.completed
  );

  const total = checkpoints.length;
  const completed = completedCheckpoints.length;

  const journeyProgress = total
    ? Math.round(completed / total * 100)
    : 0;

  const attempts = (await getAll("attempts")).filter(item =>
    courseIds.includes(item.courseId)
  );

  const examAttempts = attempts.filter(item =>
    Number.isFinite(item.score) &&
    checkpoints.some(checkpoint =>
      checkpoint.id === item.checkpointId &&
      checkpoint.type === "exam"
    )
  );

  const passedExams = examAttempts.filter(
    item => item.passed
  ).length;

  const average = examAttempts.length
    ? Math.round(
        examAttempts.reduce((sum, item) => sum + item.score, 0) /
        examAttempts.length
      )
    : null;

  const streak = calculateStreak(attempts);
  const todayXP = calculateTodayXP(attempts, checkpoints);

  const progressRecords = await getAll("progress");

  let settings = progressRecords.find(
    item => item.id === "gamification-" + subjectId
  );

  if (!settings) {
    settings = {
      id: "gamification-" + subjectId,
      subjectId,
      dailyGoal: DEFAULT_DAILY_GOAL,
      unlockedAchievements: [],
      createdAt: new Date().toISOString()
    };

    await putRecord("progress", settings);
  }

  settings.dailyGoal = settings.dailyGoal || DEFAULT_DAILY_GOAL;

  const stats = {
    xp,
    completed,
    passedExams,
    streak
  };

  const unlocked = ACHIEVEMENTS.filter(
    achievement => achievement.condition(stats)
  );

  const previousUnlocked = settings.unlockedAchievements || [];

  const newlyUnlocked = unlocked
    .filter(item => !previousUnlocked.includes(item.id));

  settings.unlockedAchievements = [
    ...new Set([
      ...previousUnlocked,
      ...unlocked.map(item => item.id)
    ])
  ];

  settings.updatedAt = new Date().toISOString();

  await putRecord("progress", settings);

  const dailyPercentage = Math.min(
    100,
    Math.round(todayXP / settings.dailyGoal * 100)
  );

  workspace.innerHTML = `
    <section class="panel progress-center">

      <button class="secondary-button"
        id="progress-back">
        ← Zurück
      </button>

      <div class="progress-hero">
        <p class="progress-eyebrow">PROJECT T. / YOUR JOURNEY</p>
        <h2>Progress Center</h2>
        <p>${escapeHTML(subject.name)} Knowledge World</p>
      </div>

      ${newlyUnlocked.length ? `
        <div class="achievement-celebration">
          <span>✦ NEW ACHIEVEMENT UNLOCKED ✦</span>
          <div class="celebration-items">
            ${newlyUnlocked.map(item => `
              <strong>${item.icon} ${escapeHTML(item.title)}</strong>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="level-card">

        <div class="level-orb">
          <span>LEVEL</span>
          <strong>${level}</strong>
        </div>

        <div class="level-details">
          <span class="progress-eyebrow">YOUR CURRENT RANK</span>
          <h3>${getLevelName(level)}</h3>
          <p>${xp} total XP</p>

          <div class="progress-track">
            <div class="progress-fill"
              style="width:${levelProgress}%">
            </div>
          </div>

          <small>${levelXP} / 100 XP bis Level ${level + 1}</small>
        </div>

      </div>

      <div class="progress-stat-grid">

        <div class="progress-stat-card">
          <span>⚡</span>
          <strong>${xp}</strong>
          <small>Total XP</small>
        </div>

        <div class="progress-stat-card">
          <span>🧠</span>
          <strong>${completed}</strong>
          <small>Checkpoints</small>
        </div>

        <div class="progress-stat-card">
          <span>🔥</span>
          <strong>${streak}</strong>
          <small>Day Streak</small>
        </div>

        <div class="progress-stat-card">
          <span>🎓</span>
          <strong>${passedExams}</strong>
          <small>Passed Exams</small>
        </div>

      </div>

      <div class="progress-section">

        <div class="progress-section-heading">
          <span>01</span>
          <h3>Daily Mission</h3>
        </div>

        <div class="daily-mission">

          <div class="daily-mission-top">
            <div>
              <strong>Today's Learning Goal</strong>
              <p>${todayXP} / ${settings.dailyGoal} XP gesammelt</p>
            </div>

            <span class="daily-mission-icon">✦</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill"
              style="width:${dailyPercentage}%">
            </div>
          </div>

          <p class="daily-mission-status">
            ${
              dailyPercentage >= 100
                ? "✓ Tagesziel erreicht! Großartige Arbeit."
                : `Noch ${Math.max(0, settings.dailyGoal - todayXP)} XP bis zu deinem Tagesziel.`
            }
          </p>

          <label for="daily-goal-select">
            Dein tägliches XP-Ziel
          </label>

          <select id="daily-goal-select">
            ${[10, 20, 30, 50, 75, 100].map(value => `
              <option value="${value}"
                ${settings.dailyGoal === value ? "selected" : ""}>
                ${value} XP pro Tag
              </option>
            `).join("")}
          </select>

        </div>
      </div>

      <div class="progress-section">

        <div class="progress-section-heading">
          <span>02</span>
          <h3>Learning Journey</h3>
        </div>

        <div class="journey-progress-card">

          <div class="journey-progress-top">
            <strong>${journeyProgress}%</strong>
            <span>${completed} von ${total} Checkpoints</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill"
              style="width:${journeyProgress}%">
            </div>
          </div>

        </div>

      </div>

      <div class="progress-section">

        <div class="progress-section-heading">
          <span>03</span>
          <h3>Achievements</h3>
        </div>

        <p class="muted">
          Sammle Auszeichnungen, während du dein Wissen aufbaust.
        </p>

        <div class="achievement-grid">

          ${ACHIEVEMENTS.map(item => {
            const isUnlocked = settings.unlockedAchievements.includes(item.id);

            return `
              <div class="achievement-card ${isUnlocked ? "unlocked" : "locked"}">

                <div class="achievement-icon">
                  ${isUnlocked ? item.icon : "🔒"}
                </div>

                <strong>${escapeHTML(item.title)}</strong>

                <p>${escapeHTML(item.description)}</p>

                <span>
                  ${isUnlocked ? "✦ UNLOCKED" : "LOCKED"}
                </span>

              </div>
            `;
          }).join("")}

        </div>

      </div>

      <div class="progress-section">

        <div class="progress-section-heading">
          <span>04</span>
          <h3>Exam Performance</h3>
        </div>

        <div class="exam-performance">

          <div>
            <strong>${examAttempts.length}</strong>
            <span>Prüfungsversuche</span>
          </div>

          <div>
            <strong>${average === null ? "—" : average + "%"}</strong>
            <span>Durchschnitt</span>
          </div>

          <div>
            <strong>${passedExams}</strong>
            <span>Bestanden</span>
          </div>

        </div>

        <h4>Exam History</h4>

        <div class="exam-history">

          ${
            examAttempts.length
              ? examAttempts
                  .sort((a, b) =>
                    new Date(b.createdAt) - new Date(a.createdAt)
                  )
                  .map(result => {
                    const checkpoint = checkpoints.find(
                      item => item.id === result.checkpointId
                    );

                    return `
                      <div class="exam-history-item">
                        <div>
                          <strong>
                            ${escapeHTML(checkpoint?.title || "Exam Gate")}
                          </strong>
                          <small>
                            ${formatDate(result.createdAt)}
                          </small>
                        </div>

                        <span class="${result.passed ? "exam-passed" : "exam-failed"}">
                          ${result.score}% · ${result.passed ? "Bestanden" : "Nicht bestanden"}
                        </span>
                      </div>
                    `;
                  }).join("")
              : `<p class="muted">Du hast noch keine Exam Gates abgeschlossen.</p>`
          }

        </div>

      </div>

    </section>

    <style>
      .progress-center {
        background:
          radial-gradient(ellipse at 50% 0%, rgba(35,115,77,.18), transparent 55%),
          #091710;
        border: 1px solid rgba(117,229,180,.2);
        padding: 22px;
      }

      .progress-hero {
        text-align: center;
        padding: 28px 10px;
      }

      .progress-eyebrow {
        color: #83d6a5;
        font-size: 10px;
        letter-spacing: 2px;
        font-weight: bold;
      }

      .progress-hero h2 {
        color: #b1f5ce;
        font-size: 28px;
        margin: 10px 0;
      }

      .progress-hero p {
        color: #9ab4a3;
      }

      .level-card {
        display: flex;
        align-items: center;
        gap: 20px;
        padding: 22px;
        border: 1px solid rgba(117,229,180,.3);
        border-radius: 20px;
        background: linear-gradient(140deg,#183b2a,#0d2017);
        margin: 15px 0 25px;
      }

      .level-orb {
        width: 90px;
        height: 90px;
        border-radius: 50%;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        border: 2px solid #83d6a5;
        background: radial-gradient(circle,#286344,#0a1c12);
        box-shadow: 0 0 25px rgba(117,229,180,.25);
      }

      .level-orb span {
        font-size: 9px;
        letter-spacing: 2px;
      }

      .level-orb strong {
        font-size: 34px;
        color: #b1f5ce;
      }

      .level-details {
        flex: 1;
        min-width: 0;
      }

      .level-details h3 {
        color: #b1f5ce;
        margin: 7px 0;
      }

      .level-details p,
      .level-details small {
        color: #9ab4a3;
      }

      .level-details .progress-track {
        margin: 12px 0 7px;
      }

      .progress-stat-grid {
        display: grid;
        grid-template-columns: repeat(2,minmax(0,1fr));
        gap: 12px;
        margin: 20px 0 30px;
      }

      .progress-stat-card {
        padding: 18px;
        border-radius: 16px;
        border: 1px solid rgba(117,229,180,.18);
        background: linear-gradient(145deg,#173326,#0d2017);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .progress-stat-card > span {
        font-size: 22px;
      }

      .progress-stat-card strong {
        font-size: 26px;
        color: #b1f5ce;
      }

      .progress-stat-card small {
        color: #9ab4a3;
      }

      .progress-section {
        margin: 30px 0;
      }

      .progress-section-heading {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 15px;
      }

      .progress-section-heading > span {
        color: #83d6a5;
        font-size: 12px;
        letter-spacing: 2px;
      }

      .progress-section-heading h3 {
        color: #b1f5ce;
        margin: 0;
      }

      .daily-mission,
      .journey-progress-card {
        padding: 18px;
        border: 1px solid rgba(117,229,180,.22);
        border-radius: 17px;
        background: rgba(15,36,27,.8);
      }

      .daily-mission-top,
      .journey-progress-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }

      .daily-mission-top p {
        color: #9ab4a3;
        font-size: 13px;
      }

      .daily-mission-icon {
        color: #b1f5ce;
        font-size: 26px;
      }

      .daily-mission .progress-track,
      .journey-progress-card .progress-track {
        margin: 15px 0;
      }

      .daily-mission-status {
        color: #83d6a5;
        font-size: 13px;
      }

      .daily-mission label {
        display: block;
        margin: 20px 0 8px;
        color: #9ab4a3;
        font-size: 12px;
      }

      .daily-mission select {
        width: 100%;
      }

      .journey-progress-top strong {
        font-size: 27px;
        color: #b1f5ce;
      }

      .journey-progress-top span {
        color: #9ab4a3;
        font-size: 12px;
      }

      .achievement-grid {
        display: grid;
        grid-template-columns: repeat(2,minmax(0,1fr));
        gap: 12px;
        margin-top: 16px;
      }

      .achievement-card {
        min-width: 0;
        padding: 17px 12px;
        border-radius: 16px;
        border: 1px solid rgba(117,229,180,.18);
        background: #10251b;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .achievement-card.unlocked {
        border-color: rgba(117,229,180,.5);
        background: linear-gradient(145deg,#1b422e,#10251b);
        box-shadow: 0 0 18px rgba(117,229,180,.08);
      }

      .achievement-card.locked {
        opacity: .48;
      }

      .achievement-icon {
        font-size: 29px;
      }

      .achievement-card strong {
        color: #d7f8e4;
        font-size: 14px;
      }

      .achievement-card p {
        color: #9ab4a3;
        font-size: 12px;
        line-height: 1.5;
        margin: 0;
      }

      .achievement-card > span {
        color: #83d6a5;
        font-size: 9px;
        letter-spacing: 1px;
      }

      .exam-performance {
        display: grid;
        grid-template-columns: repeat(3,minmax(0,1fr));
        gap: 8px;
        margin: 15px 0 25px;
      }

      .exam-performance div {
        padding: 14px 8px;
        border: 1px solid rgba(117,229,180,.18);
        border-radius: 13px;
        background: #10251b;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .exam-performance strong {
        color: #b1f5ce;
        font-size: 22px;
      }

      .exam-performance span {
        color: #9ab4a3;
        font-size: 10px;
      }

      .exam-history-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 14px 0;
        border-bottom: 1px solid rgba(117,229,180,.12);
      }

      .exam-history-item > div {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }

      .exam-history-item small {
        color: #9ab4a3;
      }

      .exam-history-item > span {
        font-size: 12px;
        text-align: right;
      }

      .exam-passed {
        color: #83d6a5;
      }

      .exam-failed {
        color: #e6a18e;
      }

      .achievement-celebration {
        padding: 17px;
        border: 1px solid #83d6a5;
        border-radius: 16px;
        background: rgba(36,105,68,.25);
        margin-bottom: 20px;
        text-align: center;
      }

      .achievement-celebration > span {
        color: #b1f5ce;
        font-size: 10px;
        letter-spacing: 2px;
      }

      .celebration-items {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 12px;
      }

      .celebration-items strong {
        color: #d7f8e4;
      }

      @media(max-width:480px) {
        .progress-center {
          padding: 16px;
        }

        .level-card {
          gap: 13px;
          padding: 15px;
        }

        .level-orb {
          width: 72px;
          height: 72px;
        }

        .level-orb strong {
          font-size: 27px;
        }

        .achievement-grid {
          gap: 8px;
        }

        .achievement-card {
          padding: 13px 10px;
        }
      }
    </style>
  `;

  document.getElementById("progress-back")
    ?.addEventListener("click", () => {
      workspace.innerHTML = "";
    });
}

/* =====================================
   DAILY GOAL
===================================== */

async function saveDailyGoal(goal) {
  const records = await getAll("progress");

  let settings = records.find(
    item => item.id === "gamification-" + activeSubjectId
  );

  if (!settings) {
    settings = {
      id: "gamification-" + activeSubjectId,
      subjectId: activeSubjectId,
      unlockedAchievements: []
    };
  }

  settings.dailyGoal = goal;
  settings.updatedAt = new Date().toISOString();

  await putRecord("progress", settings);
}

/* =====================================
   STREAK CALCULATION
===================================== */

function calculateStreak(attempts) {
  const dates = [
    ...new Set(
      attempts
        .filter(item => item.createdAt)
        .map(item => localDateKey(new Date(item.createdAt)))
    )
  ].sort().reverse();

  if (!dates.length) return 0;

  const today = localDateKey(new Date());
  const yesterday = localDateKey(
    new Date(Date.now() - 86400000)
  );

  if (dates[0] !== today && dates[0] !== yesterday) {
    return 0;
  }

  let streak = 0;
  let expected = new Date(
    dates[0] + "T12:00:00"
  );

  for (const date of dates) {
    if (localDateKey(expected) !== date) break;

    streak++;

    expected.setDate(expected.getDate() - 1);
  }

  return streak;
}

/* =====================================
   TODAY'S XP
===================================== */

function calculateTodayXP(attempts, checkpoints) {
  const today = localDateKey(new Date());

  const checkpointMap = new Map(
    checkpoints.map(item => [item.id, item])
  );

  const completedToday = new Set();

  for (const attempt of attempts) {
    if (!attempt.createdAt || !attempt.checkpointId) continue;

    if (localDateKey(new Date(attempt.createdAt)) !== today) {
      continue;
    }

    const checkpoint = checkpointMap.get(attempt.checkpointId);

    if (!checkpoint) continue;

    if (
      attempt.correct === true ||
      attempt.passed === true
    ) {
      completedToday.add(checkpoint.id);
    }
  }

  return [...completedToday].reduce((sum, id) => {
    const checkpoint = checkpointMap.get(id);
    return sum + (checkpoint?.xp || 0);
  }, 0);
}

/* =====================================
   LEVEL NAMES
===================================== */

function getLevelName(level) {
  if (level >= 20) return "Legendary Scientist";
  if (level >= 15) return "Master Researcher";
  if (level >= 10) return "Advanced Explorer";
  if (level >= 5) return "Knowledge Seeker";
  if (level >= 3) return "Curious Mind";
  return "New Explorer";
}

/* =====================================
   DATE AND HTML HELPERS
===================================== */

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  if (!value) return "";

  return new Date(value).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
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
