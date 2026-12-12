/* Stage 2: accounts, pot limit, merged bills, bill dates, planning data in Supabase. Load after app.js. */
(() => {
  state.accounts = [];
  const TYPES = { bank: "Bank", jupiter: "Jupiter", cash: "Cash", investment: "Investment",
    other_asset: "Other asset", credit_card: "Credit card (owed)", loan: "Loan (owed)" };
  const HOLDS_POTS = ["bank", "jupiter", "cash"];
  const prefix = uid => `wealth_journal_${uid}_`;
  const localSave = savePlanningData;

  TITLES.accounts = "Accounts";
  TITLES.recurring = "Bills";
  NAVIGATION.forEach(group => {
    group.items = group.items.filter(item => item[0] !== "subscriptions");
    group.items.forEach(item => { if (item[0] === "recurring") item[2] = "Bills"; });
  });
  NAVIGATION[NAVIGATION.length - 1].items.unshift(["accounts", "▣", "Accounts"]);
  BACKUP_TABLES.splice(1, 0, "accounts");

  async function loadExtras(uid) {
    const accounts = await db.from("accounts").select("*").eq("user_id", uid)
      .eq("is_active", true).order("created_at");
    if (accounts.error) return toast("Accounts not loaded. Has the SQL file been run?");
    state.accounts = accounts.data;

    const planning = await db.from("planning_data").select("*").eq("user_id", uid);
    if (planning.error) return;
    const saved = new Set(planning.data.map(row => row.section));
    planning.data.forEach(row =>
      localStorage.setItem(prefix(uid) + row.section, JSON.stringify(row.data)));
    /* First run: move anything that exists only on this device. */
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix(uid))) continue;
      const section = key.slice(prefix(uid).length);
      if (saved.has(section)) continue;
      try { await upsertPlanning(uid, section, JSON.parse(localStorage.getItem(key))); }
      catch (error) { console.warn(error); }
    }
  }

  async function upsertPlanning(uid, section, data) {
    const result = await db.from("planning_data")
      .upsert({ user_id: uid, section, data, updated_at: new Date().toISOString() });
    if (result.error) toast("Saved on this device only: " + result.error.message);
  }

  savePlanningData = (section, data) => {
    localSave(section, data);
    upsertPlanning(state.user.id, section, data);
  };

  const baseRefresh = refreshData;
  refreshData = async (...args) => {
    await baseRefresh(...args);
    state.subscriptions = []; /* now part of Bills; avoids double counting */
    await loadExtras(state.user.id);
  };

  renderSubscriptions = () => navigate("recurring", false);
  openSubscriptionForm = () => openRecurringForm();

  /* ---------- Accounts ---------- */
  const basePage = renderPage;
  renderPage = view => view === "accounts" ? renderAccounts() : basePage(view);

  const options = (list, selected) => list.map(([value, label]) =>
    `<option value="${value}" ${value === selected ? "selected" : ""}>${escapeHTML(label)}</option>`).join("");
  const holders = () => state.accounts.filter(a => HOLDS_POTS.includes(a.account_type))
    .map(a => [a.id, a.name]);

  function renderAccounts() {
    const loose = activePots().filter(p => !p.account_id);
    $("pageContent").innerHTML = `
      ${pageHeading("Accounts", "Balances change only when you update them.")}
      <button class="btn btn-primary btn-block" id="addAccount">+ Add account</button>
      <section class="card">
        ${state.accounts.map(a => `
          <div class="payment-item">
            <div>
              <div class="payment-description">${escapeHTML(a.name)}</div>
              <div class="payment-date">${TYPES[a.account_type]}, updated ${dateLabel(formatDate(new Date(a.balance_updated_at)))}</div>
            </div>
            <div>
              <div class="payment-amount">${displayAmount(a.balance, a.currency)}</div>
              <button class="btn btn-outline btn-small" data-edit="${a.id}">Update</button>
            </div>
          </div>`).join("") || `<p class="dash-empty">No accounts yet.</p>`}
      </section>
      ${loose.length && holders().length ? `
        <section class="card">
          <h2>Link your pots</h2>
          ${loose.map(p => `
            <div class="field"><label>${escapeHTML(p.name)}</label>
              <select data-pot="${p.id}">${options([["", "Choose account"], ...holders()])}</select>
            </div>`).join("")}
        </section>` : ""}`;

    $("addAccount").onclick = () => accountForm();
    document.querySelectorAll("[data-edit]").forEach(button =>
      button.onclick = () => accountForm(state.accounts.find(a => a.id === button.dataset.edit)));
    document.querySelectorAll("[data-pot]").forEach(select => select.onchange = async () => {
      const result = await db.from("pots").update({ account_id: select.value || null })
        .eq("id", select.dataset.pot);
      if (result.error) return toast(result.error.message);
      await refreshData();
      renderAccounts();
    });
  }

  function accountForm(account) {
    $("pageContent").innerHTML = `
      ${pageHeading(account ? "Update account" : "Add account")}
      <section class="card form-card"><form id="accountForm">
        <div class="field"><label>Name</label>
          <input id="accName" required value="${escapeHTML(account?.name || "")}"></div>
        <div class="field"><label>Type</label>
          <select id="accType">${options(Object.entries(TYPES), account?.account_type)}</select></div>
        <div class="field"><label>Balance (or amount owed)</label>
          <input id="accBalance" type="number" min="0" step="0.01" required value="${account?.balance ?? ""}"></div>
        <div class="field"><label>Currency</label>
          <select id="accCurrency">${options(["INR", "GBP", "USD", "EUR"].map(c => [c, c]), account?.currency)}</select></div>
        <div class="form-actions">
          <button type="button" class="btn btn-outline" onclick="navigate('accounts', false)">Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
        ${account ? `<button type="button" class="btn btn-outline btn-block" id="removeAccount">Remove account</button>` : ""}
      </form></section>`;

    const write = async changes => {
      const result = account
        ? await db.from("accounts").update(changes).eq("id", account.id)
        : await db.from("accounts").insert({ ...changes, user_id: state.user.id });
      if (result.error) return toast(result.error.message);
      await refreshData();
      navigate("accounts", false);
    };
    $("accountForm").onsubmit = event => {
      event.preventDefault();
      write({ name: $("accName").value.trim(), account_type: $("accType").value,
        balance: numberValue($("accBalance").value), currency: $("accCurrency").value,
        balance_updated_at: new Date().toISOString() });
    };
    if (account) $("removeAccount").onclick = async () => {
      if (activePots().some(p => p.account_id === account.id && potBalance(p.id) > 0))
        return toast("Withdraw the money in its pots first.");
      if (window.confirm("Remove this account?")) write({ is_active: false });
    };
  }

  /* ---------- Pot deposits cannot exceed the account balance ---------- */
  const baseMovement = openPotMovement;
  openPotMovement = (id, type = "deposit") => {
    baseMovement(id, type);
    if (type !== "deposit" || !$("potMovementForm")) return;
    const pot = state.pots.find(p => p.id === id);
    $("potMovementForm").insertAdjacentHTML("afterbegin", `
      <div class="field"><label>Account holding this pot</label>
        <select id="potAccount" required ${pot.account_id ? "disabled" : ""}>
          ${options([["", "Choose account"], ...holders()], pot.account_id)}
        </select></div>`);
  };

  const baseSaveMovement = savePotMovement;
  savePotMovement = async (id, type) => {
    if (type !== "deposit") return baseSaveMovement(id, type);
    const pot = state.pots.find(p => p.id === id);
    const account = state.accounts.find(a => a.id === $("potAccount")?.value);
    if (!account) return toast("Add or choose an account first (More, Accounts).");
    if (activePots().some(p => p.id !== id && !p.account_id && potBalance(p.id) > 0))
      return toast("Link your other pots in Accounts first.");

    const inAccount = activePots().filter(p => p.id === id || p.account_id === account.id)
      .map(p => convert(potBalance(p.id), p.currency, account.currency));
    const adding = convert(numberValue($("potMovementAmount").value), pot.currency, account.currency);
    if (adding === null || inAccount.includes(null)) return toast("No exchange rate available.");

    const free = numberValue(account.balance) - inAccount.reduce((a, b) => a + b, 0);
    if (adding > free + 0.005)
      return toast(`Only ${displayAmount(Math.max(0, free), account.currency)} is free in ${account.name}.`);

    if (!pot.account_id) {
      const linked = await db.from("pots").update({ account_id: account.id }).eq("id", id);
      if (linked.error) return toast(linked.error.message);
    }
    return baseSaveMovement(id, type);
  };

  /* ---------- Bills: next due date follows the frequency ---------- */
  function nextDue(start, frequency) {
    if (start > today()) return start;
    const months = { monthly: 1, quarterly: 3, yearly: 12 }[frequency];
    let date = start;
    for (let n = 1; date <= today() && n < 2000; n++)
      date = months ? addMonths(start, months * n) : advanceRecurringDate(date, frequency);
    return date;
  }

  const baseForm = openRecurringForm;
  openRecurringForm = (id = null) => {
    baseForm(id);
    if (!$("recurringForm")) return;
    const rule = state.recurringRules.find(r => r.id === id);
    const start = $("recurringStartDate");
    const frequency = $("recurringFrequency");
    const update = () => {
      if (start.value) $("recurringNextDate").value = nextDue(start.value, frequency.value);
    };
    start.parentElement.querySelector("label").textContent = "Last paid date (or first due date)";
    start.addEventListener("change", update);
    frequency.addEventListener("change", update);
    if (!rule) update();
    $("recurringForm").insertAdjacentHTML("afterbegin",
      `<label><input type="checkbox" id="isSubscription" ${rule?.is_subscription ? "checked" : ""}> Subscription</label>`);
  };

  const baseSaveRule = saveRecurringRule;
  saveRecurringRule = async (id = null) => {
    const flag = Boolean($("isSubscription")?.checked);
    const name = $("recurringDescription").value.trim();
    const old = state.recurringRules.find(r => r.id === id);
    /* If the schedule changed, clear unpaid future dates so they are rebuilt. */
    if (old && (old.frequency !== $("recurringFrequency").value ||
        old.next_due_date !== $("recurringNextDate").value ||
        numberValue(old.amount) !== numberValue($("recurringAmount").value))) {
      const cleared = await db.from("recurring_occurrences").delete()
        .eq("recurring_rule_id", id).eq("status", "planned").gte("due_date", today());
      if (cleared.error) return toast(cleared.error.message);
    }
    await baseSaveRule(id);
    const rule = state.recurringRules.filter(r => id ? r.id === id : r.description === name)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (rule && Boolean(rule.is_subscription) !== flag) {
      const result = await db.from("recurring_rules").update({ is_subscription: flag }).eq("id", rule.id);
      if (result.error) return toast(result.error.message);
      rule.is_subscription = flag;
    }
  };

  /* ---------- Delete (hide) an empty pot ---------- */
  const basePots = renderPots;
  renderPots = () => {
    basePots();
    if (!activePots().length) return;
    $("pageContent").insertAdjacentHTML("beforeend", `
      <section class="card">
        <h2>Delete a pot</h2>
        ${activePots().map(p => `
          <div class="payment-item">
            <div class="payment-description">${escapeHTML(p.name)}, ${displayAmount(potBalance(p.id), p.currency)}</div>
            <button class="btn btn-outline btn-small" data-delete-pot="${p.id}">Delete</button>
          </div>`).join("")}
      </section>`);
    document.querySelectorAll("[data-delete-pot]").forEach(button => button.onclick = async () => {
      const id = button.dataset.deletePot;
      if (potBalance(id) > 0) return toast("Withdraw the money from this pot first.");
      if (!window.confirm("Delete this pot?")) return;
      const result = await db.from("pots").update({ is_active: false }).eq("id", id);
      if (result.error) return toast(result.error.message);
      await refreshData();
      navigate("pots", false);
    });
  };

  /* ---------- Ignore a second tap while a save is running ---------- */
  let busy = false;
  const once = save => async (...args) => {
    if (busy) return;
    busy = true;
    try { return await save(...args); } finally { busy = false; }
  };
  savePot = once(savePot);
  savePotMovement = once(savePotMovement);
  saveRecurringRule = once(saveRecurringRule);
  saveTransaction = once(saveTransaction);
  saveIncome = once(saveIncome);
  saveGoal = once(saveGoal);

  /* ---------- Full reset also clears accounts and planning data ---------- */
  const baseReset = resetAllFinancialData;
  resetAllFinancialData = async () => {
    const before = state.view;
    await baseReset();
    if (before === "dashboard" || state.view !== "dashboard") return; /* cancelled or failed */
    const uid = state.user.id;
    for (const table of ["accounts", "planning_data"]) {
      const result = await db.from(table).delete().eq("user_id", uid);
      if (result.error) return toast(`Could not reset ${table}: ${result.error.message}`);
    }
    Object.keys(localStorage).filter(key => key.startsWith(prefix(uid)))
      .forEach(key => localStorage.removeItem(key));
    await refreshData();
    navigate("dashboard", false);
  };

  /* If app.js had already started before this file loaded, load now. */
  db.auth.getSession().then(async ({ data }) => {
    if (!data.session) return;
    await loadExtras(data.session.user.id);
    if (state.user && state.view === "accounts") renderAccounts();
  });
})();
