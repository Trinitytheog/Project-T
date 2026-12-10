
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const weekdays = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" }
];

export function initStudyPlan() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-study-action]");
    if (!button) return;

    if (button.dataset.studyAction === "open") {
      await openStudyPlanner(button.dataset.subjectId);
    }

    if (button.dataset.studyAction === "complete") {
      await toggleTask(
        button.dataset.taskId,
        button.dataset.subjectId
      );
    }
  });

  workspace.addEventListener("submit", async (event) => {
    if (event.target.id !== "study-plan-form") return;

    event.preventDefault();
    await generateStudyPlan(event.target);
  });
}

async function openStudyPlanner(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");

  const subject = subjects.find(item => item.id === subjectId);
  if (!subject) return;

  const plans = await getAll("studyPlans");

  const existingPlan = plans
    .filter(plan => plan.subjectId === subjectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>

      <h2>Study Planner</h2>
      <p>Build your personal path to exam day.</p>
      <h3>${escapeHTML(subject.name)}</h3>

      <form id="study-plan-form"
        data-subject-id="${subjectId}">

        <label>Exam date</label>
        <input
          type="date"
          name="examDate"
          min="${todayString()}"
          required
        >

        <h3>Which days can you study?</h3>

        <div class="study-days">
          ${weekdays.map(day => `
            <label>
              <input
                type="checkbox"
                name="weekdays"
                value="${day.value}"
                checked
              >
              ${day.label}
            </label>
          `).join("")}
        </div>

        <label>Unavailable dates (one date per line)</label>
        <textarea
          name="unavailableDates"
          placeholder="2026-12-24&#10;2026-12-25"
        ></textarea>

        <label>Maximum study time per day (minutes)</label>
        <input
          type="number"
          name="dailyMinutes"
          min="15"
          max="480"
          value="60"
          required
        >

        <label>Topics to learn (one topic per line)</label>
        <textarea
          name="topics"
          rows="7"
          placeholder="Cell biology&#10;Enzymes&#10;Metabolism&#10;DNA replication"
          required
        ></textarea>

        <button type="submit">
          Generate my study plan
        </button>
      </form>

      <div id="study-plan-output"></div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  if (existingPlan) {
    document.querySelector('[name="examDate"]').value =
      existingPlan.examDate;

    document.querySelector('[name="dailyMinutes"]').value =
      existingPlan.dailyMinutes;

    document.querySelector('[name="topics"]').value =
      existingPlan.topics.join("\n");

    document.querySelector('[name="unavailableDates"]').value =
      existingPlan.unavailableDates.join("\n");

    document.querySelectorAll('[name="weekdays"]').forEach(input => {
      input.checked = existingPlan.weekdays.includes(
        Number(input.value)
      );
    });

    await renderStudyPlan(existingPlan.id, subjectId);
  }
}

async function generateStudyPlan(form) {
  const subjectId = form.dataset.subjectId;
  if (!subjectId) return;

  const formData = new FormData(form);

  const examDate = formData.get("examDate");
  const dailyMinutes = Number(formData.get("dailyMinutes"));

  const selectedDays = formData.getAll("weekdays")
    .map(Number);

  const topics = formData.get("topics")
    .split("\n")
    .map(topic => topic.trim())
    .filter(Boolean);

  const unavailableDates = formData.get("unavailableDates")
    .split("\n")
    .map(date => date.trim())
    .filter(Boolean);

  if (!selectedDays.length) {
    alert("Please select at least one study day.");
    return;
  }

  if (!topics.length) {
    alert("Please enter at least one topic.");
    return;
  }

  if (
    !Number.isFinite(dailyMinutes) ||
    dailyMinutes < 15 ||
    dailyMinutes > 480
  ) {
    alert("Choose between 15 and 480 minutes per day.");
    return;
  }

  if (!examDate || examDate <= todayString()) {
    alert("Please choose an exam date in the future.");
    return;
  }

  const invalidDates = unavailableDates.filter(date =>
    !isValidDate(date)
  );

  if (invalidDates.length) {
    alert("Please check your unavailable dates. Use YYYY-MM-DD.");
    return;
  }

  const studyDates = getStudyDates(
    todayString(),
    examDate,
    selectedDays,
    unavailableDates
  );

  if (!studyDates.length) {
    alert("There are no available study days before your exam.");
    return;
  }

  if (studyDates.length < topics.length) {
    alert(
      "There are fewer available study days than topics. " +
      "Some topics will need to be combined or the plan extended."
    );
  }

  const planId = makeId();

  const plans = await getAll("studyPlans");
  const oldPlans = plans.filter(
    plan => plan.subjectId === subjectId
  );

  for (const oldPlan of oldPlans) {
    await deleteOldTasks(oldPlan.id);
    await deleteRecord("studyPlans", oldPlan.id);
  }

  const plan = {
    id: planId,
    subjectId,
    examDate,
    weekdays: selectedDays,
    unavailableDates,
    dailyMinutes,
    topics,
    createdAt: new Date().toISOString()
  };

  await putRecord("studyPlans", plan);

  for (let i = 0; i < studyDates.length; i++) {
    const topic = topics[i % topics.length];

    await putRecord("studyTasks", {
      id: makeId(),
      planId,
      subjectId,
      date: studyDates[i],
      topic: i < topics.length
        ? topic
        : "Review: " + topic,
      minutes: dailyMinutes,
      completed: false
    });
  }

  await renderStudyPlan(planId, subjectId);
}

function getStudyDates(start, end, selectedDays, unavailableDates) {
  const dates = [];

  let current = new Date(start + "T12:00:00Z");
  const last = new Date(end + "T12:00:00Z");

  while (current < last) {
    const dateString = current.toISOString().slice(0, 10);

    if (
      selectedDays.includes(current.getUTCDay()) &&
      !unavailableDates.includes(dateString)
    ) {
      dates.push(dateString);
    }

    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

async function deleteOldTasks(planId) {
  const tasks = await getAll("studyTasks");

  for (const task of tasks.filter(
    item => item.planId === planId
  )) {
    await deleteRecord("studyTasks", task.id);
  }
}

async function renderStudyPlan(planId, subjectId) {
  const tasks = await getAll("studyTasks");

  const planTasks = tasks
    .filter(task => task.planId === planId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const completed = planTasks.filter(
    task => task.completed
  ).length;

  const output = document.getElementById("study-plan-output");
  if (!output) return;

  output.innerHTML = `
    <h3>Your daily study plan</h3>

    <p>
      ${completed} of ${planTasks.length} study sessions completed
    </p>

    <div class="progress-track">
      <div class="progress-fill"
        style="width:${
          planTasks.length
            ? completed / planTasks.length * 100
            : 0
        }%">
      </div>
    </div>

    ${planTasks.map(task => `
      <div class="script-item">
        <label>
          <input
            type="checkbox"
            data-study-action="complete"
            data-task-id="${task.id}"
            data-subject-id="${subjectId}"
            ${task.completed ? "checked" : ""}
          >
          <strong>${formatDate(task.date)}</strong>
        </label>

        <p>${escapeHTML(task.topic)}</p>
        <p>${task.minutes} minutes</p>
      </div>
    `).join("")}
  `;
}

async function toggleTask(taskId, subjectId) {
  const tasks = await getAll("studyTasks");

  const task = tasks.find(item => item.id === taskId);
  if (!task) return;

  task.completed = !task.completed;

  await putRecord("studyTasks", task);

  await renderStudyPlan(task.planId, subjectId);
}

function todayString() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(value + "T12:00:00Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function formatDate(value) {
  return new Date(value + "T12:00:00")
    .toLocaleDateString("de-DE", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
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
