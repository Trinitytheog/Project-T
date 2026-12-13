
import { supabase } from "./supabase.js";

import {
  getAll,
  getRecord,
  getPendingSyncChanges,
  clearSyncChange,
  queueExistingRecordsForSync
} from "./database.js";

const STORAGE_BUCKET = "project-t-files";

let syncing = false;

async function getLoggedInUser() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const user = data.session?.user;
  if (!user) throw new Error("Bitte melde dich zuerst an.");

  return user;
}

async function uploadScriptFile(user, record) {
  const file = record.file;

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error(
      "Die PDF-Datei wurde nicht korrekt aus IndexedDB geladen."
    );
  }

  const buffer = await file.arrayBuffer();

  if (!buffer || buffer.byteLength === 0) {
    throw new Error("Die gespeicherte PDF ist leer.");
  }

  const fileName = encodeURIComponent(
    file.name || record.name || "document.pdf"
  );

  const filePath = `${user.id}/${record.id}/${fileName}`;

  const fileBlob = new Blob([buffer], {
    type: file.type || "application/pdf"
  });

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, fileBlob, {
      upsert: true,
      contentType: "application/pdf"
    });

  if (error) throw error;

  return filePath;
}

async function testOnePdfUpload() {
  const user = await getLoggedInUser();
  const scripts = await getAll("scripts");

  const pdfs = scripts
    .filter(record =>
      record.file &&
      typeof record.file.arrayBuffer === "function"
    )
    .sort((a, b) =>
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );

  if (pdfs.length === 0) {
    throw new Error("Keine gespeicherte PDF-Datei gefunden.");
  }

  const record = pdfs[0];
  const filePath = await uploadScriptFile(user, record);

  return {
    name: record.name || "PDF",
    path: filePath
  };
}

export async function syncPendingChanges() {
  if (syncing) return { uploaded: 0, skipped: 0 };

  syncing = true;

  try {
    const user = await getLoggedInUser();
    const changes = await getPendingSyncChanges();

    let uploaded = 0;
    let skipped = 0;

    for (const change of changes) {
      const isDeleted = change.operation === "delete";

      const record = isDeleted
        ? { id: change.recordId }
        : await getRecord(change.storeName, change.recordId);

      if (!isDeleted && !record) {
        skipped++;
        continue;
      }

      let cloudData = record;

      if (change.storeName === "scripts" && !isDeleted) {
        const filePath = await uploadScriptFile(user, record);
        const { file, ...metadata } = record;

        cloudData = {
          ...metadata,
          cloudFilePath: filePath
        };
      }

      const cloudRecord = {
        user_id: user.id,
        store_name: change.storeName,
        record_id: change.recordId,
        data: cloudData,
        is_deleted: isDeleted
      };

      const { error } = await supabase
        .from("project_t_records")
        .upsert(cloudRecord, {
          onConflict: "user_id,store_name,record_id"
        });

      if (error) throw error;

      const currentChanges = await getPendingSyncChanges();

      const stillSame = currentChanges.find(
        item =>
          item.id === change.id &&
          item.changedAt === change.changedAt
      );

      if (stillSame) {
        await clearSyncChange(change.id);
      }

      uploaded++;
    }

    return { uploaded, skipped };

  } finally {
    syncing = false;
  }
}

export function initSync() {
  const panel = document.getElementById("project-t-auth");

  if (!panel || document.getElementById("sync-button")) return;

  const testButton = document.createElement("button");
  testButton.id = "test-pdf-upload-button";
  testButton.type = "button";
  testButton.textContent = "Test one PDF upload";
  testButton.hidden = true;

  const syncButton = document.createElement("button");
  syncButton.id = "sync-button";
  syncButton.type = "button";
  syncButton.textContent = "Sync to Cloud";
  syncButton.hidden = true;

  const uploadButton = document.createElement("button");
  uploadButton.id = "upload-existing-button";
  uploadButton.type = "button";
  uploadButton.textContent = "Upload existing data";
  uploadButton.hidden = true;

  const message = document.createElement("p");
  message.id = "sync-message";
  message.setAttribute("aria-live", "polite");

  panel.append(testButton, uploadButton, syncButton, message);

  function updateVisibility(session) {
    testButton.hidden = !session?.user;
    syncButton.hidden = !session?.user;
    uploadButton.hidden = !session?.user;
  }

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      message.textContent = error.message;
      return;
    }

    updateVisibility(data.session);
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    updateVisibility(session);
  });

  testButton.addEventListener("click", async () => {
    testButton.disabled = true;
    message.textContent = "Eine PDF wird hochgeladen …";

    try {
      const result = await testOnePdfUpload();

      message.textContent =
        "PDF erfolgreich hochgeladen: " + result.name;

    } catch (error) {
      console.error(error);
      message.textContent =
        "PDF-Upload fehlgeschlagen: " + error.message;
    } finally {
      testButton.disabled = false;
    }
  });

  syncButton.addEventListener("click", async () => {
    syncButton.disabled = true;
    message.textContent = "Synchronisierung läuft …";

    try {
      const result = await syncPendingChanges();

      message.textContent =
        result.uploaded + " Datensätze übertragen. " +
        result.skipped + " übersprungen.";

    } catch (error) {
      console.error(error);
      message.textContent =
        "Synchronisierung fehlgeschlagen: " + error.message;
    } finally {
      syncButton.disabled = false;
    }
  });

  uploadButton.addEventListener("click", async () => {
    uploadButton.disabled = true;
    syncButton.disabled = true;
    message.textContent = "Vorhandene Daten werden vorbereitet …";

    try {
      const queued = await queueExistingRecordsForSync();

      message.textContent =
        queued + " Datensätze vorgemerkt. Upload läuft …";

      const result = await syncPendingChanges();

      message.textContent =
        "Fertig! " + result.uploaded +
        " Datensätze übertragen. " +
        result.skipped + " übersprungen.";

    } catch (error) {
      console.error(error);
      message.textContent =
        "Upload fehlgeschlagen: " + error.message;
    } finally {
      uploadButton.disabled = false;
      syncButton.disabled = false;
    }
  });
}
