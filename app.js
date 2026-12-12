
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

app.innerHTML = `
  <div class="login-container">
    <div class="login-card card">
      <p class="gold">PERSONAL FINANCE</p>
      <h1>Welcome back.</h1>
      <p>Sign in to access your financial workspace.</p>

      <form id="login-form">
        <label for="email">Email address</label>
        <input
          id="email"
          type="email"
          placeholder="Enter your email"
          required
          autocomplete="email"
        >

        <label for="password">Password</label>
        <input
          id="password"
          type="password"
          placeholder="Enter your password"
          required
          autocomplete="current-password"
        >

        <button id="login-button" type="submit">
          Sign in
        </button>

        <p id="login-message" role="status"></p>
      </form>
    </div>
  </div>
`;

const form = document.getElementById("login-form");
const button = document.getElementById("login-button");
const message = document.getElementById("login-message");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  button.disabled = true;
  button.textContent = "Signing in...";
  message.textContent = "";

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    message.textContent = error.message;
    button.disabled = false;
    button.textContent = "Sign in";
    return;
  }

  message.textContent = "Login successful. Your account is connected.";
  button.textContent = "Signed in";
});

console.log("Supabase client initialized.");
