/* Stage 8: quick-add chooser shown when the app is opened (used with iPhone Back Tap). */
(() => {
  const KEY = "wj_quickadd";
  const enabled = () => { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } };
  let timer = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
    #wjQuick{position:fixed;inset:0;z-index:2000;display:flex;align-items:flex-end;background:rgba(0,0,0,.55)}
    #wjQuick div{width:100%;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));background:var(--bg);border-radius:24px 24px 0 0}
    #wjQuick button{min-height:56px;margin-top:8px;font-size:18px}
  </style>`);

  function show() {
    if (document.getElementById("wjQuick")) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="wjQuick"><div role="dialog" aria-label="Quick add">
      <button class="btn btn-primary btn-block" data-q="expense">Add expense</button>
      <button class="btn btn-primary btn-block" data-q="income">Add income</button>
      <button class="btn btn-outline btn-block" data-q="close">Not now</button></div></div>`);
    const box = document.getElementById("wjQuick");
    box.onclick = e => {
      const choice = e.target === box ? "close" : e.target.dataset.q;
      if (!choice) return;
      box.remove();
      if (choice === "expense") openTransactionForm();
      if (choice === "income") openIncomeForm();
    };
  }

  /* Wait until signed in, unlocked and the screen is drawn. Never interrupt a form. */
  function queue() {
    clearInterval(timer);
    if (!enabled() || location.search.includes("add=")) return;
    timer = setInterval(() => {
      if (!state.user || document.documentElement.classList.contains("xm-locked") ||
          document.querySelector(".xm-lock") || !document.querySelector("#pageContent h1")) return;
      clearInterval(timer);
      if (!document.querySelector("#pageContent form")) show();
    }, 400);
  }

  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 3000) queue();
  });

  new MutationObserver(() => {
    const card = document.getElementById("xmPinCard");
    if (!card || card.querySelector("#wjQuickSet")) return;
    card.insertAdjacentHTML("beforeend", `<button type="button" class="btn btn-outline btn-block" id="wjQuickSet">
      Quick add on open: ${enabled() ? "On" : "Off"}</button>`);
    const button = card.querySelector("#wjQuickSet");
    button.onclick = () => {
      try { localStorage.setItem(KEY, enabled() ? "off" : "on"); } catch (e) {}
      button.textContent = `Quick add on open: ${enabled() ? "On" : "Off"}`;
    };
  }).observe(document.body, { childList: true, subtree: true });

  queue();
})();
