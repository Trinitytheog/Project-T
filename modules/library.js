
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

let pdfjs = null;
let activeSubjectId = null;

async function loadPDFJS() {
  if (pdfjs) return pdfjs;

  pdfjs = await import(
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs"
  );

  pdfjs.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

  return pdfjs;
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

function formatSize(bytes) {
  if (!bytes) return "Unbekannte Größe";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function getWorkspace() {
  return document.getElementById("workspace");
}

async function getSubjectScripts() {
  const scripts = await getAll("scripts");

  return scripts
    .filter(script => script.subjectId === activeSubjectId)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

export function initLibrary() {
  const workspace = getWorkspace();
  if (!workspace) return;

  workspace.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.dataset.libraryAction === "open") {
      activeSubjectId =
        button.dataset.subjectId ||
        workspace.dataset.subjectId ||
        activeSubjectId;

      if (!activeSubjectId) {
        const subjects = await getAll("subjects");

        if (subjects.length === 1) {
          activeSubjectId = subjects[0].id;
        } else {
          workspace.innerHTML = `
            <section class="panel">
              <h2>Script Library</h2>
              <p>Wähle zuerst ein Fach aus.</p>
              ${subjects.map(subject => `
                <button class="primary-button"
                  data-library-subject="${escapeHTML(subject.id)}">
                  ${escapeHTML(subject.name)}
                </button>
              `).join("")}
            </section>
          `;
          return;
        }
      }

      await renderLibrary();
      return;
    }

    if (button.dataset.librarySubject) {
      activeSubjectId = button.dataset.librarySubject;
      await renderLibrary();
      return;
    }

    if (button.dataset.libraryAction === "upload") {
      document.getElementById("library-file-input")?.click();
      return;
    }

    if (button.dataset.libraryAction === "extract") {
      await extractText(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "summarize") {
      await createSummary(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "save-summary") {
      await saveSummary(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "edit-summary") {
      toggleSummaryEditor(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "open-pdf") {
      await openPDF(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "rename") {
      await renameScript(button.dataset.id);
      return;
    }

    if (button.dataset.libraryAction === "delete") {
      await removeScript(button.dataset.id);
    }
  });

  workspace.addEventListener("change", async event => {
    if (event.target.id === "library-file-input") {
      await uploadFiles(event.target.files);
      event.target.value = "";
    }
  });
}

async function renderLibrary() {
  const workspace = getWorkspace();
  const scripts = await getSubjectScripts();

  workspace.innerHTML = `
    <section class="panel">
      <h2>Script Library</h2>
      <p>Dein persönliches Archiv für Vorlesungsskripte und Lernmaterialien.</p>

      <input
        type="file"
        id="library-file-input"
        accept=".pdf,application/pdf"
        multiple
        hidden
      >

      <button class="primary-button" data-library-action="upload">
        + PDF hochladen
      </button>

      <div class="library-list">
        ${scripts.length ? scripts.map(script => `
          <article class="panel library-item">
            <h3>${escapeHTML(script.name)}</h3>
            <p>${formatSize(script.size)} · ${script.pageCount || "?"} Seiten</p>

            <div class="library-actions">
              <button data-library-action="open-pdf"
                data-id="${escapeHTML(script.id)}">PDF öffnen</button>

              <button data-library-action="extract"
                data-id="${escapeHTML(script.id)}">
                ${script.extractedText ? "Text erneut auslesen" : "Text erkennen"}
              </button>

              <button data-library-action="summarize"
                data-id="${escapeHTML(script.id)}">
                ${script.learningReport ? "AI Summary erneuern" : "AI Summary erstellen"}
              </button>

              <button data-library-action="rename"
                data-id="${escapeHTML(script.id)}">Umbenennen</button>

              <button data-library-action="delete"
                data-id="${escapeHTML(script.id)}">Löschen</button>
            </div>

            ${script.extractedText ? `
              <details>
                <summary>Erkannten PDF-Text ansehen</summary>
                <pre>${escapeHTML(script.extractedText.slice(0, 3000))}</pre>
              </details>
            ` : ""}

            ${script.learningReport ? `
              <details class="summary-view" open>
                <summary>AI Summary ansehen</summary>
                <div class="summary-content">
                  <textarea
                    id="summary-editor-${escapeHTML(script.id)}"
                    rows="22"
                    readonly
                  >${escapeHTML(script.learningReport)}</textarea>

                  <div class="library-actions">
                    <button data-library-action="edit-summary"
                      data-id="${escapeHTML(script.id)}">
                      Zusammenfassung bearbeiten
                    </button>

                    <button data-library-action="save-summary"
                      data-id="${escapeHTML(script.id)}"
                      hidden>
                      Änderungen speichern
                    </button>
                  </div>

                  <p class="summary-date">
                    Zuletzt gespeichert:
                    ${script.learningReportAt
                      ? new Date(script.learningReportAt).toLocaleString("de-DE")
                      : "Unbekannt"}
                  </p>
                </div>
              </details>
            ` : ""}
          </article>
        `).join("") : `
          <p>Noch keine Skripte vorhanden. Lade dein erstes PDF hoch.</p>
        `}
      </div>
    </section>
  `;
}

async function uploadFiles(files) {
  if (!files || !files.length) return;

  for (const file of files) {
    if (file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")) {
      alert("Bitte lade nur PDF-Dateien hoch.");
      continue;
    }

    await putRecord("scripts", {
      id: makeId(),
      subjectId: activeSubjectId,
      name: file.name,
      file,
      size: file.size,
      pageCount: 0,
      extractedText: "",
      learningReport: "",
      createdAt: new Date().toISOString()
    });
  }

  await renderLibrary();
}

async function openPDF(id) {
  const script = await getScript(id);
  if (!script || !script.file) {
    alert("Die PDF-Datei wurde nicht gefunden.");
    return;
  }

  const url = URL.createObjectURL(script.file);
  const link = document.createElement("a");

  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function extractText(id) {
  const script = await getScript(id);
  if (!script) return;

  try {
    const library = await loadPDFJS();
    const buffer = await script.file.arrayBuffer();

    const pdf = await library.getDocument({
      data: new Uint8Array(buffer)
    }).promise;

    let fullText = "";

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      const pageText = content.items
        .map(item => item.str || "")
        .join(" ");

      fullText += `\n\n--- Seite ${pageNumber} ---\n${pageText}`;
    }

    script.extractedText = fullText.trim();
    script.pageCount = pdf.numPages;

    await putRecord("scripts", script);

    alert("PDF-Text wurde erfolgreich ausgelesen.");
    await renderLibrary();

  } catch (error) {
    console.error(error);
    alert("Der PDF-Text konnte nicht ausgelesen werden: " + error.message);
  }
}

async function createSummary(id) {
  const script = await getScript(id);
  if (!script) return;

  if (!script.extractedText) {
    alert("Bitte lies zuerst den Text aus dem PDF aus.");
    return;
  }

  if (script.extractedText.length > 75000) {
    alert(
      "Dieses Skript ist für eine einzelne Anfrage zu lang. " +
      "Wir werden später eine Funktion ergänzen, die große Skripte in Abschnitte aufteilt."
    );
    return;
  }

  const button = getWorkspace().querySelector(
    `[data-library-action="summarize"][data-id="${CSS.escape(id)}"]`
  );

  if (button) {
    button.disabled = true;
    button.textContent = "AI Summary wird erstellt …";
  }

  const prompt = `
Du bist die AI Summary von Project T., einer wissenschaftlichen Lernplattform für Medizinische Biotechnologie.

Erstelle aus dem folgenden Vorlesungsskript eine kompakte, übersichtliche und klausurorientierte Zusammenfassung.

ZIEL:
Die Zusammenfassung soll deutlich kürzer als das Original sein, aber alle fachlich relevanten Lerninhalte enthalten. Orientiere dich ungefähr an 10–20 % der ursprünglichen Textmenge, sofern das ohne fachliche Informationsverluste möglich ist.

STRUKTUR:

1. INHALTSÜBERSICHT
Kurze Gliederung aller behandelten Themen.

2. ZUSAMMENFASSUNG
- Klare Überschriften und Unterüberschriften.
- Kurze Stichpunkte statt langer Fließtexte.
- Fachbegriffe mit einfachen, präzisen Definitionen.
- Wichtige Formeln und Reaktionsgleichungen.
- Mechanismen und Abläufe in nachvollziehbaren Schritten.
- Ursache-Wirkungs-Zusammenhänge.
- Tabellen, wenn sie Inhalte sinnvoll vergleichen.
- Beispiele nur, wenn sie im Skript enthalten sind.

3. KLAUSURWISSEN
Die wichtigsten Definitionen, Formeln, Prozesse und Zusammenhänge.

4. KURZFAZIT
Eine kompakte Wiederholung der wichtigsten Erkenntnisse.

REGELN:
- Verwende ausschließlich das bereitgestellte Skript.
- Lasse keine fachlich relevanten Themen aus.
- Entferne Wiederholungen, lange Einleitungen und unnötige Ausschmückungen.
- Vereinfache die Sprache, aber behalte korrekte Fachbegriffe.
- Erfinde keine Informationen.
- Kennzeichne unklare oder im Skript fehlende Informationen.
- Schreibe übersichtlich und lernfreundlich.
- Antworte auf Deutsch, auch wenn das Original auf Englisch ist.

SKRIPT:
${script.extractedText}
`;

  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt })
    });

    const result = await response.json();

    if (!response.ok || !result.answer) {
      throw new Error(result.error || result.details || "Keine Antwort von der KI erhalten.");
    }

    script.learningReport = result.answer;
    script.learningReportAt = new Date().toISOString();

    await putRecord("scripts", script);

    alert("Deine AI Summary wurde erstellt und gespeichert.");
    await renderLibrary();

  } catch (error) {
    console.error(error);
    alert("Die AI Summary konnte nicht erstellt werden: " + error.message);

    if (button) {
      button.disabled = false;
      button.textContent = "AI Summary erstellen";
    }
  }
}

function toggleSummaryEditor(id) {
  const editor = document.getElementById(`summary-editor-${id}`);
  if (!editor) return;

  const article = editor.closest(".summary-content");
  const saveButton = article.querySelector(
    '[data-library-action="save-summary"]'
  );
  const editButton = article.querySelector(
    '[data-library-action="edit-summary"]'
  );

  editor.readOnly = false;
  editor.focus();

  saveButton.hidden = false;
  editButton.hidden = true;
}

async function saveSummary(id) {
  const script = await getScript(id);
  const editor = document.getElementById(`summary-editor-${id}`);

  if (!script || !editor) return;

  script.learningReport = editor.value;
  script.learningReportAt = new Date().toISOString();

  await putRecord("scripts", script);

  alert("Deine Änderungen wurden gespeichert.");
  await renderLibrary();
}

async function renameScript(id) {
  const script = await getScript(id);
  if (!script) return;

  const newName = prompt("Neuer Name für dein Skript:", script.name);
  if (!newName || !newName.trim()) return;

  script.name = newName.trim();
  await putRecord("scripts", script);

  await renderLibrary();
}

async function removeScript(id) {
  const script = await getScript(id);
  if (!script) return;

  const confirmed = confirm(
    `Möchtest du "${script.name}" und die dazugehörige AI Summary wirklich löschen?`
  );

  if (!confirmed) return;

  await deleteRecord("scripts", id);
  await renderLibrary();
}

async function getScript(id) {
  const scripts = await getAll("scripts");
  return scripts.find(script => script.id === id);
}
