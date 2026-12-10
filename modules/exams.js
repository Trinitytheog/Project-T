
import { getAll, putRecord, makeId } from "./database.js";

export function initExams() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-exam-action]");
    if (!button) return;

    if (button.dataset.examAction === "open") {
      await openExams(button.dataset.subjectId);
    }
  });
}

async function openExams(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>

      <h2>Examination Center</h2>
      <p>${escapeHTML(subject.name)}</p>

      <div class="exam-card">
        <h3>Pre-Exam</h3>
        <p>A first test to check your current knowledge.</p>
        <button id="start-pre-exam">Start Pre-Exam</button>
      </div>

      <div class="exam-card">
        <h3>Test Examination</h3>
        <p>Simulate an exam and test your preparation.</p>
        <button id="start-test-exam">Start Test Exam</button>
      </div>

      <h3>Create exam questions</h3>

      <form id="exam-question-form">
        <input id="exam-question" placeholder="Enter a question" required>
        <input id="exam-answer" placeholder="Correct answer" required>
        <button type="submit">Save question</button>
      </form>

      <h3>Previous results</h3>
      <div id="exam-results"></div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("exam-question-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();

      const question = document.getElementById("exam-question").value.trim();
      const answer = document.getElementById("exam-answer").value.trim();

      if (!question || !answer) return;

      await putRecord("attempts", {
        id: makeId(),
        subjectId,
        question,
        answer,
        type: "exam-question",
        createdAt: new Date().toISOString()
      });

      event.target.reset();
      alert("Question saved!");
    });

  document.getElementById("start-pre-exam")
    .addEventListener("click", () => startExam(subjectId, "Pre-Exam"));

  document.getElementById("start-test-exam")
    .addEventListener("click", () => startExam(subjectId, "Test Examination"));

  await renderResults(subjectId);
}

async function startExam(subjectId, examType) {
  const allRecords = await getAll("attempts");

  const questions = allRecords.filter(item =>
    item.subjectId === subjectId &&
    item.type === "exam-question"
  );

  if (questions.length === 0) {
    alert("There are no exam questions yet. Create some first!");
    return;
  }

  let score = 0;

  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];

    const answer = prompt(
      `${examType}\n\nQuestion ${i + 1} of ${questions.length}\n\n${question.question}`
    );

    if (answer === null) {
      alert("Exam cancelled.");
      return;
    }

    if (
      answer.trim().toLowerCase() ===
      question.answer.trim().toLowerCase()
    ) {
      score++;
    }
  }

  const percentage = Math.round((score / questions.length) * 100);

  await putRecord("attempts", {
    id: makeId(),
    subjectId,
    type: "exam-result",
    examType,
    score,
    total: questions.length,
    percentage,
    passed: percentage >= 60,
    completedAt: new Date().toISOString()
  });

  alert(
    `${examType} completed!\n\n` +
    `Score: ${score}/${questions.length}\n` +
    `Result: ${percentage}%`
  );

  await renderResults(subjectId);
}

async function renderResults(subjectId) {
  const resultsContainer = document.getElementById("exam-results");
  const records = await getAll("attempts");

  const results = records.filter(item =>
    item.subjectId === subjectId &&
    item.type === "exam-result"
  );

  resultsContainer.innerHTML = results.length
    ? results.map(result => `
        <div class="script-item">
          <strong>${escapeHTML(result.examType)}</strong>
          <p>Score: ${result.score}/${result.total} (${result.percentage}%)</p>
          <p>${result.passed ? "Passed" : "Not passed yet"}</p>
        </div>
      `).join("")
    : "<p>No exam results yet.</p>";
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
