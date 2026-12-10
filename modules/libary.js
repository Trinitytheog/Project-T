
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

export function initLibrary() {
  const workspace = document.getElementById("workspace");

  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-library-action]");
    if (!button) return;

    const action = button.dataset.libraryAction;

    if (action === "open") {
      await openLibrary(button.dataset.subjectId);
    }
  });
}

async function openLibrary(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const scripts = await getAll("scripts");
  const subjectScripts = scripts.filter(
    script => script.subjectId === subjectId
  );

  workspace.innerHTML = `
    <div class="panel">
      <button id="back-to-subjects">← Back</button>
      <h2>${escapeHTML(subject.icon)} ${escapeHTML(subject.name)}</h2>
      <h3>Your script archive</h3>

      <label for="script-upload">Upload PDF scripts</label>
      <input
        type="file"
        id="script-upload"
        accept="application/pdf"
        multiple
      >

      <div id="script-list">
        ${subjectScripts.map(script => `
          <div class="script-item">
            <span>${escapeHTML(script.name)}</span>
            <button data-script-action="open" data-id="${script.id}">
              Open
            </button>
            <button data-script-action="rename" data-id="${script.id}">
              Rename
            </button>
            <button data-script-action="delete" data-id="${script.id}">
              Delete
            </button>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("script-upload")
    .addEventListener("change", async (event) => {
      const files = Array.from(event.target.files || []);

      for (const file of files) {
        if (file.type !== "application/pdf") continue;

        await putRecord("scripts", {
          id: makeId(),
          subjectId,
          name: file.name,
          file,
          uploadedAt: new Date().toISOString()
        });
      }

      await openLibrary(subjectId);
    });

  document.getElementById("script-list")
    .addEventListener("click", async (event) => {
      const button = event.target.closest("[data-script-action]");
      if (!button) return;

      const script = subjectScripts.find(
        item => item.id === button.dataset.id
      );

      if (!script) return;

      const action = button.dataset.scriptAction;

      if (action === "open") {
        const url = URL.createObjectURL(script.file);
        window.open(url, "_blank");
      }

      if (action === "rename") {
        const newName = prompt("New script name:", script.name);

        if (newName && newName.trim()) {
          script.name = newName.trim();
          await putRecord("scripts", script);
          await openLibrary(subjectId);
        }
      }

      if (action === "delete") {
        if (confirm(`Delete "${script.name}"?`)) {
          await deleteRecord("scripts", script.id);
          await openLibrary(subjectId);
        }
      }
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
