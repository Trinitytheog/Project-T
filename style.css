
:root {
  --bg: #07130f;
  --bg-soft: #0b1c16;
  --panel: rgba(15, 36, 27, 0.88);
  --panel-light: rgba(24, 51, 39, 0.8);
  --green: #83d6a5;
  --mint: #b1f5ce;
  --cyan: #79dce0;
  --text: #edf8f0;
  --muted: #9ab4a3;
  --border: rgba(131, 214, 165, 0.18);
  --glow: 0 0 24px rgba(90, 220, 150, 0.12);
}

* {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
}

body {
  margin: 0;
  min-height: 100vh;
  color: var(--text);
  background:
    radial-gradient(ellipse at 20% 10%, rgba(35, 100, 66, 0.2), transparent 40%),
    radial-gradient(ellipse at 85% 80%, rgba(27, 94, 86, 0.13), transparent 40%),
    var(--bg);
  font-family: Inter, "Segoe UI", Arial, sans-serif;
  letter-spacing: 0.2px;
}

button,
input,
textarea,
select {
  font: inherit;
}

button {
  cursor: pointer;
}

[hidden] {
  display: none !important;
}

/* Intro */

#intro-screen {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(circle at center, rgba(55, 130, 83, 0.18), transparent 42%),
    var(--bg);
}

#intro-screen::before,
#intro-screen::after {
  content: "";
  position: absolute;
  width: 380px;
  height: 380px;
  border: 1px solid rgba(131, 214, 165, 0.12);
  border-radius: 48% 52% 62% 38%;
  animation: organicFloat 14s ease-in-out infinite alternate;
  pointer-events: none;
}

#intro-screen::after {
  width: 520px;
  height: 520px;
  animation-delay: -5s;
  transform: rotate(45deg);
}

#intro-screen h1 {
  font-size: clamp(3.2rem, 10vw, 6rem);
  letter-spacing: -4px;
  margin: 0 0 16px;
  color: var(--mint);
  text-shadow: 0 0 35px rgba(131, 214, 165, 0.25);
  z-index: 1;
}

#intro-screen p {
  max-width: 430px;
  color: var(--muted);
  line-height: 1.8;
  font-size: 1rem;
  z-index: 1;
}

#enter-lab {
  margin-top: 30px;
  padding: 15px 32px;
  border: 1px solid rgba(177, 245, 206, 0.45);
  border-radius: 999px;
  color: #07130f;
  background: linear-gradient(120deg, var(--mint), var(--green));
  font-weight: 700;
  box-shadow: 0 0 30px rgba(131, 214, 165, 0.2);
  z-index: 1;
  transition: transform 0.25s, box-shadow 0.25s;
}

#enter-lab:hover {
  transform: translateY(-3px);
  box-shadow: 0 0 38px rgba(131, 214, 165, 0.35);
}

/* Dashboard */

#dashboard {
  width: min(1120px, 100%);
  margin: auto;
  padding: 36px 22px 80px;
}

#dashboard header {
  padding: 22px 0 34px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 36px;
}

#dashboard header h1 {
  margin: 0;
  font-size: clamp(2rem, 5vw, 3.2rem);
  color: var(--mint);
  letter-spacing: -1.5px;
}

#dashboard header p {
  margin: 8px 0 0;
  color: var(--muted);
  letter-spacing: 2px;
  text-transform: uppercase;
  font-size: 0.72rem;
}

h2 {
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: 0.3px;
}

#subjects-section {
  margin-bottom: 38px;
}

#subjects-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 16px;
  margin-top: 22px;
}

.subject-card {
  min-height: 150px;
  padding: 22px;
  position: relative;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: linear-gradient(145deg, var(--panel-light), var(--panel));
  box-shadow: var(--glow);
  transition: transform 0.25s, border-color 0.25s;
}

.subject-card:hover {
  transform: translateY(-5px);
  border-color: rgba(131, 214, 165, 0.5);
}

.subject-icon {
  display: block;
  font-size: 2.3rem;
  margin-bottom: 14px;
}

.subject-name {
  font-size: 1.05rem;
  font-weight: 650;
}

.subject-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.subject-actions button,
.secondary-button {
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--muted);
  background: rgba(4, 17, 12, 0.45);
  padding: 8px 11px;
  font-size: 0.8rem;
}

.subject-actions button:hover,
.secondary-button:hover {
  color: var(--mint);
  border-color: var(--green);
}

.primary-button {
  border: 0;
  border-radius: 12px;
  padding: 12px 18px;
  color: #07130f;
  background: var(--green);
  font-weight: 700;
}

.primary-button:hover {
  background: var(--mint);
}

.form-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 18px 0;
}

input,
textarea,
select {
  width: 100%;
  padding: 12px 14px;
  color: var(--text);
  background: rgba(4, 17, 12, 0.7);
  border: 1px solid var(--border);
  border-radius: 10px;
  outline: none;
}

input:focus,
textarea:focus,
select:focus {
  border-color: var(--green);
  box-shadow: 0 0 0 3px rgba(131, 214, 165, 0.08);
}

.form-row input {
  flex: 1 1 180px;
}

#workspace {
  min-height: 100px;
}

.panel {
  padding: 22px;
  margin: 18px 0;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--panel);
}

.muted {
  color: var(--muted);
}

@keyframes organicFloat {
  from {
    transform: rotate(0deg) scale(0.94);
    border-radius: 48% 52% 62% 38%;
  }
  to {
    transform: rotate(35deg) scale(1.06);
    border-radius: 60% 40% 42% 58%;
  }
}

@media (max-width: 600px) {
  #dashboard {
    padding: 24px 16px 60px;
  }

  #subjects-container {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 11px;
  }

  .subject-card {
    min-height: 135px;
    padding: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
  }
}
