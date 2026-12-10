
import { getAll } from "./database.js";

export function initProgress() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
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

  const checkpoints = await getAll("checkpoints");
  const subjectCourses = (await getAll("courses"))
    .filter(course => course.subjectId === subjectId);

  const courseIds = subjectCourses.map(course => course.id);

  const subjectCheckpoints = checkpoints.filter(checkpoint =>
    courseIds.includes(checkpoint.courseId)
  );

  const completed = subjectCheckpoints.filter(
    checkpoint => checkpoint.completed
  ).length;

  const total = subjectCheckpoints.length;

  const percentage = total
    ? Math.round((completed / total) * 100)
    : 0;

  const attempts = await getAll("attempts");

  const examResults = attempts.filter(item =>
    item.subjectId === subjectId &&
    item.type === "exam-result"
  );

  const average = examResults.length
    ? Math.round(
        examResults.reduce((sum, item) => sum + item.percentage, 0) /
        examResults.length
      )
    : null;

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>

      <h2>Learning Progress</h2>
      <p>${escapeHTML(subject.name)}</p>

      <div class="progress-stat">
        <h3>${percentage}%</h3>
        <p>Journey completed</p>

        <div class="progress-track">
          <div class="progress-fill" style="width:${percentage}%"></div>
        </div>
      </div>

      <div class="progress-stat">
        <h3>${completed} / ${total}</h3>
        <p>Completed checkpoints</p>
      </div>

      <div class="progress-stat">
        <h3>${examResults.length}</h3>
        <p>Completed exams</p>
      </div>

      <div class="progress-stat">
        <h3>${average === null ? "—" : average + "%"}</h3>
        <p>Average exam score</p>
      </div>

      <h3>Exam history</h3>

      <div id="progress-exam-history">
        ${examResults.length
          ? examResults.map(result => `
              <div class="script-item">
                <strong>${escapeHTML(result.examType)}</strong>
                <p>${result.percentage}% — ${result.passed ? "Passed" : "Not passed"}</p>
              </div>
            `).join("")
          : "<p>No exams completed yet.</p>"
        }
      </div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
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
