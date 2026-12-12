/* Stage 9: offline entry, and syncing entries logged by an iPhone Shortcut. */
(() => {
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const QUEUE = "wj_queue", LISTS = "wj_lists", UID = "wj_uid";
  const check = r => { if (r.error) throw r.error; return r.data; };
  const esc = s => escapeHTML(String(s ?? ""));
  const opts = list => list.map(v => `<option>${esc(v)}</option>`).join("");

  /* ---------- Offline screen ---------- */
  function offlineForm(kind = "expense") {
    if (document.getElementById("wjOff")) return;
    const lists = read(LISTS, { categories: [], accounts: [] });
    document.body.insertAdjacentHTML("beforeend", `<div id="wjOff" style="position:fixed;inset:0;z-index:2500;overflow:auto;background:var(--bg);padding:calc(40px + env(safe-area-inset-top,0px)) 16px 40px">
      <h2>Save on this phone</h2>
      <p class="muted">It syncs when the app is open with signal. ${read(QUEUE, []).length} waiting.</p>
      <form>
        <div class="field"><label>Type</label><select name="type"><option value="expense">Expense</option><option value="income" ${kind === "income" ? "selected" : ""}>Income</option></select></div>
        <div class="field"><label>Amount</label><input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required></div>
        <div class="field"><label>Currency</label><select name="currency">${opts(isUK() ? ["GBP", "INR"] : ["INR", "GBP"])}</select></div>
        <div class="field"><label>Description</label><input name="description" required></div>
        <div class="field"><label>Date</label><input name="date" type="date" value="${today()}" required></div>
        <div class="field"><label>Category (expenses)</label><select name="category"><option value="">None</option>${opts(lists.categories)}</select></div>
        <div class="field"><label>Account</label><select name="account"><option value="">Not specified</option>${opts(lists.accounts)}</select></div>
        <div class="field"><label>Paid with</label><select name="payment"><option value="card">Card</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option></select></div>
        <div class="field"><label>Who pays</label><select name="funding"><option value="own">My money</option><option value="company_card">Company card</option><option value="reimbursable">I paid, claim it back</option></select></div>
        <button class="btn btn-primary btn-block">Save</button>
        <button type="button" class="btn btn-outline btn-block" data-close>Close</button>
      </form></div>`);
    const box = document.getElementById("wjOff");
    box.querySelector("[data-close]").onclick = () => box.remove();
    box.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const entry = Object.fromEntries(new FormData(e.target));
      try {
        write(QUEUE, [...read(QUEUE, []), { id: crypto.randomUUID(), uid: read(UID, null), ...entry }]);
        box.remove();
        toast("Saved on this phone.");
        sync();
      } catch (error) { toast("Could not save: " + error.message); }
    };
  }

  /* ---------- Turn a waiting entry into a real one ---------- */
  async function post(e) {
    const named = (list, name) => list.find(x => x.name.toLowerCase() === String(name || "").toLowerCase())?.id || null;
    const amount = Number(e.amount);
    const base = { id: e.id, user_id: state.user.id, amount, currency: e.currency, account_id: named(state.accounts, e.account) };
    if (e.type === "income") {
      return check(await db.from("income_entries").upsert({ ...base, source_type: "other", description: e.description, income_date: e.date },
        { onConflict: "id", ignoreDuplicates: true }));
    }
    const row = { ...base, transaction_type: "expense", transaction_date: e.date, notes: e.description,
      category_id: named(state.categories, e.category), payment_method: e.payment || "card",
      funding: e.funding || "own", location_mode: e.currency === "GBP" ? "London" : "Delhi" };
    if (e.currency === "GBP") {
      const rate = (await fetchRate(e.date))?.rate || currentRate();
      if (!rate) throw new Error("No exchange rate available.");
      Object.assign(row, { exchange_rate: rate, converted_currency: "INR",
        converted_amount: isAtmWithdrawal(row) ? atmCostINR(amount * rate) : roundMoney(amount * rate) });
    }
    check(await db.from("transactions").upsert(row, { onConflict: "id", ignoreDuplicates: true }));
  }

  let busy = false;
  async function sync() {
    if (busy || !navigator.onLine || !state.user || !state.categories?.length) return;
    busy = true;
    const months = new Set();
    let done = 0;
    try {
      write(UID, state.user.id);
      write(LISTS, { categories: state.categories.filter(c => c.category_type === "expense" && c.is_active !== false).map(c => c.name),
        accounts: state.accounts.map(a => a.name) });
      for (const e of read(QUEUE, []).filter(q => !q.uid || q.uid === state.user.id)) {
        await post(e);
        write(QUEUE, read(QUEUE, []).filter(q => q.id !== e.id));
        months.add(e.date.slice(0, 7)); done++;
      }
      for (const item of check(await db.from("quick_entries").select("*").order("created_at"))) {
        const e = { ...item.payload, id: item.id };
        await post(e);
        check(await db.from("quick_entries").delete().eq("id", item.id));
        months.add(e.date.slice(0, 7)); done++;
      }
    } catch (error) { console.error("Sync:", error); toast("Some entries are still waiting: " + error.message); }
    try {
      if (done) {
        await refreshData();
        for (const month of months) await recalcForexMonth(month);
        await refreshData();
        if (!document.querySelector("#pageContent form")) navigate(state.view, false);
        toast(`Synced ${done} ${done === 1 ? "entry" : "entries"}.`);
      }
    } finally { busy = false; }
  }
  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", () => !document.hidden && sync());
  setInterval(sync, 30000);
  setTimeout(sync, 4000);

  /* New entries go to the offline screen when there is no signal. */
  const wrap = (open, kind, formId) => (id = null, ...rest) => {
    if (!navigator.onLine && !id) return offlineForm(kind);
    open(id, ...rest);
    if (!id) $(formId)?.insertAdjacentHTML("beforeend", `<button type="button" class="btn btn-outline btn-block" data-offline="${kind}">Weak signal? Save on phone</button>`);
  };
  openTransactionForm = wrap(openTransactionForm, "expense", "transactionForm");
  openIncomeForm = wrap(openIncomeForm, "income", "incomeForm");
  document.addEventListener("click", e => { const kind = e.target.dataset?.offline; if (kind) offlineForm(kind); });
  window.addEventListener("offline", () => toast("No signal. New entries are saved on this phone."));
  if (!navigator.onLine) offlineForm();

  /* ---------- Shortcut key (Profile and security) ---------- */
  async function newKey(card) {
    if (!window.confirm("Create a new key? Any old key stops working.")) return;
    const key = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, "0")).join("");
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))]
      .map(b => b.toString(16).padStart(2, "0")).join("");
    const r = await db.from("quick_tokens").upsert({ user_id: state.user.id, token_hash: hash });
    if (r.error) return toast(r.error.message);
    card.querySelector("#wjKeyOut")?.remove();
    card.insertAdjacentHTML("beforeend", `<div id="wjKeyOut" class="field"><label>Copy now, it is shown only once</label><input readonly value="${key}"></div>`);
    card.querySelector("#wjKeyOut input").onclick = e => navigator.clipboard.writeText(key).then(() => toast("Copied."), () => e.target.select());
  }
  new MutationObserver(() => {
    const card = document.getElementById("xmPinCard");
    if (!card || card.querySelector("#wjKey")) return;
    card.insertAdjacentHTML("beforeend", `<button type="button" class="btn btn-outline btn-block" id="wjKey">Create Shortcut key</button>`);
    card.querySelector("#wjKey").onclick = () => newKey(card);
  }).observe(document.body, { childList: true, subtree: true });
})();
