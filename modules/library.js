
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

// PDF.js wird bei Bedarf geladen
let pdfjsLibrary = null;

async function loadPDFLibrary() {
  if (pdfjsLibrary) return pdfjsLibrary;

  pdfjsLibrary = await import(
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs"
  );

  pdfjsLibrary.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

  return pdfjsLibrary;
}

export function initLibrary() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-library-action]");
    if (!button) return;

    if (button.dataset.libraryAction === "open") {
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
            <h4>${escapeHTML(script.name)}</h4>

            <button data-script-action="open" data-id="${script.id}">
              Open PDF
            </button>

            <button data-script-action="extract" data-id="${script.id}">
              ${script.extractedText ? "Text erneut auslesen" : "Text erkennen"}
            </button>

            <button data-script-action="rename" data-id="${script.id}">
              Rename
            </button>

            <button data-script-action="delete" data-id="${script.id}">
              Delete
            </button>

            ${
              script.extractedText
                ? `
                  <p>✓ Text erkannt – ${script.pageCount || "?"} Seiten</p>
                  <details>
                    <summary>Textvorschau anzeigen</summary>
                    <pre class="extracted-preview">${escapeHTML(
                      script.extractedText.slice(0, 3000)
                    )}</pre>
                    <p>Gesamter erkannter Text: ${script.extractedText.length} Zeichen</p>
                  </details>
                `
                : `<p>Noch kein Text ausgelesen.</p>`
            }
          </div>
        `).join("")}
      </div>

      <p id="library-status"></p>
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
          uploadedAt: new Date().toISOString(),
          extractedText: "",
          pageCount: 0
        });
      }

      await openLibrary(subjectId);
    });

  document.getElementById("script-list")
    .addEventListener("click", async (event) => {
      const button = event.target.closest("[data-script-action]");
      if (!button) return;

      const scriptsNow = await getAll("scripts");
      const script = scriptsNow.find(
        item => item.id === button.dataset.id
      );

      if (!script) return;

      const action = button.dataset.scriptAction;

      if (action === "open") {
        const url = URL.createObjectURL(script.file);
        window.open(url, "_blank");
      }

      if (action === "extract") {
        const status = document.getElementById("library-status");
        button.disabled = true;
        button.textContent = "PDF wird gelesen ...";
        status.textContent = "Project T. liest dein PDF gerade aus.";

        try {
          const pdfjs = await loadPDFLibrary();
          const buffer = await script.file.arrayBuffer();

          const pdf = await pdfjs.getDocument({
            data: new Uint8Array(buffer)
          }).promise;

          let completeText = "";

          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();

            const pageText = content.items
              .filter(item => item.str && item.str.trim())
              .map(item => item.str)
              .join(" ");

            completeText +=
              `\n\n--- SEITE ${pageNumber} ---\n\n${pageText}`;
          }

          script.extractedText = completeText.trim();
          script.pageCount = pdf.numPages;
          script.extractedAt = new Date().toISOString();

          await putRecord("scripts", script);

          if (!script.extractedText) {
            status.textContent =
              "Es wurde kein Text erkannt. Vielleicht ist dein PDF ein Scan oder besteht aus Bildern.";
          } else {
            status.textContent =
              `Erfolgreich! ${pdf.numPages} Seiten wurden ausgelesen und gespeichert.`;
          }

          await openLibrary(subjectId);

        } catch (error) {
          console.error(error);
          status.textContent =
            "Fehler beim Auslesen: " + error.message;
          button.disabled = false;
          button.textContent = "Erneut versuchen";
        }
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
