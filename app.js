
/* =====================================================
   WEALTH JOURNAL — VERSION 1
   Supabase-backed personal finance workspace
===================================================== */

const $ = (id) => document.getElementById(id);
const db = window.db;

const state = {
  user: null,
  settings: null,
  categories: [],
  transactions: [],
  income: [],
  subscriptions: [],
  refunds: [],
  rates: [],
  view: "dashboard",
  chart: null,
  editingTransaction: null
};

const DEFAULT_CATEGORIES = [
  "Housing", "Groceries", "Dining", "Transport",
  "Shopping", "Health", "Entertainment", "Travel",
  "Utilities", "Subscriptions", "Personal", "Other"
];

const TITLES = {
  dashboard: "Overview",
  transactions: "Transactions",
  income: "Income",
  categories: "Categories",
  subscriptions: "Subscriptions",
  refunds: "Forex refunds",
  analytics: "Analytics",
  settings: "Settings"
};

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function monthStart() {
  return today().slice(0, 7) + "-01";
}

function money(value, currency = state.settings?.display_currency || "GBP") {
  const number = Number(value || 0);
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(number);
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}

function currentRate() {
  const row = state.rates
    .filter(r => r.from_currency === "GBP" && r.to_currency === "INR")
    .sort((a, b) => b.rate_date.localeCompare(a.rate_date))[0];
  return row ? Number(row.rate) : null;
}

function convert(amount, from, to) {
  amount = Number(amount || 0);
  if (from === to) return amount;

  const rate = currentRate();
  if (!rate) return null;

  if (from === "GBP" && to === "INR") return amount * rate;
  if (from === "INR" && to === "GBP") return amount / rate;
  return null;
}

function transactionValue(row, currency) {
  if (row.currency === currency) return Number(row.amount || 0);
  if (row.converted_currency === currency && row.converted_amount != null) {
    return Number(row.converted_amount);
  }
  return convert(row.amount, row.currency, currency);
}

function categoryName(id) {
  return state.categories.find(c => c.id === id)?.name || "Uncategorised";
}

function dateLabel(date) {
  if (!date) return "—";
  return new Date(date + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric"
  });
}

function setLoading(message = "Loading your workspace...") {
  $("app").innerHTML = `<div class="loading-screen">
    <div class="brand-symbol">DNB</div><p>${escapeHTML(message)}</p>
  </div>`;
}

/* ---------------- AUTHENTICATION ---------------- */

function renderLogin() {
  $("app").innerHTML = `
    <main class="auth-page">
      <section class="auth-intro">
        <img src="./dnb-wealth-management.png" alt="DNB Wealth Management" class="auth-logo">
        <div class="eyebrow">YOUR FINANCIAL LIFE, IN BALANCE</div>
        <h1>Build wealth.<br><em>Live well.</em><br>Think ahead.</h1>
        <p>A clearer relationship with money starts with understanding where you are and where you want to go.</p>
        <div class="auth-visual">
          <div class="eyebrow">YOUR FINANCIAL JOURNEY</div>
          <h3 class="serif">Progress, with purpose.</h3>
          <svg viewBox="0 0 500 145" role="img" aria-label="Illustrative upward financial trend">
            <defs>
              <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#d9bb7b" stop-opacity=".28"/>
                <stop offset="1" stop-color="#d9bb7b" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <path d="M0 125 C60 115 65 95 120 104 S205 75 255 85 S320 45 365 60 S440 15 500 5 L500 145 L0 145Z" fill="url(#chartFill)"/>
            <path d="M0 125 C60 115 65 95 120 104 S205 75 255 85 S320 45 365 60 S440 15 500 5" fill="none" stroke="#d9bb7b" stroke-width="2.5"/>
          </svg>
          <p class="small">PLAN WITH INTENTION &nbsp; · &nbsp; GROW WITH CONFIDENCE</p>
        </div>
      </section>

      <section class="auth-form-side">
        <form class="auth-card" id="loginForm">
          <div class="eyebrow">YOUR PRIVATE WORKSPACE</div>
          <h2>Your next chapter starts here.</h2>
          <p>Sign in to your personal financial workspace.</p>
          <div class="field">
            <label for="email">Email address</label>
            <input id="email" type="email" autocomplete="username" required placeholder="you@example.com">
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" type="password" autocomplete="current-password" required placeholder="Enter your password">
          </div>
          <button class="btn btn-primary btn-block" type="submit" id="loginButton">Sign in securely →</button>
          <div id="authError" class="auth-error"></div>
        </form>
      </section>
    </main>`;

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const button = $("loginButton");
    button.disabled = true;
    button.textContent = "Signing in...";

    const { error } = await db.auth.signInWithPassword({
      email: $("email").value.trim(),
      password: $("password").value
    });

    if (error) {
      $("authError").textContent = error.message;
      button.disabled = false;
      button.textContent = "Sign in securely →";
    }
  });
}

/* ---------------- APPLICATION SHELL ---------------- */

function renderShell() {
  $("app").innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="sidebar-brand">
          <img src="./dnb-wealth-management.png" alt="DNB Wealth Management" class="sidebar-logo">
        </div>
        <div class="nav-label">YOUR WORKSPACE</div>
        <nav id="desktopNav"></nav>
        <div class="sidebar-bottom">
          <div class="nav-label">ACCOUNT</div>
          <button class="nav-link" data-view="settings"><span class="nav-icon">⚙</span> Settings</button>
          <button class="nav-link" id="logoutButton"><span class="nav-icon">↗</span> Sign out</button>
        </div>
      </aside>

      <main class="main-area">
        <header class="topbar">
          <div class="topbar-title" id="topbarTitle">Overview</div>
          <div class="topbar-actions">
            <span class="small muted" id="rateLabel">GBP / INR —</span>
            <button class="btn btn-outline btn-small" id="currencyToggle">GBP / INR</button>
          </div>
        </header>
        <section class="content" id="viewContent"></section>
      </main>
    </div>

    <nav class="mobile-menu" id="mobileNav"></nav>
  `;

  const items = [
    ["dashboard", "◈", "Overview"],
    ["transactions", "↕", "Transactions"],
    ["income", "＋", "Income"],
    ["categories", "▦", "Categories"],
    ["subscriptions", "↻", "Subscriptions"],
    ["refunds", "↩", "Refunds"],
    ["analytics", "◌", "Analytics"],
    ["settings", "⚙", "Settings"]
  ];

  $("desktopNav").innerHTML = items.map(([key, icon, label]) =>
    `<button class="nav-link" data-view="${key}"><span class="nav-icon">${icon}</span>${label}</button>`
  ).join("");

  const mobileItems = [
    ["dashboard", "◈", "Home"],
    ["transactions", "↕", "Activity"],
    ["income", "＋", "Income"],
    ["analytics", "◌", "Analysis"],
    ["settings", "⚙", "Settings"]
  ];

  $("mobileNav").innerHTML = mobileItems.map(([key, icon, label]) =>
    `<button data-view="${key}"><span>${icon}</span>${label}</button>`
  ).join("");

  $("app").addEventListener("click", e => {
    const nav = e.target.closest("[data-view]");
    if (nav) navigate(nav.dataset.view);
  });

  $("logoutButton").addEventListener("click", async () => {
    await db.auth.signOut();
    sessionStorage.removeItem("wj_pin_ok");
    renderLogin();
  });

  $("currencyToggle").addEventListener("click", async () => {
    const next = state.settings.display_currency === "GBP" ? "INR" : "GBP";
    await saveSettings({ display_currency: next });
    await refreshData();
    renderCurrentView();
  });
}

/* ---------------- SETTINGS / DATA ---------------- */

async function ensureSettings() {
  let { data, error } = await db.from("app_settings")
    .select("*").eq("user_id", state.user.id).maybeSingle();

  if (error) throw error;

  if (!data) {
    const result = await db.from("app_settings").insert({
      user_id: state.user.id
    }).select().single();
    if (result.error) throw result.error;
    data = result.data;
  }

  state.settings = data;
}

async function seedCategories() {
  const { data, error } = await db.from("categories")
    .select("id").eq("user_id", state.user.id).limit(1);

  if (error) throw error;

  if (!data.length) {
    const rows = DEFAULT_CATEGORIES.map(name => ({
      user_id: state.user.id,
      name,
      category_type: "expense"
    }));
    const result = await db.from("categories").insert(rows);
    if (result.error) throw result.error;
  }
}

async function refreshData() {
  const uid = state.user.id;

  const requests = await Promise.all([
    db.from("categories").select("*").eq("user_id", uid).eq("is_active", true).order("name"),
    db.from("transactions").select("*").eq("user_id", uid).order("transaction_date", { ascending: false }).limit(500),
    db.from("income_entries").select("*").eq("user_id", uid).order("income_date", { ascending: false }).limit(300),
    db.from("subscriptions").select("*").eq("user_id", uid).order("next_payment_date"),
    db.from("forex_refunds").select("*").eq("user_id", uid).order("expected_refund_date", { ascending: false }),
    db.from("exchange_rates").select("*").eq("user_id", uid).eq("from_currency", "GBP").eq("to_currency", "INR").order("rate_date", { ascending: false }).limit(30)
  ]);

  for (const result of requests) {
    if (result.error) throw result.error;
  }

  state.categories = requests[0].data || [];
  state.transactions = requests[1].data || [];
  state.income = requests[2].data || [];
  state.subscriptions = requests[3].data || [];
  state.refunds = requests[4].data || [];
  state.rates = requests[5].data || [];

  $("rateLabel").textContent = currentRate()
    ? `1 GBP = ${Number(currentRate()).toFixed(2)} INR`
    : "Exchange rate unavailable";
  $("currencyToggle").textContent = `Display: ${state.settings.display_currency}`;
}

async function saveSettings(changes) {
  const { data, error } = await db.from("app_settings")
    .update(changes)
    .eq("user_id", state.user.id)
    .select().single();

  if (error) throw error;
  state.settings = data;
}

/* ---------------- PIN SECURITY ---------------- */

async function hashPin(pin, salt) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 150000,
    hash: "SHA-256"
  }, material, 256);

  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

async function makePinHash(pin) {
  const salt = crypto.randomUUID();
  const hash = await hashPin(pin, salt);
  return `pbkdf2$150000$${salt}$${hash}`;
}

async function verifyPin(pin, stored) {
  try {
    const [, , salt, expected] = stored.split("$");
    return await hashPin(pin, salt) === expected;
  } catch {
    return false;
  }
}

function showPinGate() {
  const overlay = document.createElement("div");
  overlay.className = "pin-overlay";
  overlay.innerHTML = `
    <form class="pin-card" id="pinForm">
      <img src="./dnb-wealth-management.png" alt="DNB Wealth Management" class="pin-logo">
      <h2 class="serif" style="margin-top:18px">Welcome back</h2>
      <p class="muted small">Enter your workspace PIN to continue.</p>
      <div class="field">
        <input id="pinInput" type="password" inputmode="numeric" maxlength="8" minlength="4" placeholder="Enter PIN" required>
      </div>
      <button class="btn btn-primary btn-block">Unlock workspace</button>
      <p id="pinError" class="auth-error"></p>
      <button type="button" class="btn btn-outline btn-block" id="pinSignOut">Sign out</button>
    </form>`;
  document.body.appendChild(overlay);

  $("pinForm").addEventListener("submit", async e => {
    e.preventDefault();
    const pin = $("pinInput").value;
    if (!/^\d{4,8}$/.test(pin)) {
      $("pinError").textContent = "Enter a PIN of 4 to 8 digits.";
      return;
    }
    const valid = await verifyPin(pin, state.settings.pin_hash);
    if (!valid) {
      $("pinError").textContent = "Incorrect PIN. Please try again.";
      $("pinInput").value = "";
      return;
    }
    sessionStorage.setItem("wj_pin_ok", "1");
    overlay.remove();
    renderCurrentView();
  });

  $("pinSignOut").addEventListener("click", async () => {
    await db.auth.signOut();
    overlay.remove();
    renderLogin();
  });

  $("pinInput").focus();
}

function maybeRequirePin() {
  if (state.settings.pin_hash && sessionStorage.getItem("wj_pin_ok") !== "1") {
    showPinGate();
    return true;
  }
  return false;
}

/* ---------------- NAVIGATION ---------------- */

function navigate(view) {
  state.view = view;
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderCurrentView() {
  $("topbarTitle").textContent = TITLES[state.view] || "Overview";

  document.querySelectorAll("[data-view]").forEach(el => {
    el.classList.toggle("active", el.dataset.view === state.view);
  });

  const renderers = {
    dashboard: renderDashboard,
    transactions: renderTransactions,
    income: renderIncome,
    categories: renderCategories,
    subscriptions: renderSubscriptions,
    refunds: renderRefunds,
    analytics: renderAnalytics,
    settings: renderSettings
  };

  (renderers[state.view] || renderDashboard)();
}

/* ---------------- DASHBOARD ---------------- */

function renderDashboard() {
  const currency = state.settings.display_currency;
  const start = monthStart();

  const monthExpenses = state.transactions.filter(t =>
    t.transaction_type === "expense" && t.transaction_date >= start
  );

  const monthIncome = state.income.filter(i => i.income_date >= start);

  const spent = monthExpenses.reduce((sum, t) =>
    sum + (transactionValue(t, currency) || 0), 0);

  const earned = monthIncome.reduce((sum, i) =>
    sum + (convert(i.amount, i.currency, currency) ?? (i.currency === currency ? Number(i.amount) : 0)), 0);

  const savings = earned - spent;

  const recent = state.transactions.slice(0, 6);

  $("viewContent").innerHTML = `
    <div class="page-heading">
      <div>
        <div class="eyebrow">YOUR FINANCIAL LIFE, IN BALANCE</div>
        <h1>Good ${greeting()}, ${escapeHTML(state.user.email.split("@")[0])}.</h1>
        <p>Your financial overview for ${new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })}.</p>
      </div>
      <button class="btn btn-primary" id="quickExpense">＋ Add expense</button>
    </div>

    <div class="grid grid-4">
      <div class="card">
        <div class="metric-label">INCOME THIS MONTH</div>
        <div class="metric-value green">${money(earned, currency)}</div>
        <div class="metric-note">Recorded income</div>
      </div>
      <div class="card">
        <div class="metric-label">SPENDING THIS MONTH</div>
        <div class="metric-value">${money(spent, currency)}</div>
        <div class="metric-note">${monthExpenses.length} recorded expenses</div>
      </div>
      <div class="card">
        <div class="metric-label">NET SAVINGS CAPACITY</div>
        <div class="metric-value ${savings >= 0 ? "green" : "red"}">${money(savings, currency)}</div>
        <div class="metric-note">Income minus recorded spending</div>
      </div>
      <div class="card">
        <div class="metric-label">LATEST GBP / INR RATE</div>
        <div class="metric-value">${currentRate() ? Number(currentRate()).toFixed(2) : "—"}</div>
        <div class="metric-note">${state.rates[0]?.rate_date || "No rate available"}</div>
      </div>
    </div>

    <div class="grid grid-2" style="margin-top:18px">
      <div class="card">
        <div class="card-heading"><h3>Spending overview</h3><span class="pill">This month</span></div>
        <div class="chart-box"><canvas id="spendingChart"></canvas></div>
      </div>
      <div class="card">
        <div class="card-heading"><h3>Financial snapshot</h3></div>
        <div class="setting-row"><span class="muted">Income recorded</span><strong class="green">${money(earned, currency)}</strong></div>
        <div class="setting-row"><span class="muted">Expenses recorded</span><strong>${money(spent, currency)}</strong></div>
        <div class="setting-row"><span class="muted">Net position</span><strong class="${savings >= 0 ? "green" : "red"}">${money(savings, currency)}</strong></div>
        <p class="small muted">This is based only on records entered into Wealth Journal. It is not a live bank balance.</p>
      </div>
    </div>

    <div class="card" style="margin-top:18px">
      <div class="card-heading">
        <h3>Recent transactions</h3>
        <button class="btn btn-outline btn-small" id="allTransactions">View all</button>
      </div>
      ${transactionTable(recent)}
    </div>`;

  $("quickExpense").onclick = () => navigate("transactions");
  $("allTransactions").onclick = () => navigate("transactions");
  drawSpendingChart("spendingChart", monthExpenses);
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function drawSpendingChart(canvasId, rows) {
  const canvas = $(canvasId);
  if (!canvas || !window.Chart) return;
  if (state.chart) state.chart.destroy();

  const currency = state.settings.display_currency;
  const totals = {};

  rows.forEach(t => {
    const name = categoryName(t.category_id);
    totals[name] = (totals[name] || 0) + (transactionValue(t, currency) || 0);
  });

  const labels = Object.keys(totals);
  const values = Object.values(totals);

  state.chart = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels: labels.length ? labels : ["No expenses recorded"],
      datasets: [{
        data: labels.length ? values : [1],
        backgroundColor: ["#d9bb7b", "#8eb9a0", "#7796bd", "#b28ba9", "#d9ad69", "#789b9c", "#b6a48c"],
        borderColor: "#142238",
        borderWidth: 3
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#aab6c7", padding: 15, boxWidth: 9, font: { size: 10 } }
        }
      }
    }
  });
}

/* ---------------- TRANSACTIONS ---------------- */

function transactionTable(rows) {
  if (!rows.length) return `<div class="empty-state">No transactions recorded yet.</div>`;

  return `<div class="table-wrap"><table>
    <thead><tr><th>Date</th><th>Category</th><th>Type</th><th>Amount</th><th>Method</th><th></th></tr></thead>
    <tbody>${rows.map(t => `
      <tr>
        <td>${dateLabel(t.transaction_date)}</td>
        <td>${escapeHTML(categoryName(t.category_id))}</td>
        <td><span class="pill">${escapeHTML(t.transaction_type)}</span></td>
        <td>${money(t.amount, t.currency)}</td>
        <td>${escapeHTML(t.payment_method || "—")}</td>
        <td><button class="btn btn-outline btn-small" data-edit-tx="${t.id}">Edit</button></td>
      </tr>`).join("")}</tbody>
  </table></div>`;
}

function categoryOptions(selected = "") {
  return state.categories
    .filter(c => c.category_type === "expense")
    .map(c => `<option value="${c.id}" ${c.id === selected ? "selected" : ""}>${escapeHTML(c.name)}</option>`)
    .join("");
}

function renderTransactions() {
  $("viewContent").innerHTML = `
    <div class="page-heading">
      <div><h1>Transactions</h1><p>Record and review your day-to-day spending.</p></div>
      <button class="btn btn-outline" id="exportTransactions">Export Excel</button>
    </div>

    <div class="grid grid-2">
      <div class="card">
        <h3 id="txFormTitle">Add an expense</h3>
        <form id="transactionForm">
          <div class="form-grid">
            <div class="field">
              <label>Amount</label>
              <input id="txAmount" type="number" min="0.01" step="0.01" required placeholder="0.00">
            </div>
            <div class="field">
              <label>Currency</label>
              <select id="txCurrency"><option>GBP</option><option>INR</option></select>
            </div>
            <div class="field">
              <label>Category</label>
              <select id="txCategory"><option value="">Select category</option>${categoryOptions()}</select>
            </div>
            <div class="field">
              <label>Date</label>
              <input id="txDate" type="date" value="${today()}" required>
            </div>
            <div class="field">
              <label>Payment method</label>
              <select id="txMethod">
  <option value="card">Card</option>
  <option value="cash">Cash</option>
  <option value="bank_transfer">Bank transfer</option>
  <option value="other">Other</option>
</select>
            </div>
            <div class="field">
              <label>Location mode</label>
              <select id="txLocation"><option>London</option><option>Delhi</option></select>
            </div>
            <div class="field span-2">
              <label>Phase</label>
              <select id="txPhase">
                <option value="">Not specified</option>
                <option value="before_leaving">Before leaving</option>
                <option value="getting_ready">Getting ready</option>
                <option value="first_month_london">First month London</option>
              </select>
            </div>
            <div class="field span-2">
              <label>Notes</label>
              <textarea id="txNotes" placeholder="Optional details"></textarea>
            </div>
            <div class="field span-2">
              <label>Receipt (optional)</label>
              <input id="txReceipt" type="file" accept="image/*,.pdf">
            </div>
            <div class="field span-2">
              <label><input id="txJupiter" type="checkbox" style="width:auto;min-height:0"> Eligible Jupiter international card purchase (GBP)</label>
              <p class="small muted">Creates an estimated forex refund record using your settings. Eligibility must be checked against your card terms.</p>
            </div>
          </div>
          <div class="actions">
            <button class="btn btn-primary" id="txSubmit">Save expense</button>
            <button class="btn btn-outline hidden" type="button" id="txCancel">Cancel edit</button>
          </div>
          <p class="small muted" id="txMessage"></p>
        </form>
      </div>

      <div class="card">
        <div class="card-heading"><h3>Recent activity</h3><span class="pill">${state.transactions.length} records</span></div>
        <div class="field"><input id="txSearch" placeholder="Search notes or categories..."></div>
        <div id="transactionList">${transactionTable(state.transactions)}</div>
      </div>
    </div>`;

  $("txCurrency").value = state.settings.entry_mode === "Delhi" ? "INR" : "GBP";
  $("txLocation").value = state.settings.entry_mode;
  $("transactionForm").onsubmit = saveTransaction;
  $("txCancel").onclick = resetTransactionForm;
  $("exportTransactions").onclick = exportTransactions;
  $("txSearch").oninput = filterTransactions;

  $("transactionList").addEventListener("click", e => {
    const btn = e.target.closest("[data-edit-tx]");
    if (btn) editTransaction(btn.dataset.editTx);
  });
}

function filterTransactions() {
  const q = $("txSearch").value.toLowerCase();
  const rows = state.transactions.filter(t =>
    (t.notes || "").toLowerCase().includes(q) ||
    categoryName(t.category_id).toLowerCase().includes(q)
  );
  $("transactionList").innerHTML = transactionTable(rows);
}

function resetTransactionForm() {
  state.editingTransaction = null;
  $("transactionForm").reset();
  $("txDate").value = today();
  $("txLocation").value = state.settings.entry_mode;
  $("txCurrency").value = state.settings.entry_mode === "Delhi" ? "INR" : "GBP";
  $("txFormTitle").textContent = "Add an expense";
  $("txSubmit").textContent = "Save expense";
  $("txCancel").classList.add("hidden");
  $("txJupiter").checked = false;
}

function editTransaction(id) {
  const t = state.transactions.find(row => row.id === id);
  if (!t) return;

  state.editingTransaction = id;
  $("txAmount").value = t.amount;
  $("txCurrency").value = t.currency;
  $("txCategory").value = t.category_id || "";
  $("txDate").value = t.transaction_date;
  $("txMethod").value = t.payment_method || "Card";
  $("txLocation").value = t.location_mode || "London";
  $("txPhase").value = t.phase || "";
  $("txNotes").value = t.notes || "";
  $("txFormTitle").textContent = "Edit expense";
  $("txSubmit").textContent = "Update expense";
  $("txCancel").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function uploadReceipt(file) {
  if (!file) return null;

  const path = `${state.user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error } = await db.storage.from(window.WEALTH_CONFIG.RECEIPT_BUCKET)
    .upload(path, file, { upsert: false });

  if (error) throw new Error("Receipt upload failed. Check that the receipts bucket and policies exist. " + error.message);
  return path;
}

async function saveTransaction(e) {
  e.preventDefault();

  const amount = Number($("txAmount").value);
  if (!(amount > 0)) return toast("Enter a valid amount.");

  const currency = $("txCurrency").value;
  const otherCurrency = currency === "GBP" ? "INR" : "GBP";
  const converted = convert(amount, currency, otherCurrency);

  const file = $("txReceipt").files[0];
  let receiptPath = null;

  try {
    if (file) receiptPath = await uploadReceipt(file);

    const row = {
      user_id: state.user.id,
      transaction_type: "expense",
      amount,
      currency,
      converted_amount: converted,
      converted_currency: converted == null ? null : otherCurrency,
      exchange_rate: currentRate(),
      transaction_date: $("txDate").value,
      category_id: $("txCategory").value || null,
      payment_method: $("txMethod").value,
      location_mode: $("txLocation").value,
      phase: $("txPhase").value || null,
      notes: $("txNotes").value.trim() || null,
      receipt_path: receiptPath,
      is_recurring: false,
      recurring_frequency: null
    };

    let result;
    if (state.editingTransaction) {
      const old = state.transactions.find(t => t.id === state.editingTransaction);
      if (old?.receipt_path && !receiptPath) row.receipt_path = old.receipt_path;
      result = await db.from("transactions").update(row)
        .eq("id", state.editingTransaction).eq("user_id", state.user.id);
    } else {
      result = await db.from("transactions").insert(row);
    }

    if (result.error) throw result.error;

    if (!state.editingTransaction && $("txJupiter").checked) {
      if (currency !== "GBP" || $("txMethod").value !== "Card" || $("txLocation").value !== "London") {
        toast("Expense saved. Jupiter refund estimate was not created: select a GBP card purchase in London.");
      } else {
        await createForexRefund(row);
      }
    }

    toast("Expense saved successfully.");
    await refreshData();
    renderTransactions();
  } catch (error) {
    toast(error.message);
  }
}

async function createForexRefund(transaction) {
  const rate = currentRate();
  if (!rate) throw new Error("No GBP/INR exchange rate is available.");

  const inr = transaction.amount * rate;
  const settings = state.settings;
  const markup = inr * Number(settings.forex_markup_percent) / 100;
  const gst = markup * Number(settings.forex_gst_percent) / 100;
  const refund = markup * Number(settings.forex_refund_percent) / 100;

  const refundDate = new Date(transaction.transaction_date + "T00:00:00");
  refundDate.setDate(refundDate.getDate() + Number(settings.refund_cycle_days));

  const { data: tx } = await db.from("transactions")
    .select("id").eq("user_id", state.user.id)
    .order("created_at", { ascending: false }).limit(1).single();

  const { error } = await db.from("forex_refunds").insert({
    user_id: state.user.id,
    transaction_id: tx.id,
    purchase_amount_gbp: transaction.amount,
    purchase_amount_inr: inr,
    markup_amount_inr: markup,
    gst_amount_inr: gst,
    dcc_amount_inr: 0,
    expected_refund_inr: refund,
    expected_refund_date: refundDate.toISOString().slice(0, 10),
    status: "expected"
  });

  if (error) throw error;
}

/* ---------------- INCOME ---------------- */

function renderIncome() {
  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Income</h1><p>Keep salary, per diem, commission and other income distinct.</p></div></div>
    <div class="grid grid-2">
      <div class="card">
        <h3>Record income</h3>
        <form id="incomeForm">
          <div class="field"><label>Income source</label>
            <select id="incomeType">
              <option value="salary">Salary</option>
              <option value="per_diem">Per diem</option>
              <option value="commission">Commission</option>
              <option value="other">Other income</option>
            </select>
          </div>
          <div class="field"><label>Description</label><input id="incomeDescription" placeholder="Optional description"></div>
          <div class="form-grid">
            <div class="field"><label>Amount</label><input id="incomeAmount" type="number" min=".01" step=".01" required></div>
            <div class="field"><label>Currency</label><select id="incomeCurrency"><option>INR</option><option>GBP</option></select></div>
          </div>
          <div class="field"><label>Date received</label><input id="incomeDate" type="date" value="${today()}" required></div>
          <div class="field"><label>Notes</label><textarea id="incomeNotes"></textarea></div>
          <button class="btn btn-primary">Save income</button>
        </form>
      </div>
      <div class="card">
        <h3>Income history</h3>
        ${state.income.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Source</th><th>Amount</th></tr></thead><tbody>
          ${state.income.map(i => `<tr><td>${dateLabel(i.income_date)}</td><td>${escapeHTML(i.source_type.replace("_", " "))}</td><td>${money(i.amount, i.currency)}</td></tr>`).join("")}
        </tbody></table></div>` : `<div class="empty-state">No income recorded yet.</div>`}
      </div>
    </div>`;

  $("incomeForm").onsubmit = async e => {
    e.preventDefault();
    const row = {
      user_id: state.user.id,
      source_type: $("incomeType").value,
      description: $("incomeDescription").value.trim() || null,
      amount: Number($("incomeAmount").value),
      currency: $("incomeCurrency").value,
      income_date: $("incomeDate").value,
      notes: $("incomeNotes").value.trim() || null
    };

    const { error } = await db.from("income_entries").insert(row);
    if (error) return toast(error.message);

    toast("Income recorded.");
    await refreshData();
    renderIncome();
  };
}

/* ---------------- CATEGORIES ---------------- */

function renderCategories() {
  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Categories</h1><p>Manage the categories used when recording expenses.</p></div></div>
    <div class="grid grid-2">
      <div class="card">
        <h3>Create category</h3>
        <form id="categoryForm">
          <div class="field"><label>Category name</label><input id="categoryName" required maxlength="50" placeholder="e.g. Coffee"></div>
          <button class="btn btn-primary">Add category</button>
        </form>
      </div>
      <div class="card">
        <h3>Your categories</h3>
        ${state.categories.map(c => `<div class="setting-row">
          <span>${escapeHTML(c.name)} <span class="pill">${escapeHTML(c.category_type)}</span></span>
          <button class="btn btn-danger btn-small" data-disable-category="${c.id}">Deactivate</button>
        </div>`).join("") || `<div class="empty-state">No categories yet.</div>`}
      </div>
    </div>`;

  $("categoryForm").onsubmit = async e => {
    e.preventDefault();
    const name = $("categoryName").value.trim();
    if (!name) return;

    const { error } = await db.from("categories").insert({
      user_id: state.user.id,
      name,
      category_type: "expense"
    });

    if (error) return toast(error.message);
    await refreshData();
    renderCategories();
    toast("Category added.");
  };

  $("viewContent").addEventListener("click", async e => {
    const btn = e.target.closest("[data-disable-category]");
    if (!btn) return;
    const { error } = await db.from("categories").update({ is_active: false })
      .eq("id", btn.dataset.disableCategory).eq("user_id", state.user.id);
    if (error) return toast(error.message);
    await refreshData();
    renderCategories();
    toast("Category deactivated.");
  });
}

/* ---------------- SUBSCRIPTIONS ---------------- */

function renderSubscriptions() {
  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Subscriptions</h1><p>Keep track of recurring payments.</p></div></div>
    <div class="grid grid-2">
      <div class="card">
        <h3>Add subscription</h3>
        <form id="subscriptionForm">
          <div class="field"><label>Name</label><input id="subName" required placeholder="Netflix"></div>
          <div class="form-grid">
            <div class="field"><label>Amount</label><input id="subAmount" type="number" min=".01" step=".01" required></div>
            <div class="field"><label>Currency</label><select id="subCurrency"><option>GBP</option><option>INR</option></select></div>
          </div>
          <div class="field"><label>Frequency</label><select id="subFrequency"><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></div>
          <div class="field"><label>Next payment date</label><input id="subDate" type="date"></div>
          <div class="field"><label>Notes</label><textarea id="subNotes"></textarea></div>
          <button class="btn btn-primary">Save subscription</button>
        </form>
      </div>
      <div class="card">
        <h3>Your subscriptions</h3>
        ${state.subscriptions.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Amount</th><th>Frequency</th><th>Next date</th><th></th></tr></thead><tbody>
          ${state.subscriptions.map(s => `<tr><td>${escapeHTML(s.name)}</td><td>${money(s.amount, s.currency)}</td><td>${escapeHTML(s.frequency)}</td><td>${dateLabel(s.next_payment_date)}</td><td><button class="btn btn-danger btn-small" data-sub-off="${s.id}">Deactivate</button></td></tr>`).join("")}
        </tbody></table></div>` : `<div class="empty-state">No subscriptions recorded.</div>`}
      </div>
    </div>`;

  $("subscriptionForm").onsubmit = async e => {
    e.preventDefault();
    const { error } = await db.from("subscriptions").insert({
      user_id: state.user.id,
      name: $("subName").value.trim(),
      amount: Number($("subAmount").value),
      currency: $("subCurrency").value,
      frequency: $("subFrequency").value,
      next_payment_date: $("subDate").value || null,
      notes: $("subNotes").value.trim() || null
    });
    if (error) return toast(error.message);
    await refreshData();
    renderSubscriptions();
    toast("Subscription saved.");
  };

  $("viewContent").addEventListener("click", async e => {
    const btn = e.target.closest("[data-sub-off]");
    if (!btn) return;
    const { error } = await db.from("subscriptions").update({ is_active: false })
      .eq("id", btn.dataset.subOff).eq("user_id", state.user.id);
    if (error) return toast(error.message);
    await refreshData();
    renderSubscriptions();
    toast("Subscription deactivated.");
  });
}

/* ---------------- FOREX REFUNDS ---------------- */

function renderRefunds() {
  const expected = state.refunds
    .filter(r => r.status === "expected")
    .reduce((sum, r) => sum + Number(r.expected_refund_inr), 0);

  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Forex refunds</h1><p>Track expected Jupiter markup refunds separately from actual spending.</p></div></div>
    <div class="grid grid-3">
      <div class="card"><div class="metric-label">EXPECTED REFUNDS</div><div class="metric-value gold">${money(expected, "INR")}</div></div>
      <div class="card"><div class="metric-label">RECONCILED REFUNDS</div><div class="metric-value green">${money(state.refunds.filter(r => r.status === "reconciled").reduce((s,r) => s + Number(r.actual_refund_inr || 0), 0), "INR")}</div></div>
      <div class="card"><div class="metric-label">PENDING RECORDS</div><div class="metric-value">${state.refunds.filter(r => r.status === "expected").length}</div></div>
    </div>
    <div class="card" style="margin-top:18px">
      <h3>Refund records</h3>
      ${state.refunds.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Purchase</th><th>GBP amount</th><th>Markup</th><th>GST</th><th>Expected refund</th><th>Expected date</th><th>Status</th><th></th></tr></thead>
        <tbody>${state.refunds.map(r => `<tr>
          <td>${dateLabel(r.created_at?.slice(0,10))}</td>
          <td>${money(r.purchase_amount_gbp, "GBP")}</td>
          <td>${money(r.markup_amount_inr, "INR")}</td>
          <td>${money(r.gst_amount_inr, "INR")}</td>
          <td>${money(r.expected_refund_inr, "INR")}</td>
          <td>${dateLabel(r.expected_refund_date)}</td>
          <td><span class="pill ${r.status === "reconciled" ? "pill-green" : ""}">${escapeHTML(r.status)}</span></td>
          <td>${r.status === "expected" ? `<button class="btn btn-outline btn-small" data-reconcile="${r.id}">Reconcile</button>` : "—"}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<div class="empty-state">No forex refund records yet. Mark an eligible Jupiter card purchase when adding a GBP expense.</div>`}
    </div>`;

  $("viewContent").addEventListener("click", async e => {
    const btn = e.target.closest("[data-reconcile]");
    if (!btn) return;
    const amount = prompt("Enter the actual refund received in INR:");
    if (amount === null) return;
    const value = Number(amount);
    if (!(value >= 0)) return toast("Enter a valid refund amount.");

    const { error } = await db.from("forex_refunds").update({
      actual_refund_inr: value,
      reconciled_date: today(),
      status: "reconciled"
    }).eq("id", btn.dataset.reconcile).eq("user_id", state.user.id);

    if (error) return toast(error.message);
    await refreshData();
    renderRefunds();
    toast("Refund reconciled.");
  });
}

/* ---------------- ANALYTICS ---------------- */

function renderAnalytics() {
  const currency = state.settings.display_currency;
  const start = monthStart();
  const rows = state.transactions.filter(t =>
    t.transaction_type === "expense" && t.transaction_date >= start
  );

  const total = rows.reduce((s,t) => s + (transactionValue(t, currency) || 0), 0);
  const byCategory = {};

  rows.forEach(t => {
    const key = categoryName(t.category_id);
    byCategory[key] = (byCategory[key] || 0) + (transactionValue(t, currency) || 0);
  });

  const sorted = Object.entries(byCategory).sort((a,b) => b[1] - a[1]);

  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Analytics</h1><p>Understand where your money is going.</p></div></div>
    <div class="grid grid-3">
      <div class="card"><div class="metric-label">THIS MONTH'S SPENDING</div><div class="metric-value">${money(total, currency)}</div></div>
      <div class="card"><div class="metric-label">TRANSACTIONS</div><div class="metric-value">${rows.length}</div></div>
      <div class="card"><div class="metric-label">AVERAGE PER TRANSACTION</div><div class="metric-value">${money(rows.length ? total / rows.length : 0, currency)}</div></div>
    </div>
    <div class="grid grid-2" style="margin-top:18px">
      <div class="card"><h3>Category breakdown</h3><div class="chart-box"><canvas id="analyticsChart"></canvas></div></div>
      <div class="card"><h3>Spending by category</h3>
        ${sorted.length ? sorted.map(([name, value]) => `<div class="setting-row">
          <span>${escapeHTML(name)}</span><strong>${money(value, currency)}</strong>
        </div>`).join("") : `<div class="empty-state">No spending data for this month.</div>`}
      </div>
    </div>`;

  drawSpendingChart("analyticsChart", rows);
}

/* ---------------- SETTINGS ---------------- */

function renderSettings() {
  const s = state.settings;

  $("viewContent").innerHTML = `
    <div class="page-heading"><div><h1>Settings</h1><p>Configure your financial workspace.</p></div></div>

    <div class="grid grid-2">
      <div class="card">
        <h3>Display and entry preferences</h3>
        <form id="settingsForm">
          <div class="field"><label>Display currency</label>
            <select id="displayCurrency"><option ${s.display_currency === "GBP" ? "selected" : ""}>GBP</option><option ${s.display_currency === "INR" ? "selected" : ""}>INR</option></select>
          </div>
          <div class="field"><label>Entry mode</label>
            <select id="entryMode"><option ${s.entry_mode === "London" ? "selected" : ""}>London</option><option ${s.entry_mode === "Delhi" ? "selected" : ""}>Delhi</option></select>
          </div>
          <div class="field"><label>Comfort floor (in INR)</label><input id="comfortFloor" type="number" min="0" step="1" value="${s.comfort_floor}"></div>
          <button class="btn btn-primary">Save preferences</button>
        </form>
      </div>

      <div class="card">
        <h3>Jupiter forex assumptions</h3>
        <form id="forexForm">
          <div class="field"><label>Monthly threshold (INR, optional)</label><input id="forexThreshold" type="number" min="0" value="${s.monthly_forex_threshold ?? ""}" placeholder="Leave blank if unknown"></div>
          <div class="form-grid">
            <div class="field"><label>Markup %</label><input id="forexMarkup" type="number" step=".01" value="${s.forex_markup_percent}"></div>
            <div class="field"><label>GST %</label><input id="forexGst" type="number" step=".01" value="${s.forex_gst_percent}"></div>
            <div class="field"><label>Markup refund %</label><input id="forexRefund" type="number" step=".01" value="${s.forex_refund_percent}"></div>
            <div class="field"><label>GST refund %</label><input id="forexGstRefund" type="number" step=".01" value="${s.forex_gst_refund_percent}"></div>
            <div class="field"><label>Refund cycle (days)</label><input id="refundDays" type="number" min="0" value="${s.refund_cycle_days}"></div>
            <div class="field"><label>DCC %</label><input id="dccPercent" type="number" step=".01" value="${s.dcc_percent}"></div>
          </div>
          <button class="btn btn-primary">Save forex settings</button>
        </form>
        <p class="small muted">These are editable planning assumptions, not a confirmation of current card terms.</p>
      </div>

      <div class="card">
        <h3>Workspace PIN</h3>
        <p class="small muted">A convenience lock in addition to your Supabase sign-in. It is not a replacement for account security.</p>
        <form id="pinSetupForm">
          <div class="field"><label>New PIN (4–8 digits)</label><input id="newPin" type="password" inputmode="numeric" minlength="4" maxlength="8" pattern="[0-9]{4,8}" required></div>
          <div class="field"><label>Confirm PIN</label><input id="confirmPin" type="password" inputmode="numeric" minlength="4" maxlength="8" pattern="[0-9]{4,8}" required></div>
          <button class="btn btn-primary">Set or change PIN</button>
        </form>
        ${s.pin_hash ? `<button class="btn btn-danger btn-small" id="removePin" style="margin-top:12px">Remove PIN lock</button>` : `<p class="small muted">No PIN is currently configured.</p>`}
      </div>

      <div class="card">
        <h3>Data and account</h3>
        <p class="small muted">Signed in as ${escapeHTML(state.user.email)}.</p>
        <div class="actions">
          <button class="btn btn-outline" id="exportExcel">Export Excel workbook</button>
          <button class="btn btn-outline" id="exportCsv">Export transactions CSV</button>
          <button class="btn btn-outline" id="refreshData">Refresh data</button>
          <button class="btn btn-danger" id="settingsLogout">Sign out</button>
        </div>
      </div>
    </div>`;

  $("settingsForm").onsubmit = async e => {
    e.preventDefault();
    try {
      await saveSettings({
        display_currency: $("displayCurrency").value,
        entry_mode: $("entryMode").value,
        comfort_floor: Number($("comfortFloor").value || 0)
      });
      await refreshData();
      toast("Preferences saved.");
      renderSettings();
    } catch (err) { toast(err.message); }
  };

  $("forexForm").onsubmit = async e => {
    e.preventDefault();
    try {
      await saveSettings({
        monthly_forex_threshold: $("forexThreshold").value === "" ? null : Number($("forexThreshold").value),
        forex_markup_percent: Number($("forexMarkup").value),
        forex_gst_percent: Number($("forexGst").value),
        forex_refund_percent: Number($("forexRefund").value),
        forex_gst_refund_percent: Number($("forexGstRefund").value),
        refund_cycle_days: Number($("refundDays").value),
        dcc_percent: Number($("dccPercent").value)
      });
      toast("Forex settings saved.");
      renderSettings();
    } catch (err) { toast(err.message); }
  };

  $("pinSetupForm").onsubmit = async e => {
    e.preventDefault();
    const pin = $("newPin").value;
    if (pin !== $("confirmPin").value) return toast("PINs do not match.");
    if (!/^\d{4,8}$/.test(pin)) return toast("Use 4 to 8 digits.");
    try {
      const pin_hash = await makePinHash(pin);
      await saveSettings({ pin_hash });
      sessionStorage.setItem("wj_pin_ok", "1");
      toast("PIN saved. It will be required on your next app visit.");
      renderSettings();
    } catch (err) { toast(err.message); }
  };

  if ($("removePin")) $("removePin").onclick = async () => {
    if (!confirm("Remove the workspace PIN lock?")) return;
    try {
      await saveSettings({ pin_hash: null });
      toast("PIN lock removed.");
      renderSettings();
    } catch (err) { toast(err.message); }
  };

  $("exportExcel").onclick = exportWorkbook;
  $("exportCsv").onclick = exportTransactionsCsv;
  $("refreshData").onclick = async () => {
    await refreshData();
    renderSettings();
    toast("Data refreshed.");
  };
  $("settingsLogout").onclick = async () => {
    await db.auth.signOut();
    sessionStorage.removeItem("wj_pin_ok");
    renderLogin();
  };
}

/* ---------------- EXPORTS ---------------- */

function exportTransactionsCsv() {
  const rows = state.transactions.map(t => ({
    Date: t.transaction_date,
    Type: t.transaction_type,
    Amount: t.amount,
    Currency: t.currency,
    Category: categoryName(t.category_id),
    Payment: t.payment_method,
    Location: t.location_mode,
    Phase: t.phase,
    Notes: t.notes
  }));

  const headers = Object.keys(rows[0] || {
    Date: "", Type: "", Amount: "", Currency: "",
    Category: "", Payment: "", Location: "", Phase: "", Notes: ""
  });

  const csv = [
    headers.join(","),
    ...rows.map(row => headers.map(h =>
      `"${String(row[h] ?? "").replace(/"/g, '""')}"`
    ).join(","))
  ].join("\n");

  downloadBlob(csv, "wealth-journal-transactions.csv", "text/csv;charset=utf-8");
}

function exportTransactions() {
  if (!window.XLSX) return toast("Excel export library is unavailable.");
  const ws = XLSX.utils.json_to_sheet(state.transactions.map(t => ({
    Date: t.transaction_date,
    Type: t.transaction_type,
    Amount: Number(t.amount),
    Currency: t.currency,
    Category: categoryName(t.category_id),
    Payment: t.payment_method,
    Location: t.location_mode,
    Phase: t.phase,
    Notes: t.notes
  })));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Transactions");
  XLSX.writeFile(wb, "Wealth-Journal-Transactions.xlsx");
}

function exportWorkbook() {
  if (!window.XLSX) return toast("Excel export library is unavailable.");
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.transactions.map(t => ({
      Date: t.transaction_date,
      Type: t.transaction_type,
      Amount: Number(t.amount),
      Currency: t.currency,
      Category: categoryName(t.category_id),
      Payment: t.payment_method,
      Notes: t.notes
    }))
  ), "Transactions");

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.income.map(i => ({
      Date: i.income_date,
      Source: i.source_type,
      Description: i.description,
      Amount: Number(i.amount),
      Currency: i.currency,
      Notes: i.notes
    }))
  ), "Income");

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    state.refunds.map(r => ({
      PurchaseGBP: Number(r.purchase_amount_gbp),
      PurchaseINR: Number(r.purchase_amount_inr),
      MarkupINR: Number(r.markup_amount_inr),
      GSTINR: Number(r.gst_amount_inr),
      ExpectedRefundINR: Number(r.expected_refund_inr),
      ActualRefundINR: r.actual_refund_inr,
      ExpectedDate: r.expected_refund_date,
      Status: r.status
    }))
  ), "Forex Refunds");

  XLSX.writeFile(wb, "Wealth-Journal-Export.xlsx");
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------------- STARTUP ---------------- */


async function startApp(session) {
  state.user = session.user;
  setLoading();

  try {
    await ensureSettings();
    await seedCategories();

    // Create the workspace elements before refreshing data.
    renderShell();

    // refreshData() updates elements created by renderShell().
    await refreshData();

    if (!maybeRequirePin()) {
      navigate("dashboard");
    }
  } catch (error) {
    $("app").innerHTML = `
      <div class="loading-screen">
        <div class="brand-symbol">DNB</div>
        <h2>We couldn't load your workspace.</h2>
        <p>${escapeHTML(error.message)}</p>
        <button class="btn btn-outline" onclick="location.reload()">Try again</button>
      </div>`;
    console.error(error);
  }
}


async function boot() {
  if (!db) {
    $("app").innerHTML = "<p>Supabase is not configured. Check config.js.</p>";
    return;
  }

  const { data, error } = await db.auth.getSession();
  if (error) {
    renderLogin();
    return;
  }

  if (data.session) {
    await startApp(data.session);
  } else {
    renderLogin();
  }

  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session && !state.user) {
      setTimeout(() => startApp(session), 0);
    }
    if (event === "SIGNED_OUT") {
      state.user = null;
      state.settings = null;
      sessionStorage.removeItem("wj_pin_ok");
      renderLogin();
    }
  });
}

document.addEventListener("DOMContentLoaded", boot);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
  });
}
