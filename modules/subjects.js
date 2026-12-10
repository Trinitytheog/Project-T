
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const starterSubjects = [
  { name: "Chemie", icon: "⚗️" },
  { name: "Biologie", icon: "🧬" },
  { name: "Biostatistik", icon: "📊" },
  { name: "Mikrobiologie", icon: "🦠" }
];

const subjectModules = [
  {
    title: "Study Planner",
    description: "Your personal path to exam day",
    icon: "📅",
    action: "study"
  },
  {
    title: "Script Library",
    description: "Your uploaded scripts and PDFs",
    icon: "📚",
    action: "library"
  },
  {
    title: "Learning Journey",
    description: "Explore your learning path",
    icon: "🌱",
    action: "journey"
  },
  {
    title: "AI Tutor",
    description: "Understand difficult concepts",
    icon: "🧠",
    action: "tutor"
  },
  {
    title: "Practice Lab",
    description: "Train your knowledge",
    icon: "🧪",
    action: "practice"
  },
  {
    title: "Flashcards",
    description: "Remember what you learn",
    icon: "🗂️",
    action: "flashcards"
  },
  {
    title: "Pre-Exam",
    description: "Check your preparation",
    icon: "🎯",
    action: "exams"
  },
  {
    title: "Progress",
    description: "Track your learning progress",
    icon: "📈",
    action: "progress"
  }
];

export async function initSubjects() {
  const container = document.getElementById("subjects-container");
  if (!container) return;

  const subjects = await getAll("subjects");

  if (subjects.length === 0) {
    for (const subject of starterSubjects) {
      await putRecord("subjects", {
        id: makeId(),
        name: subject.name,
        icon: subject.icon,
        createdAt: new Date().toISOString()
      });
    }
  }

  await renderSubjects();

  container.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    const card = button.closest(".subject-card");
    if (!card) return;

    const subjectId = card.dataset.id;
    const subject = (await getAll("subjects"))
      .find(item => item.id === subjectId);

    if (!subject) return;

    if (button.dataset.action === "open") {
      openSubject(subject);
    }

    if (button.dataset.action === "edit") {
      const newName = prompt("Neuer Fachname:", subject.name);
      if (!newName || !newName.trim()) return;

      subject.name = newName.trim();

      await putRecord("subjects", subject);
      await renderSubjects();
    }

    if (button.dataset.action === "delete") {
      const confirmed = confirm(
        `Möchtest du "${subject.name}" wirklich löschen? Alle zugehörigen Lerninhalte werden ebenfalls gelöscht.`
      );

      if (!confirmed) return;

      await deleteSubjectAndContent(subjectId);
      await renderSubjects();

      document.getElementById("workspace").innerHTML = "";
    }
  });
}

function openSubject(subject) {
  const workspace = document.getElementById("workspace");

  workspace.innerHTML = `
    <div class="panel subject-workspace">

      <button id="back-to-subjects">← Back to subjects</button>

      <h2>
        ${escapeHTML(subject.icon)}
        ${escapeHTML(subject.name)}
      </h2>

      <p class="muted">
        Your personal scientific learning environment.
      </p>

      <div class="module-grid">
        ${subjectModules.map(module => `
          <button
            class="module-card"
            data-module="${module.action}"
            data-subject-id="${escapeHTML(subject.id)}"
          >
            <span class="module-icon">${module.icon}</span>
            <strong>${module.title}</strong>
            <span>${module.description}</span>
          </button>
        `).join("")}
      </div>

    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  workspace.querySelectorAll("[data-module]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const action = button.dataset.module;
        const subjectId = button.dataset.subjectId;

        const actionAttributes = {
          study: "data-study-action",
          library: "data-library-action",
          journey: "data-journey-action",
          tutor: "data-tutor-action",
          practice: "data-practice-action",
          flashcards: "data-card-action",
          exams: "data-exam-action",
          progress: "data-progress-action"
        };

        const attribute = actionAttributes[action];
        if (!attribute) return;

        const temporaryButton = document.createElement("button");
        temporaryButton.setAttribute(attribute, "open");
        temporaryButton.dataset.subjectId = subjectId;

        workspace.appendChild(temporaryButton);
        temporaryButton.click();
        temporaryButton.remove();
      });
    });
}

async function renderSubjects() {
  const container = document.getElementById("subjects-container");
  const subjects = await getAll("subjects");

  container.innerHTML = subjects.map(subject => `
    <article
      class="subject-card"
      data-id="${escapeHTML(subject.id)}"
    >
      <span class="subject-icon">
        ${escapeHTML(subject.icon || "🌱")}
      </span>

      <div class="subject-name">
        ${escapeHTML(subject.name)}
      </div>

      <div class="subject-actions">
        <button data-action="open">Enter</button>
        <button data-action="edit">Edit</button>
        <button data-action="delete">Delete</button>
      </div>
    </article>
  `).join("");

  const section = document.getElementById("subjects-section");

  if (!document.getElementById("add-subject-button")) {
    const button = document.createElement("button");

    button.id = "add-subject-button";
    button.className = "primary-button";
    button.textContent = "+ Add subject";
    button.addEventListener("click", addSubject);

    section.appendChild(button);
  }
}

async function addSubject() {
  const name = prompt("What is the name of your new subject?");
  if (!name || !name.trim()) return;

  const icon = prompt(
    "Which symbol should represent this subject?",
    "🧪"
  );

  await putRecord("subjects", {
    id: makeId(),
    name: name.trim(),
    icon: icon?.trim() || "🌱",
    createdAt: new Date().toISOString()
  });

  await renderSubjects();
}

async function deleteSubjectAndContent(subjectId) {
  // Get course IDs before deleting courses.
  const courses = await getAll("courses");

  const courseIds = courses
    .filter(course => course.subjectId === subjectId)
    .map(course => course.id);

  const stores = [
    "scripts",
    "cards",
    "progress",
    "studyPlans",
    "studyTasks"
  ];

  for (const storeName of stores) {
    const records = await getAll(storeName);

    for (const record of records) {
      if (
        record.subjectId === subjectId ||
        (storeName === "studyTasks" &&
          record.planId &&
          (await getAll("studyPlans"))
            .some(plan =>
              plan.id === record.planId &&
              plan.subjectId === subjectId
            ))
      ) {
        await deleteRecord(storeName, record.id);
      }
    }
  }

  for (const storeName of [
    "lessons",
    "checkpoints",
    "attempts"
  ]) {
    const records = await getAll(storeName);

    for (const record of records) {
      if (
        record.subjectId === subjectId ||
        courseIds.includes(record.courseId)
      ) {
        await deleteRecord(storeName, record.id);
      }
    }
  }

  for (const courseId of courseIds) {
    await deleteRecord("courses", courseId);
  }

  const plans = await getAll("studyPlans");

  for (const plan of plans) {
    if (plan.subjectId === subjectId) {
      await deleteRecord("studyPlans", plan.id);
    }
  }

  await deleteRecord("subjects", subjectId);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}
