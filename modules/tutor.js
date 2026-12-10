
import { getAll } from "./database.js";

const AI_URL = "https://project-t-ai.trinitysturm26.workers.dev/";

export function initTutor() {
  const workspace = document.getElementById("workspace");
  if (!workspace) return;

  workspace.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-tutor-action]");
    if (!button) return;

    if (button.dataset.tutorAction === "open") {
      await openTutor(button.dataset.subjectId);
    }
  });
}

async function openTutor(subjectId) {
  const workspace = document.getElementById("workspace");
  const subjects = await getAll("subjects");
  const subject = subjects.find(item => item.id === subjectId);

  if (!subject) return;

  const allScripts = await getAll("scripts");
  const subjectScripts = allScripts.filter(
    script => script.subjectId === subjectId
  );

  const readableScripts = subjectScripts.filter(
    script => script.extractedText && script.extractedText.trim()
  );

  workspace.innerHTML = `
    <div class="panel tutor-panel">
      <button id="back-to-subjects">← Back</button>

      <h2>AI Tutor</h2>
      <p>Your personal learning companion for ${escapeHTML(subject.name)}.</p>

      <div class="tutor-welcome">
        <h3>Welcome to your learning space.</h3>
        <p>
          Ask questions, explore difficult concepts
          and build your scientific understanding.
        </p>
        <p>
          ${readableScripts.length} readable script(s) available.
        </p>
      </div>

      <div id="chat-messages" class="chat-messages">
        <div class="chat-message assistant">
          Hello! I'm your AI learning companion.
          What would you like to understand today?
        </div>
      </div>

      <form id="tutor-form" class="tutor-form">
        <textarea
          id="tutor-input"
          placeholder="Ask your question..."
          required
        ></textarea>

        <button id="tutor-send" type="submit">Send</button>
      </form>

      <p class="small-note">
        Your questions are processed by Gemini through Project T.
      </p>
    </div>
  `;

  document.getElementById("back-to-subjects")
    .addEventListener("click", () => {
      workspace.innerHTML = "";
    });

  document.getElementById("tutor-form")
    .addEventListener("submit", async (event) => {
      event.preventDefault();

      const input = document.getElementById("tutor-input");
      const sendButton = document.getElementById("tutor-send");
      const messages = document.getElementById("chat-messages");

      const question = input.value.trim();
      if (!question || sendButton.disabled) return;

      addMessage(messages, question, "user");

      input.value = "";
      sendButton.disabled = true;
      sendButton.textContent = "Thinking...";

      const loadingMessage = addMessage(
        messages,
        "I'm thinking about your question...",
        "assistant"
      );

      try {
        const scriptContext = readableScripts
          .map(script => {
            const title =
              script.name || script.fileName || script.title || "Uploaded script";

            return `SCRIPT: ${title}\n${script.extractedText}`;
          })
          .join("\n\n");

        const limitedContext = scriptContext.slice(0, 85000);

        const prompt = `
You are the AI Tutor inside Project T., a learning platform for
students studying science and medical biotechnology.

SUBJECT: ${subject.name}

YOUR TEACHING STYLE:
- Explain difficult ideas in clear, simple German.
- Always introduce the correct scientific Fachbegriffe.
- Explain step by step and use examples when helpful.
- Be friendly, patient and encouraging.
- Do not overwhelm the student with unnecessary information.
- Help the student understand, not just memorize.
- Ask a short follow-up question when it would help learning.

SOURCE MATERIAL:
${limitedContext
  ? limitedContext
  : "No readable uploaded script is available yet."}

IMPORTANT SOURCE RULES:
- If source material is available, use it as the primary basis for
  questions about this subject.
- Never invent information and present it as content from the scripts.
- If the scripts do not contain the answer, say so clearly.
- You may add general scientific explanations, but distinguish them
  from information found in the uploaded scripts.
- If no script is available, explain that you are answering from
  general scientific knowledge.

STUDENT QUESTION:
${question}

Answer in German unless the student explicitly asks for another language.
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
          throw new Error("Gemini returned an empty answer.");
        }

        loadingMessage.textContent = result.answer;

      } catch (error) {
        loadingMessage.textContent =
          "Sorry, something went wrong: " + error.message;
      } finally {
        sendButton.disabled = false;
        sendButton.textContent = "Send";
        messages.scrollTop = messages.scrollHeight;
      }
    });
}

function addMessage(container, text, type) {
  const message = document.createElement("div");
  message.className = "chat-message " + type;
  message.textContent = text;
  container.appendChild(message);
  container.scrollTop = container.scrollHeight;
  return message;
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
