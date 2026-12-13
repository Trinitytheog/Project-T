
import { supabase } from "./supabase.js";

import {
  getRecord,
  getPendingSyncChanges,
  clearSyncChange,
  queueExistingRecordsForSync
} from "./database.js";

const STORAGE_BUCKET = "project-t-files";

let syncing = false;

async function uploadScriptFile(user, record) {
  const file = record.file;

  if (!file || typeof file.arrayBuffer !== "function") {
    return record.cloudFilePath || null;
  }

  const fileName = encodeURIComponent(
    file.name || record.name || "document.pdf"
  );

  const filePath = `${user.id}/${record.id}/${fileName}`;

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, {
      upsert: true,
      contentType: file.type || "application/pdf"
    });

  if (error) throw error;

  return filePath;
}

export async function syncPendingChanges() {
  if (syncing) return { uploaded: 0, skipped: 0 };

  syncing = true;

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;

    if (!user) {
      throw new Error("Bitte melde dich zuerst an.");
    }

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

  panel.append(uploadButton, syncButton, message);

  function updateVisibility(session) {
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
