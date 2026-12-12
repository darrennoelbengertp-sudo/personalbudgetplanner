/* Stage 6: receipts, company card / reimbursable claims, privacy cover, hide amounts, quick add. */
(() => {
  const FUNDING = { own: "My money", company_card: "Company card", reimbursable: "I paid, claim it back" };
  const bucket = () => db.storage.from(window.WEALTH_CONFIG.RECEIPT_BUCKET);
  const esc = s => escapeHTML(String(s ?? ""));
  const check = r => { if (r.error) throw r.error; return r.data; };

  /* ---------- Hide amounts and app-switcher cover ---------- */
  let hidden = false;
  try { hidden = localStorage.getItem("wj_hide") === "1"; } catch (e) {}
  const baseMoney = money;
  money = (...args) => hidden ? "••••" : baseMoney(...args);

  document.head.insertAdjacentHTML("beforeend", `<style>
    #wjEye{position:fixed;right:12px;top:calc(34px + env(safe-area-inset-top,0px));z-index:100;width:44px;height:44px;border-radius:50%;border:1px solid var(--border);background:var(--panel);font-size:18px;display:none}
    body:has(.app-shell) #wjEye{display:block}
    #wjCover{position:fixed;inset:0;z-index:5000;background:#0a1f16;display:none;place-items:center}
    #wjCover.on{display:grid}#wjCover img{width:120px;border-radius:26px}
  </style>`);
  document.body.insertAdjacentHTML("beforeend",
    `<button id="wjEye" aria-label="Hide or show amounts">${hidden ? "🙈" : "👁️"}</button>
     <div id="wjCover"><img src="./dnb-icon.png" alt=""></div>`);
  $("wjEye").onclick = () => {
    hidden = !hidden;
    try { localStorage.setItem("wj_hide", hidden ? "1" : "0"); } catch (e) {}
    $("wjEye").textContent = hidden ? "🙈" : "👁️";
    if (state.user) navigate(state.view, false);
  };
  const cover = on => $("wjCover").classList.toggle("on", on);
  document.addEventListener("visibilitychange", () => cover(document.hidden));
  window.addEventListener("pagehide", () => cover(true));
  window.addEventListener("pageshow", () => cover(false));

  /* ---------- Receipt and "who pays" on the expense form ---------- */
  async function shrink(file) {
    if (!file.type.startsWith("image/")) return file;
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = Object.assign(document.createElement("canvas"),
      { width: img.width * scale, height: img.height * scale });
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise(done => canvas.toBlob(done, "image/jpeg", 0.8));
  }

  const baseOpen = openTransactionForm;
  openTransactionForm = (id = null, ...rest) => {
    baseOpen(id, ...rest);
    const form = $("transactionForm");
    if (!form) return;
    const row = state.transactions.find(t => t.id === id);
    form.insertAdjacentHTML("afterbegin", `
      <div class="field"><label>Who pays</label><select id="wjFunding">
        ${Object.entries(FUNDING).map(([k, v]) => `<option value="${k}" ${row?.funding === k ? "selected" : ""}>${v}</option>`).join("")}
      </select></div>
      <div class="field"><label>Receipt (take a photo or choose a file)</label>
        <input id="wjReceipt" type="file" accept="image/*,application/pdf">
        <a id="wjView" target="_blank" rel="noopener"></a></div>`);
    if (row?.receipt_path) bucket().createSignedUrl(row.receipt_path, 600).then(r => {
      if (r.data && $("wjView")) { $("wjView").href = r.data.signedUrl; $("wjView").textContent = "View saved receipt"; }
    });
  };

  const baseSave = saveTransaction;
  saveTransaction = async (id = null, ...rest) => {
    const funding = $("wjFunding")?.value;
    const file = $("wjReceipt")?.files[0];
    const before = new Set(state.transactions.map(t => t.id));
    await baseSave(id, ...rest);
    if (!funding || $("transactionForm")) return; /* save did not finish */
    const row = state.transactions.find(t => id ? t.id === id : !before.has(t.id));
    if (!row) return;
    try {
      const changes = { funding };
      if (file) {
        const blob = await shrink(file);
        const ext = blob.type === "application/pdf" ? "pdf" : "jpg";
        changes.receipt_path = `${state.user.id}/${row.id}-${Date.now()}.${ext}`;
        check(await bucket().upload(changes.receipt_path, blob, { contentType: blob.type }));
      }
      const old = row.receipt_path;
      check(await db.from("transactions").update(changes).eq("id", row.id));
      Object.assign(row, changes);
      if (file && old) await bucket().remove([old]);
    } catch (error) { toast("Expense saved, but not the receipt or payer: " + error.message); }
  };

  /* ---------- Claims ---------- */
  TITLES.claims = "Expense claims";
  const basePage = renderPage;
  renderPage = view => view === "claims" ? renderClaims() : basePage(view);
  const baseMore = renderMore;
  renderMore = () => {
    baseMore();
    $("pageContent").querySelector("h1").insertAdjacentHTML("afterend",
      `<section class="card"><button class="ios-row" onclick="navigate('claims')"><span>Expense claims</span><span>›</span></button></section>`);
  };

  async function renderClaims() {
    let claims;
    try { claims = check(await db.from("expense_claims").select("*").order("created_at", { ascending: false })); }
    catch (error) { return toast(error.message); }
    if (state.view !== "claims") return;
    const open = state.transactions.filter(t => t.funding && t.funding !== "own" && !t.claim_id);
    $("pageContent").innerHTML = `<h1>Expense claims</h1>
      <section class="card"><h2>Not yet claimed</h2>
        ${open.map(t => `<label class="ios-row"><span>${esc(t.notes)}<small>${dateLabel(t.transaction_date)}, ${FUNDING[t.funding]}${t.receipt_path ? "" : ", no receipt"}</small></span>
          <span>${displayAmount(t.amount, t.currency)} <input type="checkbox" value="${t.id}" checked></span></label>`).join("")
          || `<p class="dash-empty">Add an expense and set "Who pays" to company card or claim.</p>`}
        ${open.length ? `<button class="btn btn-primary btn-block" id="wjMake">Create claim</button>` : ""}
      </section>
      ${claims.map(c => `<section class="card"><h2>${esc(c.title)}</h2><p class="muted">${esc(c.status)}</p>
        <button class="btn btn-primary btn-block" data-share="${c.id}">Prepare files to share</button>
        ${c.status !== "reimbursed" ? `<button class="btn btn-outline btn-block" data-next="${c.id}">Mark ${c.status === "draft" ? "submitted" : "reimbursed"}</button>` : ""}
        <div data-out="${c.id}"></div></section>`).join("")}`;

    if ($("wjMake")) $("wjMake").onclick = async () => {
      const ids = [...$("pageContent").querySelectorAll("input:checked")].map(i => i.value);
      const rows = open.filter(t => ids.includes(t.id));
      if (!rows.length) return toast("Tick at least one expense.");
      if (new Set(rows.map(t => t.currency)).size > 1) return toast("Make one claim per currency.");
      const dates = rows.map(t => t.transaction_date).sort();
      $("wjMake").disabled = true;
      try {
        const claim = check(await db.from("expense_claims").insert({
          title: `Expenses ${dates[0]} to ${dates.at(-1)}`, period_start: dates[0],
          period_end: dates.at(-1), currency: rows[0].currency }).select().single());
        check(await db.from("transactions").update({ claim_id: claim.id }).in("id", ids));
        await refreshData();
        renderClaims();
      } catch (error) { toast(error.message); $("wjMake").disabled = false; }
    };
    $("pageContent").querySelectorAll("[data-next]").forEach(b => b.onclick = async () => {
      const claim = claims.find(c => c.id === b.dataset.next);
      const status = claim.status === "draft" ? "submitted" : "reimbursed";
      const r = await db.from("expense_claims")
        .update({ status, [status + "_at"]: new Date().toISOString() }).eq("id", claim.id);
      if (r.error) return toast(r.error.message);
      renderClaims();
    });
    $("pageContent").querySelectorAll("[data-share]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await prepare(claims.find(c => c.id === b.dataset.share)); }
      catch (error) { toast(error.message); }
      b.disabled = false;
    });
  }

  /* Change the columns here to match the company's format. */
  async function prepare(claim) {
    const rows = check(await db.from("transactions").select("*").eq("claim_id", claim.id).order("transaction_date"));
    const files = [];
    const lines = [];
    for (const [i, t] of rows.entries()) {
      let name = "Missing";
      if (t.receipt_path) {
        const blob = check(await bucket().download(t.receipt_path));
        name = `receipt-${i + 1}.${t.receipt_path.split(".").pop()}`;
        files.push(new File([blob], name, { type: blob.type }));
      }
      lines.push([i + 1, t.transaction_date, t.notes, getTransactionCategory(t), FUNDING[t.funding], Number(t.amount), t.currency, name]);
    }
    const total = key => roundMoney(rows.filter(t => t.funding === key).reduce((s, t) => s + Number(t.amount), 0));
    const sheet = XLSX.utils.aoa_to_sheet([["Expense claim", claim.title], [],
      ["No.", "Date", "Description", "Category", "Paid by", "Amount", "Currency", "Receipt"], ...lines, [],
      ["Company card total", total("company_card")], ["To reimburse", total("reimbursable")]]);
    sheet["!cols"] = [20, 22, 30, 16, 22, 12, 10, 16].map(wch => ({ wch }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Claim");
    files.unshift(new File([XLSX.write(book, { type: "array", bookType: "xlsx" })], "expense-claim.xlsx",
      { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));

    const out = document.querySelector(`[data-out="${claim.id}"]`);
    if (!out) return;
    out.innerHTML = "";
    /* A second tap is needed: iPhone only opens the share sheet straight from a tap. */
    if (navigator.canShare?.({ files })) {
      const button = Object.assign(document.createElement("button"),
        { className: "btn btn-primary btn-block", textContent: `Share ${files.length} files` });
      button.onclick = () => navigator.share({ files, title: claim.title })
        .catch(e => e.name !== "AbortError" && toast(e.message));
      out.appendChild(button);
    }
    files.forEach(f => out.insertAdjacentHTML("beforeend",
      `<a class="ios-row" download="${f.name}" href="${URL.createObjectURL(f)}">Download ${f.name}</a>`));
  }

  /* ---------- Quick add: open the app with ?add=expense ---------- */
  if (new URLSearchParams(location.search).get("add") === "expense") {
    const timer = setInterval(() => {
      if (!state.user || document.documentElement.classList.contains("xm-locked") || !document.querySelector("#pageContent h1")) return;
      clearInterval(timer);
      history.replaceState(null, "", location.pathname);
      setTimeout(() => openTransactionForm(), 800);
    }, 300);
  }
})();
