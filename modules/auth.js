
import { supabase } from "./supabase.js";

export function initAuth() {
  const dashboard = document.getElementById("dashboard");
  const workspace = document.getElementById("workspace");

  if (!dashboard || !workspace) return;
  if (document.getElementById("project-t-auth")) return;

  const panel = document.createElement("section");
  panel.id = "project-t-auth";
  panel.className = "panel";

  panel.innerHTML = `
    <h2>My Project T. Account</h2>
    <p id="auth-status">Not signed in</p>

    <div id="auth-forms">
      <form id="signup-form">
        <h3>Create account</h3>
        <input
          id="signup-email"
          type="email"
          placeholder="Your email"
          autocomplete="email"
          required
        >
        <input
          id="signup-password"
          type="password"
          placeholder="Create password (at least 6 characters)"
          autocomplete="new-password"
          minlength="6"
          required
        >
        <button type="submit">Create account</button>
      </form>

      <hr>

      <form id="login-form">
        <h3>Welcome back</h3>
        <input
          id="login-email"
          type="email"
          placeholder="Your email"
          autocomplete="email"
          required
        >
        <input
          id="login-password"
          type="password"
          placeholder="Your password"
          autocomplete="current-password"
          required
        >
        <button type="submit">Sign in</button>
      </form>
    </div>

    <button id="logout-button" type="button" hidden>
      Sign out
    </button>

    <p id="auth-message" aria-live="polite"></p>
  `;

  dashboard.insertBefore(panel, workspace);

  const status = panel.querySelector("#auth-status");
  const message = panel.querySelector("#auth-message");
  const forms = panel.querySelector("#auth-forms");
  const logoutButton = panel.querySelector("#logout-button");

  function showMessage(text) {
    message.textContent = text;
  }

  function showSession(session) {
    if (session?.user) {
      status.textContent = `Signed in as ${session.user.email}`;
      forms.hidden = true;
      logoutButton.hidden = false;
    } else {
      status.textContent = "Not signed in";
      forms.hidden = false;
      logoutButton.hidden = true;
    }
  }

  panel.querySelector("#signup-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("Creating your account...");

    const email = panel.querySelector("#signup-email").value.trim();
    const password = panel.querySelector("#signup-password").value;

    const { data, error } = await supabase.auth.signUp({
      email,
      password
    });

    if (error) {
      showMessage(error.message);
      return;
    }

    if (data.session) {
      showMessage("Your account has been created!");
    } else {
      showMessage("Please check your email and confirm your account.");
    }

    showSession(data.session);
  });

  panel.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("Signing in...");

    const email = panel.querySelector("#login-email").value.trim();
    const password = panel.querySelector("#login-password").value;

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showMessage(error.message);
      return;
    }

    showMessage("Welcome back!");
    showSession(data.session);
  });

  logoutButton.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      showMessage(error.message);
      return;
    }

    showMessage("You have been signed out.");
    showSession(null);
  });

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      showMessage(error.message);
      return;
    }

    showSession(data.session);
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    showSession(session);
  });
}
