/* Stage 5: PIN lock, username sign-in, display name, Christmas theme.
   Loaded last in index.html. Needs the Supabase changes (profiles.username, email_for_username). */
(() => {
  /* ---------- Settings you can change ---------- */
  const INACTIVITY_MS = 2 * 60 * 1000;     // lock after 2 minutes of no activity
  const BACKGROUND_GRACE_MS = 30 * 1000;   // lock if the app was away for 30 seconds or more
  const MAX_TRIES = 5;                     // wrong PINs before a full sign-out
  const CHRISTMAS = true;                  // false turns the Christmas extras off

  const CACHE_KEY = "wj_pin_cache";
  const FORGOT_KEY = "wj_pin_forgot";
  const TRIES_KEY = "wj_pin_tries";
  const SKIP_KEY = "wj_pin_skip";

  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
    del: k => { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const getCache = () => { try { return JSON.parse(store.get(CACHE_KEY)); } catch (e) { return null; } };
  const setCache = c => store.set(CACHE_KEY, JSON.stringify(c));
  const clearCache = () => store.del(CACHE_KEY);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));

  /* ---------- PIN hashing ---------- */
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  const unhex = s => new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));
  async function hashPin(pin, saltHex) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: 150000 }, key, 256);
    return hex(bits);
  }
  async function verifyPin(pin) {
    const c = getCache();
    return !!c && (await hashPin(pin, c.salt)) === c.hash;
  }
  async function currentUserId() {
    const { data } = await db.auth.getSession();
    return data && data.session && data.session.user ? data.session.user.id : null;
  }
  async function savePin(pin) {
    const uid = await currentUserId();
    if (!uid) throw new Error("You are signed out.");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await hashPin(pin, salt);
    const r = await db.from("app_settings").upsert({ user_id: uid, pin_hash: hash, pin_salt: salt }, { onConflict: "user_id" });
    if (r.error) throw r.error;
    setCache({ hash, salt });
  }
  async function removePin() {
    const uid = await currentUserId();
    if (!uid) throw new Error("You are signed out.");
    const r = await db.from("app_settings").update({ pin_hash: null, pin_salt: null }).eq("user_id", uid);
    if (r.error) throw r.error;
    clearCache();
  }
  async function syncPin() {
    const uid = await currentUserId();
    if (!uid) {
      if (!navigator.onLine) return getCache() ? "set" : "unknown"; /* no signal: keep the PIN */
      clearCache(); return "signedout";
    }
    const r = await db.from("app_settings").select("pin_hash,pin_salt").eq("user_id", uid).maybeSingle();
    if (r.error) return getCache() ? "set" : "unknown";
    if (r.data && r.data.pin_hash && r.data.pin_salt) {
      setCache({ hash: r.data.pin_hash, salt: r.data.pin_salt });
      return "set";
    }
    clearCache();
    return "none";
  }

  /* ---------- Profile (display name, username) ---------- */
  let profile = null;
  async function loadProfile() {
    const uid = await currentUserId();
    if (!uid) return;
    const r = await db.from("profiles").select("display_name,username").eq("user_id", uid).maybeSingle();
    if (!r.error && r.data) { profile = r.data; decorate(); }
  }
  const firstName = () => (profile && profile.display_name ? profile.display_name.trim().split(/\s+/)[0] : "");

  /* ---------- Lock screen ---------- */
  let locked = false;
  let unlockedThisLoad = false;
  let idleTimer = null;
  const root = document.documentElement;

  function modal(html, extraClass) {
    const el = document.createElement("div");
    el.className = "xm-lock " + (extraClass || "");
    el.innerHTML = `<div class="xm-card">${html}</div>`;
    document.body.appendChild(el);
    return el;
  }
  const digitsOnly = input => input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, 6); });

  function lockNow() {
    if (locked || !getCache()) return;
    locked = true;
    root.classList.add("xm-locked");
    renderLock();
  }
  function unlockUI() {
    locked = false;
    unlockedThisLoad = true;
    root.classList.remove("xm-locked");
    document.querySelectorAll(".xm-lock.xm-pinlock").forEach(e => e.remove());
    store.del(TRIES_KEY);
    resetIdle();
  }
  async function hardSignOut() {
    clearCache();
    try { await db.auth.signOut(); } catch (e) {}
    location.reload();
  }
  async function forgotPin() {
    if (!window.confirm("Sign out now? After you sign in with your password you can set a new PIN.")) return;
    store.set(FORGOT_KEY, "1");
    await hardSignOut();
  }

  function dropLock() {
    locked = false;
    root.classList.remove("xm-locked");
    document.querySelectorAll(".xm-pinlock").forEach(e => e.remove());
  }

  function renderLock() {
    if (document.querySelector(".xm-pinlock")) return;
    const name = firstName();
    const el = modal(`
      <div class="xm-santa">🎅</div>
      <h2>Ho ho ho${name ? ", " + esc(name) : ""}!</h2>
      <p class="muted">Enter your PIN to unlock your workspace.</p>
      <form id="xmLockForm">
        <input id="xmLockInput" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="PIN" required>
        <button class="btn btn-primary btn-block" type="submit">Unlock 🎁</button>
      </form>
      <div class="auth-error" id="xmLockErr"></div>
      <button class="btn btn-outline btn-block" id="xmForgot" type="button" style="margin-top:12px">Forgot PIN</button>
    `, "xm-pinlock");
    const input = el.querySelector("#xmLockInput");
    digitsOnly(input);
    setTimeout(() => input.focus(), 60);
    el.querySelector("#xmForgot").addEventListener("click", forgotPin);
    el.querySelector("#xmLockForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const err = el.querySelector("#xmLockErr");
      const ok = await verifyPin(input.value);
      if (ok) { unlockUI(); return; }
      const tries = (parseInt(store.get(TRIES_KEY) || "0", 10) || 0) + 1;
      store.set(TRIES_KEY, String(tries));
      input.value = "";
      if (tries >= MAX_TRIES) { err.textContent = "Too many attempts. Signing out..."; await hardSignOut(); return; }
      err.textContent = `Incorrect PIN. ${MAX_TRIES - tries} tries left.`;
    });
  }

  /* ---------- PIN setup / change / remove ---------- */
  function showSetup(opts) {
    opts = opts || {};
    if (document.querySelector(".xm-setup")) return;
    const el = modal(`
      <div class="xm-santa">🎄</div>
      <h2>${esc(opts.title || "Set up your PIN")}</h2>
      <p class="muted">Use 4 to 6 digits. You will be asked for it after inactivity or when you reopen the app, instead of signing in again.</p>
      <form id="xmSetupForm">
        ${opts.requireOld ? '<input id="xmOld" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Current PIN" required>' : ""}
        <input id="xmNew" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="New PIN" required>
        <input id="xmNew2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" placeholder="Confirm PIN" required>
        <button class="btn btn-primary btn-block" type="submit">Save PIN</button>
      </form>
      <div class="auth-error" id="xmErr"></div>
      <button class="btn btn-outline btn-block" id="xmCancel" type="button" style="margin-top:12px">${esc(opts.cancelLabel || "Not now")}</button>
    `, "xm-setup");
    el.querySelectorAll("input").forEach(digitsOnly);
    setTimeout(() => (el.querySelector("input") || {}).focus && el.querySelector("input").focus(), 60);
    el.querySelector("#xmCancel").addEventListener("click", () => {
      if (!opts.requireOld) sessionStorage.setItem(SKIP_KEY, "1");
      el.remove();
    });
    el.querySelector("#xmSetupForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const err = el.querySelector("#xmErr");
      const a = el.querySelector("#xmNew").value, b = el.querySelector("#xmNew2").value;
      if (opts.requireOld && !(await verifyPin(el.querySelector("#xmOld").value))) { err.textContent = "Current PIN is incorrect."; return; }
      if (!/^\d{4,6}$/.test(a)) { err.textContent = "PIN must be 4 to 6 digits."; return; }
      if (a !== b) { err.textContent = "The PINs do not match."; return; }
      try {
        await savePin(a);
        unlockedThisLoad = true;
        el.remove();
        resetIdle();
        if (typeof toast === "function") toast("PIN saved");
        refreshPinCard();
      } catch (e) { err.textContent = e.message || "Could not save the PIN."; }
    });
  }
  function showRemove() {
    if (document.querySelector(".xm-setup")) return;
    const el = modal(`
      <div class="xm-santa">🔓</div>
      <h2>Remove PIN</h2>
      <p class="muted">Enter your current PIN to turn the PIN lock off.</p>
      <form id="xmRemForm">
        <input id="xmOld" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Current PIN" required>
        <button class="btn btn-primary btn-block" type="submit">Remove PIN</button>
      </form>
      <div class="auth-error" id="xmErr"></div>
      <button class="btn btn-outline btn-block" id="xmCancel" type="button" style="margin-top:12px">Cancel</button>
    `, "xm-setup");
    const input = el.querySelector("#xmOld");
    digitsOnly(input);
    setTimeout(() => input.focus(), 60);
    el.querySelector("#xmCancel").addEventListener("click", () => el.remove());
    el.querySelector("#xmRemForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const err = el.querySelector("#xmErr");
      if (!(await verifyPin(input.value))) { err.textContent = "Incorrect PIN."; return; }
      try { await removePin(); el.remove(); if (typeof toast === "function") toast("PIN removed"); refreshPinCard(); }
      catch (e) { err.textContent = e.message || "Could not remove the PIN."; }
    });
  }

  /* ---------- Inactivity and swipe-away ---------- */
  function resetIdle() {
    clearTimeout(idleTimer);
    if (!locked && getCache()) idleTimer = setTimeout(lockNow, INACTIVITY_MS);
  }
  ["pointerdown", "keydown", "touchstart", "scroll", "wheel"].forEach(ev =>
    window.addEventListener(ev, resetIdle, { passive: true, capture: true }));
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= BACKGROUND_GRACE_MS) lockNow(); else resetIdle();
    hiddenAt = 0;
  });
  window.addEventListener("pageshow", e => { if (e.persisted) lockNow(); });

  window.wjUnlock = unlockUI;

  /* Lock straight away on open if a PIN exists, before any data shows. */
  if (getCache()) { locked = true; root.classList.add("xm-locked"); }

  /* ---------- Username or email sign-in ---------- */
  async function afterLogin() {
    const status = await syncPin();
    await loadProfile();
    if (status === "none" && !sessionStorage.getItem(SKIP_KEY)) setTimeout(() => showSetup(), 700);
    resetIdle();
  }
  window.signIn = async function (identifier, password) {
    try {
      let email = String(identifier || "").trim();
      if (!email) throw new Error("Enter your email or username.");
      if (email.indexOf("@") === -1) {
        const lookup = await db.rpc("email_for_username", { p_username: email });
        if (lookup.error) throw lookup.error;
        if (!lookup.data) throw new Error("Username not found.");
        email = lookup.data;
      }
      const result = await db.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (store.get(FORGOT_KEY)) { try { await removePin(); } catch (e) {} store.del(FORGOT_KEY); }
      unlockedThisLoad = true;
      locked = false;
      root.classList.remove("xm-locked");
      document.querySelectorAll(".xm-pinlock").forEach(e => e.remove());
      await startApp(result.data.session);
      afterLogin();
    } catch (error) {
      console.error("Sign in error:", error);
      if (typeof toast === "function") toast(error.message || "Unable to sign in.");
    }
  };
  db.auth.onAuthStateChange(event => {
    if (event === "SIGNED_OUT") {
      clearCache(); profile = null; locked = false; root.classList.remove("xm-locked");
      document.querySelectorAll(".xm-lock").forEach(e => e.remove());
    }
  });

  /* ---------- Changes to the screens the app draws ---------- */
  function pinCardHTML() {
    const has = !!getCache();
    return `<section class="card" id="xmPinCard">
      <h2>PIN lock 🔒</h2>
      <p>${has ? "Your PIN is on. The app locks after inactivity and when you reopen it." : "No PIN yet. Add one so the app asks for it instead of making you sign in again."}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" id="xmPinSet" type="button">${has ? "Change PIN" : "Set PIN"}</button>
        ${has ? '<button class="btn btn-outline" id="xmLockBtn" type="button">Lock now</button><button class="btn btn-outline" id="xmPinRemove" type="button">Remove PIN</button>' : ""}
      </div></section>`;
  }
  function refreshPinCard() { const c = document.getElementById("xmPinCard"); if (c) c.remove(); decorate(); }
  document.addEventListener("click", e => {
    const id = e.target && e.target.id;
    if (id === "xmPinSet") showSetup(getCache() ? { title: "Change PIN", requireOld: true, cancelLabel: "Cancel" } : {});
    else if (id === "xmPinRemove") showRemove();
    else if (id === "xmLockBtn") lockNow();
  });

  function decorate() {
    /* Sign-in box accepts a username as well as an email. */
    const em = document.getElementById("loginEmail");
    if (em && em.type === "email") {
      em.type = "text";
      em.placeholder = "Email or username";
      em.setAttribute("autocomplete", "username");
      em.setAttribute("autocapitalize", "none");
      em.setAttribute("autocorrect", "off");
      const lb = document.querySelector("label[for=loginEmail]");
      if (lb) lb.textContent = "Email or username";
    }
    /* Christmas row on the sign-in card. */
    const card = document.querySelector(".auth-card");
    if (CHRISTMAS && card && !card.querySelector(".xm-hero")) {
      card.insertAdjacentHTML("afterbegin", '<div class="xm-hero">🎅 🎄 🧝 ⛄ 🎁</div>');
    }
    /* Greeting with first name. */
    const h1 = document.querySelector("#pageContent h1");
    if (h1 && profile && /^good\s/i.test(h1.textContent.trim()) && h1.textContent.indexOf(",") === -1) {
      h1.textContent = h1.textContent.trim() + ", " + firstName() + (CHRISTMAS ? " 🎄" : "");
    }
    /* Settings page: profile rows and PIN card. */
    if (h1 && h1.textContent.trim() === "Settings") {
      const first = document.querySelector("#pageContent section.card");
      if (first && profile && !first.querySelector("[data-xm]")) {
        const h2 = first.querySelector("h2");
        if (h2) h2.insertAdjacentHTML("afterend",
          `<div class="summary-row" data-xm><span>Display name</span><strong>${esc(profile.display_name || "")}</strong></div>` +
          `<div class="summary-row" data-xm><span>Username</span><strong>${esc(profile.username || "")}</strong></div>`);
      }
      if (first && !document.getElementById("xmPinCard")) first.insertAdjacentHTML("afterend", pinCardHTML());
    }
  }
  let raf = 0;
  new MutationObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; decorate(); });
  }).observe(document.getElementById("app"), { childList: true, subtree: true });

  /* ---------- Christmas theme ---------- */
  const css = `
:root{--bg:#0a1f16;--panel:#102a1f;--panel2:#163828;--panel3:#1c4531;--border:rgba(246,205,110,.24);--border-light:rgba(255,255,255,.1);
 --gold:#f5c95a;--gold2:#ffe7a0;--text:#fffaf0;--muted:#a8c7b5;--green:#7fe0a0;--red:#ff8a8a;--amber:#f5c95a;--blue:#9ccfe8;--sep:rgba(255,255,255,.12);
 --xm-red:#c8102e;--xm-red2:#e63946}
body{background-color:var(--bg);background-image:radial-gradient(1100px 560px at 85% -10%,rgba(200,16,46,.2),transparent 60%),radial-gradient(900px 520px at 0% 100%,rgba(245,201,90,.1),transparent 60%);background-attachment:fixed}
.auth-intro{background:radial-gradient(circle at 75% 30%,rgba(245,201,90,.12),transparent 35%),linear-gradient(145deg,#14392a,#0a1f16)!important}
.btn-primary{background:linear-gradient(120deg,#b30d28,#e63946)!important;color:#fff!important;box-shadow:0 4px 16px rgba(200,16,46,.35)}
.card,.metric-card{border:1px solid var(--border)!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.3)!important}
.metrics-grid .metric-card:nth-child(odd){border-top:3px solid var(--xm-red2)!important}
.metrics-grid .metric-card:nth-child(even){border-top:3px solid #3fae6a!important}
#pageContent h1{text-shadow:0 0 18px rgba(245,201,90,.28)}
#iosTabs{background:rgba(10,31,22,.92)}
.seg{background:rgba(255,255,255,.1)}
.toast{background:#1d4a34}
.brand-symbol{position:relative;overflow:visible;border-color:var(--gold)}
.brand-symbol::before{content:"";position:absolute;top:-15px;left:50%;margin-left:-16px;border-left:16px solid transparent;border-right:16px solid transparent;border-bottom:22px solid #d62839;transform:rotate(-10deg)}
.brand-symbol::after{content:"";position:absolute;top:-19px;left:50%;margin-left:6px;width:9px;height:9px;border-radius:50%;background:#fff}
html.xm-locked #app,html.xm-locked #toast{visibility:hidden}
.xm-lock{position:fixed;inset:0;z-index:3000;display:grid;place-items:center;padding:20px;overflow:auto;background:radial-gradient(900px 500px at 50% 0%,rgba(200,16,46,.3),transparent 60%),linear-gradient(160deg,#0f3324,#071710)}
.xm-setup{background:rgba(5,16,11,.94)}
.xm-card{width:100%;max-width:360px;text-align:center;padding:26px 22px;border:1px solid var(--border);border-radius:22px;background:rgba(16,42,31,.92);box-shadow:0 18px 60px rgba(0,0,0,.45)}
.xm-card input{display:block;width:100%;box-sizing:border-box;margin:0 0 10px;text-align:center;font-size:22px;letter-spacing:.45em}
.xm-card input::placeholder{letter-spacing:normal;font-size:15px}
.xm-card h2{margin:8px 0 6px}
.xm-santa{font-size:54px;line-height:1}
.xm-hero{font-size:28px;text-align:center;margin-bottom:10px;letter-spacing:6px}
.xm-lights{position:fixed;top:env(safe-area-inset-top,0px);left:0;right:0;height:30px;z-index:3600;pointer-events:none;display:flex;justify-content:space-between;padding:0 6px}
.xm-lights::before{content:"";position:absolute;left:-2%;right:-2%;top:3px;height:12px;border-bottom:2px solid #0e2a1c;border-radius:0 0 50% 50%/0 0 100% 100%}
.xm-lights i{position:relative;display:block;width:9px;height:14px;margin-top:8px;border-radius:50% 50% 50% 50%/40% 40% 60% 60%;background:var(--c);box-shadow:0 0 10px 3px var(--c);animation:xmTwinkle 1.8s infinite ease-in-out;animation-delay:var(--d)}
.xm-lights i::before{content:"";position:absolute;top:-4px;left:2px;width:5px;height:5px;background:#12301f;border-radius:1px}
@keyframes xmTwinkle{0%,100%{opacity:1}50%{opacity:.35}}
#xmSnow{position:fixed;inset:0;width:100%;height:100%;z-index:3500;pointer-events:none}
.xm-sleigh{position:fixed;top:44px;left:0;z-index:3400;pointer-events:none;font-size:30px;white-space:nowrap;animation:xmFly 22s linear infinite;animation-delay:4s;transform:translateX(110vw)}
@keyframes xmFly{0%{transform:translateX(110vw)}55%,100%{transform:translateX(-120%)}}
.xm-elves{position:fixed;right:10px;bottom:8px;z-index:3300;pointer-events:none;font-size:26px;display:flex;gap:4px}
.xm-elves span{display:inline-block;animation:xmHop 1.6s infinite ease-in-out}
.xm-elves span:nth-child(2){animation-delay:.3s}.xm-elves span:nth-child(3){animation-delay:.6s}
@keyframes xmHop{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
@media (max-width:900px){.xm-elves{bottom:calc(74px + env(safe-area-inset-bottom,0px))}}
@media (prefers-reduced-motion:reduce){.xm-lights i,.xm-sleigh,.xm-elves span{animation:none}.xm-sleigh{display:none}}
`;
  const style = document.createElement("style");
  style.id = "xmStyle";
  style.textContent = css;
  document.head.appendChild(style);

  if (CHRISTMAS) {
    const meta = document.querySelector("meta[name=theme-color]");
    if (meta) meta.setAttribute("content", "#0a1f16");

    const colours = ["#ff4d4d", "#ffd54a", "#4dd77a", "#5db8ff", "#ff7ad9"];
    const lights = document.createElement("div");
    lights.className = "xm-lights";
    const count = Math.max(14, Math.floor(window.innerWidth / 38));
    for (let i = 0; i < count; i++) {
      const b = document.createElement("i");
      b.style.setProperty("--c", colours[i % colours.length]);
      b.style.setProperty("--d", ((i * 0.37) % 1.8).toFixed(2) + "s");
      lights.appendChild(b);
    }
    document.body.appendChild(lights);

    document.body.insertAdjacentHTML("beforeend",
      '<div class="xm-sleigh" aria-hidden="true">🦌🦌🛷🎅</div>' +
      '<div class="xm-elves" aria-hidden="true"><span>🧝</span><span>🎁</span><span>🧝‍♀️</span></div>');

    const canvas = document.createElement("canvas");
    canvas.id = "xmSnow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const ctx = canvas.getContext("2d");
      let w = 0, h = 0, flakes = [];
      const size = () => {
        w = canvas.width = window.innerWidth;
        h = canvas.height = window.innerHeight;
        const n = Math.min(90, Math.floor(w / 14));
        flakes = Array.from({ length: n }, () => ({
          x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4,
          s: 0.4 + Math.random() * 1.1, p: Math.random() * Math.PI * 2
        }));
      };
      size();
      window.addEventListener("resize", size);
      const tick = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "rgba(255,255,255,.85)";
        for (const f of flakes) {
          f.y += f.s; f.p += 0.015; f.x += Math.sin(f.p) * 0.4;
          if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  /* ---------- Start ---------- */
  (async function start() {
    try {
      const status = await syncPin();
      if (status === "signedout") { dropLock(); return; }
      await loadProfile();
      if (status === "set") { if (locked) renderLock(); else if (!unlockedThisLoad) lockNow(); }
      else if (status === "none") {
        dropLock();
        if (!sessionStorage.getItem(SKIP_KEY)) setTimeout(() => showSetup(), 900);
      }
      resetIdle();
    } catch (e) {
      console.error("Stage 5 start error:", e);
      if (locked && getCache()) renderLock();
    }
  })();
  if (locked) renderLock();
})();
