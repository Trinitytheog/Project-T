
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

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

            ${
              script.extractedText
                ? `
                  <button data-script-action="generate-report" data-id="${script.id}">
                    ${script.learningReport ? "Lernbericht erneuern" : "Lernbericht erstellen"}
                  </button>

                  <p>✓ Text erkannt – ${script.pageCount || "?"} Seiten</p>

                  <details>
                    <summary>Textvorschau anzeigen</summary>
                    <pre class="extracted-preview">${escapeHTML(
                      script.extractedText.slice(0, 3000)
                    )}</pre>
                    <p>Gesamter erkannter Text: ${script.extractedText.length} Zeichen</p>
                  </details>

                  ${
                    script.learningReport
                      ? `
                        <details>
                          <summary>📖 Lernbericht ansehen</summary>
                          <p class="small-note">
                            Erstellt: ${escapeHTML(
                              script.learningReportAt
                                ? new Date(script.learningReportAt).toLocaleString("de-DE")
                                : "Datum unbekannt"
                            )}
                          </p>
                          <div style="white-space:pre-wrap; line-height:1.6;">${escapeHTML(
                            script.learningReport
                          )}</div>
                        </details>
                      `
                      : ""
                  }
                `
                : `<p>Noch kein Text ausgelesen.</p>`
            }

            <button data-script-action="rename" data-id="${script.id}">
              Rename
            </button>

            <button data-script-action="delete" data-id="${script.id}">
              Delete
            </button>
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
          pageCount: 0,
          learningReport: ""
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
          status.textContent = "Fehler beim Auslesen: " + error.message;
          button.disabled = false;
          button.textContent = "Erneut versuchen";
        }
      }

      if (action === "generate-report") {
        const status = document.getElementById("library-status");

        button.disabled = true;
        button.textContent = "Lernbericht wird erstellt ...";
        status.textContent =
          "Gemini analysiert dein Skript. Das kann einen Moment dauern.";

        try {
          if (!script.extractedText || !script.extractedText.trim()) {
            throw new Error("Bitte lies zuerst den PDF-Text aus.");
          }

          if (script.extractedText.length > 75000) {
            throw new Error(
              "Dieses Skript ist für einen einzelnen KI-Aufruf zu lang. Wir werden dafür eine Aufteilung in mehrere Abschnitte ergänzen."
            );
          }

          const prompt = `
Du bist der wissenschaftliche Lernassistent von Project T.
Erstelle einen kompakten, aber vollständigen und klausurorientierten Lernbericht.

FACH: ${subject.name}
SKRIPT: ${script.name}

AUFBAU DES LERNBERICHTS:

1. Inhaltsübersicht
Beginne mit einer kurzen Gliederung der Themen.

2. Lernbericht
Erkläre alle fachlich relevanten Inhalte aus dem Skript.
Verwende klare Überschriften und sinnvolle Unterüberschriften.
Erkläre schwierige Sachverhalte in einfacher deutscher Sprache.
Nenne die korrekten wissenschaftlichen Fachbegriffe und definiere sie.
Berücksichtige Definitionen, Formeln, Reaktionsgleichungen,
Mechanismen, Abläufe, Zusammenhänge und Beispiele.
Erkläre Ursache und Wirkung sowie wichtige Prozessschritte.
Nutze kurze Absätze und übersichtliche Stichpunkte.

3. Klausurwissen
Hebe wichtige Definitionen, Formeln, Zusammenhänge und typische
Verständnisfragen hervor.

4. Zusammenfassung
Fasse die wichtigsten Erkenntnisse am Ende kompakt zusammen.

WICHTIGE REGELN:
- Verwende ausschließlich Informationen aus dem bereitgestellten Skript.
- Lasse keine fachlich relevanten Themen aus.
- Erfinde keine zusätzlichen Inhalte, Formeln oder Beispiele.
- Wenn eine Information im Text nicht eindeutig ist, kennzeichne das.
- Behalte wichtige Fachbegriffe und ihre korrekte Schreibweise bei.
- Schreibe verständlich, aber wissenschaftlich korrekt.
- Vermeide lange Einleitungen und unnötige Wiederholungen.
- Der Lernbericht soll zum Verstehen und zur Klausurvorbereitung dienen.
- Antworte vollständig auf Deutsch.

ORIGINALTEXT DES SKRIPTS:

${script.extractedText}
`;

          const response = await fetch(AI_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ prompt })
          });

          const result = await response.json();

          if (!response.ok) {
            throw new Error(
              result.details || result.error || "Gemini request failed."
            );
          }

          if (!result.answer || !result.answer.trim()) {
            throw new Error("Gemini hat keinen Lernbericht zurückgegeben.");
          }

          script.learningReport = result.answer;
          script.learningReportAt = new Date().toISOString();

          await putRecord("scripts", script);

          await openLibrary(subjectId);

          const newStatus = document.getElementById("library-status");
          if (newStatus) {
            newStatus.textContent =
              "Dein Lernbericht wurde erstellt und gespeichert!";
          }

        } catch (error) {
          console.error(error);
          status.textContent =
            "Fehler beim Erstellen des Lernberichts: " + error.message;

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
