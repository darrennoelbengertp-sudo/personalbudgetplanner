/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 1 OF 8
   Foundation, state, helpers and database loading

   IMPORTANT:
   Assemble all 8 parts in order before replacing app.js.
========================================================= */

"use strict";

/* =========================================================
   1. GLOBAL REFERENCES
========================================================= */

const $ = (id) => document.getElementById(id);

const db = window.db;

const CONFIG = window.WEALTH_CONFIG || {};

/* =========================================================
   2. APPLICATION STATE
========================================================= */

const state = {
  user: null,
  settings: null,

  categories: [],
  transactions: [],
  income: [],
  subscriptions: [],
  refunds: [],
  rates: [],

  budgets: [],
  goals: [],
  pots: [],
  potTransactions: [],

  recurringRules: [],
  recurringOccurrences: [],

  view: "dashboard",
  previousViews: [],
  chart: null,

  editingTransaction: null,
  editingIncome: null,
  editingBudget: null,
  editingGoal: null,
  editingPot: null,
  editingRecurring: null,

  loading: false,
  lastRefresh: null
};

/* =========================================================
   3. DEFAULT CATEGORIES
========================================================= */

const DEFAULT_CATEGORIES = [
  "Housing",
  "Groceries",
  "Dining",
  "Transport",
  "Shopping",
  "Health",
  "Entertainment",
  "Travel",
  "Utilities",
  "Subscriptions",
  "Personal",
  "Other"
];

/* =========================================================
   4. PAGE TITLES
========================================================= */

const TITLES = {
  dashboard: "Overview",
  more: "More",
  transactions: "Transactions",
  income: "Income",
  categories: "Categories",
  subscriptions: "Subscriptions",
  refunds: "Forex refunds",
  analytics: "Reports",

  budgets: "Monthly budgets",
  goals: "Savings goals",
  pots: "Jupiter Pots",
  recurring: "Recurring payments",
  calendar: "Financial calendar",
  forecast: "Cash-flow forecast",
  emergency: "Emergency fund",
  relocation: "London relocation",

  summary: "Monthly summary",
  warnings: "Warnings and reminders",
  search: "Search",
  comparison: "Monthly comparison",
  backup: "Backup and data",

  settings: "Settings",
  dataManagement: "Backup and data"
};

/* =========================================================
   5. NAVIGATION GROUPS
========================================================= */

const NAVIGATION = [
  {
    label: "OVERVIEW",
    items: [
      ["dashboard", "◈", "Dashboard"],
      ["summary", "▤", "Monthly summary"]
    ]
  },
  {
    label: "MONEY",
    items: [
      ["transactions", "↕", "Transactions"],
      ["income", "＋", "Income"],
      ["recurring", "↻", "Recurring payments"],
      ["calendar", "▦", "Financial calendar"]
    ]
  },
  {
    label: "PLANNING",
    items: [
      ["budgets", "▤", "Budgets"],
      ["pots", "▣", "Jupiter Pots"],
      ["forecast", "⌁", "Cash-flow forecast"]
    ]
  },
  {
    label: "INSIGHTS",
    items: [
      ["analytics", "◌", "Reports"],
      ["warnings", "!", "Warnings and reminders"],
      ["search", "⌕", "Search"],
      ["comparison", "⇄", "Monthly comparison"]
    ]
  },
  {
    label: "MANAGE",
    items: [
      ["categories", "▦", "Categories"],
      ["subscriptions", "↻", "Subscriptions"],
      ["refunds", "↩", "Forex refunds"],
      ["backup", "⇧", "Backup and data"]
    ]
  }
];

/* =========================================================
   6. GENERAL HELPERS
========================================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function today() {
  const d = new Date();
  const local = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000
  );
  return local.toISOString().slice(0, 10);
}

function monthStart(date = today()) {
  return date.slice(0, 7) + "-01";
}

function monthEnd(date = today()) {
  const d = new Date(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)),
    0
  );

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function addDays(date, days) {
  const d = new Date(date + "T00:00:00");
  d.setDate(d.getDate() + Number(days));
  return formatDate(d);
}

function addMonths(date, months) {
  const original = new Date(date + "T00:00:00");
  const day = original.getDate();

  original.setDate(1);
  original.setMonth(original.getMonth() + Number(months));

  const lastDay = new Date(
    original.getFullYear(),
    original.getMonth() + 1,
    0
  ).getDate();

  original.setDate(Math.min(day, lastDay));

  return formatDate(original);
}

function formatDate(date) {
  const d = new Date(date);

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function dateLabel(date) {
  if (!date) return "—";

  return new Date(date + "T00:00:00")
    .toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
}

function monthLabel(date) {
  return new Date(date + "T00:00:00")
    .toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric"
    });
}

function money(
  value,
  currency = currentDisplayCurrency()
) {
  const number = Number(value || 0);

  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 2
    }).format(number);
  } catch {
    return `${currency} ${number.toFixed(2)}`;
  }
}

function numberValue(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function greeting() {
  const hour = new Date().getHours();

  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";

  return "evening";
}

function toast(message) {
  const el = $("toast");

  if (!el) {
    console.log(message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 3200);
}

function setLoading(message = "Loading your workspace...") {
  if (typeof message === "boolean") return;

  const app = $("app");
  if (!app) return;

  app.innerHTML = `
    <div class="loading-screen">
      <div class="brand-symbol">W</div>
      <p>${escapeHTML(message)}</p>
    </div>
  `;
}

function confirmAction(message) {
  return window.confirm(message);
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;

  document.body.appendChild(a);
  a.click();
  a.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function categoryName(id) {
  return state.categories.find(c => c.id === id)?.name
    || "Uncategorised";
}

/* =========================================================
   7. CURRENCY CONVERSION
========================================================= */

function currentRate() {
  const row = state.rates
    .filter(r =>
      r.from_currency === "GBP" &&
      r.to_currency === "INR"
    )
    .sort((a, b) =>
      b.rate_date.localeCompare(a.rate_date)
    )[0];

  return row ? Number(row.rate) : null;
}

function convert(amount, from, to) {
  amount = numberValue(amount);

  if (from === to) return amount;

  const rate = currentRate();

  if (!rate) return null;

  if (from === "GBP" && to === "INR") {
    return amount * rate;
  }

  if (from === "INR" && to === "GBP") {
    return amount / rate;
  }

  return null;
}

function transactionValue(row, currency = currentDisplayCurrency()) {
  /* Money that will be paid back is not spending. */
  if (row.transaction_type === "internal_transfer") return 0;

  /* converted_amount is the real rupee cost, including charges. */
  if (row.converted_currency === "INR" && row.converted_amount != null) {
    const cost = numberValue(row.converted_amount);

    if (currency === "INR") return cost;

    if (currency === "GBP") {
      const rate = numberValue(row.exchange_rate) || currentRate();
      return rate ? cost / rate : null;
    }

    return null;
  }

  return convert(row.amount, row.currency, currency);
}

function incomeValue(row, currency = currentDisplayCurrency()) {
  if (row.currency === currency) {
    return numberValue(row.amount);
  }

  return convert(row.amount, row.currency, currency);
}

/* =========================================================
   8. DATA FILTER HELPERS
========================================================= */

function currentMonthTransactions() {
  const start = monthStart();
  const end = monthEnd();

  return state.transactions.filter(t =>
    t.transaction_date >= start &&
    t.transaction_date <= end
  );
}

function currentMonthIncome() {
  const start = monthStart();
  const end = monthEnd();

  return state.income.filter(i =>
    i.income_date >= start &&
    i.income_date <= end
  );
}

function activeSubscriptions() {
  return state.subscriptions.filter(s => s.is_active !== false);
}

function activeGoals() {
  return state.goals.filter(g => g.is_active !== false);
}

function activePots() {
  return state.pots.filter(p => p.is_active !== false);
}

function activeRecurringRules() {
  return state.recurringRules.filter(r => r.is_active !== false);
}

function totalTransactions(rows, currency) {
  return rows.reduce((sum, row) => {
    return sum + (transactionValue(row, currency) ?? 0);
  }, 0);
}

function totalIncome(rows, currency) {
  return rows.reduce((sum, row) => {
    return sum + (incomeValue(row, currency) ?? 0);
  }, 0);
}

/* =========================================================
   9. SUPABASE DATABASE HELPERS
========================================================= */

async function dbSelect(table, queryBuilder) {
  const result = await queryBuilder;

  if (result.error) {
    throw new Error(
      `${table}: ${result.error.message}`
    );
  }

  return result.data || [];
}

async function dbInsert(table, row) {
  const result = await db
    .from(table)
    .insert(row)
    .select()
    .single();

  if (result.error) throw result.error;

  return result.data;
}

async function dbUpdate(table, id, changes) {
  const result = await db
    .from(table)
    .update(changes)
    .eq("id", id)
    .eq("user_id", state.user.id)
    .select()
    .single();

  if (result.error) throw result.error;

  return result.data;
}

async function dbDelete(table, id) {
  const result = await db
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", state.user.id);

  if (result.error) throw result.error;
}

/* =========================================================
   10. USER SETTINGS
========================================================= */

async function ensureSettings() {
  const result = await db
    .from("app_settings")
    .select("*")
    .eq("user_id", state.user.id)
    .maybeSingle();

  if (result.error) throw result.error;

  if (result.data) {
    state.settings = result.data;
    return;
  }

  const inserted = await db
    .from("app_settings")
    .insert({
      user_id: state.user.id
    })
    .select()
    .single();

  if (inserted.error) throw inserted.error;

  state.settings = inserted.data;
}

async function saveSettings(changes) {
  const result = await db
    .from("app_settings")
    .update(changes)
    .eq("user_id", state.user.id)
    .select()
    .single();

  if (result.error) throw result.error;

  state.settings = result.data;
}

/* =========================================================
   11. DEFAULT CATEGORY SETUP
========================================================= */

async function seedCategories() {
  const result = await db
    .from("categories")
    .select("id")
    .eq("user_id", state.user.id)
    .limit(1);

  if (result.error) throw result.error;

  if (result.data.length) return;

  const rows = DEFAULT_CATEGORIES.map(name => ({
    user_id: state.user.id,
    name,
    category_type: "expense"
  }));

  const inserted = await db
    .from("categories")
    .insert(rows);

  if (inserted.error) throw inserted.error;
}

/* =========================================================
   12. LOAD ALL APPLICATION DATA
========================================================= */

async function refreshData() {
  if (!state.user) {
    throw new Error("No signed-in user.");
  }

  const uid = state.user.id;

  state.loading = true;

  try {
    const requests = await Promise.all([

      db.from("categories")
        .select("*")
        .eq("user_id", uid)
        .eq("is_active", true)
        .order("name"),

      db.from("transactions")
        .select("*")
        .eq("user_id", uid)
        .order("transaction_date", { ascending: false })
        .limit(1000),

      db.from("income_entries")
        .select("*")
        .eq("user_id", uid)
        .order("income_date", { ascending: false })
        .limit(1000),

      db.from("subscriptions")
        .select("*")
        .eq("user_id", uid)
        .order("next_payment_date"),

      db.from("forex_refunds")
        .select("*")
        .eq("user_id", uid)
        .order("expected_refund_date", { ascending: false }),

      db.from("exchange_rates")
        .select("*")
        .eq("user_id", uid)
        .eq("from_currency", "GBP")
        .eq("to_currency", "INR")
        .order("rate_date", { ascending: false })
        .limit(30),

      db.from("budgets")
        .select("*")
        .eq("user_id", uid)
        .order("budget_month", { ascending: false }),

      db.from("financial_goals")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false }),

      db.from("pots")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false }),

      db.from("pot_transactions")
        .select("*")
        .eq("user_id", uid)
        .order("transaction_date", { ascending: false }),

      db.from("recurring_rules")
        .select("*")
        .eq("user_id", uid)
        .order("next_due_date"),

      db.from("recurring_occurrences")
        .select("*")
        .eq("user_id", uid)
        .order("due_date")
    ]);

    const tableNames = [
      "categories",
      "transactions",
      "income_entries",
      "subscriptions",
      "forex_refunds",
      "exchange_rates",
      "budgets",
      "financial_goals",
      "pots",
      "pot_transactions",
      "recurring_rules",
      "recurring_occurrences"
    ];

    requests.forEach((result, index) => {
      if (result.error) {
        throw new Error(
          `${tableNames[index]}: ${result.error.message}`
        );
      }
    });

    state.categories = requests[0].data || [];
    state.transactions = (requests[1].data || []).map(row => ({
      ...row,
      description: row.notes
    }));
    state.income = requests[2].data || [];
    state.subscriptions = requests[3].data || [];
    state.refunds = requests[4].data || [];
    state.rates = requests[5].data || [];

    state.budgets = requests[6].data || [];
    state.goals = requests[7].data || [];
    state.pots = requests[8].data || [];
    state.potTransactions = requests[9].data || [];

    state.recurringRules = requests[10].data || [];
    state.recurringOccurrences = requests[11].data || [];

    state.lastRefresh = new Date();

    updateTopbarInformation();

  } finally {
    state.loading = false;
  }
}

/* =========================================================
   13. TOPBAR INFORMATION
========================================================= */

function updateTopbarInformation() {
  const rateLabel = $("rateLabel");
  const currencyToggle = $("currencyToggle");

  if (rateLabel) {
    rateLabel.textContent = currentRate()
      ? `1 GBP = ${Number(currentRate()).toFixed(2)} INR`
      : "Exchange rate unavailable";
  }

  if (currencyToggle) {
    currencyToggle.textContent =
      `Display: ${state.settings?.display_currency || "GBP"}`;
  }
}

/* =========================================================
   END OF PART 1
   Continue with PART 2 immediately after this section.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 2 OF 8
   Authentication, PIN, shell and navigation
========================================================= */

/* =========================================================
   14. AUTHENTICATION
========================================================= */

async function signIn(email, password) {
  try {
    const result = await db.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (result.error) throw result.error;

    await startApp(result.data.session);

  } catch (error) {
    console.error("Sign in error:", error);
    toast(error.message || "Unable to sign in.");
  }
}

async function signUp(email, password) {
  try {
    const result = await db.auth.signUp({
      email: email.trim(),
      password
    });

    if (result.error) throw result.error;

    if (result.data.session) {
      await startApp(result.data.session);
    } else {
      toast("Account created. Please check your email to confirm your account.");
    }

  } catch (error) {
    console.error("Sign up error:", error);
    toast(error.message || "Unable to create account.");
  }
}

async function signOut() {
  if (!confirmAction("Are you sure you want to sign out?")) {
    return;
  }

  try {
    const result = await db.auth.signOut();

    if (result.error) throw result.error;

    state.user = null;
    state.settings = null;
    state.previousViews = [];

    window.location.reload();

  } catch (error) {
    console.error("Sign out error:", error);
    toast("Unable to sign out.");
  }
}

/* =========================================================
   15. AUTHENTICATION SCREEN
========================================================= */

function renderAuth() {
  const app = $("app");

  app.innerHTML = `
    <div class="auth-page">

      <section class="auth-intro">

        <div class="auth-brand">
          DNB WEALTH MANAGEMENT
        </div>

        <h1>
          Your money.<br>
          Your <em>future.</em>
        </h1>

        <p>
          A simpler way to understand your finances,
          manage your spending and plan what comes next.
        </p>

        <div class="auth-visual">
          <div class="eyebrow">WEALTH JOURNAL</div>
          <h2>Financial clarity starts here.</h2>
          <p class="muted">
            Track your money. Build better habits.
            Stay in control.
          </p>
        </div>

      </section>

      <section class="auth-form-side">

        <div class="auth-card">

          <div class="eyebrow">
            PRIVATE FINANCIAL WORKSPACE
          </div>

          <h2>Welcome back.</h2>

          <p>
            Sign in to access your financial workspace.
          </p>

          <form id="loginForm">

            <div class="field">
              <label for="loginEmail">Email address</label>

              <input
                type="email"
                id="loginEmail"
                placeholder="Enter your email"
                autocomplete="email"
                required
              >
            </div>

            <div class="field">
              <label for="loginPassword">Password</label>

              <input
                type="password"
                id="loginPassword"
                placeholder="Enter your password"
                autocomplete="current-password"
                required
              >
            </div>

            <button
              type="submit"
              class="btn btn-primary btn-block"
            >
              Sign in
            </button>

          </form>

          <div style="margin-top:18px;text-align:center">

            <button
              type="button"
              class="btn btn-outline btn-block"
              onclick="renderSignup()"
            >
              Create an account
            </button>

          </div>

          <div
            id="authError"
            class="auth-error"
          ></div>

        </div>

      </section>

    </div>
  `;

  $("loginForm").addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("loginEmail").value;
    const password = $("loginPassword").value;

    await signIn(email, password);
  });
}

/* =========================================================
   16. SIGN-UP SCREEN
========================================================= */

function renderSignup() {
  const app = $("app");

  app.innerHTML = `
    <div class="auth-page">

      <section class="auth-intro">

        <div class="auth-brand">
          DNB WEALTH MANAGEMENT
        </div>

        <h1>
          Build your<br>
          <em>financial future.</em>
        </h1>

        <p>
          Create your private Wealth Journal account.
        </p>

      </section>

      <section class="auth-form-side">

        <div class="auth-card">

          <div class="eyebrow">
            CREATE YOUR ACCOUNT
          </div>

          <h2>Get started.</h2>

          <p>
            Enter your details to create your workspace.
          </p>

          <form id="signupForm">

            <div class="field">
              <label>Email address</label>

              <input
                type="email"
                id="signupEmail"
                required
                autocomplete="email"
              >
            </div>

            <div class="field">
              <label>Password</label>

              <input
                type="password"
                id="signupPassword"
                required
                minlength="8"
                autocomplete="new-password"
              >

              <span class="form-help">
                Use at least 8 characters.
              </span>
            </div>

            <button
              type="submit"
              class="btn btn-primary btn-block"
            >
              Create account
            </button>

          </form>

          <button
            type="button"
            class="btn btn-outline btn-block"
            style="margin-top:12px"
            onclick="renderAuth()"
          >
            Back to sign in
          </button>

        </div>

      </section>

    </div>
  `;

  $("signupForm").addEventListener("submit", async event => {
    event.preventDefault();

    await signUp(
      $("signupEmail").value,
      $("signupPassword").value
    );
  });
}

/* =========================================================
   17. START APPLICATION
========================================================= */

async function startApp(session) {
  try {
    if (!session?.user) {
      renderAuth();
      return;
    }

    state.user = session.user;

    setLoading("Preparing your financial workspace...");

    await ensureSettings();

    await seedCategories();

    /*
      Render the shell before refreshing data.
      This ensures the topbar elements exist.
    */

    renderShell();

    await refreshData();

    updateTodaysRate().then(() => {
      /* Redraw with the new rate, but never over a half-filled form. */
      if (!document.querySelector("#pageContent form")) renderPage(state.view);
    });

    /*
      PIN check is performed after the application
      has loaded its authenticated workspace.
    */

    const pinRequired =
      state.settings?.pin_enabled === true;

    if (pinRequired) {
      maybeRequirePin();
      return;
    }

    navigate("dashboard", false);

  } catch (error) {
    console.error("Application startup error:", error);

    const app = $("app");

    if (app) {
      app.innerHTML = `
        <div class="loading-screen">
          <h2>We couldn't load your workspace.</h2>

          <p>${escapeHTML(error.message)}</p>

          <button
            class="btn btn-outline"
            onclick="signOut()"
          >
            Sign out
          </button>
        </div>
      `;
    }
  }
}

/* =========================================================
   18. PIN SECURITY
========================================================= */

function maybeRequirePin() {
  const enabled = state.settings?.pin_enabled === true;

  if (!enabled) {
    navigate("dashboard", false);
    return;
  }

  renderPinScreen();
}

function renderPinScreen() {
  const app = $("app");

  const overlay = document.createElement("div");

  overlay.className = "pin-overlay";

  overlay.innerHTML = `
    <div class="pin-card">

      <div class="brand-symbol">W</div>

      <h2 style="margin-top:18px">
        Welcome back
      </h2>

      <p class="muted">
        Enter your PIN to unlock your workspace.
      </p>

      <form id="pinForm">

        <div class="field">
          <input
            id="pinInput"
            type="password"
            inputmode="numeric"
            maxlength="6"
            placeholder="Enter PIN"
            autocomplete="off"
            required
          >
        </div>

        <button
          class="btn btn-primary btn-block"
          type="submit"
        >
          Unlock
        </button>

      </form>

      <div
        id="pinError"
        class="auth-error"
      ></div>

      <button
        class="btn btn-outline btn-block"
        style="margin-top:15px"
        onclick="signOut()"
      >
        Sign out
      </button>

    </div>
  `;

  app.appendChild(overlay);

  $("pinForm").addEventListener("submit", async event => {
    event.preventDefault();

    const entered = $("pinInput").value;
    const stored = state.settings?.pin_code;

    if (!stored || entered !== stored) {
      $("pinError").textContent = "Incorrect PIN.";
      $("pinInput").value = "";
      return;
    }

    overlay.remove();

    navigate("dashboard", false);
  });
}

/*
  PIN storage compatibility:
  This preserves the existing app_settings PIN mechanism.
  Do not use this as a substitute for Supabase authentication.
*/

/* =========================================================
   19. APPLICATION SHELL
========================================================= */

function renderShell() {
  const app = $("app");

  app.innerHTML = `
    <div class="app-shell">

      <aside class="sidebar">

        <div class="sidebar-brand">

          <div class="brand-symbol">
            W
          </div>

          <div>
            <strong>DNB WEALTH</strong>
            <div class="small muted">
              Wealth Journal
            </div>
          </div>

        </div>

        <nav id="sidebarNavigation"></nav>

        <div class="sidebar-bottom">

          <div class="nav-label">
            ACCOUNT
          </div>

          <button
            class="nav-link"
            data-view="settings"
            onclick="navigate('settings')"
          >
            <span class="nav-icon">⚙</span>
            Settings
          </button>

          <button
            class="nav-link"
            onclick="signOut()"
          >
            <span class="nav-icon">↪</span>
            Sign out
          </button>

        </div>

      </aside>

      <main class="main-area">

        <header class="topbar">

          <div class="row">

            <button
              class="back-button"
              onclick="goBack()"
              title="Go to previous page"
            >
              ← Back
            </button>

            <div
              id="topbarTitle"
              class="topbar-title"
            >
              Overview
            </div>

          </div>

          <div class="topbar-actions">

            <span
              id="rateLabel"
              class="small muted"
            ></span>



          </div>

        </header>

        <div
          id="pageContent"
          class="content"
        ></div>

      </main>

    </div>

    <nav
      id="mobileNavigation"
      class="mobile-menu"
    ></nav>
  `;

  renderNavigation();

  updateTopbarInformation();
}

/* =========================================================
   20. NAVIGATION RENDERING
========================================================= */

function renderNavigation() {
  const sidebar = $("sidebarNavigation");
  const mobile = $("mobileNavigation");

  if (!sidebar || !mobile) return;

  sidebar.innerHTML = NAVIGATION.map(group => `
    <div class="nav-group">

      <div class="nav-label">
        ${escapeHTML(group.label)}
      </div>

      ${group.items.map(item => `
        <button
          class="nav-link"
          data-view="${escapeHTML(item[0])}"
          onclick="navigate('${escapeHTML(item[0])}')"
        >
          <span class="nav-icon">
            ${escapeHTML(item[1])}
          </span>

          ${escapeHTML(item[2])}
        </button>
      `).join("")}

    </div>
  `).join("");

  const mobileItems = [
    ["dashboard", "⌂", "Home"],
    ["calendar", "▦", "Calendar"],
    ["add", "＋", "Add"],
    ["pots", "▣", "Pots"],
    ["more", "☰", "More"]
  ];

  mobile.innerHTML = mobileItems.map(item => `
    <button
      data-view="${escapeHTML(item[0])}"
      onclick="${item[0] === "add"
        ? "openTransactionForm()"
        : `navigate('${escapeHTML(item[0])}')`}"
    >
      <span>${escapeHTML(item[1])}</span>
      ${escapeHTML(item[2])}
    </button>
  `).join("");
}

/* =========================================================
   21. NAVIGATION ENGINE
========================================================= */

function navigate(view, remember = true) {
  if (!TITLES[view]) {
    console.warn("Unknown page:", view);
    return;
  }

  if (!state.user) {
    renderAuth();
    return;
  }

  if (remember && state.view !== view) {
    state.previousViews.push(state.view);

    if (state.previousViews.length > 30) {
      state.previousViews.shift();
    }
  }

  state.view = view;
  window.scrollTo(0, 0);

  const title = $("topbarTitle");

  if (title) {
    title.textContent = TITLES[view];
  }

  document.querySelectorAll("[data-view]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.view === view
    );
  });

  renderPage(view);
}

/* =========================================================
   22. BACK BUTTON
========================================================= */

function goBack() {
  if (!state.previousViews.length) {
    if (state.view !== "dashboard") {
      navigate("dashboard", false);
    }

    return;
  }

  const previous = state.previousViews.pop();

  navigate(previous, false);
}

/* =========================================================
   23. CURRENCY DISPLAY TOGGLE
========================================================= */


/* =========================================================
   24. PAGE RENDER ROUTER
========================================================= */

function renderPage(view) {
  const content = $("pageContent");

  if (!content) return;

  content.innerHTML = "";

  const routes = {
    dashboard: renderDashboard,
    more: renderMore,
    transactions: renderTransactions,
    income: renderIncome,
    categories: renderCategories,
    subscriptions: renderSubscriptions,
    refunds: renderRefunds,
    analytics: renderAnalytics,

    budgets: renderBudgets,
    goals: renderGoals,
    pots: renderPots,
    recurring: renderRecurring,
    calendar: renderCalendar,
    forecast: renderForecast,
    emergency: renderEmergencyFund,
    relocation: renderRelocation,

    summary: renderMonthlySummary,
    warnings: renderWarnings,
    search: renderSearch,
    comparison: renderComparison,
    backup: renderDataManagement,

    settings: renderApplicationSettings,
    dataManagement: renderDataManagement
  };

  const renderer = routes[view];

  if (!renderer) {
    content.innerHTML = `
      <div class="card">
        <h2>Page not found</h2>
        <button
          class="btn btn-outline"
          onclick="goBack()"
        >
          Go back
        </button>
      </div>
    `;

    return;
  }

  try {
    renderer();

  } catch (error) {
    console.error(`Page rendering error (${view}):`, error);

    content.innerHTML = `
      <div class="card">

        <h2>Unable to display this page</h2>

        <p class="muted">
          ${escapeHTML(error.message)}
        </p>

        <button
          class="btn btn-outline"
          onclick="goBack()"
        >
          ← Back
        </button>

      </div>
    `;
  }
}

/* =========================================================
   END OF PART 2
   Continue with PART 3.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 3 OF 8
   Dashboard, transactions and income
========================================================= */

/* =========================================================
   25. SHARED PAGE HELPERS
========================================================= */

function pageHeading(title, description = "", action = "") {
  return `
    <div class="page-heading">

      <div>
        <h1>${escapeHTML(title)}</h1>
        ${description ? `
          <p class="muted">
            ${escapeHTML(description)}
          </p>
        ` : ""}
      </div>

      ${action || ""}

    </div>
  `;
}

function emptyState(title, description) {
  return `
    <div class="empty-state">

      <div class="empty-icon">◇</div>

      <h3>${escapeHTML(title)}</h3>

      <p class="muted">
        ${escapeHTML(description)}
      </p>

    </div>
  `;
}

function actionButton(label, onclick, variant = "primary") {
  return `
    <button
      type="button"
      class="btn btn-${variant}"
      onclick="${onclick}"
    >
      ${escapeHTML(label)}
    </button>
  `;
}

function statusBadge(status) {
  const value = String(status || "planned").toLowerCase();

  const known = [
    "paid",
    "completed",
    "active",
    "planned",
    "pending",
    "overdue",
    "skipped",
    "cancelled",
    "inactive"
  ];

  const safe = known.includes(value) ? value : "planned";

  return `
    <span class="status-badge status-${safe}">
      ${escapeHTML(value.replaceAll("_", " "))}
    </span>
  `;
}

function currentDisplayCurrency() {
  return isUK() ? "GBP" : "INR";
}

function displayAmount(amount, currency = currentDisplayCurrency()) {
  const value = numberValue(amount);

  return money(value, currency);
}

function getTransactionCategory(transaction) {
  return categoryName(transaction.category_id);
}

function getIncomeByMonth(month) {
  return state.income.filter(item => {
    const date = String(item.income_date || "");
    return date.startsWith(month);
  });
}

function getTransactionsByMonth(month) {
  return state.transactions.filter(item => {
    const date = String(item.transaction_date || "");
    return date.startsWith(month);
  });
}

function getMonthTotals(month) {
  const transactions = getTransactionsByMonth(month);
  const income = getIncomeByMonth(month);

  const expenseTotal = transactions.reduce(
    (sum, item) => sum + transactionValue(item),
    0
  );

  const incomeTotal = income.reduce(
    (sum, item) => sum + incomeValue(item),
    0
  );

  return {
    income: incomeTotal,
    expenses: expenseTotal,
    net: incomeTotal - expenseTotal
  };
}

function formatSignedAmount(amount, currency = currentDisplayCurrency()) {
  const value = numberValue(amount);
  const sign = value < 0 ? "-" : "";

  return sign + money(Math.abs(value), currency);
}

/* =========================================================
   26. DASHBOARD
========================================================= */

function renderDashboard() {
  const content = $("pageContent");

  const month = today().slice(0, 7);
  const currency = currentDisplayCurrency();
  const totals = getMonthTotals(month);
  const transactions = getTransactionsByMonth(month);
  const amountText = value => displayAmount(value, currency);

  /* Entries that cannot be converted are left out of totals, so say so. */
  const skipped =
    transactions.filter(t => transactionValue(t) === null).length +
    getIncomeByMonth(month).filter(i => incomeValue(i) === null).length;

  /* Budget */
  const budget = monthBudgetTotal(month);
  const budgetLeft = budget - totals.expenses;
  const budgetUsed = budget > 0 ? totals.expenses / budget * 100 : 0;
  const daysLeft =
    Number(monthEnd().slice(8)) - Number(today().slice(8)) + 1;
  const budgetTone =
    budgetUsed >= 100 ? "red" : budgetUsed >= 80 ? "amber" : "";

  /* Upcoming: overdue items plus the next 30 days */
  const limit = new Date();
  limit.setDate(limit.getDate() + 30);
  const horizon = formatDate(limit);

  const upcoming = state.recurringOccurrences
    .filter(item => {
      const rule = recurringRuleById(item.recurring_rule_id);

      return rule &&
        rule.is_active !== false &&
        isOccurrenceOutstanding(item) &&
        item.due_date <= horizon;
    })
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
    .slice(0, 5);

  /* Spending by category */
  const byCategory = {};

  transactions.forEach(item => {
    const name = getTransactionCategory(item);
    byCategory[name] = (byCategory[name] || 0) + (transactionValue(item) || 0);
  });

  const categories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  /* Savings */
  const savingRows = [
    ...activePots().map(pot => ({
      name: pot.name,
      kind: "",
      saved: potBalance(pot.id),
      target: numberValue(pot.target_amount),
      currency: pot.currency || "INR"
    })),
    ...activeGoals().map(goal => ({
      name: goal.name,
      kind: "Goal",
      saved: numberValue(goal.current_amount),
      target: numberValue(goal.target_amount),
      currency: goal.currency || "GBP"
    }))
  ];

  const recent = state.transactions.slice(0, 6);

  const panelHeading = (title, label, view) => `
    <div class="card-heading">
      <h2>${title}</h2>
      <button class="btn btn-outline btn-small" onclick="navigate('${view}')">
        ${label}
      </button>
    </div>
  `;

  const emptyLine = text => `<p class="dash-empty">${text}</p>`;

  content.innerHTML = `
    ${countryToggle()}

    <div class="page-heading">
      <div>
        <h1>Good ${greeting()}</h1>
        <p>${monthLabel(today())}</p>
      </div>

      <div class="page-heading-actions">
        <button class="btn btn-outline" onclick="openIncomeForm()">
          + Add income
        </button>
        <button class="btn btn-primary" onclick="openTransactionForm()">
          + Add expense
        </button>
      </div>
    </div>

    <section class="card card-highlight dash-summary">

      <div class="dash-figures">
        <div>
          <div class="metric-label">Left over this month</div>
          <div class="dash-hero ${totals.net < 0 ? "red" : ""}">
            ${amountText(totals.net)}
          </div>
        </div>

        <div>
          <div class="metric-label">Money in</div>
          <div class="metric-value green">${amountText(totals.income)}</div>
        </div>

        <div>
          <div class="metric-label">Money out</div>
          <div class="metric-value">${amountText(totals.expenses)}</div>
        </div>
      </div>

      <div class="dash-budget">
        ${budget > 0 ? `
          <div class="row-between flex-wrap">
            <span>
              ${amountText(totals.expenses)} spent of ${amountText(budget)} budget
            </span>
            <strong class="${budgetTone}">
              ${budgetLeft >= 0
                ? `${amountText(budgetLeft / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
                : `${amountText(-budgetLeft)} over budget`}
            </strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${budgetTone}"
              style="width:${Math.min(100, budgetUsed)}%"></div>
          </div>
        ` : `
          <div class="row-between flex-wrap">
            <span class="muted">No budget set for this month.</span>
            <button class="btn btn-outline btn-small" onclick="navigate('budgets')">
              Set budget
            </button>
          </div>
        `}
      </div>

      ${isUK() ? `
        <div class="dash-budget">
          <div class="row-between flex-wrap">
            <span>Jupiter refund limit left</span>
            <strong>${money(forexLimitLeft(), "INR")}</strong>
          </div>
          <div class="row-between flex-wrap">
            <span>Refunds still to come</span>
            <button class="btn btn-outline btn-small" onclick="navigate('refunds')">
              ${money(state.refunds.reduce((sum, r) =>
                sum + (r.reconciled_date ? 0 : numberValue(r.expected_refund_inr)), 0), "INR")}
            </button>
          </div>
        </div>
      ` : ""}

      ${skipped ? `
        <p class="small amber">
          Not included in totals: ${skipped} ${skipped === 1 ? "entry" : "entries"} with no exchange rate.
        </p>
      ` : ""}

    </section>

    <div class="dashboard-grid">

      <section class="card">
        ${panelHeading("Due in the next 30 days", "Manage", "recurring")}

        ${upcoming.length ? upcoming.map(item => {
          const rule = recurringRuleById(item.recurring_rule_id);
          const isIncome = rule.rule_type === "income";
          const overdue = item.due_date < today();

          return `
            <div class="payment-item">
              <div>
                <div class="payment-description">${escapeHTML(rule.description)}</div>
                <div class="payment-date ${overdue ? "red" : ""}">
                  ${overdue ? "Overdue, was due " : ""}${dateLabel(item.due_date)}
                </div>
              </div>
              <div class="payment-amount ${isIncome ? "green" : ""}">
                ${isIncome ? "+" : ""}${displayAmount(item.amount, item.currency)}
              </div>
            </div>
          `;
        }).join("") : emptyLine("Nothing due.")}
      </section>

      <section class="card">
        ${panelHeading("Where it went", "Reports", "analytics")}

        ${categories.length ? categories.map(([name, value]) => `
          <div class="progress-section">
            <div class="progress-label">
              <span>${escapeHTML(name)}</span>
              <strong>${amountText(value)}</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill"
                style="width:${totals.expenses > 0 ? value / totals.expenses * 100 : 0}%"></div>
            </div>
          </div>
        `).join("") : emptyLine("No expenses this month.")}
      </section>

      <section class="card">
        ${panelHeading("Recent expenses", "View all", "transactions")}

        ${recent.length ? recent.map(item => `
          <div class="payment-item">
            <div>
              <div class="payment-description">${escapeHTML(item.description || "Expense")}</div>
              <div class="payment-date">
                ${dateLabel(item.transaction_date)}, ${escapeHTML(getTransactionCategory(item))}
              </div>
            </div>
            <div class="payment-amount">
              ${displayAmount(item.amount, item.currency)}
            </div>
          </div>
        `).join("") : emptyLine("No expenses recorded yet.")}
      </section>

      <section class="card">
        ${panelHeading("Your pots", "Manage", "pots")}

        ${savingRows.length ? savingRows.map(row => `
          <div class="progress-section">
            <div class="progress-label">
              <span>${escapeHTML(row.name)} <span class="muted">${row.kind}</span></span>
              <strong>
                ${displayAmount(row.saved, row.currency)}${row.target > 0
                  ? ` of ${displayAmount(row.target, row.currency)}`
                  : ""}
              </strong>
            </div>
            ${row.target > 0 ? `
              <div class="progress-track">
                <div class="progress-fill green"
                  style="width:${Math.min(100, row.saved / row.target * 100)}%"></div>
              </div>
            ` : ""}
          </div>
        `).join("") : emptyLine("No pots yet.")}
      </section>

    </div>
  `;
}

/* =========================================================
   28. MONTHLY FINANCIAL SUMMARY
========================================================= */

function renderMonthlySummary() {
  const content = $("pageContent");

  const month = today().slice(0, 7);
  const totals = getMonthTotals(month);

  const savingsRate = totals.income > 0
    ? totals.net / totals.income * 100
    : 0;

  const budgetTotal = monthBudgetTotal(month);

  const upcomingTotal = state.recurringOccurrences
    .filter(item =>
      item.status === "planned" &&
      item.due_date >= today() &&
      item.due_date <= monthEnd(month)
    )
    .reduce(
      (sum, item) => sum + numberValue(item.amount),
      0
    );

  content.innerHTML = `
    ${pageHeading(
      "Monthly financial summary",
      `Your financial position for ${monthLabel(month)}.`
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Total income</div>
        <div class="metric-value">
          ${displayAmount(totals.income)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Total expenses</div>
        <div class="metric-value">
          ${displayAmount(totals.expenses)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Net savings</div>
        <div class="metric-value">
          ${displayAmount(totals.net)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Savings rate</div>
        <div class="metric-value">
          ${savingsRate.toFixed(1)}%
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Budget performance</h2>

      <div class="summary-row">
        <span>Planned budget</span>
        <strong>${displayAmount(budgetTotal)}</strong>
      </div>

      <div class="summary-row">
        <span>Actual expenses</span>
        <strong>${displayAmount(totals.expenses)}</strong>
      </div>

      <div class="summary-row">
        <span>Remaining budget</span>
        <strong>
          ${displayAmount(budgetTotal - totals.expenses)}
        </strong>
      </div>

    </section>

    <section class="card">

      <h2>Upcoming commitments</h2>

      <div class="summary-row">
        <span>Planned payments this month</span>
        <strong>${displayAmount(upcomingTotal)}</strong>
      </div>

      <p class="small muted">
        Planned payments are estimates until marked as paid.
      </p>

    </section>

    <section class="card">

      <h2>Money saved into goals and pots</h2>

      <div class="summary-row">
        <span>Savings goals</span>
        <strong>
          ${displayAmount(
            state.goals.reduce(
              (sum, item) => sum + numberValue(item.current_amount),
              0
            )
          )}
        </strong>
      </div>

      <div class="summary-row">
        <span>Jupiter Pots</span>
        <strong>
          ${displayAmount(
            state.pots.reduce(
              (sum, item) => sum + numberValue(item.allocated_amount),
              0
            ),
            "INR"
          )}
        </strong>
      </div>

      <p class="small muted">
        Transfers into savings pots are not counted as expenses.
      </p>

    </section>
  `;
}

/* =========================================================
   29. TRANSACTION TABLE
========================================================= */

function renderTransactionTable(items, showActions = true) {
  if (!items.length) {
    return emptyState(
      "No transactions found",
      "Your recorded expenses will appear here."
    );
  }

  return `
    <div class="table-wrap">

      <table>

        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Category</th>
            <th>Payment</th>
            <th>Amount</th>
            ${showActions ? "<th>Actions</th>" : ""}
          </tr>
        </thead>

        <tbody>

          ${items.map(item => `
            <tr>

              <td>${formatDate(item.transaction_date)}</td>

              <td>
                <strong>
                  ${escapeHTML(item.description || "Expense")}
                </strong>
              </td>

              <td>
                ${escapeHTML(getTransactionCategory(item))}
              </td>

              <td>
                ${escapeHTML(paymentLabel(item))}
              </td>

              <td class="amount-cell">
                ${displayAmount(item.amount, item.currency)}
              </td>

              ${showActions ? `
                <td>
                  <div class="table-actions">

                    <button
                      class="btn btn-small btn-outline"
                      onclick="openTransactionForm('${item.id}')"
                    >
                      Edit
                    </button>

                    <button
                      class="btn btn-small btn-danger"
                      onclick="deleteTransaction('${item.id}')"
                    >
                      Delete
                    </button>

                  </div>
                </td>
              ` : ""}

            </tr>
          `).join("")}

        </tbody>

      </table>

    </div>
  `;
}

/* =========================================================
   30. TRANSACTION PAGE
========================================================= */

function renderTransactions() {
  const content = $("pageContent");

  const items = [...state.transactions].sort((a, b) =>
    String(b.transaction_date).localeCompare(
      String(a.transaction_date)
    )
  );

  content.innerHTML = `
    ${pageHeading(
      "Transactions",
      "Record and manage your everyday expenses.",
      actionButton(
        "+ Add expense",
        "openTransactionForm()"
      )
    )}

    <section class="card">

      <div class="field">
        <label>Search transactions</label>

        <input
          id="transactionSearch"
          placeholder="Search description or category..."
        >
      </div>

      <div class="grid-2">

        <div class="field">
          <label>From date</label>
          <input type="date" id="transactionFrom">
        </div>

        <div class="field">
          <label>To date</label>
          <input type="date" id="transactionTo">
        </div>

      </div>

      <div id="transactionResults">
        ${renderTransactionTable(items)}
      </div>

    </section>
  `;

  const applyFilters = () => {
    const search = $("transactionSearch").value
      .trim()
      .toLowerCase();

    const from = $("transactionFrom").value;
    const to = $("transactionTo").value;

    const filtered = items.filter(item => {
      const description =
        String(item.description || "").toLowerCase();

      const category =
        getTransactionCategory(item).toLowerCase();

      const date = String(item.transaction_date || "");

      return (
        (!search ||
          description.includes(search) ||
          category.includes(search)) &&
        (!from || date >= from) &&
        (!to || date <= to)
      );
    });

    $("transactionResults").innerHTML =
      renderTransactionTable(filtered);
  };

  ["transactionSearch", "transactionFrom", "transactionTo"]
    .forEach(id => {
      $(id).addEventListener("input", applyFilters);
      $(id).addEventListener("change", applyFilters);
    });
}

/* =========================================================
   31. TRANSACTION FORM
========================================================= */


/* =========================================================
   32. SAVE TRANSACTION
========================================================= */


/* =========================================================
   33. DELETE TRANSACTION
========================================================= */

async function deleteTransaction(id) {
  if (!confirmAction(
    "Delete this transaction? This action cannot be undone."
  )) {
    return;
  }

  try {
    const result = await db
      .from("transactions")
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    const gone = state.transactions.find(item => item.id === id);
    await refreshData();

    if (gone) {
      await recalcForexMonth(gone.transaction_date.slice(0, 7));
      await refreshData();
    }

    toast("Transaction deleted.");

    renderTransactions();

  } catch (error) {
    console.error("Delete transaction error:", error);
    toast(error.message || "Unable to delete transaction.");
  }
}

/* =========================================================
   34. INCOME TABLE
========================================================= */

function renderIncomeTable(items) {
  if (!items.length) {
    return emptyState(
      "No income recorded",
      "Add your income to see it here."
    );
  }

  return `
    <div class="table-wrap">

      <table>

        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Source</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${items.map(item => `
            <tr>

              <td>${formatDate(item.income_date)}</td>

              <td>
                <strong>
                  ${escapeHTML(item.description || "Income")}
                </strong>
              </td>

              <td>
                ${escapeHTML(String(item.source_type || "—").replace("_", " "))}
              </td>

              <td class="amount-cell">
                ${displayAmount(item.amount, item.currency)}
              </td>

              <td>
                <div class="table-actions">

                  <button
                    class="btn btn-small btn-outline"
                    onclick="openIncomeForm('${item.id}')"
                  >
                    Edit
                  </button>

                  <button
                    class="btn btn-small btn-danger"
                    onclick="deleteIncome('${item.id}')"
                  >
                    Delete
                  </button>

                </div>
              </td>

            </tr>
          `).join("")}

        </tbody>

      </table>

    </div>
  `;
}

/* =========================================================
   35. INCOME PAGE
========================================================= */

function renderIncome() {
  const content = $("pageContent");

  const items = [...state.income].sort((a, b) =>
    String(b.income_date).localeCompare(
      String(a.income_date)
    )
  );

  const total = items.reduce(
    (sum, item) => sum + incomeValue(item),
    0
  );

  content.innerHTML = `
    ${pageHeading(
      "Income",
      "Record salary, business income and other money received.",
      actionButton(
        "+ Add income",
        "openIncomeForm()"
      )
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Total recorded income</div>
        <div class="metric-value">
          ${displayAmount(total)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Income entries</div>
        <div class="metric-value">
          ${items.length}
        </div>
      </div>

    </div>

    <section class="card">

      <div class="field">
        <label>Search income</label>

        <input
          id="incomeSearch"
          placeholder="Search income description..."
        >
      </div>

      <div id="incomeResults">
        ${renderIncomeTable(items)}
      </div>

    </section>
  `;

  $("incomeSearch").addEventListener("input", event => {
    const query = event.target.value.toLowerCase();

    const filtered = items.filter(item =>
      String(item.description || "").toLowerCase().includes(query) ||
      String(item.source_type || "").toLowerCase().includes(query)
    );

    $("incomeResults").innerHTML =
      renderIncomeTable(filtered);
  });
}

/* =========================================================
   36. INCOME FORM
========================================================= */

function openIncomeForm(id = null) {
  const existing = id
    ? state.income.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Income entry not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit income" : "Add income",
      "Enter the money you received."
    )}

    <section class="card form-card">

      <form id="incomeForm">

        <div class="grid-2">

          <div class="field">
            <label>Description</label>

            <input
              id="incomeDescription"
              required
              value="${escapeHTML(existing?.description || "")}"
              placeholder="e.g. Monthly salary"
            >
          </div>

          <div class="field">
            <label>Amount</label>

            <input
              id="incomeAmount"
              type="number"
              min="0.01"
              step="0.01"
              required
              value="${existing?.amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Date received</label>

            <input
              id="incomeDate"
              type="date"
              required
              value="${existing?.income_date || today()}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="incomeCurrency">

              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || "INR") === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}

            </select>
          </div>

          <div class="field">
            <label>Income type</label>

            <select id="incomeSource">
              ${[["salary", "Salary"], ["per_diem", "Per diem"],
                 ["commission", "Commission"], ["other", "Other"]].map(([value, label]) => `
                <option value="${value}" ${existing?.source_type === value ? "selected" : ""}>
                  ${label}
                </option>
              `).join("")}
            </select>
          </div>

        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea id="incomeNotes" rows="3">${escapeHTML(existing?.notes || "")}</textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('income', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            ${existing ? "Save changes" : "Save income"}
          </button>

        </div>

      </form>

    </section>
  `;

  $("incomeForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveIncome(existing?.id || null);
  });
}

/* =========================================================
   37. SAVE INCOME
========================================================= */

async function saveIncome(id = null) {
  const amount = numberValue($("incomeAmount").value);

  if (amount <= 0) {
    toast("Please enter an amount greater than zero.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    description: $("incomeDescription").value.trim(),
    amount,
    income_date: $("incomeDate").value,
    currency: $("incomeCurrency").value,
    source_type: $("incomeSource").value,
    notes: $("incomeNotes").value.trim() || null
  };

  if (!payload.description || !payload.income_date) {
    toast("Please complete all required fields.");
    return;
  }

  try {
    let result;

    if (id) {
      result = await db
        .from("income_entries")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id)
        .select()
        .single();

    } else {
      result = await db
        .from("income_entries")
        .insert(payload)
        .select()
        .single();
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Income updated." : "Income saved.");

    navigate("income", false);

  } catch (error) {
    console.error("Save income error:", error);
    toast(error.message || "Unable to save income.");
  }
}

/* =========================================================
   38. DELETE INCOME
========================================================= */

async function deleteIncome(id) {
  if (!confirmAction(
    "Delete this income entry? This action cannot be undone."
  )) {
    return;
  }

  try {
    const result = await db
      .from("income_entries")
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Income entry deleted.");

    renderIncome();

  } catch (error) {
    console.error("Delete income error:", error);
    toast(error.message || "Unable to delete income.");
  }
}

/* =========================================================
   END OF PART 3
   Continue with PART 4.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 4 OF 8
   Categories, subscriptions, refunds and analytics
========================================================= */

/* =========================================================
   39. CATEGORY PAGE
========================================================= */

function renderCategories() {
  const content = $("pageContent");

  const categories = [...state.categories].sort((a, b) =>
    String(a.name).localeCompare(String(b.name))
  );

  content.innerHTML = `
    ${pageHeading(
      "Categories",
      "Organise your income and expenses.",
      actionButton("+ Add category", "openCategoryForm()")
    )}

    <section class="card">

      <div class="card-heading">
        <h2>Your categories</h2>
        <span class="small muted">
          ${categories.length} categories
        </span>
      </div>

      ${categories.length ? `
        <div class="table-wrap">
          <table>

            <thead>
              <tr>
                <th>Category</th>
                <th>Type</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              ${categories.map(category => `
                <tr>

                  <td>
                    <strong>${escapeHTML(category.name)}</strong>
                  </td>

                  <td>
                    ${escapeHTML(category.category_type || "expense")}
                  </td>

                  <td>
                    <div class="table-actions">

                      <button
                        class="btn btn-small btn-outline"
                        onclick="openCategoryForm('${category.id}')"
                      >
                        Edit
                      </button>

                      <button
                        class="btn btn-small btn-danger"
                        onclick="deleteCategory('${category.id}')"
                      >
                        Delete
                      </button>

                    </div>
                  </td>

                </tr>
              `).join("")}
            </tbody>

          </table>
        </div>
      ` : emptyState(
        "No categories available",
        "Add a category to organise your records."
      )}

    </section>
  `;
}

/* =========================================================
   40. CATEGORY FORM
========================================================= */

function openCategoryForm(id = null) {
  const existing = id
    ? state.categories.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Category not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit category" : "Add category",
      "Create a category for your financial records."
    )}

    <section class="card form-card">

      <form id="categoryForm">

        <div class="field">
          <label>Category name</label>

          <input
            id="categoryName"
            required
            maxlength="80"
            value="${escapeHTML(existing?.name || "")}"
            placeholder="e.g. Groceries"
          >
        </div>

        <div class="field">
          <label>Category type</label>

          <select id="categoryType">
            <option
              value="expense"
              ${existing?.category_type !== "income" ? "selected" : ""}
            >
              Expense
            </option>

            <option
              value="income"
              ${existing?.category_type === "income" ? "selected" : ""}
            >
              Income
            </option>
          </select>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('categories', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save category
          </button>

        </div>

      </form>

    </section>
  `;

  $("categoryForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveCategory(existing?.id || null);
  });
}

/* =========================================================
   41. SAVE CATEGORY
========================================================= */

async function saveCategory(id = null) {
  const name = $("categoryName").value.trim();
  const type = $("categoryType").value;

  if (!name) {
    toast("Enter a category name.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    name,
    category_type: type
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("categories")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("categories")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Category updated." : "Category created.");

    navigate("categories", false);

  } catch (error) {
    console.error("Save category error:", error);
    toast(error.message || "Unable to save category.");
  }
}

/* =========================================================
   42. DELETE CATEGORY
========================================================= */

async function deleteCategory(id) {
  const usedByTransaction = state.transactions.some(
    item => item.category_id === id
  );

  const usedByIncome = state.income.some(
    item => item.category_id === id
  );

  const usedByBudget = state.budgets.some(
    item => item.category_id === id
  );

  if (usedByTransaction || usedByIncome || usedByBudget) {
    toast(
      "This category is being used. Reassign its records before deleting it."
    );
    return;
  }

  if (!confirmAction(
    "Delete this category? This cannot be undone."
  )) {
    return;
  }

  try {
    const result = await db
      .from("categories")
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Category deleted.");

    renderCategories();

  } catch (error) {
    console.error("Delete category error:", error);
    toast(error.message || "Unable to delete category.");
  }
}

/* =========================================================
   43. SUBSCRIPTIONS PAGE
========================================================= */

function renderSubscriptions() {
  const content = $("pageContent");

  const items = [...state.subscriptions].sort((a, b) =>
    String(a.next_payment_date || "").localeCompare(
      String(b.next_payment_date || "")
    )
  );

  const active = items.filter(item => item.is_active !== false);

  const totalMonthly = active.reduce((sum, item) => {
    const amount = numberValue(item.amount);

    const frequency = String(item.frequency || "monthly").toLowerCase();

    const monthlyAmount = {
      weekly: amount * 4.333,
      fortnightly: amount * 2.167,
      monthly: amount,
      quarterly: amount / 3,
      yearly: amount / 12
    }[frequency] ?? amount;

    return sum + monthlyAmount;
  }, 0);

  content.innerHTML = `
    ${pageHeading(
      "Subscriptions",
      "Keep track of memberships and regular services.",
      actionButton("+ Add subscription", "openSubscriptionForm()")
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Active subscriptions</div>
        <div class="metric-value">${active.length}</div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Estimated monthly cost</div>
        <div class="metric-value">
          ${displayAmount(totalMonthly)}
        </div>
      </div>

    </div>

    <section class="card">

      ${items.length ? `
        <div class="table-wrap">
          <table>

            <thead>
              <tr>
                <th>Name</th>
                <th>Amount</th>
                <th>Frequency</th>
                <th>Next payment</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              ${items.map(item => `
                <tr>

                  <td>
                    <strong>${escapeHTML(item.name)}</strong>
                  </td>

                  <td>
                    ${displayAmount(item.amount, item.currency)}
                  </td>

                  <td>
                    ${escapeHTML(item.frequency || "Monthly")}
                  </td>

                  <td>
                    ${item.next_payment_date
                      ? formatDate(item.next_payment_date)
                      : "—"}
                  </td>

                  <td>
                    ${statusBadge(
                      item.is_active === false ? "inactive" : "active"
                    )}
                  </td>

                  <td>
                    <div class="table-actions">

                      <button
                        class="btn btn-small btn-outline"
                        onclick="openSubscriptionForm('${item.id}')"
                      >
                        Edit
                      </button>

                      <button
                        class="btn btn-small btn-danger"
                        onclick="deleteSubscription('${item.id}')"
                      >
                        Delete
                      </button>

                    </div>
                  </td>

                </tr>
              `).join("")}
            </tbody>

          </table>
        </div>
      ` : emptyState(
        "No subscriptions yet",
        "Add your subscriptions to monitor their costs."
      )}

    </section>
  `;
}

/* =========================================================
   44. SUBSCRIPTION FORM
========================================================= */

function openSubscriptionForm(id = null) {
  const existing = id
    ? state.subscriptions.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Subscription not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit subscription" : "Add subscription",
      "Enter the details of your regular payment."
    )}

    <section class="card form-card">

      <form id="subscriptionForm">

        <div class="grid-2">

          <div class="field">
            <label>Subscription name</label>

            <input
              id="subscriptionName"
              required
              value="${escapeHTML(existing?.name || "")}"
              placeholder="e.g. Netflix"
            >
          </div>

          <div class="field">
            <label>Amount</label>

            <input
              id="subscriptionAmount"
              type="number"
              min="0.01"
              step="0.01"
              required
              value="${existing?.amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="subscriptionCurrency">
              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || currentDisplayCurrency()) === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Frequency</label>

            <select id="subscriptionFrequency">
              ${[
                "monthly",
                "quarterly",
                "yearly"
              ].map(frequency => `
                <option
                  value="${frequency}"
                  ${existing?.frequency === frequency ? "selected" : ""}
                >
                  ${frequency.charAt(0).toUpperCase() + frequency.slice(1)}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Next payment date</label>

            <input
              id="subscriptionDate"
              type="date"
              value="${existing?.next_payment_date || today()}"
            >
          </div>

          <div class="field">
            <label>Status</label>

            <select id="subscriptionActive">
              <option
                value="true"
                ${existing?.is_active !== false ? "selected" : ""}
              >
                Active
              </option>

              <option
                value="false"
                ${existing?.is_active === false ? "selected" : ""}
              >
                Inactive
              </option>
            </select>
          </div>

        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('subscriptions', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save subscription
          </button>

        </div>

      </form>

    </section>
  `;

  $("subscriptionForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveSubscription(existing?.id || null);
  });
}

/* =========================================================
   45. SAVE SUBSCRIPTION
========================================================= */

async function saveSubscription(id = null) {
  const amount = numberValue($("subscriptionAmount").value);

  if (amount <= 0) {
    toast("Enter an amount greater than zero.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    name: $("subscriptionName").value.trim(),
    amount,
    currency: $("subscriptionCurrency").value,
    frequency: $("subscriptionFrequency").value,
    next_payment_date: $("subscriptionDate").value || null,
    is_active: $("subscriptionActive").value === "true"
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("subscriptions")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("subscriptions")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Subscription updated." : "Subscription added.");

    navigate("subscriptions", false);

  } catch (error) {
    console.error("Save subscription error:", error);
    toast(error.message || "Unable to save subscription.");
  }
}

/* =========================================================
   46. DELETE SUBSCRIPTION
========================================================= */

async function deleteSubscription(id) {
  if (!confirmAction(
    "Delete this subscription? This cannot be undone."
  )) {
    return;
  }

  try {
    const result = await db
      .from("subscriptions")
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Subscription deleted.");

    renderSubscriptions();

  } catch (error) {
    console.error("Delete subscription error:", error);
    toast(error.message || "Unable to delete subscription.");
  }
}

/* =========================================================
   47. FOREX REFUNDS PAGE
========================================================= */


/* =========================================================
   48. CREATE FOREX REFUND RECORD
========================================================= */


/* =========================================================
   49. REFUND UPDATE FORM
========================================================= */


/* =========================================================
   50. SAVE REFUND
========================================================= */


/* =========================================================
   51. ANALYTICS PAGE
========================================================= */

function renderAnalytics() {
  const content = $("pageContent");

  const months = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date();

    date.setDate(1);
    date.setMonth(date.getMonth() - i);

    months.push(
      `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`
    );
  }

  const monthlyData = months.map(month => ({
    month,
    ...getMonthTotals(month)
  }));

  const current = monthlyData[monthlyData.length - 1];

  const categoryTotals = {};

  getTransactionsByMonth(current.month).forEach(item => {
    const category = getTransactionCategory(item);

    categoryTotals[category] =
      (categoryTotals[category] || 0) + transactionValue(item);
  });

  const categoryRows = Object.entries(categoryTotals)
    .sort((a, b) => b[1] - a[1]);

  content.innerHTML = `
    ${pageHeading(
      "Analytics and reports",
      "Understand your income, expenses and spending patterns."
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">This month's income</div>
        <div class="metric-value">
          ${displayAmount(current.income)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">This month's expenses</div>
        <div class="metric-value">
          ${displayAmount(current.expenses)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Net savings</div>
        <div class="metric-value">
          ${displayAmount(current.net)}
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Income vs expenses</h2>

      <p class="muted">
        Monthly comparison over the last six months.
      </p>

      <div class="chart-container">
        <canvas id="analyticsMonthlyChart"></canvas>
      </div>

    </section>

    <section class="card">

      <h2>Spending by category</h2>

      <p class="muted">
        Your expenses during the current month.
      </p>

      ${categoryRows.length ? `
        <div class="chart-container">
          <canvas id="analyticsCategoryChart"></canvas>
        </div>

        <div class="table-wrap">
          <table>

            <thead>
              <tr>
                <th>Category</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              ${categoryRows.map(([name, amount]) => `
                <tr>
                  <td>${escapeHTML(name)}</td>
                  <td>${displayAmount(amount)}</td>
                </tr>
              `).join("")}
            </tbody>

          </table>
        </div>
      ` : emptyState(
        "No spending data",
        "Your category breakdown will appear once expenses are recorded."
      )}

    </section>

    <section class="card">

      <h2>Recent monthly figures</h2>

      <div class="table-wrap">
        <table>

          <thead>
            <tr>
              <th>Month</th>
              <th>Income</th>
              <th>Expenses</th>
              <th>Net savings</th>
            </tr>
          </thead>

          <tbody>
            ${monthlyData.map(item => `
              <tr>
                <td>${monthLabel(item.month)}</td>
                <td>${displayAmount(item.income)}</td>
                <td>${displayAmount(item.expenses)}</td>
                <td>${displayAmount(item.net)}</td>
              </tr>
            `).join("")}
          </tbody>

        </table>
      </div>

    </section>
  `;

  renderAnalyticsCharts(monthlyData, categoryRows);
}

/* =========================================================
   52. ANALYTICS CHARTS
========================================================= */

function renderAnalyticsCharts(monthlyData, categoryRows) {
  if (typeof Chart === "undefined") return;

  const monthlyCanvas = $("analyticsMonthlyChart");

  if (monthlyCanvas) {
    new Chart(monthlyCanvas, {
      type: "bar",

      data: {
        labels: monthlyData.map(item => monthLabel(item.month)),

        datasets: [
          {
            label: "Income",
            data: monthlyData.map(item => item.income)
          },
          {
            label: "Expenses",
            data: monthlyData.map(item => item.expenses)
          }
        ]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            position: "bottom"
          }
        }
      }
    });
  }

  const categoryCanvas = $("analyticsCategoryChart");

  if (categoryCanvas && categoryRows.length) {
    new Chart(categoryCanvas, {
      type: "doughnut",

      data: {
        labels: categoryRows.map(item => item[0]),

        datasets: [{
          data: categoryRows.map(item => item[1]),
          borderWidth: 0
        }]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
          legend: {
            position: "bottom"
          }
        }
      }
    });
  }
}

/* =========================================================
   END OF PART 4
   Continue with PART 5.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 5 OF 8
   Budgets, savings goals and Jupiter Pots
========================================================= */

/* =========================================================
   53. BUDGET HELPERS
========================================================= */

function currentBudgetMonth() {
  return today().slice(0, 7) + "-01";
}

function budgetForCategory(categoryId, month = currentBudgetMonth()) {
  return state.budgets.find(item =>
    item.budget_month === month &&
    (item.category_id || null) === (categoryId || null)
  );
}

function spendingForCategory(categoryId, month) {
  return getTransactionsByMonth(month.slice(0, 7))
    .filter(item =>
      (item.category_id || null) === (categoryId || null)
    )
    .reduce(
      (sum, item) => sum + transactionValue(item),
      0
    );
}

function spendingForMonth(month) {
  return getTransactionsByMonth(month.slice(0, 7))
    .reduce(
      (sum, item) => sum + transactionValue(item),
      0
    );
}

function budgetAmountIn(budget) {
  if (!budget) return 0;

  return convert(
    budget.budget_amount,
    budget.currency || "GBP",
    currentDisplayCurrency()
  ) ?? 0;
}

/* The overall budget wins. Category budgets are only summed without one. */
function monthBudgetTotal(month) {
  const rows = state.budgets.filter(item =>
    String(item.budget_month || "").startsWith(month.slice(0, 7))
  );

  const overall = rows.find(item => !item.category_id);

  if (overall) return budgetAmountIn(overall);

  return rows.reduce((sum, item) => sum + budgetAmountIn(item), 0);
}

function budgetProgress(spent, budget) {
  if (budget <= 0) return 0;
  return Math.min(100, spent / budget * 100);
}

/* =========================================================
   54. BUDGET PAGE
========================================================= */

function renderBudgets() {
  const content = $("pageContent");

  const month = currentBudgetMonth();
  const monthKey = month.slice(0, 7);

  const budgets = state.budgets.filter(item =>
    String(item.budget_month).slice(0, 7) === monthKey
  );

  const overall = budgets.find(item => !item.category_id);

  const overallAmount = budgetAmountIn(overall);
  const actualSpending = spendingForMonth(month);

  const categoryBudgets = budgets.filter(item => item.category_id);

  const categoryRows = categoryBudgets.map(item => {
    const category = state.categories.find(
      category => category.id === item.category_id
    );

    const spent = spendingForCategory(item.category_id, month);

    return {
      id: item.id,
      categoryId: item.category_id,
      name: category?.name || "Category",
      budget: budgetAmountIn(item),
      spent,
      remaining: budgetAmountIn(item) - spent
    };
  });

  content.innerHTML = `
    ${pageHeading(
      "Monthly budgets",
      `Plan your spending for ${monthLabel(monthKey)}.`
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Overall budget</div>
        <div class="metric-value">
          ${displayAmount(overallAmount)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Actual spending</div>
        <div class="metric-value">
          ${displayAmount(actualSpending)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Remaining</div>
        <div class="metric-value">
          ${displayAmount(overallAmount - actualSpending)}
        </div>
      </div>

    </div>

    <section class="card">

      <div class="card-heading">
        <div>
          <h2>Overall monthly budget</h2>
          <p class="muted">
            Set the total amount you want to spend this month.
          </p>
        </div>
      </div>

      <form id="overallBudgetForm">

        <div class="grid-2">

          <div class="field">
            <label>Monthly budget amount</label>

            <input
              id="overallBudgetAmount"
              type="number"
              min="0"
              step="0.01"
              required
              value="${overall?.budget_amount ?? ""}"
              placeholder="Enter amount"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="overallBudgetCurrency">
              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(overall?.currency || currentDisplayCurrency()) === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

        </div>

        <button class="btn btn-primary" type="submit">
          Save overall budget
        </button>

      </form>

      ${overallAmount > 0 ? `
        <div style="margin-top:22px">

          <div class="summary-row">
            <span>Budget used</span>
            <strong>
              ${budgetProgress(actualSpending, overallAmount).toFixed(1)}%
            </strong>
          </div>

          <div class="progress-track">
            <div
              class="progress-fill"
              style="width:${budgetProgress(actualSpending, overallAmount)}%"
            ></div>
          </div>

        </div>
      ` : ""}

    </section>

    <section class="card">

      <div class="card-heading">
        <div>
          <h2>Category budgets</h2>
          <p class="muted">
            Set individual limits for different spending categories.
          </p>
        </div>

        ${actionButton(
          "+ Add category budget",
          "openCategoryBudgetForm()"
        )}
      </div>

      ${categoryRows.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Category</th>
                <th>Budget</th>
                <th>Spent</th>
                <th>Remaining</th>
                <th>Progress</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              ${categoryRows.map(item => `
                <tr>

                  <td>
                    <strong>${escapeHTML(item.name)}</strong>
                  </td>

                  <td>${displayAmount(item.budget)}</td>

                  <td>${displayAmount(item.spent)}</td>

                  <td>${displayAmount(item.remaining)}</td>

                  <td>
                    <div class="progress-track">
                      <div
                        class="progress-fill"
                        style="width:${budgetProgress(item.spent, item.budget)}%"
                      ></div>
                    </div>

                    <span class="small muted">
                      ${budgetProgress(item.spent, item.budget).toFixed(1)}%
                    </span>
                  </td>

                  <td>
                    <div class="table-actions">

                      <button
                        class="btn btn-small btn-outline"
                        onclick="openCategoryBudgetForm('${item.id}')"
                      >
                        Edit
                      </button>

                      <button
                        class="btn btn-small btn-danger"
                        onclick="deleteBudget('${item.id}')"
                      >
                        Delete
                      </button>

                    </div>
                  </td>

                </tr>
              `).join("")}

            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No category budgets",
        "Add category budgets to monitor individual spending."
      )}

    </section>

    <section class="card">

      <h2>How budgets work</h2>

      <p class="muted">
        Your budget is compared with recorded expenses.
        Moving money into a Jupiter Pot does not count as spending.
      </p>

    </section>
  `;

  $("overallBudgetForm").addEventListener("submit", async event => {
    event.preventDefault();
    await saveOverallBudget();
  });
}

/* =========================================================
   55. SAVE OVERALL BUDGET
========================================================= */

async function saveOverallBudget() {
  const amount = numberValue($("overallBudgetAmount").value);

  if (amount <= 0) {
    toast("Enter a budget amount greater than zero.");
    return;
  }

  const month = currentBudgetMonth();
  const existing = budgetForCategory(null, month);

  const payload = {
    user_id: state.user.id,
    budget_month: month,
    category_id: null,
    budget_amount: amount,
    currency: $("overallBudgetCurrency").value,
    is_user_override: true
  };

  try {
    let result;

    if (existing) {
      result = await db
        .from("budgets")
        .update(payload)
        .eq("id", existing.id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("budgets")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast("Overall budget saved.");

    renderBudgets();

  } catch (error) {
    console.error("Save overall budget error:", error);
    toast(error.message || "Unable to save budget.");
  }
}

/* =========================================================
   56. CATEGORY BUDGET FORM
========================================================= */

function openCategoryBudgetForm(id = null) {
  const existing = id
    ? state.budgets.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Budget not found.");
    return;
  }

  const month = currentBudgetMonth();

  const categories = state.categories.filter(item =>
    item.category_type !== "income"
  );

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit category budget" : "Add category budget",
      "Set a monthly spending limit for a category."
    )}

    <section class="card form-card">

      <form id="categoryBudgetForm">

        <div class="field">
          <label>Category</label>

          <select id="budgetCategory" required>
            <option value="">Choose category</option>

            ${categories.map(category => `
              <option
                value="${category.id}"
                ${existing?.category_id === category.id ? "selected" : ""}
              >
                ${escapeHTML(category.name)}
              </option>
            `).join("")}
          </select>
        </div>

        <div class="grid-2">

          <div class="field">
            <label>Monthly amount</label>

            <input
              id="categoryBudgetAmount"
              type="number"
              min="0.01"
              step="0.01"
              required
              value="${existing?.budget_amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="categoryBudgetCurrency">
              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || currentDisplayCurrency()) === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="categoryBudgetNotes"
            rows="2"
          >${escapeHTML(existing?.notes || "")}</textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('budgets', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save budget
          </button>

        </div>

      </form>

    </section>
  `;

  $("categoryBudgetForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveCategoryBudget(existing?.id || null);
  });
}

/* =========================================================
   57. SAVE CATEGORY BUDGET
========================================================= */

async function saveCategoryBudget(id = null) {
  const categoryId = $("budgetCategory").value;
  const amount = numberValue($("categoryBudgetAmount").value);

  if (!categoryId || amount <= 0) {
    toast("Choose a category and enter a valid amount.");
    return;
  }

  const month = currentBudgetMonth();

  const duplicate = state.budgets.find(item =>
    item.budget_month === month &&
    item.category_id === categoryId &&
    item.id !== id
  );

  if (duplicate) {
    toast("A budget already exists for this category this month.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    budget_month: month,
    category_id: categoryId,
    budget_amount: amount,
    currency: $("categoryBudgetCurrency").value,
    is_user_override: true,
    notes: $("categoryBudgetNotes").value.trim() || null
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("budgets")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("budgets")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Budget updated." : "Budget added.");

    navigate("budgets", false);

  } catch (error) {
    console.error("Save category budget error:", error);
    toast(error.message || "Unable to save category budget.");
  }
}

/* =========================================================
   58. DELETE BUDGET
========================================================= */

async function deleteBudget(id) {
  if (!confirmAction("Delete this category budget?")) {
    return;
  }

  try {
    const result = await db
      .from("budgets")
      .delete()
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Budget deleted.");

    renderBudgets();

  } catch (error) {
    console.error("Delete budget error:", error);
    toast(error.message || "Unable to delete budget.");
  }
}

/* =========================================================
   59. SAVINGS GOALS PAGE
========================================================= */

function renderGoals() {
  const content = $("pageContent");

  const goals = state.goals.filter(item =>
    item.is_active !== false
  );

  const totalTarget = goals.reduce(
    (sum, item) => sum + numberValue(item.target_amount),
    0
  );

  const totalSaved = goals.reduce(
    (sum, item) => sum + numberValue(item.current_amount),
    0
  );

  content.innerHTML = `
    ${pageHeading(
      "Savings goals",
      "Set targets and track how much you have saved.",
      actionButton("+ Create goal", "openGoalForm()")
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Total target</div>
        <div class="metric-value">
          ${displayAmount(totalTarget)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Currently saved</div>
        <div class="metric-value">
          ${displayAmount(totalSaved)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Remaining</div>
        <div class="metric-value">
          ${displayAmount(totalTarget - totalSaved)}
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Your goals</h2>

      ${goals.length ? `
        <div class="goal-grid">

          ${goals.map(goal => {
            const target = numberValue(goal.target_amount);
            const saved = numberValue(goal.current_amount);

            const progress = target > 0
              ? Math.min(100, saved / target * 100)
              : 0;

            return `
              <div class="goal-card">

                <div class="goal-card-top">
                  <h3>${escapeHTML(goal.name)}</h3>
                  ${statusBadge(
                    saved >= target ? "completed" : "active"
                  )}
                </div>

                <div class="metric-value">
                  ${displayAmount(saved, goal.currency)}
                </div>

                <div class="small muted">
                  of ${displayAmount(target, goal.currency)}
                </div>

                <div class="progress-track">
                  <div
                    class="progress-fill"
                    style="width:${progress}%"
                  ></div>
                </div>

                <div class="summary-row">
                  <span>Progress</span>
                  <strong>${progress.toFixed(1)}%</strong>
                </div>

                <div class="summary-row">
                  <span>Target date</span>
                  <strong>
                    ${goal.target_date
                      ? formatDate(goal.target_date)
                      : "Not set"}
                  </strong>
                </div>

                <div class="goal-actions">

                  <button
                    class="btn btn-small btn-primary"
                    onclick="openGoalMovement('${goal.id}')"
                  >
                    Add money
                  </button>

                  <button
                    class="btn btn-small btn-outline"
                    onclick="openGoalForm('${goal.id}')"
                  >
                    Edit
                  </button>

                  <button
                    class="btn btn-small btn-danger"
                    onclick="archiveGoal('${goal.id}')"
                  >
                    Archive
                  </button>

                </div>

              </div>
            `;
          }).join("")}

        </div>
      ` : emptyState(
        "No savings goals yet",
        "Create your first goal and start tracking your progress."
      )}

    </section>
  `;
}

/* =========================================================
   60. SAVINGS GOAL FORM
========================================================= */

function openGoalForm(id = null) {
  const existing = id
    ? state.goals.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Goal not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit savings goal" : "Create savings goal",
      "Choose what you want to save for."
    )}

    <section class="card form-card">

      <form id="goalForm">

        <div class="field">
          <label>Goal name</label>

          <input
            id="goalName"
            required
            value="${escapeHTML(existing?.name || "")}"
            placeholder="e.g. Holiday fund"
          >
        </div>

        <div class="grid-2">

          <div class="field">
            <label>Target amount</label>

            <input
              id="goalTarget"
              type="number"
              min="0.01"
              step="0.01"
              required
              value="${existing?.target_amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="goalCurrency">
              ${["INR", "GBP", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || currentDisplayCurrency()) === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Target date</label>

            <input
              id="goalDate"
              type="date"
              value="${existing?.target_date || ""}"
            >
          </div>

          <div class="field">
            <label>Goal type</label>

            <input
              id="goalType"
              value="${escapeHTML(existing?.goal_type || "")}"
              placeholder="e.g. Travel, emergency"
            >
          </div>

        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="goalNotes"
            rows="3"
          >${escapeHTML(existing?.notes || "")}</textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('goals', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save goal
          </button>

        </div>

      </form>

    </section>
  `;

  $("goalForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveGoal(existing?.id || null);
  });
}

/* =========================================================
   61. SAVE GOAL
========================================================= */

async function saveGoal(id = null) {
  const target = numberValue($("goalTarget").value);

  if (target <= 0) {
    toast("Enter a target greater than zero.");
    return;
  }

  const existing = id
    ? state.goals.find(item => item.id === id)
    : null;

  const payload = {
    user_id: state.user.id,
    name: $("goalName").value.trim(),
    goal_type: $("goalType").value.trim() || null,
    target_amount: target,
    current_amount: existing
      ? numberValue(existing.current_amount)
      : 0,
    currency: $("goalCurrency").value,
    target_date: $("goalDate").value || null,
    is_active: true,
    notes: $("goalNotes").value.trim() || null
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("financial_goals")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("financial_goals")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Goal updated." : "Goal created.");

    navigate("goals", false);

  } catch (error) {
    console.error("Save goal error:", error);
    toast(error.message || "Unable to save goal.");
  }
}

/* =========================================================
   62. GOAL CONTRIBUTION / WITHDRAWAL
========================================================= */

function openGoalMovement(id) {
  const goal = state.goals.find(item => item.id === id);

  if (!goal) {
    toast("Goal not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      "Update savings",
      `Manage money saved towards ${goal.name}.`
    )}

    <section class="card form-card">

      <div class="metric-card">
        <div class="metric-label">Current savings</div>
        <div class="metric-value">
          ${displayAmount(goal.current_amount, goal.currency)}
        </div>
      </div>

      <form id="goalMovementForm">

        <div class="field">
          <label>Action</label>

          <select id="goalMovementType">
            <option value="deposit">Add savings</option>
            <option value="withdrawal">Withdraw savings</option>
          </select>
        </div>

        <div class="field">
          <label>Amount</label>

          <input
            id="goalMovementAmount"
            type="number"
            min="0.01"
            step="0.01"
            required
          >
        </div>

        <div class="field">
          <label>Date</label>

          <input
            id="goalMovementDate"
            type="date"
            value="${today()}"
            required
          >
        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="goalMovementNotes"
            rows="2"
          ></textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('goals', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save
          </button>

        </div>

      </form>

    </section>
  `;

  $("goalMovementForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveGoalMovement(id);
  });
}

async function saveGoalMovement(id) {
  const goal = state.goals.find(item => item.id === id);

  if (!goal) return;

  const amount = numberValue($("goalMovementAmount").value);
  const type = $("goalMovementType").value;

  if (amount <= 0) {
    toast("Enter a valid amount.");
    return;
  }

  const current = numberValue(goal.current_amount);

  if (type === "withdrawal" && amount > current) {
    toast("You cannot withdraw more than the current savings.");
    return;
  }

  const nextAmount = type === "deposit"
    ? current + amount
    : current - amount;

  try {
    const result = await db
      .from("financial_goals")
      .update({
        current_amount: nextAmount
      })
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast(
      type === "deposit"
        ? "Savings contribution recorded."
        : "Savings withdrawal recorded."
    );

    navigate("goals", false);

  } catch (error) {
    console.error("Goal movement error:", error);
    toast(error.message || "Unable to update savings.");
  }
}

/* =========================================================
   63. ARCHIVE GOAL
========================================================= */

async function archiveGoal(id) {
  if (!confirmAction(
    "Archive this goal? It will no longer appear in active goals."
  )) {
    return;
  }

  try {
    const result = await db
      .from("financial_goals")
      .update({ is_active: false })
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Goal archived.");

    renderGoals();

  } catch (error) {
    console.error("Archive goal error:", error);
    toast(error.message || "Unable to archive goal.");
  }
}

/* =========================================================
   64. JUPITER POTS PAGE
========================================================= */

function potBalance(potId) {
  return state.potTransactions
    .filter(item => item.pot_id === potId)
    .reduce((balance, item) => {
      const amount = numberValue(item.amount);

      if (item.transaction_type === "withdrawal") {
        return balance - amount;
      }

      return balance + amount;
    }, 0);
}

const EMERGENCY_POT = /emergency/i;
const LONDON_POT = /london|relocat/i;

function findPot(pattern) {
  return activePots().find(pot => pattern.test(pot.name || ""));
}

async function setPotTarget(pot, amount, currency) {
  const target = convert(amount, currency, pot.currency);

  if (target === null) {
    toast("Pot target not updated: no exchange rate available.");
    return false;
  }

  try {
    const result = await db
      .from("pots")
      .update({ target_amount: Math.round(target * 100) / 100 })
      .eq("id", pot.id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();
    return true;

  } catch (error) {
    console.error("Pot target update error:", error);
    toast(error.message || "Unable to update the pot target.");
    return false;
  }
}

function renderPots() {
  const content = $("pageContent");

  const pots = state.pots.filter(item =>
    item.is_active !== false
  );

  const total = pots.reduce(
    (sum, pot) => sum + (convert(
      potBalance(pot.id), pot.currency, currentDisplayCurrency()
    ) ?? 0),
    0
  );

  content.innerHTML = `
    ${pageHeading(
      "Jupiter Pots",
      "All your funds in one place. Create a pot for anything you are saving for.",
      `<div class="page-heading-actions">
        ${findPot(EMERGENCY_POT) ? "" : actionButton(
          "+ Emergency fund", "openPotForm(null, 'Emergency fund')", "outline"
        )}
        ${findPot(LONDON_POT) ? "" : actionButton(
          "+ London relocation", "openPotForm(null, 'London relocation')", "outline"
        )}
        ${actionButton("+ Create pot", "openPotForm()")}
      </div>`
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Active pots</div>
        <div class="metric-value">${pots.length}</div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Total pot balance</div>
        <div class="metric-value">
          ${displayAmount(total)}
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Your pots</h2>

      ${pots.length ? `
        <div class="goal-grid">

          ${pots.map(pot => {
            const balance = potBalance(pot.id);
            const target = numberValue(pot.target_amount);

            const progress = target > 0
              ? Math.min(100, balance / target * 100)
              : 0;

            return `
              <div class="goal-card">

                <div class="goal-card-top">
                  <h3>${escapeHTML(pot.name)}</h3>
                  ${statusBadge("active")}
                </div>

                <div class="metric-value">
                  ${displayAmount(balance, pot.currency)}
                </div>

                <div class="small muted">
                  ${target > 0
                    ? `Target: ${displayAmount(target, pot.currency)}`
                    : "No target set"}
                </div>

                ${target > 0 ? `
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      style="width:${progress}%"
                    ></div>
                  </div>

                  <div class="small muted">
                    ${progress.toFixed(1)}% complete
                  </div>
                ` : ""}

                <div class="goal-actions">

                  ${EMERGENCY_POT.test(pot.name)
                    ? actionButton("Work out target", "navigate('emergency')", "outline btn-small")
                    : ""}

                  ${LONDON_POT.test(pot.name)
                    ? actionButton("Cost list", "navigate('relocation')", "outline btn-small")
                    : ""}

                  <button
                    class="btn btn-small btn-primary"
                    onclick="openPotMovement('${pot.id}', 'deposit')"
                  >
                    Add money
                  </button>

                  <button
                    class="btn btn-small btn-outline"
                    onclick="openPotMovement('${pot.id}', 'withdrawal')"
                  >
                    Withdraw
                  </button>

                  <button
                    class="btn btn-small btn-outline"
                    onclick="openPotForm('${pot.id}')"
                  >
                    Edit
                  </button>

                  <button
                    class="btn btn-small btn-outline"
                    onclick="openPotHistory('${pot.id}')"
                  >
                    History
                  </button>

                </div>

              </div>
            `;
          }).join("")}

        </div>
      ` : emptyState(
        "No Jupiter Pots yet",
        "Create your first pot to organise your savings."
      )}

    </section>

    ${activeGoals().length ? `
      <section class="card">
        <h2>Older savings goals</h2>
        <p class="muted">
          You have ${activeGoals().length} saved before pots took over. Create a pot for each, then archive the goal.
        </p>
        ${actionButton("Open old goals", "navigate('goals')", "outline")}
      </section>
    ` : ""}

    <section class="card">

      <h2>Important: how pot transfers are recorded</h2>

      <p class="muted">
        When money leaves your bank account and enters a Jupiter Pot,
        it is recorded as a bank transfer. It is not treated as income
        or an expense. Withdrawing money from a pot is also recorded
        as a transfer.
      </p>

    </section>
  `;
}

/* =========================================================
   65. CREATE / EDIT POT FORM
========================================================= */

function openPotForm(id = null, suggestedName = "") {
  const existing = id
    ? state.pots.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Pot not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit pot" : "Create a new pot",
      "Give your savings pot a name and optional target."
    )}

    <section class="card form-card">

      <form id="potForm">

        <div class="field">
          <label>Pot name</label>

          <input
            id="potName"
            required
            value="${escapeHTML(existing?.name || suggestedName)}"
            placeholder="e.g. Emergency savings"
          >
        </div>

        <div class="grid-2">

          <div class="field">
            <label>Target amount (optional)</label>

            <input
              id="potTarget"
              type="number"
              min="0"
              step="0.01"
              value="${existing?.target_amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="potCurrency">
              ${["INR", "GBP", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || "INR") === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Target date (optional)</label>

            <input
              id="potDate"
              type="date"
              value="${existing?.target_date || ""}"
            >
          </div>

        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('pots', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save pot
          </button>

        </div>

      </form>

    </section>
  `;

  $("potForm").addEventListener("submit", async event => {
    event.preventDefault();

    await savePot(existing?.id || null);
  });
}

/* =========================================================
   66. SAVE POT
========================================================= */

async function savePot(id = null) {
  const name = $("potName").value.trim();

  const targetValue = $("potTarget").value;
  const target = targetValue === ""
    ? null
    : numberValue(targetValue);

  if (!name || (target !== null && target < 0)) {
    toast("Enter a valid pot name and target.");
    return;
  }

  const existing = id
    ? state.pots.find(item => item.id === id)
    : null;

  const payload = {
    user_id: state.user.id,
    name,
    target_amount: target,
    currency: $("potCurrency").value,
    target_date: $("potDate").value || null,
    allocated_amount: existing
      ? numberValue(existing.allocated_amount)
      : 0,
    is_active: true
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("pots")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("pots")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    toast(id ? "Pot updated." : "Pot created.");

    navigate("pots", false);

  } catch (error) {
    console.error("Save pot error:", error);
    toast(error.message || "Unable to save pot.");
  }
}

/* =========================================================
   67. POT DEPOSIT / WITHDRAWAL FORM
========================================================= */

function openPotMovement(id, type = "deposit") {
  const pot = state.pots.find(item => item.id === id);

  if (!pot) {
    toast("Pot not found.");
    return;
  }

  const balance = potBalance(id);

  $("pageContent").innerHTML = `
    ${pageHeading(
      type === "deposit" ? "Add money to pot" : "Withdraw from pot",
      pot.name
    )}

    <section class="card form-card">

      <div class="metric-card">
        <div class="metric-label">Current pot balance</div>
        <div class="metric-value">
          ${displayAmount(balance, pot.currency)}
        </div>
      </div>

      <form id="potMovementForm">

        <div class="field">
          <label>Amount</label>

          <input
            id="potMovementAmount"
            type="number"
            min="0.01"
            step="0.01"
            required
          >
        </div>

        <div class="field">
          <label>Date</label>

          <input
            id="potMovementDate"
            type="date"
            value="${today()}"
            required
          >
        </div>

        <div class="field">
          <label>Transfer type</label>

          <select id="potTransferType">

            <option value="true">
              Bank transfer
            </option>

            <option value="false">
              Other pot adjustment
            </option>

          </select>
        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="potMovementNotes"
            rows="2"
          ></textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('pots', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save transfer
          </button>

        </div>

      </form>

    </section>
  `;

  $("potMovementForm").addEventListener("submit", async event => {
    event.preventDefault();

    await savePotMovement(id, type);
  });
}

/* =========================================================
   68. SAVE POT MOVEMENT
========================================================= */

async function savePotMovement(id, type) {
  const pot = state.pots.find(item => item.id === id);

  if (!pot) return;

  const amount = numberValue($("potMovementAmount").value);
  const currentBalance = potBalance(id);

  if (amount <= 0) {
    toast("Enter a valid amount.");
    return;
  }

  if (type === "withdrawal" && amount > currentBalance) {
    toast("You cannot withdraw more than the pot balance.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    pot_id: id,
    transaction_type: type === "deposit" ? "allocation" : type,
    amount,
    currency: pot.currency,
    transaction_date: $("potMovementDate").value,
    is_bank_transfer: $("potTransferType").value === "true",
    notes: $("potMovementNotes").value.trim() || null
  };

  try {
    const result = await db
      .from("pot_transactions")
      .insert(payload);

    if (result.error) throw result.error;

    /*
      Update the pot's allocated_amount to match its
      transaction history. Pot transactions remain separate
      from the main transactions and income tables.
    */

    const updatedBalance = type === "deposit"
      ? currentBalance + amount
      : currentBalance - amount;

    const updateResult = await db
      .from("pots")
      .update({
        allocated_amount: updatedBalance
      })
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (updateResult.error) {
      console.error(
        "Pot balance update error:",
        updateResult.error
      );

      toast(
        "Transfer recorded, but pot balance needs refreshing."
      );
    } else {
      toast(
        type === "deposit"
          ? "Money added to pot."
          : "Pot withdrawal recorded."
      );
    }

    await refreshData();

    navigate("pots", false);

  } catch (error) {
    console.error("Pot movement error:", error);
    toast(error.message || "Unable to record pot transfer.");
  }
}

/* =========================================================
   69. POT TRANSACTION HISTORY
========================================================= */

function openPotHistory(id) {
  const pot = state.pots.find(item => item.id === id);

  if (!pot) {
    toast("Pot not found.");
    return;
  }

  const items = state.potTransactions
    .filter(item => item.pot_id === id)
    .sort((a, b) =>
      String(b.transaction_date).localeCompare(
        String(a.transaction_date)
      )
    );

  $("pageContent").innerHTML = `
    ${pageHeading(
      `${pot.name} — History`,
      "All deposits and withdrawals for this pot."
    )}

    <section class="card">

      <div class="metric-card">
        <div class="metric-label">Current balance</div>
        <div class="metric-value">
          ${displayAmount(potBalance(id), pot.currency)}
        </div>
      </div>

      ${items.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Transfer</th>
                <th>Notes</th>
              </tr>
            </thead>

            <tbody>
              ${items.map(item => `
                <tr>

                  <td>${formatDate(item.transaction_date)}</td>

                  <td>
                    ${escapeHTML(item.transaction_type)}
                  </td>

                  <td>
                    ${displayAmount(item.amount, item.currency)}
                  </td>

                  <td>
                    ${item.is_bank_transfer
                      ? "Bank transfer"
                      : "Other adjustment"}
                  </td>

                  <td>
                    ${escapeHTML(item.notes || "—")}
                  </td>

                </tr>
              `).join("")}
            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No pot activity",
        "Deposits and withdrawals will appear here."
      )}

      <button
        class="btn btn-outline"
        onclick="navigate('pots', false)"
      >
        ← Back to pots
      </button>

    </section>
  `;
}

/* =========================================================
   END OF PART 5
   Continue with PART 6.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 6 OF 8
   Recurring payments, calendar and cash-flow forecast
========================================================= */

/* =========================================================
   70. RECURRING PAYMENT HELPERS
========================================================= */

function frequencyLabel(value) {
  const labels = {
    weekly: "Weekly",
    fortnightly: "Fortnightly",
    monthly: "Monthly",
    quarterly: "Quarterly",
    yearly: "Yearly"
  };

  return labels[String(value || "").toLowerCase()] || value;
}

function advanceRecurringDate(dateString, frequency) {
  const date = new Date(`${dateString}T12:00:00`);

  switch (String(frequency).toLowerCase()) {
    case "weekly":
      date.setDate(date.getDate() + 7);
      break;

    case "fortnightly":
      date.setDate(date.getDate() + 14);
      break;

    case "monthly":
      return addMonths(dateString, 1);

    case "quarterly":
      return addMonths(dateString, 3);

    case "yearly":
      date.setFullYear(date.getFullYear() + 1);
      break;

    default:
      return null;
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function occurrenceStatusLabel(status) {
  const labels = {
    planned: "Planned",
    paid: "Paid",
    received: "Received",
    skipped: "Skipped",
    cancelled: "Cancelled",
    overdue: "Overdue"
  };

  return labels[String(status || "").toLowerCase()] || status;
}

function isOccurrenceOutstanding(item) {
  return ["planned", "overdue"].includes(
    String(item.status || "").toLowerCase()
  );
}

function recurringRuleById(id) {
  return state.recurringRules.find(item => item.id === id);
}

/* =========================================================
   71. GENERATE RECURRING OCCURRENCES
========================================================= */

async function generateRecurringOccurrences() {
  const rules = state.recurringRules.filter(rule =>
    rule.is_active !== false
  );

  const horizon = addMonths(today(), 3);

  let inserted = 0;

  for (const rule of rules) {
    let dueDate = rule.next_due_date || rule.start_date;

    if (!dueDate) continue;

    let iterations = 0;

    while (dueDate <= horizon && iterations < 60) {
      iterations++;

      if (rule.end_date && dueDate > rule.end_date) {
        break;
      }

      const exists = state.recurringOccurrences.some(item =>
        item.recurring_rule_id === rule.id &&
        item.due_date === dueDate
      );

      if (!exists) {
        const result = await db
          .from("recurring_occurrences")
          .insert({
            user_id: state.user.id,
            recurring_rule_id: rule.id,
            due_date: dueDate,
            amount: rule.amount,
            currency: rule.currency,
            status: "planned"
          });

        if (result.error) {
          /*
            A duplicate may be created by another active
            session between the check and insert. Continue
            only for a duplicate-key error.
          */

          if (result.error.code !== "23505") {
            throw result.error;
          }
        } else {
          inserted++;
        }
      }

      const nextDate = advanceRecurringDate(
        dueDate,
        rule.frequency
      );

      if (!nextDate || nextDate <= dueDate) break;

      dueDate = nextDate;
    }
  }

  if (inserted > 0) {
    const refreshed = await db
      .from("recurring_occurrences")
      .select("*")
      .eq("user_id", state.user.id)
      .order("due_date", { ascending: true });

    if (refreshed.error) throw refreshed.error;

    state.recurringOccurrences = refreshed.data || [];
  }

  return inserted;
}

/* =========================================================
   72. RECURRING PAYMENTS PAGE
========================================================= */

function renderRecurring() {
  const content = $("pageContent");

  const rules = [...state.recurringRules].sort((a, b) =>
    String(a.next_due_date).localeCompare(
      String(b.next_due_date)
    )
  );

  const occurrences = [...state.recurringOccurrences]
    .filter(isOccurrenceOutstanding)
    .sort((a, b) =>
      String(a.due_date).localeCompare(String(b.due_date))
    );

  const monthlyCommitment = rules
    .filter(item => item.is_active !== false)
    .reduce((sum, item) => {
      const amount = numberValue(item.amount);

      const frequency = String(item.frequency).toLowerCase();

      const monthly = {
        weekly: amount * 4.333,
        fortnightly: amount * 2.167,
        monthly: amount,
        quarterly: amount / 3,
        yearly: amount / 12
      }[frequency] ?? 0;

      return sum + monthly;
    }, 0);

  content.innerHTML = `
    ${pageHeading(
      "Recurring payments",
      "Manage regular income and expenses.",
      actionButton("+ Add recurring item", "openRecurringForm()")
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Active rules</div>
        <div class="metric-value">
          ${rules.filter(item => item.is_active !== false).length}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Estimated monthly commitments</div>
        <div class="metric-value">
          ${displayAmount(monthlyCommitment)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Upcoming occurrences</div>
        <div class="metric-value">
          ${occurrences.length}
        </div>
      </div>

    </div>

    <section class="card">

      <div class="card-heading">
        <h2>Recurring rules</h2>

        <button
          class="btn btn-outline btn-small"
          onclick="refreshRecurringOccurrences()"
        >
          Refresh upcoming dates
        </button>
      </div>

      ${rules.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Description</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Frequency</th>
                <th>Next due</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              ${rules.map(rule => `
                <tr>

                  <td>
                    <strong>${escapeHTML(rule.description)}</strong>
                  </td>

                  <td>${escapeHTML(rule.rule_type)}</td>

                  <td>
                    ${displayAmount(rule.amount, rule.currency)}
                  </td>

                  <td>
                    ${frequencyLabel(rule.frequency)}
                  </td>

                  <td>
                    ${formatDate(rule.next_due_date)}
                  </td>

                  <td>
                    ${statusBadge(
                      rule.is_active === false ? "inactive" : "active"
                    )}
                  </td>

                  <td>
                    <div class="table-actions">

                      <button
                        class="btn btn-small btn-outline"
                        onclick="openRecurringForm('${rule.id}')"
                      >
                        Edit
                      </button>

                      <button
                        class="btn btn-small btn-danger"
                        onclick="deactivateRecurringRule('${rule.id}')"
                      >
                        Deactivate
                      </button>

                    </div>
                  </td>

                </tr>
              `).join("")}

            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No recurring items",
        "Add regular income or expenses to plan ahead."
      )}

    </section>

    <section class="card">

      <h2>Upcoming occurrences</h2>

      ${occurrences.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Due date</th>
                <th>Description</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              ${occurrences.map(item => {
                const rule = recurringRuleById(item.recurring_rule_id);

                return `
                  <tr>

                    <td>${formatDate(item.due_date)}</td>

                    <td>
                      ${escapeHTML(rule?.description || "Recurring item")}
                    </td>

                    <td>
                      ${displayAmount(item.amount, item.currency)}
                    </td>

                    <td>
                      ${statusBadge(item.status)}
                    </td>

                    <td>
                      <div class="table-actions">

                        <button
                          class="btn btn-small btn-primary"
                          onclick="openOccurrenceForm('${item.id}')"
                        >
                          Update
                        </button>

                      </div>
                    </td>

                  </tr>
                `;
              }).join("")}

            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No upcoming payments",
        "Upcoming occurrences will appear here."
      )}

    </section>
  `;
}

/* =========================================================
   73. ADD / EDIT RECURRING RULE
========================================================= */

function openRecurringForm(id = null) {
  const existing = id
    ? state.recurringRules.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Recurring item not found.");
    return;
  }

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit recurring item" : "Add recurring item",
      "Set up a regular income or expense."
    )}

    <section class="card form-card">

      <form id="recurringForm">

        <div class="field">
          <label>Description</label>

          <input
            id="recurringDescription"
            required
            value="${escapeHTML(existing?.description || "")}"
            placeholder="e.g. Monthly rent"
          >
        </div>

        <div class="grid-2">

          <div class="field">
            <label>Type</label>

            <select id="recurringType">
              <option
                value="expense"
                ${existing?.rule_type !== "income" ? "selected" : ""}
              >
                Expense
              </option>

              <option
                value="income"
                ${existing?.rule_type === "income" ? "selected" : ""}
              >
                Income
              </option>
            </select>
          </div>

          <div class="field">
            <label>Amount</label>

            <input
              id="recurringAmount"
              type="number"
              min="0.01"
              step="0.01"
              required
              value="${existing?.amount ?? ""}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="recurringCurrency">
              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${(existing?.currency || currentDisplayCurrency()) === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Frequency</label>

            <select id="recurringFrequency">
              ${[
                "weekly",
                "fortnightly",
                "monthly",
                "quarterly",
                "yearly"
              ].map(frequency => `
                <option
                  value="${frequency}"
                  ${existing?.frequency === frequency ? "selected" : ""}
                >
                  ${frequencyLabel(frequency)}
                </option>
              `).join("")}
            </select>
          </div>

          <div class="field">
            <label>Start date</label>

            <input
              id="recurringStartDate"
              type="date"
              required
              value="${existing?.start_date || today()}"
            >
          </div>

          <div class="field">
            <label>Next due date</label>

            <input
              id="recurringNextDate"
              type="date"
              required
              value="${existing?.next_due_date || today()}"
            >
          </div>

          <div class="field">
            <label>End date (optional)</label>

            <input
              id="recurringEndDate"
              type="date"
              value="${existing?.end_date || ""}"
            >
          </div>

          <div class="field">
            <label>Category (optional)</label>

            <select id="recurringCategory">
              <option value="">No category</option>

              ${state.categories.map(category => `
                <option
                  value="${category.id}"
                  ${existing?.category_id === category.id ? "selected" : ""}
                >
                  ${escapeHTML(category.name)}
                </option>
              `).join("")}
            </select>
          </div>

        </div>

        <div class="field">
          <label>Payment method (optional)</label>

          <input
            id="recurringPaymentMethod"
            value="${escapeHTML(existing?.payment_method || "")}"
            placeholder="e.g. Bank transfer"
          >
        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="recurringNotes"
            rows="2"
          >${escapeHTML(existing?.notes || "")}</textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('recurring', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save recurring item
          </button>

        </div>

      </form>

    </section>
  `;

  $("recurringForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveRecurringRule(existing?.id || null);
  });
}

/* =========================================================
   74. SAVE RECURRING RULE
========================================================= */

async function saveRecurringRule(id = null) {
  const amount = numberValue($("recurringAmount").value);

  const startDate = $("recurringStartDate").value;
  const nextDate = $("recurringNextDate").value;
  const endDate = $("recurringEndDate").value || null;

  if (amount <= 0 || !startDate || !nextDate) {
    toast("Complete the required fields.");
    return;
  }

  if (nextDate < startDate) {
    toast("The next due date cannot be before the start date.");
    return;
  }

  if (endDate && endDate < nextDate) {
    toast("The end date cannot be before the next due date.");
    return;
  }

  const payload = {
    user_id: state.user.id,
    rule_type: $("recurringType").value,
    description: $("recurringDescription").value.trim(),
    amount,
    currency: $("recurringCurrency").value,
    category_id: $("recurringCategory").value || null,
    payment_method: $("recurringPaymentMethod").value.trim() || null,
    frequency: $("recurringFrequency").value,
    start_date: startDate,
    next_due_date: nextDate,
    end_date: endDate,
    is_active: true,
    notes: $("recurringNotes").value.trim() || null,
    updated_at: new Date().toISOString()
  };

  try {
    let result;

    if (id) {
      result = await db
        .from("recurring_rules")
        .update(payload)
        .eq("id", id)
        .eq("user_id", state.user.id);
    } else {
      result = await db
        .from("recurring_rules")
        .insert(payload);
    }

    if (result.error) throw result.error;

    await refreshData();

    await generateRecurringOccurrences();

    toast(id ? "Recurring item updated." : "Recurring item added.");

    navigate("recurring", false);

  } catch (error) {
    console.error("Save recurring rule error:", error);
    toast(error.message || "Unable to save recurring item.");
  }
}

/* =========================================================
   75. DEACTIVATE RECURRING RULE
========================================================= */

async function deactivateRecurringRule(id) {
  if (!confirmAction(
    "Deactivate this recurring rule? Existing occurrence history will remain."
  )) {
    return;
  }

  try {
    const result = await db
      .from("recurring_rules")
      .update({
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Recurring rule deactivated.");

    renderRecurring();

  } catch (error) {
    console.error("Deactivate recurring rule error:", error);
    toast(error.message || "Unable to deactivate rule.");
  }
}

/* =========================================================
   76. UPDATE OCCURRENCE
========================================================= */

function openOccurrenceForm(id) {
  const occurrence = state.recurringOccurrences.find(
    item => item.id === id
  );

  if (!occurrence) {
    toast("Occurrence not found.");
    return;
  }

  const rule = recurringRuleById(occurrence.recurring_rule_id);

  $("pageContent").innerHTML = `
    ${pageHeading(
      "Update payment",
      rule?.description || "Recurring occurrence"
    )}

    <section class="card form-card">

      <div class="summary-row">
        <span>Due date</span>
        <strong>${formatDate(occurrence.due_date)}</strong>
      </div>

      <div class="summary-row">
        <span>Amount</span>
        <strong>
          ${displayAmount(occurrence.amount, occurrence.currency)}
        </strong>
      </div>

      <form id="occurrenceForm">

        <div class="field">
          <label>Status</label>

          <select id="occurrenceStatus">

            <option value="planned"
              ${occurrence.status === "planned" ? "selected" : ""}
            >
              Planned
            </option>

            <option value="paid"
              ${occurrence.status === "paid" ? "selected" : ""}
            >
              Paid or received
            </option>


            <option value="skipped"
              ${occurrence.status === "skipped" ? "selected" : ""}
            >
              Skipped
            </option>


          </select>
        </div>

        <div class="field">
          <label>Actual date</label>

          <input
            id="occurrenceActualDate"
            type="date"
            value="${occurrence.actual_date || today()}"
          >
        </div>

        <div class="field">
          <label>Notes (optional)</label>

          <textarea
            id="occurrenceNotes"
            rows="2"
          >${escapeHTML(occurrence.notes || "")}</textarea>
        </div>

        <div class="form-actions">

          <button
            type="button"
            class="btn btn-outline"
            onclick="navigate('recurring', false)"
          >
            Cancel
          </button>

          <button
            type="submit"
            class="btn btn-primary"
          >
            Save status
          </button>

        </div>

      </form>

    </section>
  `;

  $("occurrenceForm").addEventListener("submit", async event => {
    event.preventDefault();

    await saveOccurrence(id);
  });
}

async function saveOccurrence(id) {
  const occurrence = state.recurringOccurrences.find(
    item => item.id === id
  );

  if (!occurrence) return;

  const status = $("occurrenceStatus").value;

  const actualDate = $("occurrenceActualDate").value || null;

  const payload = {
    status,
    actual_date: status === "paid"
      ? actualDate
      : null,
    notes: $("occurrenceNotes").value.trim() || null
  };

  try {
    const result = await db
      .from("recurring_occurrences")
      .update(payload)
      .eq("id", id)
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast("Occurrence updated.");

    navigate("recurring", false);

  } catch (error) {
    console.error("Save occurrence error:", error);
    toast(error.message || "Unable to update occurrence.");
  }
}

/* =========================================================
   77. REFRESH UPCOMING OCCURRENCES
========================================================= */

async function refreshRecurringOccurrences() {
  try {
    setLoading(true);

    await refreshData();

    const count = await generateRecurringOccurrences();

    await refreshData();

    toast(
      count
        ? `${count} upcoming occurrence(s) created.`
        : "Upcoming dates are up to date."
    );

    renderRecurring();

  } catch (error) {
    console.error("Refresh recurring error:", error);
    toast(error.message || "Unable to refresh dates.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   78. FINANCIAL CALENDAR HELPERS
========================================================= */

function calendarMonthKey(date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}`;
}

function calendarEventsForMonth(month) {
  const events = [];

  state.recurringOccurrences.forEach(item => {
    if (String(item.due_date).slice(0, 7) !== month) return;

    const rule = recurringRuleById(item.recurring_rule_id);

    events.push({
      date: item.due_date,
      title: rule?.description || "Recurring item",
      amount: numberValue(item.amount),
      currency: item.currency,
      type: rule?.rule_type || "expense",
      status: item.status,
      id: item.id,
      kind: "recurring"
    });
  });

  state.transactions.forEach(item => {
    const date = item.transaction_date;

    if (String(date || "").slice(0, 7) !== month) return;

    events.push({
      date,
      title: item.description || "Expense",
      amount: numberValue(item.amount),
      currency: item.currency,
      type: "expense",
      status: "completed",
      id: item.id,
      kind: "transaction"
    });
  });

  state.income.forEach(item => {
    const date = item.income_date;

    if (String(date || "").slice(0, 7) !== month) return;

    events.push({
      date,
      title: item.description || "Income",
      amount: numberValue(item.amount),
      currency: item.currency,
      type: "income",
      status: "completed",
      id: item.id,
      kind: "income"
    });
  });

  return events.sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
}

/* =========================================================
   79. FINANCIAL CALENDAR PAGE
========================================================= */


function changeCalendarMonth(amount) {
  const current = new Date(`${state.calendarMonth}-01T12:00:00`);

  current.setMonth(current.getMonth() + amount);

  state.calendarMonth = calendarMonthKey(current);

  renderCalendar();
}

/* =========================================================
   80. THREE-MONTH CASH-FLOW FORECAST
========================================================= */

function forecastMonthKeys() {
  const months = [];

  for (let i = 0; i < 3; i++) {
    const date = new Date();

    date.setDate(1);
    date.setMonth(date.getMonth() + i);

    months.push(calendarMonthKey(date));
  }

  return months;
}

function getForecastData() {
  const months = forecastMonthKeys();

  return months.map(month => {
    const actualIncome = state.income
      .filter(item =>
        String(item.income_date || "").slice(0, 7) === month
      )
      .reduce(
        (sum, item) => sum + incomeValue(item),
        0
      );

    const actualExpenses = state.transactions
      .filter(item =>
        String(item.transaction_date || "").slice(0, 7) === month
      )
      .reduce(
        (sum, item) => sum + transactionValue(item),
        0
      );

    const planned = state.recurringOccurrences.filter(item =>
      String(item.due_date || "").slice(0, 7) === month &&
      isOccurrenceOutstanding(item)
    );

    let expectedIncome = 0;
    let expectedExpenses = 0;

    planned.forEach(item => {
      const rule = recurringRuleById(item.recurring_rule_id);

      if (!rule) return;

      const amount = convert(
        numberValue(item.amount),
        item.currency,
        currentDisplayCurrency()
      );

      if (rule.rule_type === "income") {
        expectedIncome += amount;
      } else {
        expectedExpenses += amount;
      }
    });

    return {
      month,
      actualIncome,
      actualExpenses,
      expectedIncome,
      expectedExpenses,
      projectedIncome: actualIncome + expectedIncome,
      projectedExpenses: actualExpenses + expectedExpenses,
      projectedNet:
        actualIncome + expectedIncome -
        actualExpenses - expectedExpenses
    };
  });
}

function renderForecast() {
  const content = $("pageContent");

  const forecast = getForecastData();

  const totalIncome = forecast.reduce(
    (sum, item) => sum + item.projectedIncome,
    0
  );

  const totalExpenses = forecast.reduce(
    (sum, item) => sum + item.projectedExpenses,
    0
  );

  const net = totalIncome - totalExpenses;

  content.innerHTML = `
    ${pageHeading(
      "Cash-flow forecast",
      "A three-month view of expected income and expenses."
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Projected income</div>
        <div class="metric-value">
          ${displayAmount(totalIncome)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Projected expenses</div>
        <div class="metric-value">
          ${displayAmount(totalExpenses)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Projected net cash flow</div>
        <div class="metric-value">
          ${displayAmount(net)}
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Monthly forecast</h2>

      <div class="table-wrap">

        <table>

          <thead>
            <tr>
              <th>Month</th>
              <th>Actual income</th>
              <th>Expected income</th>
              <th>Actual expenses</th>
              <th>Expected expenses</th>
              <th>Projected net</th>
            </tr>
          </thead>

          <tbody>

            ${forecast.map(item => `
              <tr>

                <td>
                  <strong>${monthLabel(item.month)}</strong>
                </td>

                <td>${displayAmount(item.actualIncome)}</td>

                <td>${displayAmount(item.expectedIncome)}</td>

                <td>${displayAmount(item.actualExpenses)}</td>

                <td>${displayAmount(item.expectedExpenses)}</td>

                <td>${displayAmount(item.projectedNet)}</td>

              </tr>
            `).join("")}

          </tbody>

        </table>

      </div>

    </section>

    <section class="card">

      <h2>How to read this forecast</h2>

      <ul>
        <li>Actual figures come from recorded income and expenses.</li>
        <li>Expected figures come from outstanding recurring occurrences.</li>
        <li>Completed or cancelled occurrences are not counted as future payments.</li>
        <li>Unplanned future spending is not included.</li>
      </ul>

      <p class="muted">
        This is a planning estimate, not a guaranteed bank balance.
      </p>

    </section>
  `;
}

/* =========================================================
   END OF PART 6
   Continue with PART 7.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 7 OF 8
   Emergency fund, relocation, warnings, reminders,
   global search and month-to-month comparison
========================================================= */

/* =========================================================
   81. LOCAL PLANNING DATA
========================================================= */

function planningStorageKey(section) {
  return `wealth_journal_${state.user.id}_${section}`;
}

function readPlanningData(section, fallback = {}) {
  try {
    const raw = localStorage.getItem(planningStorageKey(section));
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.warn("Unable to read planning data:", error);
    return fallback;
  }
}

function savePlanningData(section, data) {
  localStorage.setItem(
    planningStorageKey(section),
    JSON.stringify(data)
  );
}

function defaultEmergencyFund() {
  return {
    target_amount: 0,
    current_amount: 0,
    currency: currentDisplayCurrency(),
    monthly_expenses: 0
  };
}

function getEmergencyFund() {
  return {
    ...defaultEmergencyFund(),
    ...readPlanningData("emergency_fund", {})
  };
}

function defaultRelocationPlan() {
  return {
    currency: "GBP",
    target_date: "",
    items: [
      { name: "Flights", estimated: 0, actual: 0 },
      { name: "Initial accommodation", estimated: 0, actual: 0 },
      { name: "Rental deposit", estimated: 0, actual: 0 },
      { name: "First month's rent", estimated: 0, actual: 0 },
      { name: "Local travel", estimated: 0, actual: 0 },
      { name: "Food and essentials", estimated: 0, actual: 0 },
      { name: "Other initial costs", estimated: 0, actual: 0 }
    ]
  };
}

function getRelocationPlan() {
  const saved = readPlanningData("relocation_plan", {});
  const defaults = defaultRelocationPlan();

  return {
    ...defaults,
    ...saved,
    items: Array.isArray(saved.items)
      ? saved.items
      : defaults.items
  };
}

/* =========================================================
   82. EMERGENCY FUND PAGE
========================================================= */

function renderEmergencyFund() {
  const content = $("pageContent");
  const fund = getEmergencyFund();

  const pot = findPot(EMERGENCY_POT);
  const target = numberValue(fund.target_amount);
  const current = pot
    ? convert(potBalance(pot.id), pot.currency, fund.currency) ?? 0
    : 0;
  const monthlyExpenses = numberValue(fund.monthly_expenses);

  const remaining = Math.max(0, target - current);

  const progress = target > 0
    ? Math.min(100, (current / target) * 100)
    : 0;

  const monthsCovered = monthlyExpenses > 0
    ? current / monthlyExpenses
    : 0;

  content.innerHTML = `
    ${pageHeading(
      "Emergency fund target",
      pot
        ? `Saving this sets the target on your "${pot.name}" pot.`
        : "Create an Emergency fund pot to track savings against this target."
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Current savings</div>
        <div class="metric-value">
          ${displayAmount(current, fund.currency)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Target amount</div>
        <div class="metric-value">
          ${displayAmount(target, fund.currency)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Monthly expense coverage</div>
        <div class="metric-value">
          ${monthsCovered.toFixed(1)} months
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Progress</h2>

      <div class="progress-track">
        <div
          class="progress-fill"
          style="width:${progress}%"
        ></div>
      </div>

      <div class="progress-label">
        ${progress.toFixed(1)}% completed
      </div>

      <p class="muted">
        ${remaining > 0
          ? `${displayAmount(remaining, fund.currency)} remaining to reach your target.`
          : "Your emergency fund target has been reached."}
      </p>

    </section>

    <section class="card form-card">

      <h2>Emergency fund settings</h2>

      <form id="emergencyFundForm">

        <div class="grid-2">

          <div class="field">
            <label>Target amount</label>

            <input
              id="emergencyTarget"
              type="number"
              min="0"
              step="0.01"
              value="${target}"
              required
            >
          </div>

          <div class="field">
            <label>Monthly essential expenses</label>

            <input
              id="emergencyMonthlyExpenses"
              type="number"
              min="0"
              step="0.01"
              value="${monthlyExpenses}"
            >
          </div>

          <div class="field">
            <label>Currency</label>

            <select id="emergencyCurrency">
              ${["GBP", "INR", "USD", "EUR"].map(currency => `
                <option
                  value="${currency}"
                  ${fund.currency === currency ? "selected" : ""}
                >
                  ${currency}
                </option>
              `).join("")}
            </select>
          </div>

        </div>

        <button type="submit" class="btn btn-primary">
          Save emergency fund
        </button>

      </form>

    </section>

    <section class="card">

      <h2>Suggested coverage guide</h2>

      <p>
        A common planning approach is to work towards
        3–6 months of essential living expenses.
      </p>

      <p class="muted">
        This is a planning guide, not a requirement.
      </p>

    </section>
  `;

  $("emergencyFundForm").addEventListener("submit", async event => {
    event.preventDefault();

    const data = {
      target_amount: numberValue($("emergencyTarget").value),
      monthly_expenses: numberValue(
        $("emergencyMonthlyExpenses").value
      ),
      currency: $("emergencyCurrency").value
    };

    if (
      data.target_amount < 0 ||
      data.monthly_expenses < 0
    ) {
      toast("Amounts cannot be negative.");
      return;
    }

    savePlanningData("emergency_fund", data);

    if (pot && data.target_amount > 0 &&
        !(await setPotTarget(pot, data.target_amount, data.currency))) {
      return;
    }

    toast("Emergency fund target saved.");

    renderEmergencyFund();
  });
}

/* =========================================================
   83. LONDON RELOCATION PLANNER
========================================================= */

function relocationTotals(plan) {
  return plan.items.reduce((totals, item) => {
    totals.estimated += numberValue(item.estimated);
    totals.actual += numberValue(item.actual);
    return totals;
  }, {
    estimated: 0,
    actual: 0
  });
}

function renderRelocation() {
  const content = $("pageContent");
  const plan = getRelocationPlan();
  const totals = relocationTotals(plan);

  const remaining = Math.max(
    0,
    totals.estimated - totals.actual
  );

  const progress = totals.estimated > 0
    ? Math.min(100, totals.actual / totals.estimated * 100)
    : 0;

  content.innerHTML = `
    ${pageHeading(
      "London relocation planner",
      "Estimate your moving costs. Saving sets the total as your London pot target."
    )}

    <div class="metrics-grid">

      <div class="metric-card">
        <div class="metric-label">Estimated total</div>
        <div class="metric-value">
          ${displayAmount(totals.estimated, plan.currency)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Actual costs</div>
        <div class="metric-value">
          ${displayAmount(totals.actual, plan.currency)}
        </div>
      </div>

      <div class="metric-card">
        <div class="metric-label">Estimated remaining</div>
        <div class="metric-value">
          ${displayAmount(remaining, plan.currency)}
        </div>
      </div>

    </div>

    <section class="card">

      <h2>Relocation progress</h2>

      <div class="progress-track">
        <div
          class="progress-fill"
          style="width:${progress}%"
        ></div>
      </div>

      <div class="progress-label">
        ${progress.toFixed(1)}% of estimated costs recorded as actual
      </div>

    </section>

    <section class="card form-card">

      <h2>Plan details</h2>

      <div class="grid-2">

        <div class="field">
          <label>Planning currency</label>

          <select id="relocationCurrency">
            ${["GBP", "INR", "USD", "EUR"].map(currency => `
              <option
                value="${currency}"
                ${plan.currency === currency ? "selected" : ""}
              >
                ${currency}
              </option>
            `).join("")}
          </select>
        </div>

        <div class="field">
          <label>Target relocation date</label>

          <input
            id="relocationDate"
            type="date"
            value="${plan.target_date || ""}"
          >
        </div>

      </div>

    </section>

    <section class="card">

      <div class="card-heading">
        <h2>Relocation cost estimates</h2>

        <button
          class="btn btn-outline btn-small"
          onclick="addRelocationItem()"
        >
          + Add cost
        </button>
      </div>

      <div class="table-wrap">

        <table>

          <thead>
            <tr>
              <th>Cost item</th>
              <th>Estimated</th>
              <th>Actual</th>
              <th>Difference</th>
              <th></th>
            </tr>
          </thead>

          <tbody>

            ${plan.items.map((item, index) => {
              const difference =
                numberValue(item.actual) -
                numberValue(item.estimated);

              return `
                <tr>

                  <td>
                    <input
                      class="relocation-name"
                      data-index="${index}"
                      value="${escapeHTML(item.name)}"
                    >
                  </td>

                  <td>
                    <input
                      class="relocation-estimated"
                      data-index="${index}"
                      type="number"
                      min="0"
                      step="0.01"
                      value="${numberValue(item.estimated)}"
                    >
                  </td>

                  <td>
                    <input
                      class="relocation-actual"
                      data-index="${index}"
                      type="number"
                      min="0"
                      step="0.01"
                      value="${numberValue(item.actual)}"
                    >
                  </td>

                  <td>
                    ${displayAmount(difference, plan.currency)}
                  </td>

                  <td>
                    <button
                      class="btn btn-small btn-danger"
                      onclick="removeRelocationItem(${index})"
                    >
                      Remove
                    </button>
                  </td>

                </tr>
              `;
            }).join("")}

          </tbody>

        </table>

      </div>

      <div class="form-actions">

        <button
          class="btn btn-primary"
          onclick="saveRelocationPlan()"
        >
          Save relocation plan
        </button>

      </div>

    </section>
  `;
}

function collectRelocationForm() {
  const plan = getRelocationPlan();

  const names = [...document.querySelectorAll(".relocation-name")];
  const estimated = [...document.querySelectorAll(".relocation-estimated")];
  const actual = [...document.querySelectorAll(".relocation-actual")];

  const items = names.map((input, index) => ({
    name: input.value.trim() || "Other cost",
    estimated: numberValue(estimated[index]?.value),
    actual: numberValue(actual[index]?.value)
  }));

  return {
    currency: $("relocationCurrency").value,
    target_date: $("relocationDate").value || "",
    items
  };
}

function addRelocationItem() {
  const plan = collectRelocationForm();

  plan.items.push({
    name: "New cost",
    estimated: 0,
    actual: 0
  });

  savePlanningData("relocation_plan", plan);

  renderRelocation();
}

function removeRelocationItem(index) {
  const plan = collectRelocationForm();

  plan.items.splice(index, 1);

  savePlanningData("relocation_plan", plan);

  renderRelocation();
}

async function saveRelocationPlan() {
  const plan = collectRelocationForm();

  if (plan.items.some(item =>
    item.estimated < 0 || item.actual < 0
  )) {
    toast("Cost amounts cannot be negative.");
    return;
  }

  savePlanningData("relocation_plan", plan);

  const pot = findPot(LONDON_POT);
  const estimate = relocationTotals(plan).estimated;

  if (pot && estimate > 0 &&
      !(await setPotTarget(pot, estimate, plan.currency))) {
    return;
  }

  toast("Relocation plan saved.");

  renderRelocation();
}

/* =========================================================
   84. BUDGET WARNING PREFERENCES
========================================================= */

function getWarningSettings() {
  return {
    threshold: 80,
    ...readPlanningData("warning_settings", {})
  };
}

function budgetWarnings() {
  const warnings = [];
  const settings = getWarningSettings();
  const threshold = numberValue(settings.threshold) || 80;

  const currentMonth = monthStart(today());

  const budgets = state.budgets.filter(item =>
    item.budget_month === currentMonth
  );

  budgets.forEach(budget => {
    const spent = state.transactions
      .filter(transaction => {
        if (
          String(transaction.transaction_date || "").slice(0, 7) !==
          currentMonth.slice(0, 7)
        ) {
          return false;
        }

        if (budget.category_id) {
          return transaction.category_id === budget.category_id;
        }

        return true;
      })
      .reduce((sum, item) => sum + transactionValue(item), 0);

    const budgetAmount = budgetAmountIn(budget);

    if (budgetAmount <= 0) return;

    const percentage = spent / budgetAmount * 100;

    if (percentage >= 100) {
      warnings.push({
        level: "exceeded",
        title: budget.category_id
          ? `${categoryName(budget.category_id)} budget exceeded`
          : "Overall monthly budget exceeded",
        description:
          `${percentage.toFixed(0)}% of this budget has been used.`,
        percentage
      });
    } else if (percentage >= threshold) {
      warnings.push({
        level: "warning",
        title: budget.category_id
          ? `${categoryName(budget.category_id)} budget nearing limit`
          : "Overall monthly budget nearing limit",
        description:
          `${percentage.toFixed(0)}% of this budget has been used.`,
        percentage
      });
    }
  });

  return warnings;
}

/* =========================================================
   85. IN-APP PAYMENT REMINDERS
========================================================= */

function getPaymentReminders() {
  const reminders = [];

  state.recurringOccurrences
    .filter(isOccurrenceOutstanding)
    .forEach(item => {
      const rule = recurringRuleById(item.recurring_rule_id);

      if (!rule) return;

      const daysAway = Math.round(
        (new Date(`${item.due_date}T12:00:00`) -
         new Date(`${today()}T12:00:00`)) / 86400000
      );

      if (daysAway > 7) return;

      reminders.push({
        id: item.id,
        title: rule.description,
        date: item.due_date,
        amount: item.amount,
        currency: item.currency,
        type: rule.rule_type,
        status: daysAway < 0 ? "overdue" : "upcoming",
        daysAway
      });
    });

  return reminders.sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
}

function renderWarnings() {
  const content = $("pageContent");

  const warnings = budgetWarnings();
  const reminders = getPaymentReminders();

  const settings = getWarningSettings();

  content.innerHTML = `
    ${pageHeading(
      "Warnings and reminders",
      "Keep an eye on budget limits and upcoming payments."
    )}

    <section class="card form-card">

      <h2>Budget warning threshold</h2>

      <form id="warningSettingsForm">

        <div class="field">
          <label>Show a warning when a budget reaches (%)</label>

          <input
            id="warningThreshold"
            type="number"
            min="1"
            max="99"
            value="${settings.threshold}"
            required
          >
        </div>

        <button type="submit" class="btn btn-primary">
          Save threshold
        </button>

      </form>

    </section>

    <section class="card">

      <h2>Budget warnings</h2>

      ${warnings.length ? warnings.map(item => `
        <div class="notice ${item.level === "exceeded" ? "notice-danger" : "notice-warning"}">

          <strong>${escapeHTML(item.title)}</strong>

          <p>${escapeHTML(item.description)}</p>

        </div>
      `).join("") : emptyState(
        "No budget warnings",
        "Your budgets are currently below the warning threshold."
      )}

    </section>

    <section class="card">

      <h2>Payment reminders</h2>

      ${reminders.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Date</th>
                <th>Payment</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>

              ${reminders.map(item => `
                <tr>

                  <td>${formatDate(item.date)}</td>

                  <td>${escapeHTML(item.title)}</td>

                  <td>${escapeHTML(item.type)}</td>

                  <td>
                    ${displayAmount(item.amount, item.currency)}
                  </td>

                  <td>
                    ${statusBadge(item.status)}
                  </td>

                </tr>
              `).join("")}

            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No payment reminders",
        "Payments due within the next seven days will appear here."
      )}

      <p class="muted">
        Reminders are shown inside this app. No email or push notifications are sent.
      </p>

    </section>
  `;

  $("warningSettingsForm").addEventListener("submit", event => {
    event.preventDefault();

    const threshold = numberValue(
      $("warningThreshold").value
    );

    if (threshold < 1 || threshold > 99) {
      toast("Choose a threshold between 1 and 99.");
      return;
    }

    savePlanningData("warning_settings", { threshold });

    toast("Warning threshold saved.");

    renderWarnings();
  });
}

/* =========================================================
   86. GLOBAL SEARCH
========================================================= */

function searchRecords(query) {
  const term = String(query || "").trim().toLowerCase();

  if (!term) return [];

  const results = [];

  const addResult = (type, id, title, description, date, amount) => {
    const combined = [
      type,
      title,
      description,
      date,
      amount
    ].join(" ").toLowerCase();

    if (combined.includes(term)) {
      results.push({
        type,
        id,
        title,
        description,
        date,
        amount
      });
    }
  };

  state.transactions.forEach(item => {
    addResult(
      "Expense",
      item.id,
      item.description || "Expense",
      categoryName(item.category_id),
      item.transaction_date,
      item.amount
    );
  });

  state.income.forEach(item => {
    addResult(
      "Income",
      item.id,
      item.description || "Income",
      item.notes || "",
      item.income_date,
      item.amount
    );
  });

  state.subscriptions.forEach(item => {
    addResult(
      "Subscription",
      item.id,
      item.name || item.description || "Subscription",
      item.frequency || "",
      item.next_payment_date,
      item.amount
    );
  });

  state.categories.forEach(item => {
    addResult(
      "Category",
      item.id,
      item.name,
      item.type || "",
      "",
      ""
    );
  });

  state.pots.forEach(item => {
    addResult(
      "Jupiter Pot",
      item.id,
      item.name,
      item.currency || "",
      item.target_date || "",
      item.target_amount || ""
    );
  });

  state.goals.forEach(item => {
    addResult(
      "Savings Goal",
      item.id,
      item.name,
      item.goal_type || "",
      item.target_date || "",
      item.target_amount
    );
  });

  state.recurringRules.forEach(item => {
    addResult(
      "Recurring",
      item.id,
      item.description,
      item.rule_type,
      item.next_due_date,
      item.amount
    );
  });

  return results;
}

function renderSearch() {
  const content = $("pageContent");

  content.innerHTML = `
    ${pageHeading(
      "Search",
      "Find transactions, income, categories and plans."
    )}

    <section class="card">

      <div class="field">
        <label>Search your records</label>

        <input
          id="globalSearchInput"
          placeholder="Search by name, category, date or amount..."
          autocomplete="off"
        >
      </div>

      <div id="globalSearchResults">
        <p class="muted">
          Start typing to search your records.
        </p>
      </div>

    </section>
  `;

  $("globalSearchInput").addEventListener("input", event => {
    renderSearchResults(event.target.value);
  });
}

function renderSearchResults(query) {
  const target = $("globalSearchResults");

  if (!target) return;

  const results = searchRecords(query);

  if (!String(query || "").trim()) {
    target.innerHTML = `
      <p class="muted">Start typing to search your records.</p>
    `;
    return;
  }

  if (!results.length) {
    target.innerHTML = emptyState(
      "No matching records",
      "Try a different search term."
    );
    return;
  }

  target.innerHTML = `
    <div class="table-wrap">

      <table>

        <thead>
          <tr>
            <th>Type</th>
            <th>Name</th>
            <th>Details</th>
            <th>Date</th>
            <th>Amount</th>
          </tr>
        </thead>

        <tbody>

          ${results.map(item => `
            <tr>

              <td>${escapeHTML(item.type)}</td>

              <td><strong>${escapeHTML(item.title)}</strong></td>

              <td>${escapeHTML(item.description || "—")}</td>

              <td>${item.date ? formatDate(item.date) : "—"}</td>

              <td>
                ${item.amount === "" || item.amount == null
                  ? "—"
                  : escapeHTML(String(item.amount))}
              </td>

            </tr>
          `).join("")}

        </tbody>

      </table>

    </div>

    <p class="muted">
      ${results.length} matching record(s)
    </p>
  `;
}

/* =========================================================
   87. MONTH-TO-MONTH COMPARISON
========================================================= */

function monthComparisonData(monthA, monthB) {
  const getMonthRecords = month => {
    const transactions = state.transactions.filter(item =>
      String(item.transaction_date || "").slice(0, 7) === month
    );

    const income = state.income.filter(item =>
      String(item.income_date || "").slice(0, 7) === month
    );

    return {
      income: income.reduce(
        (sum, item) => sum + incomeValue(item),
        0
      ),

      expenses: transactions.reduce(
        (sum, item) => sum + transactionValue(item),
        0
      ),

      transactions
    };
  };

  return {
    a: getMonthRecords(monthA),
    b: getMonthRecords(monthB)
  };
}

function comparisonChange(first, second) {
  if (first === 0) {
    return second === 0 ? "No change" : "New activity";
  }

  const percentage = ((second - first) / Math.abs(first)) * 100;

  return `${percentage > 0 ? "+" : ""}${percentage.toFixed(1)}%`;
}

function categoryComparison(monthA, monthB) {
  const categories = new Set([
    ...state.transactions
      .filter(item =>
        String(item.transaction_date || "").slice(0, 7) === monthA ||
        String(item.transaction_date || "").slice(0, 7) === monthB
      )
      .map(item => item.category_id || "uncategorised")
  ]);

  return [...categories].map(categoryId => {
    const getTotal = month => state.transactions
      .filter(item =>
        String(item.transaction_date || "").slice(0, 7) === month &&
        (item.category_id || "uncategorised") === categoryId
      )
      .reduce(
        (sum, item) => sum + transactionValue(item),
        0
      );

    return {
      name: categoryId === "uncategorised"
        ? "Uncategorised"
        : categoryName(categoryId),
      first: getTotal(monthA),
      second: getTotal(monthB)
    };
  }).sort((a, b) =>
    (b.first + b.second) - (a.first + a.second)
  );
}

function renderComparison() {
  const content = $("pageContent");

  const current = calendarMonthKey(new Date());

  const previousDate = new Date(`${current}-01T12:00:00`);
  previousDate.setMonth(previousDate.getMonth() - 1);

  const previous = calendarMonthKey(previousDate);

  content.innerHTML = `
    ${pageHeading(
      "Month-to-month comparison",
      "Compare your income, spending and savings between two months."
    )}

    <section class="card">

      <div class="grid-2">

        <div class="field">
          <label>First month</label>

          <input
            type="month"
            id="comparisonMonthA"
            value="${previous}"
          >
        </div>

        <div class="field">
          <label>Second month</label>

          <input
            type="month"
            id="comparisonMonthB"
            value="${current}"
          >
        </div>

      </div>

      <button
        class="btn btn-primary"
        onclick="updateComparison()"
      >
        Compare months
      </button>

    </section>

    <div id="comparisonResults"></div>
  `;

  updateComparison();
}

function updateComparison() {
  const monthA = $("comparisonMonthA")?.value;
  const monthB = $("comparisonMonthB")?.value;

  const target = $("comparisonResults");

  if (!target || !monthA || !monthB) return;

  if (monthA === monthB) {
    target.innerHTML = `
      <p class="muted">Choose two different months to compare.</p>
    `;
    return;
  }

  const data = monthComparisonData(monthA, monthB);

  const categories = categoryComparison(monthA, monthB);

  const firstNet = data.a.income - data.a.expenses;
  const secondNet = data.b.income - data.b.expenses;

  const rows = [
    {
      label: "Income",
      first: data.a.income,
      second: data.b.income
    },
    {
      label: "Expenses",
      first: data.a.expenses,
      second: data.b.expenses
    },
    {
      label: "Net savings",
      first: firstNet,
      second: secondNet
    }
  ];

  target.innerHTML = `
    <section class="card">

      <h2>Overall comparison</h2>

      <div class="table-wrap">

        <table>

          <thead>
            <tr>
              <th>Measure</th>
              <th>${monthLabel(monthA)}</th>
              <th>${monthLabel(monthB)}</th>
              <th>Change</th>
            </tr>
          </thead>

          <tbody>

            ${rows.map(row => `
              <tr>

                <td><strong>${row.label}</strong></td>

                <td>${displayAmount(row.first)}</td>

                <td>${displayAmount(row.second)}</td>

                <td>${comparisonChange(row.first, row.second)}</td>

              </tr>
            `).join("")}

          </tbody>

        </table>

      </div>

    </section>

    <section class="card">

      <h2>Category spending comparison</h2>

      ${categories.length ? `
        <div class="table-wrap">

          <table>

            <thead>
              <tr>
                <th>Category</th>
                <th>${monthLabel(monthA)}</th>
                <th>${monthLabel(monthB)}</th>
                <th>Change</th>
              </tr>
            </thead>

            <tbody>

              ${categories.map(item => `
                <tr>

                  <td>${escapeHTML(item.name)}</td>

                  <td>${displayAmount(item.first)}</td>

                  <td>${displayAmount(item.second)}</td>

                  <td>${comparisonChange(item.first, item.second)}</td>

                </tr>
              `).join("")}

            </tbody>

          </table>

        </div>
      ` : emptyState(
        "No category spending",
        "There are no transactions in these months."
      )}

    </section>

    <section class="card">

      <h2>Transaction activity</h2>

      <div class="metrics-grid">

        <div class="metric-card">
          <div class="metric-label">${monthLabel(monthA)}</div>
          <div class="metric-value">${data.a.transactions.length}</div>
          <div class="metric-subtitle">Expense records</div>
        </div>

        <div class="metric-card">
          <div class="metric-label">${monthLabel(monthB)}</div>
          <div class="metric-value">${data.b.transactions.length}</div>
          <div class="metric-subtitle">Expense records</div>
        </div>

      </div>

    </section>
  `;
}

/* =========================================================
   END OF PART 7
   Continue with PART 8.
========================================================= */

/* =========================================================
   WEALTH JOURNAL
   COMBINED VERSION 2 + VERSION 3

   PART 8 OF 8
   Backup, restore, data management, settings and integration
========================================================= */

/* =========================================================
   88. BACKUP TABLE CONFIGURATION
========================================================= */

const BACKUP_TABLES = [
  "app_settings",
  "categories",
  "transactions",
  "income_entries",
  "subscriptions",
  "forex_refunds",
  "exchange_rates",
  "budgets",
  "financial_goals",
  "pots",
  "pot_transactions",
  "recurring_rules",
  "recurring_occurrences"
];

function getLocalPlanningBackup() {
  const sections = [
    "emergency_fund",
    "relocation_plan",
    "warning_settings"
  ];

  const result = {};

  sections.forEach(section => {
    result[section] = readPlanningData(section, null);
  });

  return result;
}

function createBackupObject() {
  const backup = {
    application: "Wealth Journal",
    backup_version: 1,
    created_at: new Date().toISOString(),
    user_id: state.user.id,
    tables: {},
    local_planning: getLocalPlanningBackup()
  };

  BACKUP_TABLES.forEach(table => {
    backup.tables[table] = state[table] || [];
  });

  return backup;
}

async function createFreshBackupObject() {
  const backup = {
    application: "Wealth Journal",
    backup_version: 1,
    created_at: new Date().toISOString(),
    user_id: state.user.id,
    tables: {},
    local_planning: getLocalPlanningBackup()
  };

  for (const table of BACKUP_TABLES) {
    const result = await db
      .from(table)
      .select("*")
      .eq("user_id", state.user.id);

    if (result.error) {
      throw new Error(
        `Could not back up ${table}: ${result.error.message}`
      );
    }

    backup.tables[table] = result.data || [];
  }

  return backup;
}

/* =========================================================
   89. DOWNLOAD JSON BACKUP
========================================================= */

async function downloadFullBackup() {
  try {
    setLoading(true);

    const backup = await createFreshBackupObject();

    const blob = new Blob(
      [JSON.stringify(backup, null, 2)],
      { type: "application/json" }
    );

    const filename =
      `wealth-journal-backup-${today()}.json`;

    downloadBlob(blob, filename);

    toast("Backup downloaded successfully.");

  } catch (error) {
    console.error("Backup error:", error);
    toast(error.message || "Unable to create backup.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   90. EXCEL EXPORT
========================================================= */

async function downloadExcelBackup() {
  if (!window.XLSX) {
    toast("Excel export library is not available.");
    return;
  }

  try {
    setLoading(true);

    const backup = await createFreshBackupObject();

    const workbook = XLSX.utils.book_new();

    Object.entries(backup.tables).forEach(([table, records]) => {
      const safeRecords = records.length
        ? records
        : [{ Information: "No records" }];

      const worksheet = XLSX.utils.json_to_sheet(safeRecords);

      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        table.slice(0, 31)
      );
    });

    const planningSheet = XLSX.utils.json_to_sheet([
      {
        section: "Emergency fund",
        data: JSON.stringify(
          backup.local_planning.emergency_fund || {}
        )
      },
      {
        section: "Relocation plan",
        data: JSON.stringify(
          backup.local_planning.relocation_plan || {}
        )
      },
      {
        section: "Warning settings",
        data: JSON.stringify(
          backup.local_planning.warning_settings || {}
        )
      }
    ]);

    XLSX.utils.book_append_sheet(
      workbook,
      planningSheet,
      "Local planning"
    );

    XLSX.writeFile(
      workbook,
      `wealth-journal-excel-${today()}.xlsx`
    );

    toast("Excel backup downloaded.");

  } catch (error) {
    console.error("Excel backup error:", error);
    toast(error.message || "Unable to export Excel backup.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   91. VALIDATE AND RESTORE BACKUP
========================================================= */

function validateBackupObject(backup) {
  if (!backup || typeof backup !== "object") {
    throw new Error("This is not a valid backup file.");
  }

  if (backup.application !== "Wealth Journal") {
    throw new Error("This backup is not from Wealth Journal.");
  }

  if (backup.user_id !== state.user.id) {
    throw new Error(
      "This backup belongs to a different account. Restore cancelled."
    );
  }

  if (!backup.tables || typeof backup.tables !== "object") {
    throw new Error("The backup does not contain financial records.");
  }

  BACKUP_TABLES.forEach(table => {
    if (
      backup.tables[table] !== undefined &&
      !Array.isArray(backup.tables[table])
    ) {
      throw new Error(`Invalid backup data for ${table}.`);
    }

    (backup.tables[table] || []).forEach(record => {
      if (record.user_id !== state.user.id) {
        throw new Error(
          `The ${table} backup contains a record from another account.`
        );
      }
    });
  });

  return true;
}

async function restoreBackupFile(file) {
  if (!file) return;

  try {
    setLoading(true);

    const textContent = await file.text();

    const backup = JSON.parse(textContent);

    validateBackupObject(backup);

    const recordCount = BACKUP_TABLES.reduce(
      (sum, table) =>
        sum + (backup.tables[table] || []).length,
      0
    );

    if (!confirmAction(
      `This backup contains ${recordCount} financial records. ` +
      "Restore will add records to your account. Existing records " +
      "will not be automatically deleted. Continue?"
    )) {
      return;
    }

    /*
      Restore parent records before dependent records.
      Each insert is restricted to the signed-in user.
    */

    const restoreOrder = [
      "app_settings",
      "categories",
      "transactions",
      "income_entries",
      "subscriptions",
      "forex_refunds",
      "exchange_rates",
      "budgets",
      "financial_goals",
      "pots",
      "pot_transactions",
      "recurring_rules",
      "recurring_occurrences"
    ];

    for (const table of restoreOrder) {
      const records = backup.tables[table] || [];

      if (!records.length) continue;

      const safeRecords = records.map(record => ({
        ...record,
        user_id: state.user.id
      }));

      const result = await db
        .from(table)
        .upsert(safeRecords);

      if (result.error) {
        throw new Error(
          `Restore stopped at ${table}: ${result.error.message}`
        );
      }
    }

    const local = backup.local_planning || {};

    [
      "emergency_fund",
      "relocation_plan",
      "warning_settings"
    ].forEach(section => {
      if (local[section] !== undefined && local[section] !== null) {
        savePlanningData(section, local[section]);
      }
    });

    await refreshData();

    toast("Backup restored successfully.");

    navigate("dashboard", false);

  } catch (error) {
    console.error("Restore error:", error);
    toast(error.message || "Unable to restore backup.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   92. DATA MANAGEMENT PAGE
========================================================= */

function renderDataManagement() {
  const content = $("pageContent");

  const counts = [
    ["Transactions", state.transactions.length],
    ["Income records", state.income.length],
    ["Subscriptions", state.subscriptions.length],
    ["Budgets", state.budgets.length],
    ["Savings goals", state.goals.length],
    ["Jupiter Pots", state.pots.length],
    ["Recurring rules", state.recurringRules.length],
    ["Recurring occurrences", state.recurringOccurrences.length]
  ];

  content.innerHTML = `
    ${pageHeading(
      "Backup and data",
      "Back up, restore or clear your financial records."
    )}

    <section class="card">

      <h2>Your current records</h2>

      <div class="table-wrap">

        <table>

          <thead>
            <tr>
              <th>Record type</th>
              <th>Number of records</th>
            </tr>
          </thead>

          <tbody>

            ${counts.map(item => `
              <tr>
                <td>${item[0]}</td>
                <td>${item[1]}</td>
              </tr>
            `).join("")}

          </tbody>

        </table>

      </div>

    </section>

    <section class="card">

      <h2>Backup your data</h2>

      <p>
        Download a full JSON backup containing your financial
        records and planning settings.
      </p>

      <button
        class="btn btn-primary"
        onclick="downloadFullBackup()"
      >
        Download full backup
      </button>

      <div class="spacer-small"></div>

      <p>
        You can also download your records in Excel format.
      </p>

      <button
        class="btn btn-outline"
        onclick="downloadExcelBackup()"
      >
        Download Excel backup
      </button>

    </section>

    <section class="card">

      <h2>Restore a backup</h2>

      <p>
        Choose a Wealth Journal JSON backup belonging to this account.
        Restoring adds or updates matching records. It does not
        automatically delete your existing records.
      </p>

      <div class="field">
        <label>Select backup file</label>

        <input
          id="restoreBackupFile"
          type="file"
          accept=".json,application/json"
        >
      </div>

      <button
        class="btn btn-primary"
        onclick="handleRestoreBackup()"
      >
        Restore backup
      </button>

    </section>

    <section class="card">

      <h2>Clear selected financial records</h2>

      <p>
        This permanently deletes the selected records from your account.
        Download a backup first if you may need them later.
      </p>

      <div class="field">
        <label>Choose a section</label>

        <select id="clearDataSection">
          <option value="transactions">Transactions</option>
          <option value="income_entries">Income</option>
          <option value="subscriptions">Subscriptions</option>
          <option value="forex_refunds">Forex refunds</option>
          <option value="budgets">Budgets</option>
          <option value="financial_goals">Savings goals</option>
          <option value="pots">Jupiter Pots</option>
          <option value="pot_transactions">Pot transaction history</option>
          <option value="recurring_occurrences">Recurring occurrences</option>
          <option value="recurring_rules">Recurring rules</option>
        </select>
      </div>

      <button
        class="btn btn-danger"
        onclick="clearSelectedData()"
      >
        Clear selected records
      </button>

    </section>

    <section class="card danger-zone">

      <h2>Reset all financial data</h2>

      <p>
        This deletes the financial records belonging to your signed-in
        account, including transactions, income, budgets, goals, pots,
        subscriptions and recurring payments. Your account login is
        not deleted.
      </p>

      <p>
        This action cannot be undone. Download a backup first.
      </p>

      <button
        class="btn btn-danger"
        onclick="resetAllFinancialData()"
      >
        Reset all my financial data
      </button>

    </section>
  `;
}

async function handleRestoreBackup() {
  const file = $("restoreBackupFile")?.files?.[0];

  if (!file) {
    toast("Choose a backup file first.");
    return;
  }

  await restoreBackupFile(file);
}

/* =========================================================
   93. CLEAR SELECTED DATA
========================================================= */

async function clearSelectedData() {
  const table = $("clearDataSection")?.value;

  if (!BACKUP_TABLES.includes(table)) {
    toast("Invalid section selected.");
    return;
  }

  const label = table.replaceAll("_", " ");

  if (!confirmAction(
    `Permanently delete all your ${label}? This cannot be undone.`
  )) {
    return;
  }

  try {
    setLoading(true);

    const result = await db
      .from(table)
      .delete()
      .eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    toast(`${label} cleared successfully.`);

    renderDataManagement();

  } catch (error) {
    console.error("Clear selected data error:", error);
    toast(error.message || "Unable to clear selected data.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   94. RESET ALL FINANCIAL DATA
========================================================= */

async function resetAllFinancialData() {
  if (!confirmAction(
    "Are you absolutely sure? All financial records for this account " +
    "will be permanently deleted. Your login account will remain."
  )) {
    return;
  }

  const confirmation = prompt(
    'Type RESET to confirm deleting all your financial records.'
  );

  if (confirmation !== "RESET") {
    toast("Reset cancelled.");
    return;
  }

  try {
    setLoading(true);

    /*
      Delete child records before parent records.
      Every operation is filtered by the signed-in user's ID.
    */

    const deletionOrder = [
      "recurring_occurrences",
      "pot_transactions",
      "forex_refunds",
      "transactions",
      "income_entries",
      "recurring_rules",
      "budgets",
      "financial_goals",
      "pots",
      "subscriptions"
    ];

    for (const table of deletionOrder) {
      const result = await db
        .from(table)
        .delete()
        .eq("user_id", state.user.id);

      if (result.error) {
        throw new Error(
          `Could not reset ${table}: ${result.error.message}`
        );
      }
    }

    [
      "emergency_fund",
      "relocation_plan",
      "warning_settings"
    ].forEach(section => {
      localStorage.removeItem(planningStorageKey(section));
    });

    await refreshData();

    toast("Your financial records have been reset.");

    navigate("dashboard", false);

  } catch (error) {
    console.error("Full reset error:", error);
    toast(error.message || "Unable to reset financial data.");
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   95. SETTINGS PAGE
========================================================= */

function renderApplicationSettings() {
  const content = $("pageContent");

  const settings = state.settings || {};

  content.innerHTML = `
    ${pageHeading(
      "Settings",
      "Manage your personal finance workspace."
    )}

    <section class="card">

      <h2>Profile</h2>

      <div class="summary-row">
        <span>Email address</span>
        <strong>${escapeHTML(state.user.email || "")}</strong>
      </div>

      <div class="summary-row">
        <span>User ID</span>
        <span class="small muted">${escapeHTML(state.user.id)}</span>
      </div>

    </section>

    <section class="card">

      <h2>Account security</h2>

      <p>
        Your financial records are linked to your signed-in account.
        Always sign out when using a shared device.
      </p>

      <button
        class="btn btn-outline"
        onclick="signOut()"
      >
        Sign out
      </button>

    </section>
  `;
}


/* =========================================================
   96. BACK BUTTON HELPER
========================================================= */

function renderBackButton(destination = "dashboard") {
  return `
    <button
      class="btn btn-outline btn-small page-back-button"
      onclick="navigate('${destination}')"
    >
      ← Back
    </button>
  `;
}

/* =========================================================
   97. FINAL PAGE ROUTER
========================================================= */

function renderEnhancedPage(view) {
  switch (view) {
    case "recurring":
    case "recurringPayments":
      renderRecurring();
      return true;

    case "calendar":
    case "financialCalendar":
      renderCalendar();
      return true;

    case "forecast":
    case "cashFlow":
      renderForecast();
      return true;

    case "emergencyFund":
      renderEmergencyFund();
      return true;

    case "relocation":
    case "londonRelocation":
      renderRelocation();
      return true;

    case "warnings":
    case "reminders":
      renderWarnings();
      return true;

    case "search":
      renderSearch();
      return true;

    case "comparison":
    case "monthComparison":
      renderComparison();
      return true;

    case "dataManagement":
      renderDataManagement();
      return true;

    case "applicationSettings":
      renderApplicationSettings();
      return true;

    default:
      return false;
  }
}

/* =========================================================
   98. ENHANCED FEATURE INITIALISATION
========================================================= */

async function initialiseEnhancedFeatures() {
  if (!state.user) return;

  state.calendarMonth = state.calendarMonth ||
    calendarMonthKey(new Date());

  try {
    await generateRecurringOccurrences();
  } catch (error) {
    console.error(
      "Recurring occurrence initialisation error:",
      error
    );
  }
}

/* =========================================================
   99. FINAL APP.JS SECTION
========================================================= */

window.WealthJournal = {
  downloadFullBackup,
  downloadExcelBackup,
  restoreBackupFile,
  renderEnhancedPage,
  initialiseEnhancedFeatures,
  getForecastData,
  budgetWarnings,
  getPaymentReminders
};

/* =========================================================
   END OF PART 8
   END OF APP.JS ADDITIONAL FEATURES
========================================================= */

/* =========================================================
   UK / INDIA MODE
========================================================= */

const DEFAULT_FOREX_LIMIT = 100000;
const ATM_FEE_INR = 200;

function isUK() {
  return (state.settings?.entry_mode || "London") === "London";
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function countryToggle() {
  const button = (mode, label, active) => `
    <button type="button" class="${active ? "active" : ""}"
      aria-pressed="${active}" onclick="setCountry('${mode}')">${label}</button>
  `;

  return `
    <div class="country-toggle" role="group" aria-label="Where you are">
      ${button("London", "United Kingdom", isUK())}
      ${button("Delhi", "India", !isUK())}
    </div>
  `;
}

async function setCountry(mode) {
  try {
    await saveSettings({
      entry_mode: mode,
      display_currency: mode === "London" ? "GBP" : "INR"
    });

    updateTopbarInformation();
    renderPage(state.view);

  } catch (error) {
    console.error(error);
    toast("Unable to switch country.");
  }
}

/* Exchange rates: one per day, saved to Supabase. */

async function fetchRate(date) {
  try {
    const path = date && date < today() ? date : "latest";
    const response = await fetch(
      `https://api.frankfurter.dev/v1/${path}?base=GBP&symbols=INR`
    );

    if (!response.ok) return null;

    const data = await response.json();

    return data?.rates?.INR
      ? { rate: Number(data.rates.INR), date: data.date }
      : null;

  } catch (error) {
    console.warn("Exchange rate lookup failed:", error);
    return null;
  }
}

async function updateTodaysRate() {
  if (state.rates.some(row => row.rate_date >= today())) return;

  const found = await fetchRate();
  if (!found) return;

  const result = await db
    .from("exchange_rates")
    .upsert({
      user_id: state.user.id,
      from_currency: "GBP",
      to_currency: "INR",
      rate: found.rate,
      rate_date: found.date,
      source: "frankfurter"
    }, { onConflict: "user_id,from_currency,to_currency,rate_date" })
    .select()
    .single();

  if (result.error) {
    console.warn("Unable to store exchange rate:", result.error);
    return;
  }

  state.rates = [
    result.data,
    ...state.rates.filter(row => row.id !== result.data.id)
  ];

  updateTopbarInformation();
}

/* Forex rules */

function forexSettings() {
  const s = state.settings || {};

  return {
    markup: Number(s.forex_markup_percent ?? 3.5) / 100,
    gst: Number(s.forex_gst_percent ?? 18) / 100,
    refundShare: Number(s.forex_refund_percent ?? 100) / 100,
    limit: Number(s.monthly_forex_threshold ?? DEFAULT_FOREX_LIMIT),
    days: Number(s.refund_cycle_days ?? 7)
  };
}

function isForexPurchase(row) {
  return row.location_mode === "London" &&
    row.payment_method === "card" &&
    row.currency === "GBP" &&
    row.transaction_type !== "internal_transfer";
}

function isAtmWithdrawal(row) {
  return row.location_mode === "London" &&
    row.payment_method === "other" &&
    row.currency === "GBP";
}

function paymentLabel(row) {
  if (isAtmWithdrawal(row)) return "ATM withdrawal";
  if (row.payment_method === "card") {
    return row.location_mode === "London" ? "Jupiter card" : "Card";
  }

  return {
    cash: "Cash",
    bank_transfer: "Bank transfer",
    other: "Other"
  }[row.payment_method] || "—";
}

/* ATM: the cash itself is not an expense until spent. Only fees count. */
function atmCostINR(cashINR) {
  const s = forexSettings();
  const fees = ATM_FEE_INR + cashINR * s.markup;

  return roundMoney(fees * (1 + s.gst));
}

function forexLimitLeft(month = today().slice(0, 7)) {
  const used = state.refunds.reduce((sum, refund) => {
    const row = state.transactions.find(t => t.id === refund.transaction_id);

    return row && row.transaction_date.startsWith(month)
      ? sum + numberValue(refund.purchase_amount_inr)
      : sum;
  }, 0);

  return Math.max(0, forexSettings().limit - used);
}

function addDaysISO(date, days) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

/*
  Rebuild refunds for one month, oldest purchase first, so the
  monthly limit stays right after edits and deletions.
*/
async function recalcForexMonth(month) {
  const s = forexSettings();
  let used = 0;

  const rows = state.transactions
    .filter(row =>
      isForexPurchase(row) &&
      row.transaction_date.startsWith(month)
    )
    .sort((a, b) =>
      a.transaction_date.localeCompare(b.transaction_date) ||
      String(a.created_at).localeCompare(String(b.created_at))
    );

  for (const row of rows) {
    const rate = numberValue(row.exchange_rate) || currentRate();
    if (!rate) continue;

    const purchase = roundMoney(numberValue(row.amount) * rate);
    const eligible = Math.min(purchase, Math.max(0, s.limit - used));
    used += purchase;

    const existing = state.refunds.find(r => r.transaction_id === row.id);
    const reconciled = Boolean(existing?.reconciled_date);

    const markup = roundMoney(purchase * s.markup);
    const gst = roundMoney(markup * s.gst);
    const expected = reconciled
      ? numberValue(existing.expected_refund_inr)
      : roundMoney(markup * (eligible / purchase) * s.refundShare);

    const record = {
      user_id: state.user.id,
      transaction_id: row.id,
      purchase_amount_gbp: numberValue(row.amount),
      purchase_amount_inr: purchase,
      markup_amount_inr: markup,
      gst_amount_inr: gst,
      expected_refund_inr: expected,
      expected_refund_date: addDaysISO(row.transaction_date, s.days),
      status: reconciled
        ? existing.status
        : expected > 0 ? "expected" : "not_eligible"
    };

    const saved = existing
      ? await db.from("forex_refunds").update(record)
          .eq("id", existing.id).eq("user_id", state.user.id)
      : await db.from("forex_refunds").insert(record);

    if (saved.error) throw saved.error;

    /* Anything not coming back is a real cost. */
    const comingBack = reconciled
      ? numberValue(existing.actual_refund_inr)
      : expected;
    const cost = roundMoney(purchase + gst + markup - comingBack);

    if (cost !== numberValue(row.converted_amount)) {
      const updated = await db.from("transactions")
        .update({ converted_amount: cost, converted_currency: "INR" })
        .eq("id", row.id).eq("user_id", state.user.id);

      if (updated.error) throw updated.error;
    }
  }
}

/* =========================================================
   ADD / EDIT EXPENSE
========================================================= */

function openTransactionForm(id = null, date = null) {
  const existing = id
    ? state.transactions.find(item => item.id === id)
    : null;

  if (id && !existing) {
    toast("Transaction not found.");
    return;
  }

  const location = existing?.location_mode || (isUK() ? "London" : "Delhi");
  const uk = location === "London";
  const currency = existing?.currency || (uk ? "GBP" : "INR");
  const currencies = [...new Set([uk ? "GBP" : "INR", uk ? "INR" : "GBP", currency])];

  const payments = uk
    ? [["card", "Jupiter card"], ["cash", "Cash"],
       ["bank_transfer", "Bank transfer"], ["other", "ATM cash withdrawal"]]
    : [["bank_transfer", "UPI or bank transfer"], ["card", "Card"],
       ["cash", "Cash"], ["other", "Other"]];

  const categories = state.categories.filter(
    item => item.category_type !== "income"
  );

  const savedRefund = existing &&
    state.refunds.find(r => r.transaction_id === existing.id);
  const savedPurchase = savedRefund
    ? numberValue(savedRefund.purchase_amount_inr)
    : "";

  const option = (value, label, selected) =>
    `<option value="${value}" ${selected ? "selected" : ""}>${escapeHTML(label)}</option>`;

  $("pageContent").innerHTML = `
    ${pageHeading(
      existing ? "Edit expense" : "Add expense",
      uk ? "In the United Kingdom" : "In India"
    )}

    <section class="card form-card">
      <form id="transactionForm">

        <div class="grid-2">
          <div class="field">
            <label for="transactionAmount">Amount</label>
            <input id="transactionAmount" type="number" inputmode="decimal"
              min="0.01" step="0.01" required value="${existing?.amount ?? ""}">
          </div>

          <div class="field">
            <label for="transactionCurrency">Currency</label>
            <select id="transactionCurrency">
              ${currencies.map(c => option(c, c, c === currency)).join("")}
            </select>
          </div>

          <div class="field">
            <label for="transactionDescription">Description</label>
            <input id="transactionDescription" required maxlength="150"
              value="${escapeHTML(existing?.description || existing?.notes || "")}"
              placeholder="e.g. Groceries">
          </div>

          <div class="field">
            <label for="transactionPayment">Paid by</label>
            <select id="transactionPayment">
              ${payments.map(([v, l]) => option(v, l, existing?.payment_method === v)).join("")}
            </select>
          </div>

          <div class="field">
            <label for="transactionCategory">Category</label>
            <select id="transactionCategory" required>
              <option value="">Select category</option>
              ${categories.map(c => option(c.id, c.name, existing?.category_id === c.id)).join("")}
            </select>
          </div>

          <div class="field">
            <label for="transactionDate">Date</label>
            <input id="transactionDate" type="date" required
              value="${existing?.transaction_date || date || today()}">
          </div>
        </div>

        <label class="check-row" id="paidBackRow">
          <input type="checkbox" id="transactionPaidBack"
            ${existing?.transaction_type === "internal_transfer" ? "checked" : ""}>
          This will be paid back to me, so it is not an expense
        </label>

        <div class="field" id="statementRow">
          <label for="transactionStatement">
            Rupees on your statement, before forex charge (optional)
          </label>
          <input id="transactionStatement" type="number" inputmode="decimal"
            min="0.01" step="0.01" value="${savedPurchase}">
        </div>

        <div class="notice notice-info" id="forexPreview"></div>

        <div class="form-actions">
          <button type="button" class="btn btn-outline"
            onclick="navigate(state.view, false)">Cancel</button>
          <button type="submit" class="btn btn-primary">
            ${existing ? "Save changes" : "Save expense"}
          </button>
        </div>

      </form>
    </section>
  `;

  const preview = () => {
    const amount = numberValue($("transactionAmount").value);
    const payment = $("transactionPayment").value;
    const code = $("transactionCurrency").value;
    const card = uk && code === "GBP" && payment === "card";
    const atm = uk && code === "GBP" && payment === "other";
    const s = forexSettings();
    const rate = numberValue(existing?.exchange_rate) || currentRate();
    const purchase = numberValue($("transactionStatement").value) ||
      (rate ? amount * rate : 0);
    const rupees = value => money(value, "INR");

    $("paidBackRow").classList.toggle("hidden", payment !== "bank_transfer");
    $("statementRow").classList.toggle("hidden", !card);
    $("forexPreview").classList.toggle("hidden", !(card || atm) || !purchase);

    if (!purchase) return;

    if (card) {
      const markup = purchase * s.markup;
      $("forexPreview").textContent =
        `About ${rupees(purchase)}. Forex charge ${rupees(markup)} plus GST ${rupees(markup * s.gst)}. ` +
        `The charge is refunded within your monthly limit. GST is not.`;
    } else if (atm) {
      $("forexPreview").textContent =
        `ATM fees of about ${rupees(atmCostINR(purchase))} are counted as the expense and are not refunded. ` +
        `Record what you spend the cash on separately.`;
    }
  };

  /* A new amount makes the old statement figure wrong. */
  $("transactionAmount").addEventListener("input", () => {
    $("transactionStatement").value = "";
  });

  $("transactionForm").addEventListener("input", preview);
  $("transactionForm").addEventListener("submit", async event => {
    event.preventDefault();
    await saveTransaction(existing?.id || null, location);
  });

  preview();
  window.scrollTo(0, 0);
}

async function saveTransaction(id = null, location = isUK() ? "London" : "Delhi") {
  const amount = numberValue($("transactionAmount").value);

  if (amount <= 0) {
    toast("Please enter an amount greater than zero.");
    return;
  }

  const old = id ? state.transactions.find(t => t.id === id) : null;
  const payment = $("transactionPayment").value;
  const date = $("transactionDate").value;

  const payload = {
    user_id: state.user.id,
    description: undefined,
    amount,
    transaction_date: date,
    currency: $("transactionCurrency").value,
    category_id: $("transactionCategory").value || null,
    payment_method: payment,
    location_mode: location,
    transaction_type:
      payment === "bank_transfer" && $("transactionPaidBack").checked
        ? "internal_transfer"
        : "expense",
    converted_amount: null,
    converted_currency: null,
    exchange_rate: null,
    /* The database has no description column, so it is kept in notes. */
    notes: $("transactionDescription").value.trim(),
    updated_at: new Date().toISOString()
  };
  delete payload.description;

  if (!payload.notes || !date) {
    toast("Please complete all required fields.");
    return;
  }

  const button = document.querySelector("#transactionForm [type=submit]");
  if (button) button.disabled = true;

  try {
    if (payload.currency === "GBP") {
      const statement = isForexPurchase(payload)
        ? numberValue($("transactionStatement").value)
        : 0;

      const keep = old && old.transaction_date === date
        ? numberValue(old.exchange_rate)
        : 0;

      const rate = statement
        ? statement / amount
        : keep || (await fetchRate(date))?.rate || currentRate();

      if (!rate) {
        throw new Error("No exchange rate available. Enter the rupee amount from your statement.");
      }

      payload.exchange_rate = rate;
      payload.converted_currency = "INR";
      payload.converted_amount = isAtmWithdrawal(payload)
        ? atmCostINR(amount * rate)
        : roundMoney(amount * rate);
    }

    const result = id
      ? await db.from("transactions").update(payload)
          .eq("id", id).eq("user_id", state.user.id).select().single()
      : await db.from("transactions").insert(payload).select().single();

    if (result.error) throw result.error;

    try {
      if (!isForexPurchase(result.data)) {
        const removed = await db.from("forex_refunds").delete()
          .eq("transaction_id", result.data.id).eq("user_id", state.user.id);

        if (removed.error) throw removed.error;
      }

      await refreshData();

      const months = new Set([date.slice(0, 7)]);
      if (old) months.add(old.transaction_date.slice(0, 7));

      for (const month of months) await recalcForexMonth(month);

      await refreshData();
      toast(id ? "Expense updated." : "Expense saved.");

    } catch (refundError) {
      console.error("Forex refund error:", refundError);
      toast(`Expense saved, but the refund was not: ${refundError.message}`);
    }

    navigate(state.view, false);

  } catch (error) {
    console.error("Save transaction error:", error);
    toast(error.message || "Unable to save expense.");
    if (button) button.disabled = false;
  }
}

/* =========================================================
   FOREX REFUNDS
========================================================= */

function renderRefunds() {
  const rupees = value => money(value, "INR");
  const items = state.refunds
    .map(refund => ({
      ...refund,
      row: state.transactions.find(t => t.id === refund.transaction_id)
    }))
    .filter(item => item.row)
    .sort((a, b) =>
      b.row.transaction_date.localeCompare(a.row.transaction_date)
    );

  const sum = fn => items.reduce((total, item) => total + numberValue(fn(item)), 0);
  const waiting = sum(i => i.reconciled_date ? 0 : i.expected_refund_inr);
  const received = sum(i => i.actual_refund_inr);
  const gst = sum(i => i.gst_amount_inr);

  const metric = (label, value) => `
    <div class="metric-card">
      <div class="metric-label">${label}</div>
      <div class="metric-value">${rupees(value)}</div>
    </div>
  `;

  $("pageContent").innerHTML = `
    ${pageHeading(
      "Forex refunds",
      "Tick off each refund when it reaches your Jupiter account."
    )}

    <div class="metrics-grid">
      ${metric("Waiting to come back", waiting)}
      ${metric("Received", received)}
      ${metric("GST paid, not refunded", gst)}
      ${metric("Limit left this month", forexLimitLeft())}
    </div>

    <section class="card">
      ${items.length ? items.map(item => {
        const overdue = !item.reconciled_date &&
          numberValue(item.expected_refund_inr) > 0 &&
          item.expected_refund_date < today();

        return `
          <div class="refund-item">
            <div class="row-between">
              <strong>${escapeHTML(item.row.notes || "Card purchase")}</strong>
              <strong>${rupees(item.expected_refund_inr)}</strong>
            </div>
            <div class="small muted">
              ${dateLabel(item.row.transaction_date)}:
              ${money(item.purchase_amount_gbp, "GBP")} (${rupees(item.purchase_amount_inr)}),
              GST ${rupees(item.gst_amount_inr)}
            </div>
            <div class="small ${overdue ? "red" : "muted"}">
              ${item.status === "not_eligible"
                ? "No refund: over the monthly limit or marked as not refunded"
                : item.reconciled_date
                  ? `Received ${rupees(item.actual_refund_inr)} on ${dateLabel(item.reconciled_date)}`
                  : `${overdue ? "Overdue, was due" : "Due"} ${dateLabel(item.expected_refund_date)}`}
            </div>
            <div class="goal-actions">
              ${item.reconciled_date ? `
                <button class="btn btn-small btn-outline"
                  onclick="reconcileRefund('${item.id}', 'undo')">Undo</button>
              ` : numberValue(item.expected_refund_inr) > 0 ? `
                <button class="btn btn-small btn-primary"
                  onclick="reconcileRefund('${item.id}', 'full')">Mark received</button>
                <button class="btn btn-small btn-outline"
                  onclick="reconcileRefund('${item.id}', 'other')">Different amount</button>
              ` : ""}
            </div>
          </div>
        `;
      }).join("") : emptyState(
        "No refunds yet",
        "Jupiter card purchases made in the United Kingdom appear here."
      )}
    </section>
  `;
}

async function reconcileRefund(id, action) {
  const refund = state.refunds.find(item => item.id === id);
  if (!refund) return;

  const expected = numberValue(refund.expected_refund_inr);
  let actual = expected;

  if (action === "other") {
    const entered = window.prompt("Rupees actually received (0 if none):", expected);
    if (entered === null) return;

    actual = Number(entered);

    if (entered.trim() === "" || !Number.isFinite(actual) || actual < 0) {
      toast("Enter a valid amount.");
      return;
    }
  }

  const changes = action === "undo"
    ? { status: "expected", actual_refund_inr: null, reconciled_date: null }
    : {
        status: actual >= expected ? "refunded"
          : actual > 0 ? "partially_refunded" : "not_eligible",
        actual_refund_inr: actual,
        reconciled_date: today()
      };

  try {
    const result = await db.from("forex_refunds").update(changes)
      .eq("id", id).eq("user_id", state.user.id);

    if (result.error) throw result.error;

    await refreshData();

    const row = state.transactions.find(t => t.id === refund.transaction_id);
    if (row) await recalcForexMonth(row.transaction_date.slice(0, 7));

    await refreshData();
    renderRefunds();

  } catch (error) {
    console.error("Refund update error:", error);
    toast(error.message || "Unable to update refund.");
  }
}

/* =========================================================
   CALENDAR WITH TAPPABLE DATES
========================================================= */

function renderCalendar() {
  const month = state.calendarMonth || today().slice(0, 7);
  state.calendarMonth = month;

  if (!state.calendarDay || !state.calendarDay.startsWith(month)) {
    state.calendarDay = today().startsWith(month) ? today() : `${month}-01`;
  }

  const day = state.calendarDay;
  const events = calendarEventsForMonth(month)
    .filter(e => e.kind !== "recurring" || e.status === "planned");
  const offset = new Date(`${month}-01T12:00:00`).getDay();
  const length = Number(monthEnd(`${month}-01`).slice(8));

  const cells = Array(offset).fill(`<span></span>`);

  for (let n = 1; n <= length; n++) {
    const date = `${month}-${String(n).padStart(2, "0")}`;
    const dots = [...new Set(
      events.filter(e => e.date === date)
        .map(e => e.kind === "recurring" ? "planned" : e.type)
    )];

    cells.push(`
      <button type="button"
        class="cal-day ${date === day ? "selected" : ""} ${date === today() ? "today" : ""}"
        aria-label="${dateLabel(date)}" aria-pressed="${date === day}"
        onclick="selectCalendarDay('${date}')">
        <span>${n}</span>
        <span class="cal-dots">
          ${dots.map(type => `<i class="legend-dot ${type}"></i>`).join("")}
        </span>
      </button>
    `);
  }

  const onDay = events.filter(e => e.date === day);
  const spent = getTransactionsByMonth(month)
    .filter(t => t.transaction_date === day)
    .reduce((sum, t) => sum + (transactionValue(t) || 0), 0);
  const earned = getIncomeByMonth(month)
    .filter(i => i.income_date === day)
    .reduce((sum, i) => sum + (incomeValue(i) || 0), 0);

  $("pageContent").innerHTML = `
    <section class="card">
      <div class="calendar-header">
        <button class="btn btn-outline btn-small" aria-label="Previous month"
          onclick="changeCalendarMonth(-1)">←</button>
        <h2>${monthLabel(month)}</h2>
        <button class="btn btn-outline btn-small" aria-label="Next month"
          onclick="changeCalendarMonth(1)">→</button>
      </div>

      <div class="calendar-grid">
        ${["S", "M", "T", "W", "T", "F", "S"]
          .map(d => `<div class="calendar-day-name">${d}</div>`).join("")}
        ${cells.join("")}
      </div>

      <div class="calendar-legend">
        <span><i class="legend-dot income"></i> Money in</span>
        <span><i class="legend-dot expense"></i> Money out</span>
        <span><i class="legend-dot planned"></i> Due</span>
      </div>
    </section>

    <section class="card" id="calendarDayPanel">
      <h2>${dateLabel(day)}</h2>
      <p class="muted">
        Spent ${displayAmount(spent)}, received ${displayAmount(earned)}
      </p>

      ${onDay.length ? onDay.map(e => `
        <div class="payment-item">
          <div>
            <div class="payment-description">${escapeHTML(e.title)}</div>
            <div class="payment-date">
              ${e.kind === "recurring" ? "Due" : e.type === "income" ? "Received" : "Spent"}
            </div>
          </div>
          <div class="payment-amount ${e.type === "income" ? "green" : ""}">
            ${displayAmount(e.amount, e.currency)}
          </div>
        </div>
      `).join("") : `<p class="dash-empty">Nothing recorded on this date.</p>`}

      <div class="form-actions">
        <button class="btn btn-primary btn-block"
          onclick="openTransactionForm(null, '${day}')">
          + Add expense on this date
        </button>
      </div>
    </section>
  `;
}

function selectCalendarDay(date) {
  state.calendarDay = date;
  renderCalendar();
}

/* =========================================================
   MOBILE: MORE PAGE AND STACKED TABLES
========================================================= */

function renderMore() {
  $("pageContent").innerHTML = NAVIGATION.map(group => `
    <section class="card more-group">
      <h3>${escapeHTML(group.label.charAt(0) + group.label.slice(1).toLowerCase())}</h3>
      ${group.items.map(item => `
        <button class="nav-link" onclick="navigate('${item[0]}')">
          <span class="nav-icon">${item[1]}</span> ${escapeHTML(item[2])}
        </button>
      `).join("")}
    </section>
  `).join("") + `
    <section class="card more-group">
      <h3>Account</h3>
      <button class="nav-link" onclick="navigate('settings')">
        <span class="nav-icon">⚙</span> Settings
      </button>
      <button class="nav-link" onclick="signOut()">
        <span class="nav-icon">↪</span> Sign out
      </button>
    </section>
  `;
}

/* Gives each table cell its column name, used by the phone card layout. */
function labelTables() {
  document.querySelectorAll("#app table").forEach(table => {
    const names = [...table.querySelectorAll("thead th")]
      .map(th => th.textContent.trim());

    table.querySelectorAll("tbody tr").forEach(row => {
      [...row.children].forEach((cell, index) => {
        cell.dataset.label = names[index] || "";
      });
    });
  });
}

new MutationObserver(labelTables)
  .observe($("app"), { childList: true, subtree: true });

/* =====================================================
   APPLICATION STARTUP — INITIALISE ON PAGE LOAD
===================================================== */

(async function bootWealthJournal() {
  try {
    if (!db) {
      throw new Error("Supabase client is not configured. Check config.js.");
    }

    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data?.session?.user) {
      await startApp(data.session);
    } else {
      renderAuth();
    }

  } catch (error) {
    console.error("Wealth Journal initialisation error:", error);

    const app = $("app");

    if (app) {
      app.innerHTML = `
        <div class="loading-screen">
          <h2>Unable to start Wealth Journal</h2>
          <p>${escapeHTML(error.message || "Unknown error")}</p>
          <button class="btn btn-outline" onclick="location.reload()">
            Retry
          </button>
        </div>
      `;
    }
  }
})();
