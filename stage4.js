/* Stage 4: simple Bills with payment history, net worth, safe to spend, new Home. */
(() => {
  const show = (amount, currency) => displayAmount(amount, currency);
  const ruleDates = id => state.recurringOccurrences.filter(o => o.recurring_rule_id === id);
  const activeRules = () => state.recurringRules.filter(r => r.is_active !== false);

  function nextDue(rule) {
    const planned = ruleDates(rule.id).filter(o => o.status === "planned").map(o => o.due_date).sort()[0];
    if (planned) return planned;
    let date = rule.next_due_date;
    for (let n = 0; n < 60 && ruleDates(rule.id).some(o => o.due_date === date); n++)
      date = advanceRecurringDate(date, rule.frequency);
    return date;
  }

  /* Keeps future dates coming, once per visit to the app. */
  let generated = false;
  function topUp(redraw) {
    if (generated) return;
    generated = true;
    generateRecurringOccurrences().then(count => count && redraw())
      .catch(error => { generated = false; toast(error.message); });
  }

  /* ---------- Bills ---------- */
  const row = (id, title, note, value) => `<button class="ios-row" data-rule="${id}">
    <span>${escapeHTML(title)}<small>${note}</small></span><span>${value}</span></button>`;

  function calendarSwitch() {
    $("pageContent").insertAdjacentHTML("afterbegin",
      `<div class="seg"><button onclick="navigate('calendar', false)">Month</button><button class="on">Bills</button></div>`);
  }

  renderRecurring = () => {
    const rules = activeRules().sort((a, b) => nextDue(a).localeCompare(nextDue(b)));
    const ended = state.recurringRules.filter(r => r.is_active === false);
    const list = items => items.map(r => row(r.id, r.description,
      r.is_active === false ? "Ended" : `${frequencyLabel(r.frequency)}, ${nextDue(r) < today() ? "overdue since" : "due"} ${dateLabel(nextDue(r))}`,
      (r.rule_type === "income" ? "+" : "") + show(r.amount, r.currency))).join("");

    $("pageContent").innerHTML = `<h1>Bills</h1>
      <button class="btn btn-primary btn-block" onclick="openRecurringForm()">+ Add bill or subscription</button>
      <section class="card">${list(rules) || `<p class="dash-empty">No bills yet.</p>`}</section>
      ${ended.length ? `<h3>Ended</h3><section class="card">${list(ended)}</section>` : ""}`;
    calendarSwitch();
    $("pageContent").querySelectorAll("[data-rule]").forEach(b => b.onclick = () => detail(b.dataset.rule));
    topUp(() => state.view === "recurring" && renderRecurring());
  };

  function detail(id) {
    const rule = state.recurringRules.find(r => r.id === id);
    const history = ruleDates(id).filter(o => o.status === "paid")
      .sort((a, b) => b.due_date.localeCompare(a.due_date));
    const active = rule.is_active !== false;
    const due = nextDue(rule);

    $("pageContent").innerHTML = `<h1>${escapeHTML(rule.description)}</h1>
      <p class="muted">${show(rule.amount, rule.currency)}, ${frequencyLabel(rule.frequency)}${active ? `. Next due ${dateLabel(due)}` : ". Ended"}</p>
      ${active ? `<section class="card"><form id="payForm">
        <div class="field"><label>Amount</label><input id="payAmount" type="number" min="0.01" step="0.01" value="${rule.amount}" required></div>
        <div class="field"><label>Paid on</label><input id="payDate" type="date" value="${today()}" required></div>
        <div class="field"><label>Account</label><select id="payAccount"><option value="">Not specified</option>
          ${state.accounts.map(a => `<option value="${a.id}">${escapeHTML(a.name)}</option>`).join("")}</select></div>
        <div class="field"><label>Method</label><select id="payMethod">
          <option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="cash">Cash</option></select></div>
        <button class="btn btn-primary btn-block">${rule.rule_type === "income" ? "Mark received" : "Mark paid"}</button>
      </form></section>` : ""}
      <h3>Payment history</h3>
      <section class="card">${history.map(o => `<div class="ios-row">
        <span>${dateLabel(o.actual_date || o.due_date)}<small>For ${dateLabel(o.due_date)}</small></span>
        <span>${show(o.amount, o.currency)} <button class="btn btn-outline btn-small" data-undo="${o.id}">Undo</button></span>
      </div>`).join("") || `<p class="dash-empty">No payments yet.</p>`}</section>
      ${active ? `<button class="btn btn-outline btn-block" id="editBill">Edit</button>
        <button class="btn btn-outline btn-block red" id="endBill">End subscription or bill</button>` : ""}
      <button class="btn btn-outline btn-block" onclick="navigate('recurring', false)">Back to Bills</button>`;

    document.querySelectorAll("[data-undo]").forEach(b => b.onclick = () => guard(() => undo(rule, b.dataset.undo)));
    if (!active) return;
    $("payForm").onsubmit = event => { event.preventDefault(); guard(() => pay(rule, due)); };
    $("editBill").onclick = () => openRecurringForm(id);
    $("endBill").onclick = () => window.confirm("End it? No more dates will be created. History stays.") && guard(async () => {
      check(await db.from("recurring_rules").update({ is_active: false }).eq("id", id));
      check(await db.from("recurring_occurrences").delete().eq("recurring_rule_id", id).eq("status", "planned"));
      await refreshData();
      navigate("recurring", false);
    });
  }

  let busy = false;
  const check = result => { if (result.error) throw result.error; return result; };
  async function guard(work) {
    if (busy) return;
    busy = true;
    try { await work(); } catch (error) { toast(error.message); } finally { busy = false; }
  }

  async function pay(rule, due) {
    const amount = numberValue($("payAmount").value);
    const date = $("payDate").value;
    const account_id = $("payAccount").value || null;
    const income = rule.rule_type === "income";
    const table = income ? "income_entries" : "transactions";
    const record = { user_id: state.user.id, amount, currency: rule.currency, account_id };

    if (income) Object.assign(record, { income_date: date, description: rule.description,
      source_type: /salary/i.test(rule.description) ? "salary" : "other" });
    else {
      Object.assign(record, { transaction_date: date, notes: rule.description, category_id: rule.category_id,
        transaction_type: "expense", payment_method: $("payMethod").value,
        location_mode: isUK() ? "London" : "Delhi" });
      if (rule.currency === "GBP") {
        const rate = (await fetchRate(date))?.rate || currentRate();
        if (!rate) throw new Error("No exchange rate available.");
        Object.assign(record, { exchange_rate: rate, converted_currency: "INR", converted_amount: roundMoney(amount * rate) });
      }
    }

    const entry = check(await db.from(table).insert(record).select().single()).data;
    const saved = await db.from("recurring_occurrences").upsert({
      user_id: state.user.id, recurring_rule_id: rule.id, due_date: due, amount, currency: rule.currency,
      status: "paid", actual_date: date,
      transaction_id: income ? null : entry.id, income_entry_id: income ? entry.id : null
    }, { onConflict: "recurring_rule_id,due_date" });
    if (saved.error) { await db.from(table).delete().eq("id", entry.id); throw saved.error; }

    if (due >= rule.next_due_date) check(await db.from("recurring_rules")
      .update({ next_due_date: advanceRecurringDate(due, rule.frequency) }).eq("id", rule.id));
    await refreshData();
    if (!income && isForexPurchase(entry)) { await recalcForexMonth(date.slice(0, 7)); await refreshData(); }
    await generateRecurringOccurrences();
    toast("Saved.");
    if (account_id && window.confirm("Update the account balance now?")) return navigate("accounts");
    detail(rule.id);
  }

  async function undo(rule, occurrenceId) {
    const item = state.recurringOccurrences.find(o => o.id === occurrenceId);
    if (!window.confirm("Undo this payment? Its expense or income entry is removed too.")) return;
    check(await db.from("recurring_occurrences").update({ status: "planned", actual_date: null,
      transaction_id: null, income_entry_id: null }).eq("id", item.id));
    if (item.transaction_id) check(await db.from("transactions").delete().eq("id", item.transaction_id));
    if (item.income_entry_id) check(await db.from("income_entries").delete().eq("id", item.income_entry_id));
    if (item.due_date < rule.next_due_date)
      check(await db.from("recurring_rules").update({ next_due_date: item.due_date }).eq("id", rule.id));
    await refreshData();
    detail(rule.id);
  }

  /* ---------- Home ---------- */
  function position() {
    const currency = currentDisplayCurrency();
    let missing = false;
    const sum = list => list.reduce((total, [amount, from]) => {
      const value = convert(numberValue(amount), from, currency);
      if (value === null) missing = true;
      return total + (value || 0);
    }, 0);
    const accounts = types => state.accounts.filter(a => types.includes(a.account_type));
    const balances = types => sum(accounts(types).map(a => [a.balance, a.currency]));

    const spendable = accounts(["bank", "jupiter", "cash"]);
    const pots = sum(activePots().filter(p => spendable.some(a => a.id === p.account_id))
      .map(p => [potBalance(p.id), p.currency]));

    const incomes = activeRules().filter(r => r.rule_type === "income");
    const salaried = incomes.filter(r => /salary/i.test(r.description));
    const salary = (salaried.length ? salaried : incomes).map(nextDue).filter(d => d > today()).sort()[0];
    const until = salary || addDaysISO(monthEnd(), 1);
    const due = activeRules().filter(r => r.rule_type === "expense").flatMap(r =>
      ruleDates(r.id).filter(o => o.status === "planned" && o.due_date < until)
        .map(o => [o.amount, o.currency]));

    const cash = balances(["bank", "jupiter", "cash"]);
    const bills = sum(due);
    const card = balances(["credit_card"]);
    const owed = card + balances(["loan"]);
    const assets = cash + balances(["investment", "other_asset"]);
    return { cash, pots, bills, card, assets, owed, salary, missing,
      safe: cash - pots - bills - card, net: assets - owed };
  }

  renderDashboard = () => {
    const p = position();
    const month = today().slice(0, 7);
    const totals = getMonthTotals(month);
    const budget = monthBudgetTotal(month);
    const soon = activeRules().sort((a, b) => nextDue(a).localeCompare(nextDue(b))).slice(0, 3);
    const line = (label, value) => `<div class="ios-row"><span>${label}</span><span>${value}</span></div>`;
    const updated = state.accounts.map(a => a.balance_updated_at).sort()[0];

    $("pageContent").innerHTML = `${countryToggle()}
      <h1>Good ${greeting()}</h1>
      <section class="card card-highlight">
        <div class="metric-label">Safe to spend ${p.salary ? `until ${dateLabel(p.salary)}` : "until month end"}</div>
        <div class="dash-hero ${p.safe < 0 ? "red" : ""}">${show(p.safe)}</div>
        ${line("Cash in accounts", show(p.cash))}${line("In pots", "−" + show(p.pots))}
        ${line("Unpaid bills", "−" + show(p.bills))}${line("Credit card dues", "−" + show(p.card))}
        ${p.missing ? `<p class="small amber">Some amounts are left out: no exchange rate.</p>` : ""}
      </section>
      <section class="card"><div class="metric-label">Net worth</div>
        <div class="metric-value">${show(p.net)}</div>
        ${line("Assets", show(p.assets))}${line("Debts", show(p.owed))}
        <p class="small muted">${updated ? `Oldest balance updated ${dateLabel(formatDate(new Date(updated)))}` : "Add accounts to see your position."}</p>
        <button class="btn btn-outline btn-block" onclick="navigate('accounts')">Update balances</button></section>
      <div class="seg"><button onclick="openTransactionForm()">+ Expense</button>
        <button onclick="openIncomeForm()">+ Income</button><button onclick="navigate('pots')">Pots</button></div>
      <section class="card"><h2>This month</h2>
        ${line("Money in", show(totals.income))}${line("Money out", show(totals.expenses))}
        ${budget > 0 ? line("Budget left", show(budget - totals.expenses)) : ""}
        ${isUK() ? line("Jupiter refund limit left", money(forexLimitLeft(), "INR")) : ""}</section>
      <section class="card"><h2>Due soon</h2>
        ${soon.map(r => line(`${escapeHTML(r.description)}<small>${dateLabel(nextDue(r))}</small>`, show(r.amount, r.currency))).join("") || `<p class="dash-empty">Nothing due.</p>`}
        <button class="btn btn-outline btn-block" onclick="navigate('recurring')">All bills</button></section>
      <section class="card"><h2>Recent expenses</h2>
        ${state.transactions.slice(0, 5).map(t => line(`${escapeHTML(t.notes || "Expense")}<small>${dateLabel(t.transaction_date)}</small>`, show(t.amount, t.currency))).join("") || `<p class="dash-empty">No expenses yet.</p>`}
        <button class="btn btn-outline btn-block" onclick="navigate('activity')">All activity</button></section>`;
    topUp(() => state.view === "dashboard" && renderDashboard());
  };

  if (state.user && state.view === "dashboard") renderDashboard();
})();
