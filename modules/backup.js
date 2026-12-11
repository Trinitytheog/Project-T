
import { getAll, replaceAllData } from "./database.js";

const STORE_NAMES = [
  "subjects",
  "scripts",
  "cards",
  "courses",
  "lessons",
  "checkpoints",
  "attempts",
  "progress",
  "studyPlans",
  "studyTasks"
];

export function initBackup() {
  const exportButton = document.getElementById("export-backup");
  const importButton = document.getElementById("import-backup");
  const fileInput = document.getElementById("backup-file");

  if (!exportButton || !importButton || !fileInput) return;

  exportButton.addEventListener("click", exportBackup);

  importButton.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      await importBackup(file);
    } catch (error) {
      console.error(error);
      alert("Import fehlgeschlagen: " + error.message);
    }

    fileInput.value = "";
  });
}

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 32768;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + chunkSize)
    );
  }

  return btoa(binary);
}

async function prepareRecord(record) {
  const copy = { ...record };

  if (copy.file instanceof Blob) {
    copy.file = {
      __projectTFile: true,
      name: copy.file.name || record.name || "document.pdf",
      type: copy.file.type || "application/pdf",
      lastModified: copy.file.lastModified || Date.now(),
      data: await blobToBase64(copy.file)
    };
  }

  return copy;
}

async function restoreRecord(record) {
  const copy = { ...record };

  if (copy.file?.__projectTFile === true) {
    if (typeof copy.file.data !== "string") {
      throw new Error("PDF-Daten im Backup sind beschädigt.");
    }

    const binary = atob(copy.file.data);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    copy.file = new File(
      [bytes],
      copy.file.name || "document.pdf",
      {
        type: copy.file.type || "application/pdf",
        lastModified: copy.file.lastModified || Date.now()
      }
    );
  }

  return copy;
}

async function exportBackup() {
  try {
    const stores = {};

    for (const storeName of STORE_NAMES) {
      const records = await getAll(storeName);
      stores[storeName] = [];

      for (const record of records) {
        stores[storeName].push(
          await prepareRecord(record)
        );
      }
    }

    const backup = {
      app: "Project T.",
      version: 1,
      createdAt: new Date().toISOString(),
      stores
    };

    const blob = new Blob(
      [JSON.stringify(backup)],
      { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download =
      "Project-T-Backup-" +
      new Date().toISOString().slice(0, 10) +
      ".json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 3000);

    alert("Dein Project-T-Backup wurde erstellt!");

  } catch (error) {
    console.error(error);
    alert("Backup fehlgeschlagen: " + error.message);
  }
}

async function importBackup(file) {
  if (!file.name.toLowerCase().endsWith(".json")) {
    throw new Error("Bitte eine Project-T-Backup-Datei auswählen.");
  }

  const backup = JSON.parse(await file.text());

  if (
    backup.app !== "Project T." ||
    backup.version !== 1 ||
    !backup.stores ||
    typeof backup.stores !== "object"
  ) {
    throw new Error("Ungültiges Project-T-Backup.");
  }

  for (const storeName of STORE_NAMES) {
    if (!Array.isArray(backup.stores[storeName])) {
      throw new Error("Backup unvollständig: " + storeName);
    }

    for (const record of backup.stores[storeName]) {
      if (
        !record ||
        typeof record !== "object" ||
        typeof record.id !== "string"
      ) {
        throw new Error("Ungültiger Datensatz in: " + storeName);
      }
    }
  }

  const confirmed = confirm(
    "Achtung: Deine aktuell gespeicherten Project-T-Daten " +
    "werden vollständig durch das Backup ersetzt. " +
    "Möchtest du fortfahren?"
  );

  if (!confirmed) return;

  const restoredStores = {};

  for (const storeName of STORE_NAMES) {
    restoredStores[storeName] = [];

    for (const record of backup.stores[storeName]) {
      restoredStores[storeName].push(
        await restoreRecord(record)
      );
    }
  }

  await replaceAllData(restoredStores);

  alert(
    "Dein Backup wurde wiederhergestellt. " +
    "Project T. wird jetzt neu geladen."
  );

  location.reload();
}
