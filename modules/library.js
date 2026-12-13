
import {
  getAll,
  putRecord,
  deleteRecord,
  makeId
} from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

const CHUNK_SIZE = 16000;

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
    .sort((a, b) =>
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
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

            <p>
              ${formatSize(script.size)} ·
              ${script.pageCount || "?"} Seiten
            </p>

            <div class="library-actions">
              <button data-library-action="open-pdf"
                data-id="${escapeHTML(script.id)}">
                PDF öffnen
              </button>

              <button data-library-action="extract"
                data-id="${escapeHTML(script.id)}">
                ${script.extractedText
                  ? "Text erneut auslesen"
                  : "Text erkennen"}
              </button>

              <button data-library-action="summarize"
                data-id="${escapeHTML(script.id)}">
                ${script.learningReport
                  ? "AI Summary erneuern"
                  : "AI Summary erstellen"}
              </button>

              <button data-library-action="rename"
                data-id="${escapeHTML(script.id)}">
                Umbenennen
              </button>

              <button data-library-action="delete"
                data-id="${escapeHTML(script.id)}">
                Löschen
              </button>
            </div>

            ${script.extractedText ? `
              <details>
                <summary>Erkannten PDF-Text ansehen</summary>
                <pre>${escapeHTML(script.extractedText.slice(0, 3000))}</pre>
              </details>
            ` : ""}

            ${script.learningReport ? `
              <details class="summary-view" open>
                <summary>AI Learning Report ansehen</summary>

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
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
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

    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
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

    alert(
      "Der PDF-Text konnte nicht ausgelesen werden: " +
      error.message
    );
  }
}

/* Teilt lange Skripte in kleinere Abschnitte auf. */
function splitTextIntoChunks(text) {
  const pages = text.split(/(?=--- Seite \d+ ---)/g);

  const chunks = [];
  let currentChunk = "";

  for (const page of pages) {
    const cleanPage = page.trim();
    if (!cleanPage) continue;

    if (cleanPage.length > CHUNK_SIZE) {
      if (currentChunk) {
        chunks.push(currentChunk);
        currentChunk = "";
      }

      const paragraphs = cleanPage.split(/\n\s*\n/g);
      let pageChunk = "";

      for (const paragraph of paragraphs) {
        const part = paragraph.trim();
        if (!part) continue;

        if (
          pageChunk &&
          (pageChunk.length + part.length + 2 > CHUNK_SIZE)
        ) {
          chunks.push(pageChunk);
          pageChunk = "";
        }

        if (part.length > CHUNK_SIZE) {
          for (let i = 0; i < part.length; i += CHUNK_SIZE) {
            if (pageChunk) {
              chunks.push(pageChunk);
              pageChunk = "";
            }

            chunks.push(part.slice(i, i + CHUNK_SIZE));
          }
        } else {
          pageChunk += (pageChunk ? "\n\n" : "") + part;
        }
      }

      if (pageChunk) chunks.push(pageChunk);
      continue;
    }

    if (
      currentChunk &&
      currentChunk.length + cleanPage.length + 2 > CHUNK_SIZE
    ) {
      chunks.push(currentChunk);
      currentChunk = "";
    }

    currentChunk += (currentChunk ? "\n\n" : "") + cleanPage;
  }

  if (currentChunk) chunks.push(currentChunk);

  return chunks;
}

/* Sendet eine Anfrage an die Project-T-KI. */
async function askAI(prompt) {
  const response = await fetch(AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ prompt })
  });

  const result = await response.json();

  if (!response.ok || !result.answer) {
    throw new Error(
      result.details ||
      result.error ||
      "Keine Antwort von der KI erhalten."
    );
  }

  return result.answer.trim();
}

/* Erstellt Lernnotizen aus einem einzelnen Skriptabschnitt. */
function buildChunkPrompt(text, language, index, total, scriptName) {
  return `
Du bist die wissenschaftliche Lern-KI von Project T.,
einer Lernplattform für Medizinische Biotechnologie.

AUFGABE:
Analysiere den folgenden Abschnitt eines Vorlesungsskripts.
Erstelle daraus ausführliche, strukturierte Lernnotizen.

SKRIPT:
${scriptName}

ABSCHNITT:
${index} von ${total}

AUSGABESPRACHE:
${language}

ANFORDERUNGEN:
- Erfasse alle fachlich relevanten Inhalte dieses Abschnitts.
- Verwende klare Überschriften und kurze Stichpunkte.
- Erkläre Fachbegriffe verständlich und präzise.
- Übernimm wichtige Definitionen.
- Erhalte Formeln und Reaktionsgleichungen korrekt.
- Beschreibe Mechanismen und Abläufe Schritt für Schritt.
- Erkläre Ursache-Wirkungs-Zusammenhänge.
- Erhalte wichtige Beispiele und Vergleiche aus dem Skript.
- Lass keine relevanten Inhalte weg.
- Erfinde keine Informationen.
- Bewahre wichtige englische Fachbegriffe zusätzlich, wenn sinnvoll.
- Verweise nicht auf Inhalte anderer Abschnitte, die du nicht kennst.
- Schreibe kompakt, aber nicht so kurz, dass Lerninhalte verloren gehen.

Gib ausschließlich die Lernnotizen für diesen Abschnitt aus.

QUELLTEXT:
${text}
`;
}

/* Erstellt den endgültigen Lernbericht aus allen Abschnittsnotizen. */
function buildFinalPrompt(notes, language, scriptName) {
  return `
Du bist die AI Learning Engine von Project T.,
einer wissenschaftlichen Lernplattform für Medizinische Biotechnologie.

Erstelle aus den folgenden Abschnittsnotizen einen vollständigen,
einheitlichen und klausurorientierten Lernbericht.

SKRIPT:
${scriptName}

AUSGABESPRACHE:
${language}

STRUKTUR:

# 1. INHALTSÜBERSICHT
Eine übersichtliche Gliederung aller Themen.

# 2. LERNBERICHT

Ordne alle Inhalte sinnvoll nach Themen.

Verwende:
- kurze, verständliche Erklärungen
- klare Überschriften und Unterüberschriften
- präzise Definitionen
- korrekte Fachbegriffe
- wichtige Formeln und Reaktionsgleichungen
- Schritt-für-Schritt-Erklärungen von Mechanismen
- Ursache-Wirkungs-Zusammenhänge
- Tabellen für sinnvolle Vergleiche

# 3. KLAUSURWISSEN

Fasse die besonders wichtigen Definitionen, Formeln,
Mechanismen und Zusammenhänge zusammen.

# 4. VERSTÄNDNIS-CHECK

Formuliere einige zentrale Fragen, mit denen man prüfen kann,
ob man die wichtigsten Inhalte verstanden hat.
Gib die Antworten hier noch nicht vor.

# 5. KURZFAZIT

Eine kompakte Wiederholung der wichtigsten Erkenntnisse.

WICHTIGE REGELN:
- Verwende ausschließlich Informationen aus den bereitgestellten Notizen.
- Bewahre alle fachlich relevanten Themen.
- Fasse Wiederholungen zusammen.
- Vereinfache die Sprache, ohne Fachinhalte zu verfälschen.
- Erfinde keine Informationen.
- Kennzeichne Unklarheiten.
- Bewahre Formeln, Einheiten und Reaktionsgleichungen korrekt.
- Schreibe übersichtlich und lernfreundlich.
- Antworte vollständig in der gewünschten Sprache.
- Behalte wichtige Original-Fachbegriffe bei.

ABSCHNITTSNOTIZEN:

${notes}
`;
}

async function createSummary(id) {
  const script = await getScript(id);
  if (!script) return;

  if (!script.extractedText || !script.extractedText.trim()) {
    alert("Bitte lies zuerst den Text aus dem PDF aus.");
    return;
  }

  const language = prompt(
    "In welcher Sprache soll dein Lernbericht erstellt werden?",
    "Deutsch"
  );

  if (!language || !language.trim()) return;

  const button = getWorkspace().querySelector(
    `[data-library-action="summarize"][data-id="${CSS.escape(id)}"]`
  );

  if (button) {
    button.disabled = true;
    button.textContent = "Lernbericht wird vorbereitet …";
  }

  try {
    const chunks = splitTextIntoChunks(script.extractedText);

    if (!chunks.length) {
      throw new Error("Im PDF wurde kein lesbarer Text gefunden.");
    }

    let finalReport = "";

    if (chunks.length === 1) {
      if (button) {
        button.textContent = "AI Learning Report wird erstellt …";
      }

      const promptText = `
Du bist die AI Learning Engine von Project T.,
einer wissenschaftlichen Lernplattform für Medizinische Biotechnologie.

Erstelle einen vollständigen, klausurorientierten Lernbericht
aus dem folgenden Vorlesungsskript.

AUSGABESPRACHE: ${language}

STRUKTUR:

# 1. INHALTSÜBERSICHT
Gliedere alle behandelten Themen.

# 2. LERNBERICHT
- Klare Überschriften und Unterüberschriften.
- Kurze, verständliche Erklärungen.
- Präzise Definitionen und Fachbegriffe.
- Wichtige Formeln und Reaktionsgleichungen.
- Mechanismen und Abläufe Schritt für Schritt.
- Ursache-Wirkungs-Zusammenhänge.
- Tabellen für sinnvolle Vergleiche.
- Beispiele aus dem Skript.

# 3. KLAUSURWISSEN
Die wichtigsten Definitionen, Formeln und Zusammenhänge.

# 4. VERSTÄNDNIS-CHECK
Einige wichtige Fragen ohne Antworten.

# 5. KURZFAZIT
Die zentralen Erkenntnisse auf einen Blick.

REGELN:
- Verwende ausschließlich das Skript.
- Lasse keine fachlich relevanten Themen aus.
- Vereinfache die Sprache, aber behalte korrekte Fachbegriffe.
- Erfinde keine Informationen.
- Erhalte Formeln und Einheiten korrekt.
- Bewahre wichtige Original-Fachbegriffe.
- Schreibe übersichtlich und klausurorientiert.

SKRIPT:
${script.extractedText}
`;

      finalReport = await askAI(promptText);

    } else {
      const notes = [];

      for (let i = 0; i < chunks.length; i++) {
        if (button) {
          button.textContent =
            `Abschnitt ${i + 1}/${chunks.length} wird analysiert …`;
        }

        const chunkPrompt = buildChunkPrompt(
          chunks[i],
          language.trim(),
          i + 1,
          chunks.length,
          script.name
        );

        const result = await askAI(chunkPrompt);

        notes.push(
          `ABSCHNITT ${i + 1}:\n${result}`
        );
      }

      if (button) {
        button.textContent = "Lernbericht wird zusammengeführt …";
      }

      finalReport = await askAI(
        buildFinalPrompt(
          notes.join("\n\n"),
          language.trim(),
          script.name
        )
      );
    }

    script.learningReport = finalReport;
    script.learningReportLanguage = language.trim();
    script.learningReportAt = new Date().toISOString();

    await putRecord("scripts", script);

    alert(
      "Dein AI Learning Report wurde erstellt und gespeichert!\n\n" +
      "Verarbeitete Abschnitte: " + chunks.length
    );

    await renderLibrary();

  } catch (error) {
    console.error(error);

    alert(
      "Der Lernbericht konnte nicht erstellt werden:\n" +
      error.message
    );

    if (button) {
      button.disabled = false;
      button.textContent = "AI Summary erneut versuchen";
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

  const newName = prompt(
    "Neuer Name für dein Skript:",
    script.name
  );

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
