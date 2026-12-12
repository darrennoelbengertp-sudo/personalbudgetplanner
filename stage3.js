/* Stage 3: five tabs, Activity, segmented Plan and Calendar, account on entries, transfers. */
(() => {
  state.transfers = [];
  TITLES.activity = "Activity";
  TITLES.plan = "Plan";
  const meta = document.querySelector('meta[name="viewport"]');
  meta.content = "width=device-width, initial-scale=1, viewport-fit=cover";

  /* Transfers are kept apart so they never count as spending. */
  const baseRefresh = refreshData;
  refreshData = async (...args) => {
    await baseRefresh(...args);
    state.transfers = state.transactions.filter(t => t.transaction_type === "internal_transfer" && t.to_account_id);
    state.transactions = state.transactions.filter(t => !state.transfers.includes(t));
  };

  const TABS = [
    ["dashboard", "Home", "M4 11l8-7 8 7v9h-5v-6H9v6H4z", ["dashboard"]],
    ["activity", "Activity", "M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3", ["activity", "transactions", "income", "refunds"]],
    ["plan", "Plan", "M12 3a9 9 0 109 9h-9z M16 3.5a9 9 0 014.5 4.5H16z", ["plan", "budgets", "goals", "pots"]],
    ["calendar", "Calendar", "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4", ["calendar", "recurring"]],
    ["more", "More", "M5 12h.01 M12 12h.01 M19 12h.01", []]
  ];
  const bar = document.createElement("nav");
  bar.id = "iosTabs";
  bar.innerHTML = TABS.map(([view, label, path]) =>
    `<button data-tab="${view}"><svg viewBox="0 0 24 24"><path d="${path}"/></svg>${label}</button>`).join("");
  bar.onclick = event => {
    const button = event.target.closest("[data-tab]");
    if (button && state.user) navigate(button.dataset.tab);
  };
  document.body.appendChild(bar);

  const basePage = renderPage;
  renderPage = view => {
    const tab = (TABS.find(t => t[3].includes(view)) || TABS[4])[0];
    bar.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    if (view === "plan") return navigate("budgets", false);
    if (view === "activity") return renderActivity();
    basePage(view);
  };

  /* ---------- Segmented controls ---------- */
  const segment = (items, current) => `<div class="seg">${items.map(([key, label]) =>
    `<button type="button" data-seg="${key}" class="${key === current ? "on" : ""}">${label}</button>`).join("")}</div>`;
  function addSegment(items, current) {
    $("pageContent").insertAdjacentHTML("afterbegin", segment(items, current));
    $("pageContent").querySelectorAll("[data-seg]").forEach(b =>
      b.onclick = () => navigate(b.dataset.seg, false));
  }
  const PLAN = [["budgets", "Budget"], ["goals", "Goals"], ["pots", "Pots"]];
  const CAL = [["calendar", "Month"], ["recurring", "Bills"]];
  const wrap = (render, items, current) => () => { render(); addSegment(items, current); };
  renderBudgets = wrap(renderBudgets, PLAN, "budgets");
  renderGoals = wrap(renderGoals, PLAN, "goals");
  renderPots = wrap(renderPots, PLAN, "pots");
  renderCalendar = wrap(renderCalendar, CAL, "calendar");
  renderRecurring = wrap(renderRecurring, CAL, "recurring");

  /* ---------- Activity ---------- */
  let filter = "all";
  let month = today().slice(0, 7);
  const accountName = id => state.accounts.find(a => a.id === id)?.name || "";

  function entries() {
    const row = (kind, id, date, title, note, amount, currency) => ({ kind, id, date, title, note, amount, currency });
    return [
      ...state.transactions.map(t => row("expenses", t.id, t.transaction_date, t.notes || "Expense",
        [getTransactionCategory(t), accountName(t.account_id)].filter(Boolean).join(", "), t.amount, t.currency)),
      ...state.income.map(i => row("income", i.id, i.income_date, i.description || "Income",
        accountName(i.account_id), i.amount, i.currency)),
      ...state.transfers.map(t => row("transfers", t.id, t.transaction_date, t.notes || "Transfer",
        `${accountName(t.account_id)} to ${accountName(t.to_account_id)}`, t.amount, t.currency)),
      ...state.potTransactions.map(p => row("transfers", "pot", p.transaction_date,
        state.pots.find(x => x.id === p.pot_id)?.name || "Pot",
        p.transaction_type === "allocation" ? "Added to pot" : "Out of pot", p.amount, p.currency))
    ].filter(e => String(e.date).startsWith(month) && (filter === "all" || e.kind === filter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function renderActivity() {
    const list = entries();
    const days = [...new Set(list.map(e => e.date))];
    const filters = [["all", "All"], ["expenses", "Expenses"], ["income", "Income"], ["transfers", "Transfers"]];
    if (isUK()) filters.push(["refunds", "Refunds"]);
    $("pageContent").innerHTML = `
      <div class="page-heading"><h1>Activity</h1>
        <input type="month" id="actMonth" value="${month}" aria-label="Month"></div>
      ${segment(filters, filter)}
      <div class="seg">
        <button id="addExpense">+ Expense</button><button id="addIncome">+ Income</button><button id="addTransfer">+ Transfer</button>
      </div>
      ${days.map(day => `<h3>${dateLabel(day)}</h3><section class="card">
        ${list.filter(e => e.date === day).map(e => `
          <button class="ios-row" data-kind="${e.kind}" data-id="${e.id}">
            <span>${escapeHTML(e.title)}<small>${escapeHTML(e.note)}</small></span>
            <span>${e.kind === "income" ? "+" : ""}${displayAmount(e.amount, e.currency)}</span>
          </button>`).join("")}</section>`).join("") || `<p class="dash-empty">Nothing this month.</p>`}`;

    $("actMonth").onchange = e => { month = e.target.value || month; renderActivity(); };
    $("pageContent").querySelectorAll("[data-seg]").forEach(b => b.onclick = () => {
      if (b.dataset.seg === "refunds") return navigate("refunds");
      filter = b.dataset.seg;
      renderActivity();
    });
    $("addExpense").onclick = () => openTransactionForm();
    $("addIncome").onclick = () => openIncomeForm();
    $("addTransfer").onclick = transferForm;
    $("pageContent").querySelectorAll("[data-kind]").forEach(b => b.onclick = async () => {
      const { kind, id } = b.dataset;
      if (kind === "expenses") return openTransactionForm(id);
      if (kind === "income") return openIncomeForm(id);
      if (id === "pot") return navigate("pots");
      if (!window.confirm("Delete this transfer?")) return;
      const result = await db.from("transactions").delete().eq("id", id);
      if (result.error) return toast(result.error.message);
      await refreshData();
      renderActivity();
    });
  }

  const accountOptions = (selected, blank) => `<option value="">${blank}</option>` + state.accounts.map(a =>
    `<option value="${a.id}" ${a.id === selected ? "selected" : ""}>${escapeHTML(a.name)}</option>`).join("");

  function transferForm() {
    if (state.accounts.length < 2) return toast("Add at least two accounts first.");
    $("pageContent").innerHTML = `${pageHeading("Transfer", "Balances don't change. Update them in Accounts.")}
      <section class="card"><form id="transferForm">
        <div class="field"><label>From</label><select id="trFrom" required>${accountOptions("", "Choose")}</select></div>
        <div class="field"><label>To</label><select id="trTo" required>${accountOptions("", "Choose")}</select></div>
        <div class="field"><label>Amount (in the From account's currency)</label><input id="trAmount" type="number" min="0.01" step="0.01" required></div>
        <div class="field"><label>Date</label><input id="trDate" type="date" value="${today()}" required></div>
        <div class="field"><label>Note</label><input id="trNote"></div>
        <button class="btn btn-primary btn-block">Save transfer</button>
      </form></section>`;
    let saving = false;
    $("transferForm").onsubmit = async event => {
      event.preventDefault();
      const from = state.accounts.find(a => a.id === $("trFrom").value);
      if (saving) return;
      if (from.id === $("trTo").value) return toast("Choose two different accounts.");
      saving = true;
      const result = await db.from("transactions").insert({
        user_id: state.user.id, transaction_type: "internal_transfer",
        amount: numberValue($("trAmount").value), currency: from.currency,
        transaction_date: $("trDate").value, account_id: from.id,
        to_account_id: $("trTo").value, notes: $("trNote").value.trim() || null });
      saving = false;
      if (result.error) return toast(result.error.message);
      await refreshData();
      navigate("activity", false);
    };
  }

  /* ---------- Account on expense and income ---------- */
  function withAccount(openForm, save, formId, table, key, label) {
    const open = (...args) => {
      openForm(...args);
      const current = state[key].find(x => x.id === args[0]);
      $(formId)?.insertAdjacentHTML("afterbegin", `<div class="field"><label>${label}</label>
        <select id="entryAccount">${accountOptions(current?.account_id, "Not specified")}</select></div>`);
    };
    const store = async (id = null, ...rest) => {
      const select = $("entryAccount");
      const account = select?.value || null;
      const before = new Set(state[key].map(x => x.id));
      await save(id, ...rest);
      const row = state[key].find(x => id ? x.id === id : !before.has(x.id));
      if (!select || !row || (row.account_id || null) === account) return;
      const result = await db.from(table).update({ account_id: account }).eq("id", row.id);
      if (result.error) return toast(result.error.message);
      row.account_id = account;
      if (state.view === "activity") renderActivity();
    };
    return [open, store];
  }
  [openTransactionForm, saveTransaction] = withAccount(openTransactionForm, saveTransaction,
    "transactionForm", "transactions", "transactions", "Paid from");
  [openIncomeForm, saveIncome] = withAccount(openIncomeForm, saveIncome,
    "incomeForm", "income_entries", "income", "Paid into");

  /* ---------- More ---------- */
  const MORE = {
    Reports: [["summary", "Monthly summary"], ["analytics", "Charts"], ["comparison", "Compare months"]],
    Forecast: [["forecast", "Cash-flow forecast"]],
    Planning: [["emergency", "Emergency fund"], ["relocation", "London relocation"]],
    Settings: [["accounts", "Accounts"], ["categories", "Categories"], ["warnings", "Warnings and reminders"],
      ["search", "Search"], ["backup", "Backup and data"], ["settings", "Profile and security"]]
  };
  renderMore = () => {
    $("pageContent").innerHTML = `<h1>More</h1>` + Object.entries(MORE).map(([title, items]) =>
      `<h3>${title}</h3><section class="card">${items.map(([view, label]) =>
        `<button class="ios-row" onclick="navigate('${view}')"><span>${label}</span><span>›</span></button>`).join("")}</section>`).join("") +
      `<button class="btn btn-outline btn-block" onclick="signOut()">Sign out</button>`;
  };
})();
