
import { getAll, putRecord, makeId } from "./database.js";

export function initProgress() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest("[data-progress-action]");
    if (!button) return;

    if (button.dataset.progressAction === "open") {
      await openProgress(button.dataset.subjectId);
    }
  });
}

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

  const xp = courses.reduce((sum, course) => sum + (course.xp || 0), 0);

  const level = Math.floor(xp / 100) + 1;
  const levelXP = xp % 100;

  const attempts = (await getAll("attempts"))
    .filter(item => courseIds.includes(item.courseId));

  const examResults = attempts.filter(item =>
    item.score !== undefined || item.percentage !== undefined
  );

  const average = examResults.length
    ? Math.round(
        examResults.reduce(
          (sum, item) => sum + (item.score ?? item.percentage ?? 0), 0
        ) / examResults.length
      )
    : null;

  const today = new Date().toISOString().slice(0, 10);

  let progressRecord = (await getAll("progress"))
    .find(item => item.subjectId === subjectId);

  if (!progressRecord) {
    progressRecord = {
      id: makeId(),
      subjectId,
      dailyGoal: 20,
      dailyXP: 0,
      lastStudyDate: null,
      streak: 0,
      studiedDates: []
    };
  }

  if (!Array.isArray(progressRecord.studiedDates)) {
    progressRecord.studiedDates = [];
  }

  const dailyXP = progressRecord.dailyDate === today
    ? progressRecord.dailyXP || 0
    : 0;

  const goal = progressRecord.dailyGoal || 20;
  const dailyPercentage = Math.min(100, Math.round(dailyXP / goal * 100));

  const achievements = [
    {
      title: "First Steps",
      description: "Deinen ersten Checkpoint abgeschlossen",
      unlocked: completed >= 1,
      icon: "✦"
    },
    {
      title: "Knowledge Seeker",
      description: "10 Checkpoints abgeschlossen",
      unlocked: completed >= 10,
      icon: "◈"
    },
    {
      title: "Exam Warrior",
      description: "Dein erstes Exam Gate bestanden",
      unlocked: examResults.some(item => item.passed),
      icon: "⚡"
    },
    {
      title: "Century Club",
      description: "100 XP gesammelt",
      unlocked: xp >= 100,
      icon: "✧"
    },
    {
      title: "Perfect Focus",
      description: "Eine Prüfung mit 100 % bestanden",
      unlocked: examResults.some(item =>
        (item.score ?? item.percentage) === 100 && item.passed
      ),
      icon: "◎"
    },
    {
      title: "Knowledge Master",
      description: "Eine Learning Journey abgeschlossen",
      unlocked: percentage === 100 && total > 0,
      icon: "❖"
    }
  ];

  const unlocked = achievements.filter(item => item.unlocked).length;

  await putRecord("progress", progressRecord);

  workspace.innerHTML = `
    <section class="panel journey-panel">

      <button class="secondary-button"
        id="progress-back">
        ← Zurück
      </button>

      <div class="journey-intro">
        <div class="journey-orb">✦</div>
        <p class="journey-eyebrow">PROJECT T. / YOUR EVOLUTION</p>
        <h2>${escapeHTML(subject.name)} Progress</h2>
        <p>Jede gelernte Verbindung bringt dich weiter.</p>
      </div>

      <div class="journey-stats">

        <div>
          <strong>${xp}</strong>
          <span>Total XP</span>
        </div>

        <div>
          <strong>${level}</strong>
          <span>Level</span>
        </div>

        <div>
          <strong>${progressRecord.streak || 0}</strong>
          <span>Day Streak</span>
        </div>

      </div>

      <div class="journey-current">

        <p class="journey-eyebrow">YOUR CURRENT LEVEL</p>
        <h2>Level ${level}</h2>

        <div class="progress-track">
          <div class="progress-fill" style="width:${levelXP}%"></div>
        </div>

        <p>${levelXP} / 100 XP bis Level ${level + 1}</p>

      </div>

      <div class="journey-current">

        <p class="journey-eyebrow">DAILY MISSION</p>
        <h3>Dein tägliches Lernziel</h3>

        <div class="progress-track">
          <div class="progress-fill" style="width:${dailyPercentage}%"></div>
        </div>

        <p>${dailyXP} / ${goal} XP heute</p>

        <label for="daily-goal">Tägliches XP-Ziel</label>

        <select id="daily-goal">
          <option value="10" ${goal === 10 ? "selected" : ""}>10 XP</option>
          <option value="20" ${goal === 20 ? "selected" : ""}>20 XP</option>
          <option value="30" ${goal === 30 ? "selected" : ""}>30 XP</option>
          <option value="50" ${goal === 50 ? "selected" : ""}>50 XP</option>
        </select>

        <button class="primary-button" id="save-daily-goal">
          Lernziel speichern
        </button>

      </div>

      <div class="journey-current">

        <p class="journey-eyebrow">YOUR ACHIEVEMENTS</p>
        <h3>Deine Erfolge</h3>

        <div class="journey-achievements">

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

        <p>${unlocked} von ${achievements.length} Erfolgen freigeschaltet</p>

      </div>

      <div class="journey-current">

        <p class="journey-eyebrow">YOUR KNOWLEDGE</p>
        <h3>Dein Lernfortschritt</h3>

        <h2>${percentage}%</h2>

        <div class="progress-track">
          <div class="progress-fill" style="width:${percentage}%"></div>
        </div>

        <p>${completed} von ${total} Checkpoints abgeschlossen</p>

        <div class="journey-stats">
          <div>
            <strong>${examResults.length}</strong>
            <span>Prüfungen</span>
          </div>

          <div>
            <strong>${average === null ? "—" : average + "%"}</strong>
            <span>Durchschnitt</span>
          </div>
        </div>

      </div>

    </section>
  `;

  document.getElementById("progress-back")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("save-daily-goal")
    .addEventListener("click", async () => {
      const selectedGoal = Number(
        document.getElementById("daily-goal").value
      );

      progressRecord.dailyGoal = selectedGoal;

      await putRecord("progress", progressRecord);

      alert("Dein tägliches Lernziel wurde gespeichert.");
      await openProgress(subjectId);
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
