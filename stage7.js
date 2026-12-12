/* Stage 7: Face ID, swipe gestures, pull to refresh, bottom-sheet forms, bill reminders. */
(() => {
  const ls = {
    get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const random = () => crypto.getRandomValues(new Uint8Array(32));
  const locked = () => document.documentElement.classList.contains("xm-locked");

  document.head.insertAdjacentHTML("beforeend", `<style>
    body{overscroll-behavior-y:contain}
    #pageContent:has(#transactionForm,#incomeForm){position:fixed;inset:auto 0 0;z-index:60;max-height:90dvh;overflow:auto;margin:0;
      padding:16px 16px calc(24px + env(safe-area-inset-bottom,0px));background:var(--bg);border-radius:24px 24px 0 0;
      box-shadow:0 0 0 100vmax rgba(0,0,0,.55);animation:wjUp .25s ease-out}
    @keyframes wjUp{from{transform:translateY(100%)}}
    @media (prefers-reduced-motion:reduce){#pageContent{animation:none!important}}
    .wj-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}
    .wj-pad button{min-height:52px;font-size:24px;border:0;border-radius:14px;background:var(--panel2);color:var(--text);touch-action:manipulation}
  </style>`);

  /* ---------- Face ID (PIN stays as the fallback) ---------- */
  const FACE = "wj_faceid";
  async function enableFace() {
    try {
      const user = state.user;
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: random(), rp: { name: "Wealth Journal" },
        user: { id: new TextEncoder().encode(user.id), name: user.email, displayName: user.email },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" }
      } });
      const id = b64(cred.rawId);
      const r = await db.from("app_settings").update({ passkey_credential_id: id }).eq("user_id", user.id);
      if (r.error) throw r.error;
      ls.set(FACE, { uid: user.id, id });
      toast("Face ID is on for this phone.");
      navigate(state.view, false);
    } catch (e) { toast("Face ID was not set up: " + e.message); }
  }
  async function useFace() {
    try {
      /* The phone only answers after it has checked your face. */
      await navigator.credentials.get({ publicKey: {
        challenge: random(), userVerification: "required",
        allowCredentials: [{ type: "public-key", id: bytes(ls.get(FACE).id) }]
      } });
      window.wjUnlock();
    } catch (e) { toast("Face ID did not work. Use your PIN."); }
  }

  /* ---------- Bill reminders ---------- */
  let pushKey = null;
  async function enableReminders() {
    try {
      if (await Notification.requestPermission() !== "granted") return toast("Notifications are blocked in iPhone Settings.");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(pushKey) })).toJSON();
      const r = await db.from("push_subscriptions")
        .upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_id: state.user.id });
      if (r.error) throw r.error;
      toast("Bill reminders are on.");
    } catch (e) { toast("Could not turn on reminders: " + e.message); }
  }

  /* ---------- Keypad ---------- */
  function addKeypad(input) {
    input.dataset.pad = "1";
    Object.assign(input, { type: "text", readOnly: true, inputMode: "none" });
    input.style.cssText = "font-size:34px;text-align:center";
    const pad = document.createElement("div");
    pad.className = "wj-pad";
    pad.innerHTML = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"]
      .map(k => `<button type="button">${k}</button>`).join("");
    pad.onclick = e => {
      const key = e.target.closest("button")?.textContent;
      if (!key) return;
      const next = key === "⌫" ? input.value.slice(0, -1) : input.value + key;
      if (key !== "⌫" && !/^\d{0,9}(\.\d{0,2})?$/.test(next)) return;
      input.value = next;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    input.after(pad);
  }

  /* ---------- Add buttons to screens as they appear ---------- */
  function decorate() {
    const lock = document.querySelector(".xm-pinlock");
    const face = ls.get(FACE);
    if (lock && face && !lock.querySelector("#wjFace")) {
      lock.querySelector("#xmLockForm").insertAdjacentHTML("beforebegin",
        `<button type="button" class="btn btn-primary btn-block" id="wjFace">Unlock with Face ID</button>`);
      db.auth.getSession().then(({ data }) => {
        if (data.session?.user.id !== face.uid) lock.querySelector("#wjFace")?.remove();
      });
      lock.querySelector("#wjFace").onclick = useFace;
    }
    ["transactionAmount", "incomeAmount"].forEach(id => {
      const input = $(id);
      if (!input || input.dataset.pad) return;
      addKeypad(input);
      $("pageContent").insertAdjacentHTML("afterbegin", `<button type="button" class="btn btn-outline btn-small" id="wjClose">✕ Close</button>`);
      $("wjClose").onclick = () => navigate(state.view, false);
    });
    const card = $("xmPinCard");
    if (card && !card.dataset.wj) {
      card.dataset.wj = "1";
      const on = ls.get(FACE)?.uid === state.user?.id;
      card.insertAdjacentHTML("beforeend",
        `${window.PublicKeyCredential ? `<button type="button" class="btn btn-outline btn-block" id="wjFaceSet">${on ? "Turn off Face ID" : "Turn on Face ID"}</button>` : ""}
         <button type="button" class="btn btn-outline btn-block" id="wjPush">Turn on bill reminders</button>`);
      if ($("wjFaceSet")) $("wjFaceSet").onclick = () => {
        if (!on) return enableFace();
        ls.del(FACE);
        navigate(state.view, false);
      };
      const push = $("wjPush");
      if (!("PushManager" in window)) {
        push.disabled = true;
        push.textContent = "Reminders: add the app to your Home Screen first";
      } else {
        push.disabled = !pushKey;
        push.onclick = enableReminders;
        if (!pushKey) db.functions.invoke("bill-reminders").then(({ data }) => {
          pushKey = data?.publicKey || null;
          push.disabled = !pushKey;
        });
      }
    }
  }
  new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
  decorate();

  /* ---------- Swipes and pull to refresh ---------- */
  let start = null;
  document.addEventListener("touchstart", e => {
    const t = e.touches[0];
    start = locked() || e.target.closest("input,select,textarea,canvas,.wj-pad,.seg") ? null
      : { x: t.clientX, y: t.clientY, top: window.scrollY <= 0, row: e.target.closest(".ios-row") };
  }, { passive: true });

  document.addEventListener("touchend", async e => {
    if (!start || !state.user) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x, dy = t.clientY - start.y;
    const { row, top, x } = start;
    start = null;
    const sheet = $("transactionForm") || $("incomeForm");

    if (dx > 80 && Math.abs(dy) < 50 && x < 60) {
      if (sheet || $("payForm") || $("editBill")) return navigate(state.view, false);
      return navigate(state.previousViews.pop() || "dashboard", false);
    }
    if (dx < -80 && Math.abs(dy) < 40 && row) {
      const { kind, id, rule } = row.dataset;
      if (kind === "expenses") await deleteTransaction(id);
      else if (kind === "income") await deleteIncome(id);
      else if (kind === "transfers" && id !== "pot") return row.click(); /* asks before deleting */
      else if (rule) {
        row.click();
        const form = $("payForm");
        if (form && window.confirm("Mark this paid today?")) form.requestSubmit();
        return;
      } else return;
      return navigate(state.view, false);
    }
    if (top && !sheet && dy > 130 && Math.abs(dx) < 60) {
      toast("Refreshing...");
      try { await refreshData(); navigate(state.view, false); toast("Up to date."); }
      catch (error) { toast(error.message); }
    }
  }, { passive: true });
})();
