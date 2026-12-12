
import { supabase } from "./supabase.js";

import {
  getRecord,
  getPendingSyncChanges,
  clearSyncChange
} from "./database.js";

let syncing = false;

export async function syncPendingChanges() {
  if (syncing) return;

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
      // PDF-Dateien werden später separat synchronisiert.
      if (change.storeName === "scripts") {
        skipped++;
        continue;
      }

      const isDeleted = change.operation === "delete";

      const record = isDeleted
        ? { id: change.recordId }
        : await getRecord(change.storeName, change.recordId);

      if (!isDeleted && !record) {
        skipped++;
        continue;
      }

      const cloudRecord = {
        user_id: user.id,
        store_name: change.storeName,
        record_id: change.recordId,
        data: record,
        is_deleted: isDeleted
      };

      const { error } = await supabase
        .from("project_t_records")
        .upsert(cloudRecord, {
          onConflict: "user_id,store_name,record_id"
        });

      if (error) throw error;

      // Nur den tatsächlich übertragenen Warteschlangen-Eintrag entfernen.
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

    return {
      uploaded,
      skipped
    };

  } finally {
    syncing = false;
  }
}

export function initSync() {
  const panel = document.getElementById("project-t-auth");

  if (!panel || document.getElementById("sync-button")) return;

  const button = document.createElement("button");
  button.id = "sync-button";
  button.type = "button";
  button.textContent = "Sync to Cloud";
  button.hidden = true;

  const message = document.createElement("p");
  message.id = "sync-message";
  message.setAttribute("aria-live", "polite");

  panel.append(button, message);

  function updateVisibility(session) {
    button.hidden = !session?.user;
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

  button.addEventListener("click", async () => {
    button.disabled = true;
    message.textContent = "Synchronisierung läuft …";

    try {
      const result = await syncPendingChanges();

      message.textContent =
        result.uploaded +
        " Datensätze übertragen. " +
        result.skipped +
        " übersprungen (z. B. PDFs).";

    } catch (error) {
      console.error(error);
      message.textContent =
        "Synchronisierung fehlgeschlagen: " + error.message;
    } finally {
      button.disabled = false;
    }
  });
}
