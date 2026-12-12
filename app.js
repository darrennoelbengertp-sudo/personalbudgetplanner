
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
} from "./config.js";

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const app = document.getElementById("app");

function renderLogin() {
  app.innerHTML = `
    <main class="auth-layout">

      <section class="visual-panel">
        <div class="brand">
          <div class="brand-mark">W</div>
          <span>WEALTH <strong>JOURNAL</strong></span>
        </div>

        <div class="hero-copy">
          <span class="eyebrow">YOUR FINANCIAL LIFE, IN BALANCE</span>
          <h1>Build wealth.<br>
            <span>Live well.</span><br>
            Think ahead.
          </h1>
          <p>
            A clearer relationship with money starts with
            understanding where you are and where you want to go.
          </p>
        </div>

        <div class="visual-chart">
          <div class="chart-top">
            <div>
              <span class="chart-label">YOUR FINANCIAL JOURNEY</span>
              <h3>Progress, with purpose.</h3>
            </div>
            <span class="chart-symbol">↗</span>
          </div>

          <svg viewBox="0 0 600 210" role="img"
            aria-label="Abstract upward financial growth chart">
            <defs>
              <linearGradient id="goldArea" x1="0" y1="0"
                x2="0" y2="1">
                <stop offset="0%" stop-color="#d9bd86"
                  stop-opacity=".32"/>
                <stop offset="100%" stop-color="#d9bd86"
                  stop-opacity="0"/>
              </linearGradient>
              <linearGradient id="goldLine">
                <stop offset="0%" stop-color="#a88b59"/>
                <stop offset="100%" stop-color="#f0d9a8"/>
              </linearGradient>
            </defs>

            <g class="chart-grid">
              <path d="M0 40 H600 M0 90 H600 M0 140 H600 M0 190 H600"/>
            </g>

            <path class="chart-area"
              d="M0 170 C65 160 75 135 125 145
              S205 120 250 130 S320 75 365 100
              S435 65 470 75 S540 25 600 20
              L600 210 L0 210 Z"
              fill="url(#goldArea)"/>

            <path class="chart-line"
              d="M0 170 C65 160 75 135 125 145
              S205 120 250 130 S320 75 365 100
              S435 65 470 75 S540 25 600 20"
              fill="none" stroke="url(#goldLine)"
              stroke-width="3" stroke-linecap="round"/>

            <circle cx="600" cy="20" r="5" fill="#f0d9a8"/>
          </svg>

          <div class="chart-footer">
            <span>PLAN WITH INTENTION</span>
            <span>GROW WITH CONFIDENCE</span>
          </div>
        </div>

        <div class="visual-footer">
          <span>PERSONAL FINANCE, REIMAGINED.</span>
          <span>PRIVATE FINANCIAL WORKSPACE</span>
        </div>

        <div class="floating-card floating-card-one">
          <span class="float-icon">£</span>
          <div>
            <small>PLAN IN GBP</small>
            <strong>Live globally</strong>
          </div>
        </div>

        <div class="floating-card floating-card-two">
          <span class="float-icon">₹</span>
          <div>
            <small>THINK IN INR</small>
            <strong>Save with purpose</strong>
          </div>
        </div>
      </section>

      <section class="login-panel">
        <div class="login-top">
          <span>YOUR PRIVATE WORKSPACE</span>
          <span class="secure-label">
            <span class="secure-dot"></span>
            SECURE ACCESS
          </span>
        </div>

        <div class="login-content">
          <div class="login-emblem">
            <span>W</span>
          </div>

          <span class="eyebrow">WELCOME BACK</span>
          <h2>Your next chapter<br>starts here.</h2>
          <p class="login-description">
            Sign in to your personal financial workspace.
          </p>

          <form id="login-form">
            <label for="email">Email address</label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              autocomplete="username"
              required
            >

            <div class="password-heading">
              <label for="password">Password</label>
              <button type="button" id="toggle-password">
                Show
              </button>
            </div>

            <input
              id="password"
              type="password"
              placeholder="Enter your password"
              autocomplete="current-password"
              required
            >

            <button class="sign-in-button" id="login-button"
              type="submit">
              <span>Sign in securely</span>
              <span class="button-arrow">→</span>
            </button>

            <p id="login-message" role="status"></p>
          </form>

          <div class="login-divider">
            <span></span>
            <small>YOUR MONEY. YOUR DIRECTION.</small>
            <span></span>
          </div>

          <div class="privacy-note">
            <span>◈</span>
            Your financial information is private and protected.
          </div>
        </div>

        <div class="login-bottom">
          <span>WEALTH JOURNAL</span>
          <span>EST. FOR YOUR FUTURE</span>
        </div>
      </section>
    </main>
  `;

  const form = document.getElementById("login-form");
  const button = document.getElementById("login-button");
  const message = document.getElementById("login-message");
  const password = document.getElementById("password");

  document.getElementById("toggle-password")
    .addEventListener("click", (event) => {
      const showing = password.type === "text";
      password.type = showing ? "password" : "text";
      event.currentTarget.textContent = showing ? "Show" : "Hide";
    });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    button.disabled = true;
    button.innerHTML = "<span>Authenticating...</span>";
    message.textContent = "";

    const email = document.getElementById("email").value.trim();
    const passwordValue = password.value;

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: passwordValue
    });

    if (error) {
      message.textContent = error.message;
      message.className = "error-message";
      button.disabled = false;
      button.innerHTML =
        '<span>Sign in securely</span><span class="button-arrow">→</span>';
      return;
    }

    renderAuthenticated();
  });
}

function renderAuthenticated() {
  app.innerHTML = `
    <main class="auth-layout">
      <section class="login-panel authenticated-panel">
        <div class="login-content">
          <div class="login-emblem"><span>W</span></div>
          <span class="eyebrow">ACCESS CONFIRMED</span>
          <h2>Welcome to<br>your workspace.</h2>
          <p class="login-description">
            Your account is securely connected.
            Your financial dashboard will be built here next.
          </p>
          <button class="sign-in-button" id="sign-out-button">
            <span>Sign out</span>
            <span class="button-arrow">→</span>
          </button>
        </div>
      </section>
    </main>
  `;

  document.getElementById("sign-out-button")
    .addEventListener("click", async () => {
      const { error } = await supabase.auth.signOut();
      if (error) {
        alert(error.message);
        return;
      }
      renderLogin();
    });
}

async function initializeApp() {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    renderLogin();
    return;
  }

  if (data.session) {
    renderAuthenticated();
  } else {
    renderLogin();
  }
}

initializeApp();
