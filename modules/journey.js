
import {
  getAll,
  putRecord,
  makeId
} from "./database.js";

const checkpointTemplates = [
  {
    title: "Introduction",
    description: "Discover the topic and its learning objectives."
  },
  {
    title: "First Contact",
    description: "Answer your first questions and test your initial understanding."
  },
  {
    title: "Deep Dive",
    description: "Explore the topic in more detail."
  },
  {
    title: "Knowledge Training",
    description: "Practise what you have learned."
  },
  {
    title: "Understanding Check",
    description: "Check whether you really understand the topic."
  },
  {
    title: "Recap",
    description: "Review the most important concepts."
  },
  {
    title: "Exam Gate",
    description: "Pass the final checkpoint to unlock the next lesson."
  }
];

export function initJourney() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-journey-action]");
    if (!button) return;

    if (button.dataset.journeyAction === "open") {
      await openJourney(button.dataset.subjectId);
    }
  });
}

async function openJourney(subjectId) {
  const workspace = document.getElementById("workspace");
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
      createdAt: new Date().toISOString()
    };

    await putRecord("courses", course);

    for (let i = 0; i < checkpointTemplates.length; i++) {
      await putRecord("checkpoints", {
        id: makeId(),
        courseId: course.id,
        order: i,
        title: checkpointTemplates[i].title,
        description: checkpointTemplates[i].description,
        status: i === 0 ? "available" : "locked",
        completed: false
      });
    }
  }

  await renderJourney(subjectId, course.id);
}

async function renderJourney(subjectId, courseId) {
  const workspace = document.getElementById("workspace");
  const checkpoints = await getAll("checkpoints");

  const journey = checkpoints
    .filter(item => item.courseId === courseId)
    .sort((a, b) => a.order - b.order);

  const completed = journey.filter(item => item.completed).length;
  const progress = journey.length
    ? Math.round((completed / journey.length) * 100)
    : 0;

  workspace.innerHTML = `
    <div class="panel journey-panel">
      <button id="back-to-subjects">← Back</button>
      <h2>Your Learning Journey</h2>
      <p>Every step brings you closer to mastery.</p>

      <p>Progress: ${progress}%</p>
      <div class="progress-track">
        <div class="progress-fill" style="width:${progress}%"></div>
      </div>

      <div class="journey-nodes">
        ${journey.map((item, index) => `
          <div class="journey-node ${item.status}">
            <span class="node-number">${index + 1}</span>
            <div>
              <strong>${escapeHTML(item.title)}</strong>
              <p>${escapeHTML(item.description)}</p>
              <span>${item.completed ? "Completed" :
                item.status === "available" ? "Available" : "Locked"}</span>
              ${item.status === "available" ? `
                <button data-complete-checkpoint="${item.id}">
                  Complete checkpoint
                </button>
              ` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  workspace.querySelectorAll("[data-complete-checkpoint]")
    .forEach(button => {
      button.addEventListener("click", async () => {
        await completeCheckpoint(button.dataset.completeCheckpoint);
        await renderJourney(subjectId, courseId);
      });
    });
}

async function completeCheckpoint(checkpointId) {
  const checkpoints = await getAll("checkpoints");
  const current = checkpoints.find(item => item.id === checkpointId);

  if (!current || current.status !== "available") return;

  if (current.title === "Exam Gate") {
    const passed = confirm("Have you passed the exam checkpoint?");
    if (!passed) return;
  }

  current.completed = true;
  current.status = "completed";
  await putRecord("checkpoints", current);

  const next = checkpoints.find(
    item => item.courseId === current.courseId &&
            item.order === current.order + 1
  );

  if (next && next.status === "locked") {
    next.status = "available";
    await putRecord("checkpoints", next);
  }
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
