
const DB_NAME = "ProjectTDatabase";
const DB_VERSION = 6;

let database;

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

export function initDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const transaction = request.transaction;

      function createStore(name, options, indexes = []) {
        const store = db.objectStoreNames.contains(name)
          ? transaction.objectStore(name)
          : db.createObjectStore(name, options);

        indexes.forEach(([indexName, keyPath, unique = false]) => {
          if (!store.indexNames.contains(indexName)) {
            store.createIndex(indexName, keyPath, { unique });
          }
        });
      }

      createStore("subjects", { keyPath: "id" });
      createStore("scripts", { keyPath: "id" }, [
        ["subjectId", "subjectId"]
      ]);
      createStore("cards", { keyPath: "id" }, [
        ["subjectId", "subjectId"],
        ["dueDate", "dueDate"]
      ]);
      createStore("courses", { keyPath: "id" }, [
        ["subjectId", "subjectId"]
      ]);
      createStore("lessons", { keyPath: "id" }, [
        ["courseId", "courseId"]
      ]);
      createStore("checkpoints", { keyPath: "id" }, [
        ["courseId", "courseId"],
        ["lessonId", "lessonId"]
      ]);
      createStore("attempts", { keyPath: "id" }, [
        ["checkpointId", "checkpointId"],
        ["courseId", "courseId"]
      ]);
      createStore("progress", { keyPath: "id" }, [
        ["subjectId", "subjectId"]
      ]);
      createStore("studyPlans", { keyPath: "id" }, [
        ["subjectId", "subjectId"]
      ]);
      createStore("studyTasks", { keyPath: "id" }, [
        ["planId", "planId"],
        ["date", "date"],
        ["subjectId", "subjectId"]
      ]);

      createStore("syncQueue", { keyPath: "id" }, [
        ["storeName", "storeName"],
        ["recordId", "recordId"]
      ]);
    };

    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };

    request.onerror = () => reject(request.error);

    request.onblocked = () => {
      console.warn(
        "Project T. Datenbank-Update blockiert. Bitte andere Project-T-Tabs schließen."
      );
    };
  });
}

function getStore(storeName, mode = "readonly") {
  if (!database) {
    throw new Error("Datenbank wurde noch nicht geöffnet.");
  }

  return database.transaction(storeName, mode).objectStore(storeName);
}

function queueChange(storeName, recordId, operation) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      ["syncQueue"],
      "readwrite"
    );

    const store = transaction.objectStore("syncQueue");
    const id = storeName + "::" + recordId;

    store.put({
      id,
      storeName,
      recordId,
      operation,
      changedAt: new Date().toISOString()
    });

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function getAll(storeName) {
  return new Promise((resolve, reject) => {
    const request = getStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function getRecord(storeName, id) {
  return new Promise((resolve, reject) => {
    const request = getStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putRecord(storeName, record) {
  if (!STORE_NAMES.includes(storeName)) {
    throw new Error("Unbekannter Datenspeicher: " + storeName);
  }

  const copy = {
    ...record,
    updatedAt: new Date().toISOString()
  };

  await new Promise((resolve, reject) => {
    const request = getStore(storeName, "readwrite").put(copy);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  await queueChange(storeName, copy.id, "upsert");

  return copy.id;
}

export async function deleteRecord(storeName, id) {
  if (!STORE_NAMES.includes(storeName)) {
    throw new Error("Unbekannter Datenspeicher: " + storeName);
  }

  await new Promise((resolve, reject) => {
    const request = getStore(storeName, "readwrite").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });

  await queueChange(storeName, id, "delete");
}

export function getByIndex(storeName, indexName, value) {
  return new Promise((resolve, reject) => {
    const store = getStore(storeName);

    if (!store.indexNames.contains(indexName)) {
      reject(new Error("Index nicht gefunden: " + indexName));
      return;
    }

    const request = store.index(indexName).getAll(value);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function getPendingSyncChanges() {
  return getAll("syncQueue");
}

export async function clearSyncChange(id) {
  return new Promise((resolve, reject) => {
    const request = getStore("syncQueue", "readwrite").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export function makeId() {
  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 9)
  );
}

export function replaceAllData(data) {
  return new Promise((resolve, reject) => {
    if (!database) {
      reject(new Error("Datenbank ist nicht geöffnet."));
      return;
    }

    const transaction = database.transaction(
      STORE_NAMES,
      "readwrite"
    );

    for (const storeName of STORE_NAMES) {
      const store = transaction.objectStore(storeName);
      store.clear();

      for (const record of data[storeName]) {
        store.put(record);
      }
    }

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      reject(transaction.error || new Error("Import fehlgeschlagen."));
    };
    transaction.onabort = () => {
      reject(transaction.error || new Error("Import abgebrochen."));
    };
  });
}
export async function queueExistingRecordsForSync() {
  let queued = 0;

  for (const storeName of STORE_NAMES) {
    // PDF-Dateien werden später separat synchronisiert.
    if (storeName === "scripts") continue;

    const records = await getAll(storeName);

    for (const record of records) {
      await queueChange(storeName, record.id, "upsert");
      queued++;
    }
  }

  return queued;
}
