
async function startProjectT() {
  const workspace = document.getElementById("workspace");

  try {
    const database = await import("./modules/database.js");
    await database.initDatabase();

    const subjects = await import("./modules/subjects.js");
    await subjects.initSubjects();

    const modules = [
      ["library", "./modules/library.js?v=2", "initLibrary"],
      ["flashcards", "./modules/flashcards.js", "initFlashcards"],
      ["journey", "./modules/journey.js?v=3", "initJourney"],
      ["tutor", "./modules/tutor.js?v=2", "initTutor"],
      ["practice", "./modules/practice.js", "initPractice"],
      ["exams", "./modules/exams.js", "initExams"],
      ["progress", "./modules/progress.js", "initProgress"],
      ["study planner", "./modules/studyPlan.js", "initStudyPlan"],
      ["backup", "./modules/backup.js", "initBackup"],
      ["authentication", "./modules/auth.js", "initAuth"],
      ["cloud sync", "./modules/sync.js?v=4", "initSync"]
    ];

    for (const [name, path, initFunction] of modules) {
      try {
        const module = await import(path);
        module[initFunction]();
      } catch (error) {
        throw new Error(
          "Fehler im Modul " + name + ": " + error.message
        );
      }
    }

    console.log("Project T. is ready.");

  } catch (error) {
    console.error(error);

    workspace.innerHTML = `
      <div class="panel">
        <h2>Something went wrong</h2>
        <p>Project T. konnte nicht vollständig geladen werden.</p>
        <p>${String(error.message)}</p>
      </div>
    `;

    document.getElementById("dashboard").hidden = false;
  }
}

document.addEventListener("DOMContentLoaded", startProjectT);
