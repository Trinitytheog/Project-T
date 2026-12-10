
import { initDatabase } from "./modules/database.js";
import { initSubjects } from "./modules/subjects.js";
import { initLibrary } from "./modules/library.js";
import { initFlashcards } from "./modules/flashcards.js";
import { initJourney } from "./modules/journey.js";
import { initTutor } from "./modules/tutor.js";
import { initPractice } from "./modules/practice.js";
import { initExams } from "./modules/exams.js";
import { initProgress } from "./modules/progress.js";
import { initStudyPlan } from "./modules/studyPlan.js";

async function startProjectT() {
  try {
    await initDatabase();

    await initSubjects();

    initLibrary();
    initFlashcards();
    initJourney();
    initTutor();
    initPractice();
    initExams();
    initProgress();
    initStudyPlan();

    console.log("Project T. is ready.");
  } catch (error) {
    console.error("Project T. could not start:", error);
    alert("Project T. konnte nicht vollständig gestartet werden. Bitte überprüfe die Konsole.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  startProjectT();

  const enterButton = document.getElementById("enter-lab");

  enterButton?.addEventListener("click", () => {
    document.getElementById("intro-screen").hidden = true;
    document.getElementById("dashboard").hidden = false;
  });
});
