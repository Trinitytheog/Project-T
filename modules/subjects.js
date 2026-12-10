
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

export async function initSubjects() {
  const container = document.getElementById("subjects-container");

  if (!container) return;

  let subjects = await getAll("subjects");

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

  renderSubjects();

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
      const workspace = document.getElementById("workspace");

      workspace.innerHTML = `
        <div class="panel">
          <h2>${escapeHTML(subject.icon)} ${escapeHTML(subject.name)}</h2>
          <p class="muted">
            Dein persönlicher Lernbereich für dieses Fach.
          </p>
          <p class="muted">
            Die Funktionen für Skripte, Karteikarten und Learning Journey
            werden als nächste Module eingebaut.
          </p>
        </div>
      `;
    }

    if (button.dataset.action === "edit") {
      const newName = prompt("Neuer Fachname:", subject.name);
      if (!newName || !newName.trim()) return;

      subject.name = newName.trim();
      await putRecord("subjects", subject);
      renderSubjects();
    }

    if (button.dataset.action === "delete") {
      const confirmed = confirm(
        `Möchtest du "${subject.name}" wirklich löschen? Zugehörige Lerninhalte werden ebenfalls gelöscht.`
      );

      if (!confirmed) return;

      await deleteSubjectAndContent(subjectId);
      renderSubjects();

      document.getElementById("workspace").innerHTML = "";
    }
  });

  document.getElementById("add-subject-button")
    ?.addEventListener("click", addSubject);
}

async function renderSubjects() {
  const container = document.getElementById("subjects-container");
  const subjects = await getAll("subjects");

  container.innerHTML = subjects.map(subject => `
    <article class="subject-card" data-id="${escapeHTML(subject.id)}">
      <span class="subject-icon">${escapeHTML(subject.icon || "🌱")}</span>
      <div class="subject-name">${escapeHTML(subject.name)}</div>

      <div class="subject-actions">
        <button data-action="open">Öffnen</button>
        <button data-action="edit">Bearbeiten</button>
        <button data-action="delete">Löschen</button>
      </div>
    </article>
  `).join("");

  const section = document.getElementById("subjects-section");

  if (!document.getElementById("add-subject-button")) {
    const button = document.createElement("button");
    button.id = "add-subject-button";
    button.className = "primary-button";
    button.textContent = "+ Fach hinzufügen";
    section.appendChild(button);

    button.addEventListener("click", addSubject);
  }
}

async function addSubject() {
  const name = prompt("Wie heißt dein neues Fach?");
  if (!name || !name.trim()) return;

  const icon = prompt(
    "Welches Symbol soll das Fach bekommen?",
    "🧪"
  );

  await putRecord("subjects", {
    id: makeId(),
    name: name.trim(),
    icon: icon?.trim() || "🌱",
    createdAt: new Date().toISOString()
  });

  renderSubjects();
}

async function deleteSubjectAndContent(subjectId) {
  const stores = [
    "scripts",
    "cards",
    "courses",
    "progress"
  ];

  for (const storeName of stores) {
    const records = await getAll(storeName);

    for (const record of records) {
      if (record.subjectId === subjectId) {
        await deleteRecord(storeName, record.id);
      }
    }
  }

  const courses = await getAll("courses");
  const courseIds = courses
    .filter(course => course.subjectId === subjectId)
    .map(course => course.id);

  for (const storeName of ["lessons", "checkpoints", "attempts"]) {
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
