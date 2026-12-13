/* NEAR — интерфейс. ФАЙЛ СОБРАН АВТОМАТИЧЕСКИ из src/app/*.js (node tools/build.mjs), правьте модули. */
(function () {
  "use strict";
/* ===== 00-core.js ===== */
const CFG = window.NEAR_CONFIG || {};
  const APP_VERSION = "16.10";
  const N = window.NEAR;
  const CATS = N.CATS, CITY = N.CITY;
  let api = null, user = null;

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const qa = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let toastT = null;
  function toast(m) {
    // отозванная сессия или бан из любого ответа сервера — показываем экран Shield, а не короткое сообщение
    try { if (/выполнен вход на другом устройстве|Аккаунт заблокирован|Подтвердите вход с этого устройства/.test(m) && Shield.handle({ message: m })) return; } catch (e) {}
    const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); }
  function timeAgo(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return "только что";
    if (s < 3600) return Math.floor(s / 60) + " мин назад";
    if (s < 86400) return Math.floor(s / 3600) + " ч назад";
    if (s < 86400 * 7) return Math.floor(s / 86400) + " д назад";
    return dfmt(iso, { day: "numeric", month: "short" });
  }
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
  const fmtDist = (m) => (m < 1000 ? Math.round(m / 10) * 10 + " м" : (m / 1000).toFixed(1).replace(/\.0$/, "").replace(".", ",") + " км");
  const fmtWhen = (iso) => dfmt(iso, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const initial = (n) => (String(n || "?").trim()[0] || "?").toUpperCase();
  function ava(a, color = "#ff2e88") {
    a = a || {};
    return a.avatar_url
      ? `<span class="ava"><img src="${esc(a.avatar_url)}" alt=""></span>`
      : `<span class="ava" style="background:${color}22;color:${color}">${esc(initial(a.nickname || a.name))}</span>`;   // буква — по @нику, который виден рядом
  }
  /* ---------- язык и тема ---------- */
  const I18N = window.NEAR_I18N || { lang: "ru", locale: () => LOC(), t: (x) => x, start() {}, setLang() {} };
  const LOC = () => I18N.locale();
  // даты: в части браузеров нет казахских названий месяцев (выходит "М11 24"), поэтому собираем сами
  const KZ_M = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
  const KZ_MS = ["қаң.", "ақп.", "нау.", "сәу.", "мам.", "мау.", "шіл.", "там.", "қыр.", "қаз.", "қар.", "жел."];
  const KZ_W = ["жс", "дс", "сс", "ср", "бс", "жм", "сб"];
  function dfmt(d, o) {
    d = d instanceof Date ? d : new Date(d);
    if (LOC() !== "kk-KZ") return o.hour ? d.toLocaleString(LOC(), o) : d.toLocaleDateString(LOC(), o);
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: o.timeZone, year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
    const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday], mo = +p.month - 1, out = [];
    if (o.weekday) out.push(KZ_W[wd] + (o.day ? "," : ""));
    if (o.day) out.push(+p.day);
    if (o.month) out.push(o.month === "long" ? KZ_M[mo] : KZ_MS[mo]);
    if (o.year) out.push(p.year + " ж.");
    if (o.hour) out.push(p.hour + ":" + p.minute);
    return out.join(" ");
  }
  const THEME_KEY = "near_theme";
  // смена темы — плавно 150 мс, без перезагрузки
  function themeAnim() { const h = document.documentElement; h.classList.add("theme-anim"); setTimeout(() => h.classList.remove("theme-anim"), 220); }
  document.addEventListener("visibilitychange", () => document.documentElement.classList.toggle("bg-hidden", document.hidden));
  function applyTheme() {
    let t = "system"; try { t = localStorage.getItem(THEME_KEY) || "system"; } catch (e) {}
    const dark = t === "dark" || (t === "system" && !(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches));
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? "#10101b" : "#f6f6fa";
    return t;
  }
  applyTheme();
  const themeChoice = () => { try { return localStorage.getItem(THEME_KEY) || "system"; } catch (e) { return "system"; } };
  if (window.matchMedia) { try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { applyTheme(); syncMapTheme(); }); } catch (e) {} }

  /* ---------- наблюдаемость: ошибки и псевдонимизированная аналитика ---------- */
  const Obs = {
    install() { let id = null; try { id = localStorage.getItem("near_install"); if (!id) { id = N.rid() + N.rid(); localStorage.setItem("near_install", id); } } catch (e) {} return id; },
    on() { if (CFG.ANALYTICS === false) return false; try { return localStorage.getItem("near_stats") !== "0"; } catch (e) { return true; } },
    track(name, props) { if (!api || !this.on()) return; try { api.track(name, props || {}, this.install()); } catch (e) {} },
    _n: 0,
    error(kind, err) {
      if (!api || this._n > 20) return; this._n++;
      const e = err || {}; this.track("error", { error: String(kind).slice(0, 20) }); api.logError && api.logError({ kind, message: e.message || String(e), stack: e.stack || "", corr: e.requestId || "", version: APP_VERSION });
    }
  };
  window.addEventListener("error", (e) => Obs.error("js", e.error || { message: e.message }));
  window.addEventListener("unhandledrejection", (e) => Obs.error("promise", e.reason || {}));

  /* ---------- SEC-06: локальный кэш разделен по среде и аккаунту ---------- */
  const Cache = {
    // uid — чей кэш стереть (по умолчанию все ленты и черновики)
    wipe(uid) {
      try {
        const pre = uid ? uid.slice(0, 12) : "";
        Object.keys(localStorage).forEach((k) => {
          if (/^near_feed_/.test(k) && (!pre || k.includes("_" + pre + "_"))) localStorage.removeItem(k);
          if (/^near_draft_/.test(k) && (!pre || k.endsWith(pre))) localStorage.removeItem(k);
        });
      } catch (e) {}
      // кэш фото в Service Worker: убираем все, чтобы на общем телефоне ничего не осталось
      try { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: "near-wipe" }); } catch (e) {}
    },
    // скрытая или удаленная публикация: ее фото удаляются из кэша телефона
    purge(urls) { try { if (urls.length && navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: "near-purge", urls }); } catch (e) {} }
  };

  function loadScript(src, timeout = 12000) {
    return new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = src; s.async = true;
      const t = setTimeout(() => rej(new Error("timeout " + src)), timeout);
      s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error("load " + src)); };
      document.head.appendChild(s);
    });
  }

  /* ---------- state ---------- */
  // src: gps — точная геопозиция, district — выбран район, city — запасной вариант (центр Алматы)
  let pos = { lat: CITY.lat, lng: CITY.lng, real: false, src: "city", acc: null };
  let R = 3000, feedCat = "all", feedPosts = [];
  const cache = new Map();
  const remember = (list) => { list.forEach((p) => cache.set(p.id, p)); return list; };
  const D = (p) => N.dist(pos, p);
  // v15: во встрече организатор входит в общее число участников. Сервер хранит лимит без организатора
  // (проверка мест при вступлении), поэтому для показа добавляем 1
  const meetCount = (e) => (e ? e.members || 0 : 0) + 1;
  const meetTotal = (e) => (e && e.capacity ? e.capacity + 1 : null);
  const CHIPS = [["all", "Все"], ["talk", "Обсуждения"], ["meetup", "События"], ["deal", "Акции"], ["job", "Работа"]];
  // v16: старые категории входят в новые разделы
  const CAT_GROUP = { talk: ["talk", "incident", "lost", "found", "ad", "complaint"], meetup: ["meetup", "event"] };
  const catFilter = (c) => (c === "all" ? null : CAT_GROUP[c] || c);
  const DISTRICTS = [
    ["Алмалинский", 43.2530, 76.9100], ["Бостандыкский", 43.2150, 76.9050], ["Медеуский", 43.2400, 76.9700], ["Ауэзовский", 43.2300, 76.8400],
    ["Алатауский", 43.2750, 76.8100], ["Наурызбайский", 43.1950, 76.7900], ["Жетысуский", 43.2950, 76.9400], ["Турксибский", 43.3350, 76.9700]
  ];

  /* ---------- navigation ---------- */
  let hist = [];
  const TABS = ["v-feed", "v-map", "v-create", "v-chats", "v-prof"];
  const cur = () => { const v = document.querySelector(".view.on:not(#v-auth)"); return v ? v.id : "v-feed"; };
  function go(id, push = true) {
    const c = cur();
    // v15: повторное нажатие на "Лента" — наверх и обновить
    if (c === id) { if (id === "v-feed" && typeof refreshNew === "function") { $(id).scrollTop = 0; refreshNew(); } return; }
    if (push) hist.push(c);
    qa(".view").forEach((v) => { if (v.id !== "v-auth") v.classList.remove("on", "nav-fwd", "nav-back", "nav-tab"); });
    // анимация перехода: вперед — справа, назад — слева, вкладки — плавно
    const anim = push ? "nav-fwd" : TABS.includes(id) && TABS.includes(c) ? (TABS.indexOf(id) > TABS.indexOf(c) ? "nav-tab r" : "nav-tab l") : "nav-back";
    $(id).classList.remove("r", "l"); $(id).classList.add("on", ...anim.split(" "));
    $(id).scrollTop = 0;
    document.body.classList.toggle("picking", id === "sv-pick"); document.body.classList.toggle("creating", id === "v-create"); document.body.classList.toggle("in-post", id === "sv-post"); document.body.classList.toggle("in-conv", id === "sv-conv");
    // чат открыт на экране переписки или во вкладке "Общий чат" — иначе отписываемся
    if (id !== "sv-conv" && !(id === "v-chats" && chTab === "general")) { convId = null; Conv.unsub(); stopRec(true); }
    document.body.classList.toggle("in-chats", id === "v-chats"); document.body.classList.toggle("in-notif", id === "sv-notif"); document.body.classList.toggle("in-prof", id === "v-prof");
    const tab = TABS.includes(id) ? id : null;
    if (tab) qa(".tb,.tb-plus").forEach((x) => x.classList.toggle("on", x.dataset.v === tab));
    onEnter(id);
  }
  function back() { go(hist.pop() || "v-feed", false); }
  function onEnter(id) {
    if (id === "v-map") initMap();
    if (id === "v-prof") renderProfile();
    if (id === "v-disc") loadWide().then(updateDiscCounts).catch(() => {});
    if (id === "sv-radar") renderRadar();
    if (id === "sv-sos") renderSOS();
    if (id === "sv-settings") renderSettings();
    if (id === "sv-events") renderEvents();
    if (id === "sv-deals") renderDeals();
    if (id === "sv-lost") renderLost();
    if (id === "sv-notif") renderNotifs();
    if (id === "v-chats") renderChats();
    if (id === "sv-find") { $("fq").value = ""; $("fRes").innerHTML = '<div class="dim center" style="font-size:12px;padding:20px">Введите минимум 2 буквы</div>'; setTimeout(() => $("fq").focus(), 150); }
    if (id === "sv-mod") renderMod();
    if (id === "v-feed" && feedDirty) loadFeed();
  }
  qa("[data-v]").forEach((b) => (b.onclick = () => {
    if (b.dataset.v === "v-create") { if (!requireAuth("Войдите, чтобы публиковать", { t: "create" })) return; openCreate({}); return; }
    hist = []; go(b.dataset.v, false);
  }));
  document.addEventListener("click", (e) => {
    const ao = e.target.closest("[data-auth-open]"); if (ao) { showAuth(ao.dataset.authOpen); return; }
    const o = e.target.closest("[data-open]"); if (o) { go(o.dataset.open); return; }
    const b = e.target.closest("[data-back]"); if (b) { back(); return; }
    const c = e.target.closest("[data-create]"); if (c) { if (requireAuth("Войдите, чтобы публиковать", { t: "create", a: c.dataset.create })) openCreate({ type: c.dataset.create }); return; }
    const r = e.target.closest("[data-rules]"); if (r) { e.preventDefault(); showRules(); }
  });

  /* ---------- bottom sheet ---------- */
  function openSheet(title, html) { $("bsTitle").textContent = title; $("bsList").innerHTML = html; $("sheetBg").classList.add("on"); $("bsheet").classList.add("on"); }
  function closeSheet() { $("sheetBg").classList.remove("on"); $("bsheet").classList.remove("on"); }
  $("sheetBg").onclick = closeSheet;
  function confirmSheet(title, text, okLabel, danger) {
    return new Promise((res) => {
      openSheet(title, `<p class="muted" style="font-size:13px;margin-bottom:14px">${esc(text)}</p><div class="sheet-btns"><button class="btn btn-ghost" id="cfNo">Отмена</button><button class="btn btn-main" id="cfYes" ${danger ? 'style="background:#e5243b"' : ""}>${esc(okLabel)}</button></div>`);
      $("cfNo").onclick = () => { closeSheet(); res(false); };
      $("cfYes").onclick = () => { closeSheet(); res(true); };
    });
  }

  /* ---------- "в сети" ---------- */
  let seenT = null;
  function startSeen() {
    if (seenT) return; const tick = () => { if (user && !document.hidden) api.touchSeen().catch(() => {}); };
    tick(); seenT = setInterval(tick, 60000); document.addEventListener("visibilitychange", tick);
  }
  function seenText(p) {
    if (!p || !p.last_seen_at || (user && user.show_seen === false)) return "";
    // нейтральные формулировки, без указания пола
    const m = (Date.now() - new Date(p.last_seen_at)) / 60000;
    if (m < 3) return "в сети";
    if (m < 60) return `в сети ${Math.max(3, Math.round(m))} мин назад`;
    if (m < 24 * 60) return `в сети ${Math.round(m / 60)} ч назад`;
    if (m < 48 * 60) return "в сети вчера";
    if (m < 7 * 24 * 60) return `в сети ${Math.round(m / 1440)} дн назад`;
    return "давно не в сети";
  }
  const isOnline = (p) => !!(p && !(user && user.show_seen === false) && p.last_seen_at && Date.now() - new Date(p.last_seen_at) < 180000);
  const vBadge = (p) => (p && p.verified ? '<span class="vbadge" title="Email подтвержден" aria-label="Email подтвержден">✓</span>' : "");
  function applyPendingInsta() {
    let v = null; try { v = localStorage.getItem("near_pending_insta"); } catch (e) {}
    if (v && user && !user.instagram) api.updateProfile({ instagram: v }).then((u) => { user = u; }).catch(() => {});
    try { localStorage.removeItem("near_pending_insta"); } catch (e) {}
  }

  /* ---------- знакомство с NEAR: видео 12 секунд (RU/KZ субтитры), лента не блокируется ---------- */
  const ONB_DONE = "near_onboarded";
  const onbDone = () => { try { return localStorage.getItem(ONB_DONE) === "1"; } catch (e) { return false; } };
  const onbMark = () => { try { localStorage.setItem(ONB_DONE, "1"); } catch (e) {} };
  const onbLang = () => (I18N.lang === "kz" ? "kz" : "ru");
  // без анимации: системная настройка "уменьшить движение" или режим экономии трафика
  const onbStatic = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) { return false; } };
  // v15: карточку "Как работает NEAR" в ленту больше не вставляем — видео открывается из "Настройки → Как работает NEAR"
  function maybeOnboard(force) {
    if (force) playOnboarding();
  }
  function playOnboarding() {
    if ($("onb")) return;
    const card = $("onbCard"); if (card) card.remove();
    const L = onbLang(), still = onbStatic();
    const o = document.createElement("div"); o.className = "onb" + (still ? " still" : ""); o.id = "onb"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Как работает NEAR");
    o.innerHTML = still
      ? `<img id="onbI" src="media/onb-${L}-2.jpg" alt=""><div class="onb-prog"><i id="onbP"></i></div><button class="onb-skip" id="onbX">Пропустить</button>
         <div class="onb-bar"><button class="btn btn-ghost" id="onbR">Далее ›</button><button class="btn btn-main" id="onbGo">Открыть NEAR</button></div>`
      : `<video id="onbV" src="media/onb-${L}.mp4" poster="media/onb-${L}-1.jpg" playsinline muted autoplay preload="auto" disablepictureinpicture></video>
         <div class="onb-prog"><i id="onbP"></i></div><button class="onb-skip" id="onbX">Пропустить</button>
         <div class="onb-bar"><button class="btn btn-ghost" id="onbR">↻ Еще раз</button><button class="btn btn-main" id="onbGo">Открыть NEAR</button></div>`;
    document.body.appendChild(o);
    const v = $("onbV");
    const close = () => { onbMark(); if (v) v.pause(); o.style.transition = "opacity .2s"; o.style.opacity = "0"; setTimeout(() => o.remove(), 200); document.removeEventListener("keydown", k); };
    const k = (e) => { if (e.key === "Escape") { Obs.track("onboarding_skip", { source: "esc" }); close(); } };
    document.addEventListener("keydown", k);
    $("onbX").onclick = () => { Obs.track("onboarding_skip", { source: still ? "static" : "video" }); close(); };
    $("onbGo").onclick = () => { Obs.track("onboarding_complete", { source: still ? "static" : "video" }); close(); };
    if (still) {
      // статичный вариант: 4 кадра листаются кнопкой, без движения
      const n = [2, 3, 4, 5]; let i = 0;
      const show = () => { $("onbI").src = `media/onb-${L}-${n[i]}.jpg`; $("onbP").style.width = ((i + 1) / n.length) * 100 + "%"; $("onbR").classList.toggle("hidden", i === n.length - 1); };
      $("onbR").onclick = () => { if (i < n.length - 1) { i++; show(); } };
      show(); return;
    }
    v.ontimeupdate = () => { if (v.duration) $("onbP").style.width = (v.currentTime / v.duration) * 100 + "%"; };
    v.onerror = close; // нет файла или нет сети — просто пропускаем
    v.play().catch(() => {});
    $("onbR").onclick = () => { v.currentTime = 0; v.play().catch(() => {}); };
  }

  /* ---------- защита от ботов: Cloudflare Turnstile ---------- */
  const Cap = {
    on: !!CFG.TURNSTILE_SITE_KEY, p: null, w: new Map(),
    load() { if (!this.p) this.p = loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", 15000).catch((e) => { this.p = null; throw e; }); return this.p; },
    // показать виджет в контейнере; вернет объект с token и reset()
    async mount(el) {
      if (!this.on || !el) return null;
      if (this.w.has(el)) return this.w.get(el);
      const st = { token: null, id: null, reset() { this.token = null; try { if (this.id != null) window.turnstile.reset(this.id); } catch (e) {} } };
      this.w.set(el, st);
      try {
        await this.load();
        st.id = window.turnstile.render(el, { sitekey: CFG.TURNSTILE_SITE_KEY, theme: "dark", language: "ru", size: "flexible", appearance: "interaction-only",
          callback: (t) => (st.token = t), "expired-callback": () => (st.token = null), "error-callback": () => { st.token = null; } });
      } catch (e) { el.innerHTML = '<div class="hint">Не удалось загрузить проверку "я не робот". Проверьте интернет</div>'; }
      return st;
    },
    // токен для формы; если проверка еще идет — подождать до 8 секунд
    async token(el) {
      if (!this.on) return undefined;
      const st = await this.mount(el); if (!st) return undefined;
      for (let i = 0; i < 40 && !st.token; i++) await new Promise((r) => setTimeout(r, 200));
      if (!st.token) throw new Error('Подтвердите, что вы не робот (галочка над кнопкой)');
      return st.token;
    },
    reset(el) { const st = this.w.get(el); if (st) st.reset(); }
  };
  const capOf = (form) => form && form.querySelector("[data-cap]");

  /* ---------- push-уведомления ---------- */
  const PUSH_DEF = { msg: true, comment: true, like: true, friend: true, near: true, radius: 3, quiet: true, sos_quiet: false, hide_text: false };
  const Push = {
    supported: "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
    ios: /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    standalone: (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true,
    key() { return "near_push_" + (user ? user.id : ""); },
    prefs() { try { return { ...PUSH_DEF, ...(JSON.parse(localStorage.getItem(this.key() + "_p") || "{}")) }; } catch (e) { return { ...PUSH_DEF }; } },
    setPrefs(p) { try { localStorage.setItem(this.key() + "_p", JSON.stringify(p)); } catch (e) {} },
    wanted() { try { return localStorage.getItem(this.key()) === "1"; } catch (e) { return false; } },
    setWanted(v) { try { localStorage.setItem(this.key(), v ? "1" : "0"); } catch (e) {} },
    async sub() { if (!this.supported) return null; const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; },
    keyBytes() { const s = CFG.VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/"), b = atob(s + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); },
    where() { return pos.src === "gps" || pos.src === "district" ? { lat: pos.lat, lng: pos.lng } : { lat: null, lng: null }; },
    async save(s) {
      const j = s.toJSON(), w = this.where();
      await api.pushSave({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, prefs: this.prefs(), lat: w.lat, lng: w.lng });
      this.lastLoc = w;
    },
    async enable() {
      if (!api.pushAvailable) throw new Error("Push-уведомления работают, когда приложение подключено к серверу");
      if (!this.supported) throw new Error(this.ios && !this.standalone ? "На iPhone сначала добавьте NEAR на экран \"Домой\" и откройте с иконки" : "Этот браузер не поддерживает push-уведомления");
      if (!CFG.VAPID_PUBLIC_KEY) throw new Error("Push еще не настроены на сервере");
      const perm = await Notification.requestPermission();
      Obs.track("push_opt_in", { ok: perm === "granted", state: perm });
      if (perm !== "granted") throw new Error(perm === "denied" ? "Уведомления запрещены. Разрешите их для сайта в настройках браузера или телефона" : "Вы не разрешили уведомления");
      const reg = await navigator.serviceWorker.ready;
      let s = await reg.pushManager.getSubscription();
      try { if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.keyBytes() }); }
      catch (e) { throw new Error("Браузер не смог подключить уведомления. Проверьте интернет и разрешение уведомлений для сайта, затем попробуйте снова"); }
      await this.save(s); this.setWanted(true);
    },
    async disable() { const s = await this.sub(); if (s) { await api.pushRemove(s.endpoint).catch(() => {}); } this.setWanted(false); },
    // при входе и при смене места: обновить подписку на сервере (только если пользователь сам включал)
    async sync(force) {
      if (!user || !api.pushAvailable || !this.supported || !this.wanted() || Notification.permission !== "granted") return;
      try {
        let s = await this.sub();
        if (!s) { const reg = await navigator.serviceWorker.ready; s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.keyBytes() }); }
        const w = this.where(), l = this.lastLoc;
        if (!force && l && (w.lat == null || (Math.abs(w.lat - l.lat) < 0.01 && Math.abs(w.lng - l.lng) < 0.01))) return;
        await this.save(s);
      } catch (e) { console.warn("push sync", e); }
    },
    async test() {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification("NEAR", { body: "Так будут выглядеть уведомления: сообщения, ответы и SOS рядом", icon: "icon-192.png", badge: "icon-192.png", tag: "near-test" });
    }
  };
  // переход по нажатию на уведомление и по ссылкам вида #post= / #user= / #conv=
  function openHash(h) {
    if (!h) return; let m;
    if ((m = h.match(/post=([\w-]+)/))) openPost(m[1]);
    else if ((m = h.match(/user=([\w-]+)/))) openUser(m[1]);
    else if ((m = h.match(/conv=([\w-]+)/))) { if (user) openConv(m[1]); }
    else if ((m = h.match(/live=([\w-]+)/))) NLive.open(m[1]);
    else if (/notif/.test(h)) go("sv-notif");
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", (e) => {
    if (!e.data) return;
    if (e.data.type === "near-open") { openHash(e.data.hash); if (e.data.from === "push") Obs.track("push_opened"); }
    if (e.data.type === "near-resubscribe") Push.sync(true);
  });
  // карточка-предложение включить уведомления (один раз)
  // первое полезное действие (публикация, комментарий, сообщение, участие): считаем активацию и только тогда предлагаем push
  const usefulKey = () => "near_useful_" + (user ? user.id.slice(0, 12) : "guest");
  const hadUseful = () => { try { return localStorage.getItem(usefulKey()) === "1"; } catch (e) { return false; } };
  function usefulAction(source) {
    if (!user) return;
    if (!hadUseful()) { try { localStorage.setItem(usefulKey(), "1"); } catch (e) {} Obs.track("activation", { source }); }
    pushInvite();
  }
  function pushInvite() {
    const box = $("pushInvite"); if (!box) return;
    let dismissed = false; try { dismissed = localStorage.getItem("near_push_invite") === "x"; } catch (e) {}
    const can = user && hadUseful() && api.pushAvailable && CFG.VAPID_PUBLIC_KEY && !dismissed && ((Push.supported && Notification.permission === "default") || (Push.ios && !Push.standalone));
    box.classList.toggle("hidden", !can);
    if (!can) return;
    box.innerHTML = Push.supported
      ? `<span>🔔</span><div><b>Не пропускайте важное</b>Сообщения, ответы и SOS рядом — даже когда NEAR закрыт</div><button class="btn btn-main" id="piOn">Включить</button><button class="x" id="piX" aria-label="Закрыть">✕</button>`
      : `<span>📲</span><div><b>Уведомления на iPhone</b>Нажмите "Поделиться" ⬆️ → "На экран Домой", откройте NEAR с иконки и включите уведомления</div><button class="x" id="piX" aria-label="Закрыть">✕</button>`;
    $("piX").onclick = () => { try { localStorage.setItem("near_push_invite", "x"); } catch (e) {} box.classList.add("hidden"); };
    if ($("piOn")) $("piOn").onclick = async () => { try { await Push.enable(); toast("🔔 Уведомления включены"); box.classList.add("hidden"); } catch (er) { toast(er.message); } };
  }
  function pushSection() {
    const p = Push.prefs();
    if (!api.pushAvailable) return `<div class="sgrp"><div class="sg-t">Push-уведомления на телефон</div><div class="s-note">Работают, когда приложение подключено к серверу.</div></div>`;
    let state = "";
    if (!Push.supported) state = Push.ios && !Push.standalone
      ? '<div class="s-note s-ios">📲 На iPhone: откройте NEAR в Safari → "Поделиться" ⬆️ → "На экран Домой". Затем запустите NEAR с иконки и включите уведомления здесь (нужен iOS 16.4 или новее).</div>'
      : '<div class="s-note">Этот браузер не поддерживает push-уведомления. Попробуйте Chrome или Safari.</div>';
    else if (Notification.permission === "denied") state = '<div class="s-note warn-t">Уведомления запрещены для NEAR в настройках браузера или телефона. Разрешите их там и вернитесь сюда.</div>';
    const on = Push.supported && Notification.permission === "granted" && Push.wanted();
    const tg = (k, v) => `<span class="tg${v ? " on" : ""}" data-ptg="${k}"></span>`;
    const r = (k, ico, t, sub) => `<div class="srow"><span class="si">${ico}</span><span class="st2"><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span>${tg(k, p[k])}</div>`;
    return `<div class="sgrp" id="pushGrp"><div class="sg-t">Push-уведомления на телефон</div>${state}
      ${Push.supported ? `<div class="srow"><span class="si">🔔</span><span class="st2"><b>Присылать уведомления</b><small>${on ? "включены на этом устройстве" : "даже когда NEAR закрыт"}</small></span><span class="tg${on ? " on" : ""}" id="pushMain"></span></div>` : ""}
      ${on ? r("msg", "✉️", "Сообщения в чатах") + r("comment", "💬", "Комментарии и ответы") + r("like", "❤️", "Лайки")
        + r("near", "🚨", "Происшествия и SOS рядом", "по вашему местоположению")
        + (p.near ? `<div class="srow"><span class="si"></span><span class="st2"><b>Радиус</b></span><span class="rad-ch">${[1, 3, 5, 10].map((k) => `<button data-prad="${k}" class="${+p.radius === k ? "on" : ""}">${k} км</button>`).join("")}</span></div>` : "")
        + r("quiet", "🌙", "Тихие часы 23:00–08:00", "по времени Алматы, без уведомлений ночью")
        + (p.quiet ? r("sos_quiet", "🆘", "SOS рядом — даже в тихие часы", "только если вы согласны получать их ночью") : "")
        + r("hide_text", "🔒", "Скрывать текст на экране блокировки", "вместо текста — \"Новое сообщение\"")
        + `<button class="srow" id="pushTest"><span class="si">🧪</span><span class="st2"><b>Проверить уведомление</b></span><span class="sr">›</span></button>` : ""}</div>`;
  }
  function bindPushSection() {
    const g = $("pushGrp"); if (!g) return;
    if ($("pushMain")) $("pushMain").onclick = async () => {
      const t = $("pushMain"), turnOn = !t.classList.contains("on"); t.classList.toggle("on", turnOn);
      try { if (turnOn) { await Push.enable(); toast("🔔 Уведомления включены"); } else { await Push.disable(); toast("Уведомления выключены"); } }
      catch (e) { t.classList.toggle("on", !turnOn); toast(e.message); }
      renderSettings();
    };
    qa("[data-ptg]", g).forEach((t) => (t.onclick = async () => {
      const p = Push.prefs(); p[t.dataset.ptg] = !p[t.dataset.ptg]; Push.setPrefs(p); t.classList.toggle("on", p[t.dataset.ptg]);
      if (t.dataset.ptg === "near" || t.dataset.ptg === "quiet") renderSettings();
      Push.sync(true);
    }));
    qa("[data-prad]", g).forEach((b) => (b.onclick = () => { const p = Push.prefs(); p.radius = +b.dataset.prad; Push.setPrefs(p); qa("[data-prad]", g).forEach((x) => x.classList.toggle("on", x === b)); Push.sync(true); }));
    if ($("pushTest")) $("pushTest").onclick = () => Push.test().then(() => toast("Сверните приложение, если уведомление не появилось сверху")).catch((e) => toast(e.message));
  }

  /* ---------- удаление аккаунта ---------- */
  function deleteAccountFlow() {
    openSheet("Удалить аккаунт", `<div class="del-warn"><b>Это нельзя отменить.</b> Будут удалены навсегда:<ul><li>профиль, фото и описание</li><li>все ваши публикации, фото и видео</li><li>комментарии, лайки и сохраненное</li><li>переписки и файлы в них, друзья</li></ul>Жалобы, которые вы отправили, тоже удалятся.</div>
      <div class="fld"><label>Чтобы подтвердить, введите слово УДАЛИТЬ</label><input id="delWord" autocomplete="off" autocapitalize="characters" placeholder="УДАЛИТЬ"></div>
      <div class="err" id="delErr"></div>
      <div class="sheet-btns"><button class="btn btn-ghost" id="delNo">Отмена</button><button class="btn btn-danger" id="delYes" disabled>Удалить навсегда</button></div>`);
    $("delWord").oninput = () => { $("delYes").disabled = $("delWord").value.trim().toUpperCase() !== "УДАЛИТЬ"; };
    $("delNo").onclick = closeSheet;
    $("delYes").onclick = async () => {
      try {
        await Push.disable().catch(() => {});
        try { await busy($("delYes"), () => api.deleteAccount()); }
        catch (e) {
          if (e.code !== "REAUTH") throw e;
          // SEC-05: свежая аутентификация перед удалением
          if (user.provider === "google") { toast("Войдите через Google еще раз и повторите удаление"); await api.reauth(); return; }
          const pw = $("delPw");
          if (!pw) { $("delErr").innerHTML = ""; $("delErr").insertAdjacentHTML("beforebegin", `<div class="fld"><label for="delPw">Для удаления введите пароль еще раз</label><input id="delPw" type="password" autocomplete="current-password"></div>`); $("delPw").focus(); return; }
          await busy($("delYes"), async () => { await api.reauth(pw.value); await api.deleteAccount(); });
        }
        const was = user && user.id; Conv.unsub(); closeSheet(); user = null; cache.clear(); Cache.wipe(was);
        onUserChange(); hist = []; go("v-feed", false); toast("Аккаунт удален. Спасибо, что были с NEAR");
      } catch (e) { $("delErr").textContent = e.message; $("delErr").classList.add("on"); }
    };
  }

/* ===== 10-auth.js ===== */
  /* =====================================================
     AUTH
     ===================================================== */
  let resetEmail = null;
  function showAuth(panel = "login", err) {
    document.body.classList.add("authing");
    $("v-auth").classList.add("on");
    qa(".auth-p").forEach((f) => f.classList.add("hidden"));
    $("f-" + panel).classList.remove("hidden");
    if (Cap.on) { const c = capOf($("f-" + panel)); if (c) Cap.mount(c); }
    qa("[data-err]").forEach((x) => x.classList.remove("on"));
    if (err) { const e = $("f-" + panel).querySelector("[data-err]"); if (e) { e.textContent = err; e.classList.add("on"); } }
    $("guestBtn").classList.toggle("hidden", panel === "reset");
    $("v-auth").scrollTop = 0;
  }
  function hideAuth() { document.body.classList.remove("authing"); $("v-auth").classList.remove("on"); if (!document.querySelector(".view.on")) go("v-feed", false); }
  // после входа (в том числе через Google с перезагрузкой) выполняется то, ради чего человек входил
  function requireAuth(reason, intent) {
    if (user) return true;
    try { if (intent) sessionStorage.setItem("near_intent", JSON.stringify({ ...intent, at: Date.now() })); else sessionStorage.removeItem("near_intent"); } catch (e) {}
    showAuth("login", reason); return false;
  }
  // сервер не пустил: email не подтвержден или профиль не заполнен — объясняем и даем действие
  function gateError(e) {
    const m = (e && e.message) || "";
    if (/Подтвердите email/.test(m)) {
      openSheet("Подтвердите email", `<p class="muted" style="font-size:13.5px;margin-bottom:12px">Публиковать, комментировать и писать сообщения можно после подтверждения почты. Мы отправили письмо на <b>${esc((user && user.email) || "")}</b>.</p>
        <div class="sheet-btns"><button class="btn btn-ghost" id="gwNo">Позже</button><button class="btn btn-main" id="gwSend">Отправить письмо еще раз</button></div>`);
      $("gwNo").onclick = closeSheet;
      $("gwSend").onclick = async () => { try { await busy($("gwSend"), () => api.resendConfirm(user.email)); closeSheet(); toast("📬 Письмо отправлено. Следующее — через минуту"); } catch (er) { toast(er.message); } };
      return true;
    }
    if (/Заполните профиль/.test(m)) { showComplete(); return true; }
    return false;
  }
  function runIntent() {
    let it = null; try { it = JSON.parse(sessionStorage.getItem("near_intent") || "null"); sessionStorage.removeItem("near_intent"); } catch (e) {}
    if (!it || !user || Date.now() - it.at > 15 * 60e3) return;
    setTimeout(() => {
      if (it.t === "like") doLike(it.a); else if (it.t === "save") doSave(it.a); else if (it.t === "join") doJoin(it.a);
      else if (it.t === "create") openCreate({ type: it.a || undefined }); else if (it.t === "comments") openPost(it.a, true);
      else if (it.t === "chat") { if (it.a) openConv(it.a); else startChat(); } else if (it.t === "sos") go("sv-sos"); else if (it.t === "notif") go("sv-notif");
    }, 400);
  }
  function formErr(form, msg) { const e = form.querySelector("[data-err]"); e.textContent = msg; e.classList.add("on"); }
  async function busy(btn, fn) {
    const t = btn.textContent; btn.disabled = true; btn.textContent = "Подождите...";
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = t; }
  }
  qa("[data-auth]").forEach((b) => (b.onclick = () => showAuth(b.dataset.auth)));
  qa("[data-eye]").forEach((b) => (b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === "password" ? "text" : "password"; b.textContent = i.type === "password" ? "👁" : "🙈"; }));
  $("guestBtn").onclick = () => { hideAuth(); guestBar(); };

  $("f-login").onsubmit = async (e) => {
    e.preventDefault(); if (loginBusy || signupBusy) return; const f = e.target, fd = new FormData(f);
    if (!fd.get("email") || !fd.get("password")) return formErr(f, "Введите никнейм или почту и пароль");
    loginBusy = true;
    try {
      await busy(f.querySelector("[type=submit]"), async () => api.signIn({ login: fd.get("email"), password: fd.get("password"), captchaToken: await Cap.token(capOf(f)) }));
      user = api.user(); await afterLogin();
    }
    catch (err) { if (/не подтверждена/.test(err.message)) { showSent(String(fd.get("email")).trim(), false); return; } formErr(f, err.message); if (err.captcha) Cap.mount(capOf(f)); }
    finally { loginBusy = false; Cap.reset(capOf(f)); }
  };
  qa("[data-guest]").forEach((b) => (b.onclick = () => { hideAuth(); guestBar(); }));
  /* ---------- регистрация: никнейм, почта, пароль, правила (имя и пол не нужны) ---------- */
  const SU = $("f-signup"); let signupBusy = false, loginBusy = false; let suStep = 1, suAvatar = null, pendingEmail = "", nickT = null;
  const distOpts = (sel) => `<option value="">Не указывать</option>` + DISTRICTS.map(([n]) => `<option${n === sel ? " selected" : ""}>${n}</option>`).join("");
  $("suDistrict").innerHTML = distOpts(""); $("cpDistrict").innerHTML = distOpts("");
  function pwScore(pw) { let n = 0; if (pw.length >= 8) n++; if (/\d/.test(pw) && /\p{L}/u.test(pw)) n++; if (/\p{Lu}/u.test(pw) && /\p{Ll}/u.test(pw)) n++; if (/[^\w\s]/.test(pw) || pw.length >= 12) n++; return pw.length < 8 ? Math.min(n, 1) : Math.max(n, 1); }
  SU.password.oninput = () => {
    const sc = pwScore(SU.password.value), L = ["", "слабый", "средний", "хороший", "надежный"];
    qa(".pw-meter i", SU).forEach((x, i) => (x.className = i < sc ? "s" + sc : ""));
    $("pwHint").textContent = SU.password.value ? "Пароль: " + L[sc] + (SU.password.value.length < 8 ? " · нужно минимум 8 символов" : "") : "Минимум 8 символов, буквы и цифры";
  };
  // проверка никнейма на сервере, пока человек печатает
  function nickInput(inp, hint) {
    inp.addEventListener("input", () => {
      inp.value = inp.value.replace(/^@+/, "").replace(/\s/g, "");
      clearTimeout(nickT); hint.className = "hint"; hint.textContent = "Проверяем...";
      const v = inp.value; if (v.length < 3) { hint.textContent = "3–20 символов: латинские буквы, цифры, точка и _"; return; }
      nickT = setTimeout(async () => { try { const r = await api.nicknameAvailable(v); if (inp.value !== v) return; hint.className = "hint " + (r.ok ? "ok" : "bad"); hint.textContent = r.ok ? "✓ Никнейм доступен" : r.reason; } catch (e) { hint.textContent = ""; } }, 350);
    });
  }
  nickInput(SU.nickname, $("nickHint"));
  function suGo(n) {
    suStep = n; qa(".st", SU).forEach((x) => x.classList.toggle("hidden", +x.dataset.st !== n));
    qa(".steps i", SU).forEach((x, i) => x.classList.toggle("on", i < n));
    SU.querySelector("[data-err]").classList.remove("on"); $("v-auth").scrollTop = 0;
    const st = SU.querySelector(`[data-st="${n}"]`); st.classList.remove("st-in"); void st.offsetWidth; st.classList.add("st-in");
  }
  function suCheck() {
    const email = SU.email.value.trim(), pw = SU.password.value, nick = SU.nickname.value.trim();
    if (!/^[A-Za-z0-9_.]{3,20}$/.test(nick) || /^[._]|[._]$|\.\./.test(nick)) return "Никнейм: 3–20 символов, латинские буквы, цифры, точка и _";
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) === false) return "Проверьте правильность почты";
    if (pw.length < 8) return "Пароль должен быть не короче 8 символов";
    if (!/\d/.test(pw) || !/\p{L}/u.test(pw)) return "В пароле нужны и буквы, и цифры";
    if (!SU.rules.checked) return "Чтобы продолжить, примите правила NEAR";
    return "";
  }
  async function suCreate(btn) {
    if (signupBusy || loginBusy) return;
    const er = suCheck(); if (er) return formErr(SU, er);
    signupBusy = true;
    try {
      const r = await busy(btn, async () => api.signUp({ nickname: SU.nickname.value.trim(), email: SU.email.value.trim(), password: SU.password.value, captchaToken: await Cap.token(capOf(SU)) }));
      Obs.track("signup");
      if (r.needsConfirm) { showSent(SU.email.value.trim(), true); resetSignup(); return; }
      user = api.user();
      await afterLogin(true);
    } catch (err) { formErr(SU, err.message); } finally { signupBusy = false; Cap.reset(capOf(SU)); }
  }
  SU.addEventListener("click", (e) => {
    const nx = e.target.closest("[data-next]"); if (nx) { e.preventDefault(); return suCreate(nx); }
    if (e.target.closest("[data-prev]")) return suGo(1);
    if (e.target.closest("[data-skip]")) { resetSignup(); afterLogin(true); }
  });
  SU.addEventListener("input", () => SU.querySelector("[data-err]").classList.remove("on"));
  SU.addEventListener("keydown", (e) => { if (e.key === "Enter" && suStep === 1) { e.preventDefault(); suCreate(SU.querySelector("[data-next]")); } });
  $("suAva").onchange = (e) => { const f = e.target.files[0]; if (!f) return; try { N.validateFile(f); } catch (er) { return toast(er.message); } suAvatar = f; $("suAvaPrev").style.backgroundImage = `url(${URL.createObjectURL(f)})`; $("suAvaPrev").textContent = ""; $("suAvaBox").querySelector("b").textContent = "Фото выбрано"; };
  SU.onsubmit = async (e) => {
    e.preventDefault();
    if (suStep === 1) return suCreate(SU.querySelector("[data-next]"));
    const insta = SU.instagram.value.trim();
    try { if (suAvatar || insta || SU.district.value) user = await busy(SU.querySelector("[type=submit]"), () => api.updateProfile({ avatarFile: suAvatar || undefined, instagram: insta || undefined, district: SU.district.value || null })); }
    catch (er) { toast(er.message); }
    resetSignup(); afterLogin(true);
  };
  function resetSignup() { SU.reset(); suGo(1); $("nickHint").className = "hint"; $("nickHint").textContent = "3–20 символов: латинские буквы, цифры, точка и _"; suAvatar = null; $("suAvaPrev").style.backgroundImage = ""; $("suAvaPrev").textContent = "📷"; $("suAvaBox").querySelector("b").textContent = "Добавить фото"; qa("[data-gender]").forEach((g) => { delete g.dataset.val; qa("[data-g]", g).forEach((x) => x.classList.remove("on")); }); suGo(1); SU.password.oninput(); }
  /* ---------- подтверждение почты ---------- */
  let resendT = 0, resendInterval = null, resendBusy = false;
  function showSent(email, fresh) {
    pendingEmail = email;
    $("sentText").innerHTML = `Проверьте почту <b>${esc(email)}</b>. Если регистрация доступна, придет письмо с подтверждением. Если аккаунт уже существует, войдите или восстановите пароль. Проверьте также папку «Спам».`;
    showAuth("sent"); if (fresh) startResendTimer();
  }
  function startResendTimer() {
    clearInterval(resendInterval); resendT = 60; const b = $("resendBtn"); b.disabled = true;
    resendInterval = setInterval(() => { resendT--; b.textContent = resendT > 0 ? `Отправить еще раз через ${resendT} с` : "Отправить письмо еще раз"; if (resendT <= 0) { clearInterval(resendInterval); b.disabled = false; } }, 1000);
    b.textContent = `Отправить еще раз через ${resendT} с`;
  }
  $("resendBtn").onclick = async () => {
    if (resendBusy || resendT > 0) return;
    if (!pendingEmail) return showAuth("login");
    resendBusy = true;
    try { await api.resendConfirm(pendingEmail, await Cap.token(capOf($("f-sent")))); toast("📬 Письмо отправлено еще раз"); startResendTimer(); } catch (er) { toast(er.message); } finally { resendBusy = false; Cap.reset(capOf($("f-sent"))); }
  };
  /* ---------- Google ---------- */
  qa("[data-google]").forEach((b) => (b.onclick = async () => {
    try { b.disabled = true; await api.signInWithGoogle(); } catch (er) { formErr(b.closest("form"), er.message); } finally { setTimeout(() => (b.disabled = false), 1500); }
  }));
  // после Google (или старого аккаунта): дозаполнить пол, район, правила
  function needsCompletion(u) { return u && (!u.nickname || !u.accepted_rules); }
  function showComplete() {
    const f = $("f-complete"); f.nickname.value = (user && user.nickname) || ""; $("cpDistrict").innerHTML = distOpts((user && user.district) || "");
    f.querySelector(".sub").textContent = user && user.provider === "google" ? "Вы вошли через Google. Выберите никнейм" : "Мы обновили NEAR: теперь у каждого есть никнейм";
    showAuth("complete"); $("guestBtn").classList.add("hidden");
  }
  $("f-complete").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const r = await api.nicknameAvailable(f.nickname.value.trim()).catch((er) => ({ ok: false, reason: er.message }));
    if (!r.ok && !(user && user.nickname === f.nickname.value.trim().toLowerCase())) return formErr(f, r.reason);
    if (!f.rules.checked) return formErr(f, "Чтобы продолжить, примите правила сообщества");
    try { user = await busy(f.querySelector("[type=submit]"), () => api.updateProfile({ nickname: f.nickname.value.trim(), district: f.district.value || null, acceptRules: true })); afterLogin(true); }
    catch (er) { formErr(f, er.message); }
  };
  $("f-forgot").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, email = (new FormData(f).get("email") || "").trim();
    if (!email) return formErr(f, "Укажите email");
    try {
      const r = await busy(f.querySelector("[type=submit]"), async () => api.resetPassword(email, await Cap.token(capOf(f))));
      if (r.localEmail) { resetEmail = r.localEmail; showAuth("reset"); toast("Демо-режим: задайте новый пароль сразу"); }
      else { $("sentText").innerHTML = `Если аккаунт с адресом <b>${esc(email)}</b> существует, мы отправили на него ссылку для нового пароля. Ссылка действует 1 час.`; showAuth("sent"); }
    } catch (err) { formErr(f, err.message); } finally { Cap.reset(capOf(f)); }
  };
  $("f-reset").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, pw = new FormData(f).get("password") || "";
    try { await busy(f.querySelector("[type=submit]"), () => api.updatePassword(pw, resetEmail)); resetEmail = null; history.replaceState(null, "", location.pathname); user = api.user(); afterLogin(); toast("✓ Пароль изменен"); }
    catch (err) { formErr(f, err.message); }
  };
  async function afterLogin(isNew) {
    if (!user) return;
    const g = await Shield.gate().catch((e) => { toast(e.message); return "error"; });
    if (g !== "active") return;
    if (needsCompletion(user)) return showComplete();
    hideAuth(); qa(".auth-p").forEach((f) => f.reset && f.reset());
    applyPendingInsta(); startSeen(); Push.sync(true);
    toast(isNew ? "🎉 Добро пожаловать в NEAR, @" + (user && user.nickname) + "!" : "👋 Привет, @" + (user && (user.nickname || user.name)) + "!");
    onUserChange(); runIntent(); setTimeout(promptReviews, 1500);
  }
  function onUserChange() {
    loadHidden(); loadPrefs(); RecSig.refresh(); profCounts = null; Push.lastLoc = null; Push.sync(true); pushInvite(); guestBar(); chatSeen = -1;
    if (api) Live.start();
    feedDirty = true; wide = null; loadFeed(); refreshBadge(); refreshChatBadge(); if (cur() === "v-prof") renderProfile(); if (cur() === "v-chats") renderChats();
    if (mapReady) loadMapPosts();
  }

/* ===== 15-shield.js ===== */
  /* =====================================================
     NEAR SHIELD: вход с нового устройства, экран блокировки, центр безопасности
     Все решения принимает сервер; приложение только показывает состояние.
     ===================================================== */
  const Shield = {
    busy: null, acc: null, offset: 0, timer: null,
    // проверка после входа, при запуске и при возвращении в приложение
    gate() {
      if (!user || !api || !api.sessionBegin) return Promise.resolve("guest");
      if (this.busy) return this.busy;
      this.busy = (async () => {
        let r;
        try { r = await api.sessionBegin(); }
        catch (e) {
          if (!navigator.onLine) { const last = this.lastKnown(); if (last && /banned/.test(last.state)) { this.banScreen(last, true); return "banned"; } return "offline"; }
          throw e;
        }
        if (!r) return "active";
        if (r.state === "banned") { this.banScreen(r.account); return "banned"; }
        if (r.state === "revoked") { await this.revoked(r.reason); return "revoked"; }
        if (r.state === "challenge") { this.deviceScreen(r); return "challenge"; }
        this.closeOverlay();
        this.applyAccount(r.account);
        return "active";
      })().finally(() => setTimeout(() => (this.busy = null), 50));
      return this.busy;
    },
    lastKey: () => "near_acc_" + (user ? user.id : ""),
    lastKnown() { try { return JSON.parse(localStorage.getItem(this.lastKey()) || "null"); } catch (e) { return null; } },
    remember(acc) { try { if (acc) localStorage.setItem(this.lastKey(), JSON.stringify(acc)); } catch (e) {} },
    applyAccount(acc) {
      this.acc = acc || null; this.remember(acc);
      const b = $("restrictBar"); if (!b) return;
      const on = acc && acc.state === "restricted";
      b.classList.toggle("hidden", !on);
      if (on) b.innerHTML = `⚠️ Действия ограничены до ${acc.expires_at ? fmtWhen(acc.expires_at) : "решения модератора"} · решение ${esc(acc.decision_no || "")} <button class="lnk" id="rbMore">Подробнее</button>`;
      if (on) $("rbMore").onclick = () => this.banScreen(acc);
    },
    overlay(cls, html) {
      const o = $("shieldOv");
      o.className = "shield-ov " + cls; o.innerHTML = `<div class="sh-card">${html}</div>`;
      document.body.classList.add("shielded");
      requestAnimationFrame(() => o.classList.add("on"));
      return o;
    },
    closeOverlay() { const o = $("shieldOv"); clearInterval(this.timer); if (o && o.classList.contains("on")) { o.classList.remove("on"); setTimeout(() => { if (!o.classList.contains("on")) { o.innerHTML = ""; o.className = "shield-ov"; } }, 220); } document.body.classList.remove("shielded"); },

    /* ---------- вход с нового устройства ---------- */
    deviceScreen(ch) {
      const o = this.overlay("device", `
        <div class="sh-ico">${IC.shield || "🛡"}</div>
        <h2>Вход с нового устройства</h2>
        <p class="sh-sub">Ваш аккаунт уже используется на другом устройстве.</p>
        <div class="dev-card"><span class="dev-i">📱</span><div><b>${esc(ch.old_device || "Другое устройство")}</b><small>Последняя активность: ${ch.old_last_seen ? timeAgo(ch.old_last_seen) : "недавно"}</small><em>● Активная сессия</em></div></div>
        <div class="dev-swap" aria-hidden="true"><span class="ph old">✕</span><i></i><span class="ph new">✓</span></div>
        <div class="dev-lbl" aria-hidden="true"><span>Старое</span><span>Новое</span></div>
        <p class="sh-note">Мы отправили код на вашу почту. Введите его — предыдущая сессия будет автоматически завершена.</p>
        ${ch.demo_code ? `<p class="demo-code">🧪 Демо-режим: код <b>${esc(ch.demo_code)}</b></p>` : ""}
        <form id="devForm" class="code-form" autocomplete="one-time-code">
          <input id="devCode" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" aria-label="Код из письма" autocomplete="one-time-code">
          <div class="err" id="devErr"></div>
          <button class="btn btn-main big" type="submit" id="devOk">Подтвердить вход</button>
        </form>
        <div class="row2"><button class="btn btn-ghost" id="devResend" disabled>Отправить код еще раз</button><button class="btn btn-ghost" id="devCancel">Отмена</button></div>
        <p class="sh-foot">Если подтверждение не пройдено, старая сессия продолжает работать.</p>`);
      const resend = $("devResend"); let left = Math.max(0, Math.round((new Date(ch.resend_at) - new Date(ch.server_now || Date.now())) / 1000));
      clearInterval(this.timer);
      const tick = () => { if (left > 0) { resend.disabled = true; resend.textContent = `Еще раз через ${left} с`; left--; } else { resend.disabled = false; resend.textContent = "Отправить код еще раз"; } };
      tick(); this.timer = setInterval(tick, 1000);
      setTimeout(() => $("devCode") && $("devCode").focus(), 300);
      $("devCode").oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); $("devErr").classList.remove("on"); };
      $("devForm").onsubmit = async (e) => {
        e.preventDefault(); const code = $("devCode").value;
        if (code.length !== 6) { $("devErr").textContent = "Введите 6 цифр из письма"; $("devErr").classList.add("on"); return; }
        let r; try { r = await busy($("devOk"), () => api.sessionConfirm(ch.challenge_id, code)); } catch (er) { $("devErr").textContent = er.message; $("devErr").classList.add("on"); return; }
        if (r.state === "banned") return this.banScreen(r.account);
        if (!r.ok) {
          $("devErr").textContent = r.error + (r.attempts_left != null && !r.final ? ` · осталось попыток: ${r.attempts_left}` : ""); $("devErr").classList.add("on");
          if (r.final) setTimeout(() => this.abandon(), 1600);
          return;
        }
        o.classList.add("confirmed");
        $("devOk").innerHTML = '<span class="okmark" aria-hidden="true"></span> Вход подтвержден';
        setTimeout(() => { this.closeOverlay(); Obs.track("session_confirmed"); afterLogin(false); }, 650);
      };
      resend.onclick = async () => { const r = await api.sessionResend(ch.challenge_id).catch((er) => ({ ok: false, error: er.message })); toast(r.ok ? "📬 Новый код отправлен" + (r.demo_code ? ` (демо: ${r.demo_code})` : "") : r.error); if (r.ok) { left = 60; tick(); } };
      $("devCancel").onclick = () => this.abandon();
    },
    async abandon() { await api.sessionCancel().catch(() => {}); user = null; this.closeOverlay(); showAuth("login", "Вход отменен. Старая сессия продолжает работать"); },
    // старое устройство: сессию завершил вход на другом
    async revoked(reason) {
      const txt = reason === "new_device" ? "Вы вышли из аккаунта: выполнен вход на другом устройстве"
        : reason === "banned" ? "Сессия завершена решением модератора" : reason === "password_changed" ? "Пароль изменен. Войдите снова" : "Сессия завершена. Войдите снова";
      const was = user && user.id;
      try { await api.signOut(); } catch (e) {}
      user = null; Cache.wipe(was); cache.clear(); onUserChange();
      this.closeOverlay(); showAuth("login", txt);
    },
    // любая ошибка сервера с признаком отозванной сессии или бана
    handle(e) {
      const m = (e && e.message) || "";
      if (/выполнен вход на другом устройстве|session_revoked/.test(m)) { this.revoked("new_device"); return true; }
      if (/Аккаунт заблокирован/.test(m)) { api.accountState().then((a) => this.banScreen(a)).catch(() => {}); return true; }
      if (/Подтвердите вход с этого устройства/.test(m)) { this.gate(); return true; }
      return false;
    },

    /* ---------- экран блокировки ---------- */
    banScreen(acc, offline) {
      if (!acc) return;
      this.acc = acc; this.remember(acc);
      this.offset = acc.server_now ? new Date(acc.server_now).getTime() - Date.now() : 0;
      const perm = acc.state === "banned_permanent", restricted = acc.state === "restricted";
      const term = perm ? "Бессрочно" : acc.expires_at ? durWords(new Date(acc.expires_at) - new Date(acc.starts_at || acc.server_now)) : "";
      this.overlay("ban", `
        <div class="sh-ico red">⛔</div>
        <h2>${restricted ? "Действия ограничены" : "Аккаунт заблокирован"}</h2>
        <p class="sh-sub">Доступ к функциям NEAR ${restricted ? "частично " : ""}ограничен за нарушение правил сообщества.</p>
        <div class="ban-box"><small>Причина</small><b>${esc(acc.reason || acc.rule_title || "Нарушение правил")}</b>
          <div class="ban-row"><span><small>Срок блокировки</small><b>${esc(term)}</b></span><span><small>Номер решения</small><b>${esc(acc.decision_no || "—")}</b></span></div></div>
        ${perm ? "" : `<div class="ban-timer" aria-live="off"><small>До окончания блокировки</small><div class="tm"><span><b id="tD">0</b><i>Дней</i></span><span><b id="tH">0</b><i>Часов</i></span><span><b id="tM">0</b><i>Минут</i></span><span><b id="tS">0</b><i>Секунд</i></span></div></div>`}
        ${offline ? '<p class="sh-note">Нет связи. Показано последнее известное состояние.</p>' : ""}
        <p class="sh-note">Создание новых аккаунтов для обхода блокировки запрещено.</p>
        <button class="btn btn-main big" id="banAppeal">${acc.appeal ? "Апелляция: " + ({ pending: "на рассмотрении", in_review: "на рассмотрении", upheld: "решение оставлено", overturned: "решение отменено" }[acc.appeal] || acc.appeal) : "Подать апелляцию"}</button>
        <button class="btn btn-ghost big" id="banRules">Правила сообщества</button>
        <div class="ban-links"><button class="lnk" id="banHelp">Связаться с поддержкой</button>${restricted ? '<button class="lnk" id="banClose">Продолжить просмотр</button>' : '<button class="lnk" id="banOut">Выйти</button><button class="lnk danger" id="banDel">Удалить аккаунт</button>'}</div>`);
      $("banAppeal").disabled = !!acc.appeal && acc.appeal !== "pending" && acc.appeal !== "in_review" ? false : !!acc.appeal;
      $("banAppeal").onclick = () => this.appealForm(acc);
      $("banRules").onclick = () => showRules();
      $("banHelp").onclick = () => { if (CFG.SUPPORT_EMAIL) location.href = "mailto:" + CFG.SUPPORT_EMAIL + "?subject=" + encodeURIComponent("NEAR: решение " + (acc.decision_no || "")); else bugSheet(); };
      if ($("banOut")) $("banOut").onclick = async () => { this.closeOverlay(); const was = user && user.id; await api.signOut().catch(() => {}); user = null; Cache.wipe(was); onUserChange(); showAuth("login"); };
      if ($("banDel")) $("banDel").onclick = () => deleteAccountFlow();
      if ($("banClose")) $("banClose").onclick = () => { this.closeOverlay(); this.applyAccount(acc); };
      clearInterval(this.timer);
      if (!perm && acc.expires_at) {
        const end = new Date(acc.expires_at).getTime();
        const tick = () => {
          const left = Math.max(0, end - (Date.now() + this.offset));
          const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, mi = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
          [["tD", d], ["tH", h], ["tM", mi], ["tS", s]].forEach(([id, v]) => { const el = $(id); if (el && el.textContent !== String(v).padStart(2, "0")) el.textContent = String(v).padStart(2, "0"); });
          // срок истек: разблокирует только сервер (повторная проверка), локально — нет
          if (left <= 0 && !offline) { clearInterval(this.timer); setTimeout(() => this.gate(), 800); }
        };
        tick(); this.timer = setInterval(tick, 1000);
      }
    },
    appealForm(acc) {
      if (acc.appeal) return toast("Апелляция уже подана. Ответ придет в уведомлениях, обычно в течение 72 часов");
      openSheet("Апелляция", `<p class="muted" style="font-size:13.5px;margin-bottom:10px">Решение ${esc(acc.decision_no || "")}. Опишите, почему считаете его ошибочным. Апелляцию рассмотрит другой модератор, обычно в течение 72 часов.</p>
        <textarea id="apTx" maxlength="1000" rows="5" placeholder="Например: это было объявление о потере, а не реклама"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="apNo">Отмена</button><button class="btn btn-main" id="apYes">Отправить</button></div>`);
      $("apNo").onclick = closeSheet;
      $("apYes").onclick = async () => {
        try { const r = await busy($("apYes"), () => api.appealSubmit(acc.ban_id, $("apTx").value)); closeSheet(); toast("✅ Апелляция отправлена"); this.banScreen({ ...acc, appeal: r.status }); }
        catch (e) { toast(e.message); }
      };
    },

    /* ---------- центр безопасности ---------- */
    async center() {
      go("sv-security");
      const box = $("secBody"); box.innerHTML = '<div class="spin"></div>';
      let sessions = [], acc = null;
      try { [sessions, acc] = await Promise.all([api.sessionList(), api.accountState()]); } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      const curS = sessions.find((s) => s.current) || sessions.find((s) => s.status === "active");
      const ok = acc && acc.state === "active" && user.verified;
      const row = (k, ico, t, sub) => `<button class="sec-row" data-sec="${k}"><span class="sec-i">${ico}</span><div><b>${t}</b><small>${sub}</small></div><span class="chev">›</span></button>`;
      box.innerHTML = `
        <div class="sec-top${ok ? "" : " warn"}"><span>${ok ? "✅" : "⚠️"}</span><div><b>${ok ? "Аккаунт защищен" : acc.state === "restricted" ? "Действия ограничены" : /banned/.test(acc.state) ? "Аккаунт заблокирован" : "Подтвердите почту"}</b><small>${user.verified ? "Электронная почта подтверждена" : "Почта не подтверждена"}</small></div></div>
        ${curS ? `<div class="sec-dev"><span>📱</span><div><b>${esc(curS.device_label || "Это устройство")}</b><small>Текущее устройство</small></div><em>Активно</em></div>` : ""}
        ${row("secPw", "🔑", "Изменить пароль", "Управление доступом")}
        ${row("secMail", "✉️", "Электронная почта", user.verified ? "Подтверждена" : "Не подтверждена")}
        ${row("secHist", "🕘", "История входов", "Последние авторизации")}
        ${row("secBlock", "🚫", "Заблокированные пользователи", "Управление списком")}
        ${row("secReports", "🚩", "Мои жалобы", "Статусы рассмотрения")}
        ${row("secViol", "🛡", "Мои нарушения", "Предупреждения и ограничения")}
        ${row("secAppeals", "📄", "Апелляции", "Обжалование решений")}
        ${row("secHelp", "🎧", "Поддержка NEAR", "Связаться с нами")}
        <button class="btn btn-ghost big danger-o mt12" id="secEnd">Завершить активную сессию</button>
        <p class="dim center" style="font-size:11.5px;margin-top:10px">Активной может быть только одна сессия. Вход с нового устройства подтверждается кодом из письма.</p>`;
      const A = { secPw: () => changePasswordSheet(), secMail: () => this.changeEmail(), secHist: () => this.history(sessions), secBlock: () => blockedSheet(),
        secReports: () => this.myReports(), secViol: () => this.violations(false), secAppeals: () => this.violations(true),
        secHelp: () => (CFG.SUPPORT_EMAIL ? (location.href = "mailto:" + CFG.SUPPORT_EMAIL) : bugSheet()) };
      qa("[data-sec]", box).forEach((b) => (b.onclick = () => A[b.dataset.sec]()));
      $("secEnd").onclick = async () => { if (!(await confirmSheet("Завершить сессию?", "Вы выйдете из NEAR на этом устройстве.", "Выйти", true))) return; await logout(); };
    },
    history(list) {
      const R = { new_device: "вход на другом устройстве", logout: "выход", banned: "решение модератора", password_changed: "смена пароля", same_device: "повторный вход", cancelled: "вход отменен", deleted: "удаление" };
      openSheet("История входов", list.length ? list.map((s) => `<div class="hist-row"><b>${esc(s.device_label || "Устройство")}${s.current ? " · это устройство" : ""}</b>
        <small>${fmtWhen(s.created_at)} · ${s.status === "active" ? '<em class="ok">активна</em>' : s.status === "pending" ? "ждет подтверждения" : "завершена" + (s.revoke_reason ? ": " + (R[s.revoke_reason] || s.revoke_reason) : "")}</small></div>`).join("")
        : '<div class="dim">История пуста</div>');
    },
    async violations(appealsOnly) {
      const list = (await api.myDecisions().catch(() => [])).filter((d) => !appealsOnly || d.appeal_status);
      const K = { warning: "Предупреждение", restricted: "Ограничение", ban: "Блокировка" }, S = { active: "действует", expired: "срок истек", revoked: "отменено" };
      const A = { pending: "на рассмотрении", in_review: "на рассмотрении", upheld: "решение оставлено", overturned: "решение отменено" };
      openSheet(appealsOnly ? "Апелляции" : "Мои нарушения", list.length ? list.map((d) => `<div class="dec-row"><div><b>${K[d.kind] || d.kind} · ${esc(d.rule_title || d.rule)}</b>
        <small>${esc(d.decision_no)} · ${fmtWhen(d.starts_at)}${d.expires_at ? " → " + fmtWhen(d.expires_at) : d.kind === "ban" ? " · бессрочно" : ""} · ${S[d.status] || d.status}</small>
        <p>${esc(d.reason)}</p>${d.appeal_status ? `<em>Апелляция: ${A[d.appeal_status] || d.appeal_status}${d.appeal_note ? " — " + esc(d.appeal_note) : ""}</em>` : ""}</div>
        ${d.status === "active" && !d.appeal_status && d.kind !== "warning" ? `<button class="btn btn-ghost sm" data-appeal="${d.id}">Обжаловать</button>` : ""}</div>`).join("")
        : `<div class="empty-mini">${appealsOnly ? "Апелляций нет" : "Нарушений нет — спасибо, что соблюдаете правила 💜"}</div>`);
      qa("[data-appeal]", $("bsList")).forEach((b) => (b.onclick = async () => { const acc = await api.accountState(); closeSheet(); this.appealForm({ ...acc, ban_id: b.dataset.appeal, decision_no: (list.find((x) => x.id === b.dataset.appeal) || {}).decision_no }); }));
    },
    async myReports() {
      const list = await (api.myReports ? api.myReports() : Promise.resolve([])).catch(() => []);
      openSheet("Мои жалобы", list.length ? list.map((r) => `<div class="hist-row"><b>${esc(REASON_TXT(r.reason))}</b><small>${fmtWhen(r.created_at)} · ${{ open: "на рассмотрении", resolved: "приняты меры", dismissed: "нарушений не найдено" }[r.status] || r.status}</small></div>`).join("")
        : '<div class="empty-mini">Вы еще не отправляли жалоб</div>');
    },
    changeEmail() {
      // повторное подтверждение личности, затем письмо на новую почту
      openSheet("Изменить почту", `<p class="muted" style="font-size:13px;margin-bottom:10px">Сначала подтвердите, что это вы: введите текущий пароль.</p>
        <input id="ceOld" type="password" placeholder="Текущий пароль" autocomplete="current-password"><input id="ceNew" type="email" class="mt8" placeholder="Новая почта" autocomplete="email">
        <div class="sheet-btns"><button class="btn btn-ghost" id="ceNo">Отмена</button><button class="btn btn-main" id="ceYes">Изменить</button></div>`);
      $("ceNo").onclick = closeSheet;
      $("ceYes").onclick = async () => {
        try {
          await busy($("ceYes"), async () => { await api.reauth($("ceOld").value); await api.changeEmail($("ceNew").value); });
          closeSheet(); toast("📬 Подтвердите новую почту по ссылке из письма");
        } catch (e) { toast(e.message); }
      };
    }
  };
  const REASON_TXT = (r) => (N.REASON_LABELS && N.REASON_LABELS[r]) || r;
  function durWords(ms) {
    const h = Math.round(ms / 36e5);
    if (h <= 24) return h + " " + plural(h, "час", "часа", "часов");
    const d = Math.round(h / 24); return d + " " + plural(d, "день", "дня", "дней");
  }
  function changePasswordSheet() {
    openSheet("Изменить пароль", `<input id="cpOld" type="password" placeholder="Текущий пароль" autocomplete="current-password"><input id="cpNew" type="password" class="mt8" placeholder="Новый пароль (минимум 8 символов)" autocomplete="new-password">
      <p class="dim" style="font-size:11.5px;margin-top:8px">После смены пароля все остальные сессии завершатся.</p>
      <div class="sheet-btns"><button class="btn btn-ghost" id="cpNo">Отмена</button><button class="btn btn-main" id="cpYes">Сохранить</button></div>`);
    $("cpNo").onclick = closeSheet;
    $("cpYes").onclick = async () => {
      const nw = $("cpNew").value; if (nw.length < 8 || !/\d/.test(nw) || !/\p{L}/u.test(nw)) return toast("Пароль: минимум 8 символов, буквы и цифры");
      try { await busy($("cpYes"), async () => { await api.reauth($("cpOld").value); await api.updatePassword(nw); }); closeSheet(); toast("🔑 Пароль изменен"); Shield.gate(); }
      catch (e) { toast(e.message); }
    };
  }
  // возвращение в приложение: сервер мог завершить сессию или вынести решение
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !user || !api || !api.sessionState) return;
    api.sessionState().then((s) => {
      if (!s) return;
      if (s.state === "revoked") return Shield.revoked(s.reason);
      if (s.account && /banned/.test(s.account.state)) return Shield.banScreen(s.account);
      if ($("shieldOv").classList.contains("ban") && s.account && !/banned/.test(s.account.state)) Shield.closeOverlay();
      Shield.applyAccount(s.account);
    }).catch(() => {});
  });

/* ===== 20-location.js ===== */
/* =====================================================
     LOCATION
     ===================================================== */
  function getGeo(highAcc = false) {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error("Геолокация не поддерживается"));
      navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        (e) => rej(new Error(e.code === 1 ? "Доступ к геопозиции запрещен. Разрешите его в настройках браузера." : "Не удалось определить местоположение")),
        { enableHighAccuracy: highAcc, timeout: 10000, maximumAge: 120000 }
      );
    });
  }
  async function useMyLocation(silent) {
    try {
      const g = await getGeo();
      // если пользователь далеко от города — показываем Алматы (приложение пока для Алматы)
      if (N.dist(g, CITY) > 60000) { if (!silent) toast("Вы далеко от Алматы, показываем центр города"); return false; }
      pos = { lat: g.lat, lng: g.lng, real: true, src: "gps", acc: g.acc || null }; renderModeBar();
      if (typeof Push !== "undefined") Push.sync();
      if (typeof geoBanner === "function") geoBanner();
      return true;
    } catch (e) { if (!silent) toast(e.message); return false; }
  }
  // где смотреть: GPS, избранные места (приватные) или район
  $("locBtn").onclick = async () => {
    let places = []; try { places = user ? await api.placesList() : []; } catch (e) {}
    const cur = $("locName").textContent;
    openSheet("Где смотреть?", `<div class="lbl">Радиус</div><div class="rad-ch wide" id="lsRad">${[500, 1000, 3000, 5000, 10000].map((r) => `<button data-r="${r}" class="${R === r ? "on" : ""}">${fmtDist(r)}</button>`).join("")}</div>
      <div class="lbl mt8">Сначала показывать</div><div class="rad-ch wide" id="lsSort">${[["new", "Новое"], ["near", "Ближе"], ["top", "Популярное"]].map(([k, t]) => `<button data-sort="${k}" class="${FS.sort === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="lbl mt8">Место</div><button class="opt-row${pos.src === "gps" ? " on" : ""}" data-loc="me">📍 Мое местоположение<span>${pos.src === "gps" ? "✓" : ""}</span></button>`
      + (places.length ? '<div class="lbl mt8">Избранные места</div>' + places.map((p) => `<button class="opt-row${pos.src === "place" && pos.pid === p.id ? " on" : ""}" data-place="${p.id}"><span class="pl-n">⭐ <span translate="no">${esc(p.name)}</span> · ${fmtDist(p.radius)}${p.notify ? " · 🔔" : ""}</span><span>${pos.src === "place" && pos.pid === p.id ? "✓" : ""}</span></button>`).join("") : "")
      + (user ? `<button class="opt-row" data-addplace>＋ Сохранить ${pos.src === "city" ? "центр" : "это место"} в избранное<span>›</span></button>` : "")
      + '<div class="lbl mt8">Районы</div>'
      + DISTRICTS.map((d) => `<button class="opt-row${cur === d[0] ? " on" : ""}" data-loc="${d[0]}">${d[0]} район<span>${cur === d[0] ? "✓" : ""}</span></button>`).join(""));
    qa("#lsRad [data-r]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); setRadius(+b.dataset.r); feedMode = "near"; renderModeBar(); saveFeedPrefs(); Obs.track("filter_changed", { radius: R }); feedDirty = true; loadFeed(); }));
    qa("#lsSort [data-sort]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); if (FS.sort === b.dataset.sort) return; FS.sort = b.dataset.sort; renderSortBar(); saveFeedPrefs(); Obs.track("filter_changed", { sort: FS.sort }); loadFeed(); }));
    const apply = (name) => { $("locName").textContent = name; wide = null; feedDirty = true; feedMode = "near"; if (R > 10000) setRadius(3000); renderModeBar(); saveFeedPrefs(); loadFeed(); drawMe(); fitRadius(); geoBanner(); toast("📍 " + name); };
    qa("[data-loc]", $("bsList")).forEach((b) => (b.onclick = async () => {
      closeSheet();
      if (b.dataset.loc === "me") { Obs.track("location_permission", { state: "asked" }); const ok = await useMyLocation(); Obs.track("location_permission", { state: ok ? "granted" : "denied" }); if (!ok) return; apply("Рядом со мной"); return; }
      const d = DISTRICTS.find((x) => x[0] === b.dataset.loc); pos = { lat: d[1], lng: d[2], real: false, src: "district", name: d[0], acc: null }; apply(d[0]);
    }));
    qa("[data-place]", $("bsList")).forEach((b) => (b.onclick = () => {
      closeSheet(); const p = places.find((x) => x.id === b.dataset.place); if (!p) return;
      pos = { lat: p.lat, lng: p.lng, real: false, src: "place", name: p.name, pid: p.id, acc: null };
      if ([500, 1000, 3000, 5000, 10000].includes(p.radius)) setRadius(p.radius);
      apply(p.name);
    }));
    const ap = $("bsList").querySelector("[data-addplace]"); if (ap) ap.onclick = () => placeSheet(null);
  };
  // избранное место: название, радиус, уведомления (по умолчанию выключены — только по согласию)
  function placeSheet(pl) {
    const p = pl || { name: "", lat: pos.lat, lng: pos.lng, radius: 1000, notify: false };
    openSheet(pl ? "Избранное место" : "Сохранить место", `<div class="fld"><label for="plName">Название</label><input id="plName" maxlength="40" value="${esc(p.name)}" placeholder="Например: Дом, Работа, Школа"></div>
      <div class="lbl">Радиус</div><div class="rad-ch wide" id="plRad">${[500, 1000, 3000, 5000].map((r) => `<button data-r="${r}" class="${p.radius === r ? "on" : ""}">${fmtDist(r)}</button>`).join("")}</div>
      <label class="rules-check mt12"><input type="checkbox" id="plNotify" ${p.notify ? "checked" : ""}> <span>Присылать push о происшествиях и SOS рядом с этим местом</span></label>
      <div class="s-note">Место видите только вы. Точка хранится с точностью около 100 м.</div>
      <div class="err" id="plErr"></div>
      <div class="sheet-btns">${pl ? '<button class="btn btn-ghost" id="plDel">Удалить</button>' : '<button class="btn btn-ghost" id="plNo">Отмена</button>'}<button class="btn btn-main" id="plOk">Сохранить</button></div>`);
    let rad = p.radius;
    qa("#plRad [data-r]").forEach((b) => (b.onclick = () => { rad = +b.dataset.r; qa("#plRad button").forEach((x) => x.classList.toggle("on", x === b)); }));
    if ($("plNo")) $("plNo").onclick = closeSheet;
    if ($("plDel")) $("plDel").onclick = async () => { try { await api.placeDelete(pl.id); closeSheet(); toast("Место удалено"); if (cur() === "sv-settings") renderSettings(); } catch (e) { toast(e.message); } };
    $("plOk").onclick = async () => {
      try {
        await busy($("plOk"), () => api.placeSave({ id: pl && pl.id, name: $("plName").value, lat: p.lat, lng: p.lng, radius: rad, notify: $("plNotify").checked }));
        closeSheet(); toast("⭐ Место сохранено"); if (cur() === "sv-settings") renderSettings();
      } catch (e) { $("plErr").textContent = e.message; $("plErr").classList.add("on"); }
    };
  }

/* ===== 30-feed.js ===== */
/* =====================================================
     FEED
     ===================================================== */
  let feedDirty = false;
  // v15: иконки категорий (линейные, цвет берется из CATS)
  const CAT_IC = {
    incident: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    event: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
    deal: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>',
    lost: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    found: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    meetup: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
    ad: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    talk: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    job: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/></svg>',
    sos: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/></svg>'
  };
  const CHIP_CAT = { lostfound: "lost" };
  function chipsHtml(active) {
    return CHIPS.map(([k, n]) => { const ck = CHIP_CAT[k] || k, c = CATS[ck];
      return `<button class="chip${k === active ? " on" : ""}" data-c="${k}"${c ? ` style="--c:${c.c}"` : ""}>${c ? CAT_IC[ck] || "" : ""}${n}</button>`; }).join("");
  }
  // v15.1: режим ленты вместо категорий — весь город (по умолчанию), рядом (3 км), друзья; всем видно все категории
  let feedMode = "city";
  const CITY_R = 25000;
  function modeBarHtml() {
    const M = [["city", "Весь город"], ["near", "Рядом"], ["friends", "Друзья"]];
    const note = feedMode === "near" ? `<div class="fmode-note"><span>Показываем в радиусе <b>${fmtDist(R)}</b> ${pos.src === "gps" ? "от вас" : "от: " + esc(placeName())}</span><button type="button" data-mode-edit>Изменить</button></div>` : "";
    return `<div class="fmode" role="tablist">${M.map(([k, t]) => `<button type="button" role="tab" data-mode="${k}" aria-selected="${feedMode === k}" class="${feedMode === k ? "on" : ""}">${t}</button>`).join("")}</div>${note}${fcatsHtml()}`;
  }
  // v16.4: одна панель из 4 разделов для ленты и карты; ничего не выбрано — показываем все,
  // можно выбрать до трех, четвертый снова включает "все"
  const FCATS = [["talk", "Обсуждения"], ["meetup", "События"], ["deal", "Акции"], ["job", "Работа"]];
  const selCats = () => (feedCat === "all" ? [] : feedCat.split(",").filter((k) => FCATS.some((x) => x[0] === k)));
  const catNames = () => selCats().map((k) => FCATS.find((x) => x[0] === k)[1]);
  function fcatsHtml() {
    const sel = selCats();
    // по умолчанию выбраны все разделы: все плашки подсвечены
    return `<div class="fcats${sel.length ? "" : " all"}" data-noswipe role="group" aria-label="Разделы: по умолчанию все, можно выбрать до трех">${FCATS.map(([k, n]) => `<button type="button" class="fc${sel.length ? (sel.includes(k) ? " on" : "") : " on"}" data-fc="${k}" aria-pressed="${!sel.length || sel.includes(k)}" style="--c:${CATS[k].c}"><span class="fc-ic">${CAT_IC[k]}</span><span class="fc-n">${n}</span></button>`).join("")}</div>`;
  }
  // общий обработчик: лента и карта всегда показывают одни и те же разделы
  function onCatTap(k) {
    pickCat(k); renderModeBar(); if (typeof renderMapCats === "function") renderMapCats();
    Obs.track("filter_changed", { cat: feedCat }); saveFeedPrefs(); feedDirty = true;
    if (cur() === "v-feed") loadFeed();
    if (mapReady) { loadedArea = null; loadMapPosts(true); }
  }
  function pickCat(k) {
    let sel = selCats();
    if (k === "all") sel = [];
    else if (!sel.length) sel = [k];
    else if (sel.includes(k)) sel = sel.filter((x) => x !== k);
    else { sel.push(k); if (sel.length >= FCATS.length) { sel = []; toast("Показываем все разделы"); } }
    feedCat = sel.length ? sel.join(",") : "all";
  }
  const feedCategory = () => { const sel = selCats(); return sel.length ? sel.flatMap((k) => [].concat(catFilter(k))) : null; };
  const placeName = () => (pos.src === "gps" ? "Рядом со мной" : pos.name || "Центр Алматы");
  function renderModeBar() {
    $("cats").innerHTML = modeBarHtml();
    if (feedMode !== "near") { $("locName").textContent = "Алматы"; $("locSub").textContent = feedMode === "friends" ? "публикации друзей" : "весь город"; }
    else { $("locName").textContent = placeName(); $("locSub").textContent = "в радиусе " + fmtDist(R); }
  }
  async function setFeedMode(m) {
    if (m === "friends" && !user) { requireAuth("Войдите, чтобы видеть публикации друзей"); return; }
    if (m === "near" && pos.src === "city") await useMyLocation();
    feedMode = m; FS.friends = m === "friends";
    if (m === "near" && (!R || R > 10000)) setRadius(3000);
    renderModeBar(); saveFeedPrefs(); Obs.track("filter_changed", { mode: m }); feedDirty = true; loadFeed();
    if (mapReady) { loadedArea = null; loadMapPosts(true); }
  }
  $("cats").innerHTML = modeBarHtml();
  $("cats").onclick = (e) => {
    const fc = e.target.closest("[data-fc]");
    if (fc) { onCatTap(fc.dataset.fc); return; }
    const b = e.target.closest("[data-mode]"); if (b) { if (b.dataset.mode !== feedMode) setFeedMode(b.dataset.mode); return; }
    if (e.target.closest("[data-mode-edit]")) $("locBtn").click();
  };
  $("radius").onclick = (e) => { const b = e.target.closest("[data-r]"); if (!b) return; setRadius(+b.dataset.r); saveFeedPrefs(); Obs.track("filter_changed", { radius: R }); loadFeed(); };
  function setRadius(r) {
    R = r;
    qa("#radius [data-r], #mapRad [data-r]").forEach((x) => x.classList.toggle("on", +x.dataset.r === r));
    if (mapReady) { drawMe(); if (mapMode === "radius") loadMapPosts(true); }
    if (typeof geoBanner === "function") geoBanner();
  }
  // MAP-01: режим карты — "на экране" (рамка) или "в радиусе" (как лента)
  let mapMode = "screen";

  const SENSITIVE_HTML = '<svg class="sh-ic" viewBox="0 0 24 24" width="30" height="30"><path d="M3 3l18 18M10.6 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg><b>Чувствительный контент</b><span>Изображение может вызвать дискомфорт</span>';
  function shieldFor(m, ownerId) {
    if (!m) return null;
    if (m.mod_status === "flagged") return "⚠️ Возможно неприемлемое фото";
    if (m.mod_status === "pending" && !(user && user.id === ownerId)) return "⏳ Фото проверяется";
    // SENSITIVE: травмы, кровь, медицинские кадры — размытие с предупреждением (автор видит без размытия)
    if (m.sensitive && !(user && user.id === ownerId)) return SENSITIVE_HTML;
    return null;
  }
  /* ---------- иконки панели действий ---------- */
  const IC = {
    heart: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.5 8.3 3.4 4.8 6.8 4.5c2-.2 3.6.9 5.2 2.8 1.6-1.9 3.2-3 5.2-2.8 3.4.3 5.3 3.8 4.1 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    heartOn: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.5 8.3 3.4 4.8 6.8 4.5c2-.2 3.6.9 5.2 2.8 1.6-1.9 3.2-3 5.2-2.8 3.4.3 5.3 3.8 4.1 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="#ff3b6b" stroke="#ff3b6b" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.4A8.4 8.4 0 1 1 20.5 11.6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M21 3 10.2 13.8M21 3l-6.8 18-3.9-7.2L3 9.9 21 3z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    save: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M18.5 21 12 15.8 5.5 21V4.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    saveOn: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M18.5 21 12 15.8 5.5 21V4.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5z" fill="#ffd166" stroke="#ffd166" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 2.8 4.5 5.8v5.6c0 4.6 3.1 8.4 7.5 9.8 4.4-1.4 7.5-5.2 7.5-9.8V5.8z" fill="none" stroke="#A54EE7" stroke-width="1.8"/><path d="m8.6 12.2 2.4 2.3 4.6-4.8" fill="none" stroke="#A54EE7" stroke-width="2" stroke-linecap="round"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>'
  };
  const fmtDur = (s) => { s = Math.round(s || 0); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const LONG_TEXT = 240;
  let hiddenPosts = new Set();
  const hiddenKey = () => "near_hidden_" + (user ? user.id : "guest");
  function loadHidden() { try { hiddenPosts = new Set(JSON.parse(localStorage.getItem(hiddenKey()) || "[]")); } catch (e) { hiddenPosts = new Set(); } }
  function saveHidden() { try { localStorage.setItem(hiddenKey(), JSON.stringify([...hiddenPosts])); } catch (e) {} }

  /* ---------- своя иконка лайка (как в Threads): форма и цвет выбирает пользователь ---------- */
  const LIKE_SHAPES = {
    heart: ["Сердце", '<path d="M12 20.5s-7.5-4.6-9.3-9.1C1.5 8.3 3.4 4.8 6.8 4.5c2-.2 3.6.9 5.2 2.8 1.6-1.9 3.2-3 5.2-2.8 3.4.3 5.3 3.8 4.1 6.9-1.8 4.5-9.3 9.1-9.3 9.1z"/>'],
    apple: ["Апорт", '<path d="M12 7.6c-1.3-1.7-3.6-2.2-5.5-1.2C3.7 7.8 3.1 11.4 4.3 14.8c1.2 3.4 3.6 6.4 6 5.9.6-.1 1.1-.4 1.7-.4s1.1.3 1.7.4c2.4.5 4.8-2.5 6-5.9 1.2-3.4.6-7-2.2-8.4-1.9-1-4.2-.5-5.5 1.2z"/><path d="M12 7.4c.1-2 1.1-3.6 3.2-4.4" fill="none" stroke-width="1.8" stroke-linecap="round"/>'],
    fire: ["Огонь", '<path d="M12 22c4 0 7-2.7 7-6.6 0-3.1-1.9-5.2-3.4-7-.4 1.6-1.3 2.7-2.4 3.2.3-3.5-1.3-6.6-4.2-8.6.2 2.9-1.5 5-3 6.7C4.6 11.4 5 13.3 5 15.4 5 19.3 8 22 12 22z"/>'],
    mountain: ["Горы", '<path d="M1.5 20.5 9 7.5l4 6.5 2.8-4 6.7 10.5z"/><path d="m9 7.5 1.9 3.3-1.2-.6-1 1.2-.9-.9z" fill="#fff" stroke="none"/>'],
    star: ["Звезда", '<path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"/>'],
    near: ["NEAR", '<path d="M12 22s7.5-6.4 7.5-12.3a7.5 7.5 0 1 0-15 0C4.5 15.6 12 22 12 22z"/><circle cx="12" cy="9.8" r="2.7" fill="#fff" stroke="none"/>']
  };
  const LIKE_COLORS = ["#ff3b6b", "#ff7a1a", "#ffc21a", "#2ecc71", "#3da5ff", "#a63cff"];
  function likeStyle() { const m = /^(\w+):(#[0-9a-f]{6})$/.exec((user && user.like_style) || ""); return m && LIKE_SHAPES[m[1]] ? { shape: m[1], color: m[2] } : { shape: "heart", color: "#ff3b6b" }; }
  const likeSvg = (shape, color, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round">${LIKE_SHAPES[shape][1]}</svg>`;
  Object.defineProperty(IC, "heartOn", { get: () => { const st = likeStyle(); return likeSvg(st.shape, st.color); } });
  function likePicker() {
    if (!requireAuth("Войдите, чтобы выбрать иконку лайка")) return;
    let st = likeStyle();
    const draw = () => {
      $("lpPrev").innerHTML = likeSvg(st.shape, st.color, 64);
      qa("[data-lshape]", $("bsList")).forEach((b) => { b.classList.toggle("on", b.dataset.lshape === st.shape); b.querySelector("i").innerHTML = likeSvg(b.dataset.lshape, st.color, 30); });
      qa("[data-lcolor]", $("bsList")).forEach((b) => b.classList.toggle("on", b.dataset.lcolor === st.color));
    };
    openSheet("Иконка лайка", `<div class="lp-prev" id="lpPrev"></div><p class="muted lp-note">Так ваш лайк будет выглядеть для вас — как в Threads</p>
      <div class="lp-shapes">${Object.entries(LIKE_SHAPES).map(([k, v]) => `<button data-lshape="${k}"><i></i><span>${v[0]}</span></button>`).join("")}</div>
      <div class="lp-colors">${LIKE_COLORS.map((c) => `<button data-lcolor="${c}" style="--c:${c}" aria-label="Цвет ${c}"></button>`).join("")}</div>
      <div class="sheet-btns"><button class="btn btn-ghost" id="lpX">Отмена</button><button class="btn btn-main" id="lpOk">Сохранить</button></div>`);
    qa("[data-lshape]", $("bsList")).forEach((b) => (b.onclick = () => { st.shape = b.dataset.lshape; draw(); }));
    qa("[data-lcolor]", $("bsList")).forEach((b) => (b.onclick = () => { st.color = b.dataset.lcolor; draw(); }));
    $("lpX").onclick = closeSheet;
    $("lpOk").onclick = async () => {
      try { user = await busy($("lpOk"), () => api.updateProfile({ likeStyle: st.shape + ":" + st.color })); closeSheet(); toast("✓ Иконка лайка сохранена"); cache.forEach((p) => p.liked && patchCard(p)); qa(".heart-burst").forEach((h) => (h.innerHTML = IC.heartOn)); }
      catch (e) { toast(e.message); }
    };
    draw();
  }
  // долгое нажатие на лайк — выбор иконки
  (() => {
    let t = null;
    document.addEventListener("pointerdown", (e) => { const b = e.target.closest("[data-like]"); if (!b) return; clearTimeout(t); t = setTimeout(() => { t = "fired"; if (navigator.vibrate) navigator.vibrate(15); likePicker(); }, 550); });
    ["pointerup", "pointercancel", "pointermove"].forEach((ev) => document.addEventListener(ev, (e) => { if (ev === "pointermove" && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; if (t !== "fired") clearTimeout(t); }));
    document.addEventListener("click", (e) => { if (t === "fired" && e.target.closest("[data-like]")) { e.stopPropagation(); e.preventDefault(); t = null; } }, true);
    document.addEventListener("contextmenu", (e) => { if (e.target.closest("[data-like]")) e.preventDefault(); });
  })();

  /* ---------- время и расстояние на фото, статус подтверждения ---------- */
  const IMPORTANT = (p) => p.is_sos; // v16: подтверждения — только у SOS
  function confirmPill(p) {
    if (!IMPORTANT(p) || p.status === "closed") return "";
    const n = p.confirms || 0, mine = user && p.user_id === user.id;
    const label = n >= 3 ? `✓ Подтверждено · ${n}` : n ? `✓ Подтвердили ${n}` : "Не подтверждено";
    if (mine) return `<span class="gm-conf${n >= 3 ? " ok" : ""}">${label}</span>`;
    return `<button type="button" class="gm-conf${p.confirmed ? " on" : ""}${n >= 3 ? " ok" : ""}" data-confirm="${p.id}" aria-pressed="${!!p.confirmed}">${p.confirmed ? "✓ Вы подтвердили · " + n : n ? label + " · Подтвердить" : "Подтвердить первым"}</button>`;
  }
  function metaOverlay(p) {
    return confirmPill(p) ? `<div class="gal-conf">${confirmPill(p)}</div>` : "";
  }
  // галерея: все фото и видео публикации, свайп, счетчик 1/N
  function galleryHtml(p) {
    if (!p.media.length) return "";
    const m0 = p.media[0], n = p.media.length;
    const r = m0.w && m0.h ? Math.max(0.5625, Math.min(1.25, m0.h / m0.w)) : m0.type === "video" ? 1.25 : 1;
    const slides = p.media.map((m, i) => {
      const sh = shieldFor(m, p.user_id);
      if (m.type === "video") return videoSlide(p, m, i);
      if (m.state && m.state !== "approved") return stateSlide(p, m, i);
      if (sh) return `<div class="gs blur-wrap" data-reveal data-i="${i}"><img data-src="${esc(m.thumb || m.url)}" alt="" decoding="async"><div class="shield${m.sensitive ? " sens" : ""}">${sh}<button type="button">${m.sensitive ? "Показать изображение" : "Показать"}</button></div></div>`;
      const fit = m.w && m.h && Math.abs(m.h / m.w - r) / r > 0.03;   // v16.9: фото другого формата — целиком на размытом фоне, без обрезки
      return `<div class="gs${fit ? " fit" : ""}" data-img data-i="${i}"><i class="gs-bg" style="background-image:url('${esc(m.thumb || m.url)}')"></i><img data-src="${esc(m.url)}"${m.thumb && m.thumb !== m.url ? ` data-thumb="${esc(m.thumb)}"` : ""} alt="" decoding="async"></div>`;
    }).join("");
    return `<div class="gal" data-gal="${p.id}" style="--r:${r.toFixed(3)}"><div class="gal-track">${slides}</div>${metaOverlay(p)}${n > 1 ? `<span class="gal-n">1/${n}</span><div class="gal-dots">${p.media.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}<div class="heart-burst">${IC.heartOn}</div></div>`;
  }
  const expired = (p) => !!(p.expires_at && new Date(p.expires_at) <= Date.now());
  function statusChip(p) {
    if (p.status === "closed") return '<span class="nst done">✅ Неактуально</span>';
    if (p.status === "hidden") return '<span class="nst red">🛡 Скрыто</span>';
    if (p.status === "draft") return '<span class="nst">✎ Черновик</span>';
    if (expired(p)) return '<span class="nst done">⏱ Срок истек</span>';
    if (p.is_sos) return '<span class="nst red">🆘 SOS</span>';
    return ""; // v15: метку "Актуально" не показываем — свежесть видна по времени
  }
  // v16.2: скоро / идет сейчас / завершено (по умолчанию событие длится 3 часа)
  const evEnd = (e) => new Date(e.ends_at || new Date(e.starts_at).getTime() + 3 * 3600e3);
  const evState = (p) => { const e = p.event; if (!e) return ""; if (e.status === "cancelled") return "cancelled"; if (p.status === "closed" || evEnd(e) < Date.now()) return "ended"; return new Date(e.starts_at) <= Date.now() ? "live" : "soon"; };
  function meetBar(p) {
    if (!p.event) return "";
    const e = p.event, st = evState(p);
    const mc = p.category === "meetup" ? N.MEET_CATS[e.meet_cat] || N.MEET_CATS.other : null;
    const full = e.capacity && e.members >= e.capacity && !e.joined;
    const btn = st === "cancelled" || st === "ended" ? `<span class="mb-st">${st === "cancelled" ? "Отменено" : "Завершилось"}</span>`
      : user && user.id === p.user_id ? `<button class="mb-go mine" data-mymeet="${p.id}">Управлять</button>`   // v16.9: своя встреча — без "Присоединиться"
      : `<button class="mb-go${e.joined ? " on" : ""}" data-join="${p.id}"${full ? " disabled" : ""}>${e.joined ? "✓ Вы участвуете" : full ? "Мест нет" : "Присоединиться"}</button>`;
    return `<div class="meet-bar"><div class="mb-i">${mc ? `<b>${mc.e} ${mc.n}</b>` : ""}<span>🗓 ${fmtWhen(e.starts_at)}</span><span>👥 <b class="mb-n">${p.category === "meetup" ? meetCount(e) + (e.capacity ? "/" + meetTotal(e) : "") : e.members + (e.capacity ? "/" + e.capacity : "")}</b></span></div>${btn}</div>`;
  }
  // v15.1: своя кнопка у каждой категории (у встреч и событий кнопка участия уже в meetBar)
  const CAT_ACT = { job: ["Откликнуться", "cmt"], deal: ["Подробнее", "open"] };
  function catAction(p) {
    if (p.event || p.status === "closed" || expired(p)) return "";
    const a = CAT_ACT[p.category]; if (!a) return "";
    const c = (CATS[p.category] || CATS.talk).c;
    return a[1] === "cmt" ? `<button type="button" class="cact" style="--c:${c}" data-cmt="${p.id}">${a[0]}</button>` : `<button type="button" class="cact" style="--c:${c}" data-openpost="${p.id}">${a[0]}</button>`;
  }
  const fmtViews = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + "M" : n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(".0", "") + "K" : String(n)).replace(".", ",");
  /* ---------- v16.2: компактная карточка для событий, акций и вакансий ---------- */
  const CMP_CATS = new Set(["meetup", "event", "deal", "job"]);
  // разбираем текст поста: заголовок, строка с данными ("Цена: … · График: …") и описание
  function parsePost(p) {
    const lines = String(p.text || "").split("\n"), meta = {};
    let title = (lines[0] || "").trim(), rest = lines.slice(1);
    const ml = (rest[0] || "").trim();
    if (ml && /^(Цена|Оплата|График|Скидка|Место|Стоимость|Действует до)/.test(ml)) {
      ml.split(" · ").forEach((x) => { const m = x.match(/^([^:]+):\s*(.+)$/); if (m) meta[m[1].trim()] = m[2].trim(); else if (/^Действует до/.test(x)) meta["До"] = x.replace(/^Действует до\s*/, ""); });
      rest = rest.slice(1);
    }
    let desc = rest.join("\n").trim();
    if (!desc && title.length > 70) { const m = title.match(/^(.{12,70}?[.!?])\s+(.+)$/); if (m) { title = m[1]; desc = m[2]; } }
    else if (!desc) { const m = title.match(/^(.{12,70}?[.!?])\s+(.{8,})$/); if (m) { title = m[1]; desc = m[2]; } }
    let kind = "";
    const jm = title.match(/^(Вакансия|Ищу работу):\s*(.*)$/); if (jm) { kind = jm[1]; title = jm[2] || jm[1]; }
    return { title, desc, meta, kind };
  }
  const tenge = (s) => String(s).replace(/\s*₸/, "").trim() + " ₸";
  function dealPrice(p, x) {
    const pr = x.meta["Цена"];
    if (pr) { const m = pr.split("→").map((v) => v.trim()); return m.length > 1 ? { now: m[1], old: m[0] } : { now: m[0] }; }
    if (x.meta["Скидка"]) return { now: (/^[-−]/.test(x.meta["Скидка"]) ? "" : "−") + x.meta["Скидка"] };
    const m = String(p.text).match(/(\d[\d\s]{0,9})\s?₸/) || String(p.text).match(/[-−]?\s?(\d{1,2})\s?%/);
    return m ? { now: /%/.test(m[0]) ? "−" + m[1] + "%" : tenge(m[1]) } : null;
  }
  const CMP_IC = {
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
    ppl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.9.7 3 2.5 3.5 5.2"/></svg>',
    pay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="13" rx="2.5"/><circle cx="12" cy="12.5" r="2.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>'
  };
  const cmpRow = (ic, html) => `<div class="ck-row">${CMP_IC[ic]}<span>${html}</span></div>`;
  function cmpThumb(p) {
    const m = p.media.find((x) => (x.type === "image" || x.type === "video") && (!x.state || x.state === "approved") && !shieldFor(x, p.user_id));
    if (!m) return "";
    const src = m.type === "video" ? m.poster || m.thumb : m.thumb || m.url;
    if (!src) return "";
    return `<button type="button" class="ck-th" data-openpost="${p.id}" aria-label="Открыть публикацию"><img src="${esc(src)}" alt="" loading="lazy" decoding="async">${m.type === "video" ? '<i class="ck-play">▶</i>' : ""}${p.media.length > 1 ? `<i class="ck-n">+${p.media.length - 1}</i>` : ""}</button>`;
  }
  function cmpBody(p) {
    const x = parsePost(p), cat = p.category === "event" ? "meetup" : p.category, c = (CATS[cat] || CATS.talk).c, rows = [];
    let big = "", btn = "";
    const off = p.status === "closed" || expired(p);
    if (cat === "meetup" && p.event) {
      const e = p.event, st = evState(p), full = e.capacity && e.members >= e.capacity && !e.joined;
      if (st === "live") rows.push(`<div class="ck-live"><i></i>Идет сейчас</div>`);
      rows.push(cmpRow("cal", esc(fmtWhen(e.starts_at))));
      rows.push(cmpRow("ppl", `<b>${p.category === "meetup" ? meetCount(e) + (e.capacity ? "/" + meetTotal(e) : "") : e.members + (e.capacity ? "/" + e.capacity : "")}</b> участников`));
      btn = st === "cancelled" ? `<span class="ck-st">Событие отменено</span>`
        : st === "ended" ? `<span class="ck-st">Событие завершилось</span>`
        : user && user.id === p.user_id ? `<button type="button" class="ck-btn mine" data-mymeet="${p.id}">Управлять встречей</button>`
        : `<button type="button" class="ck-btn${e.joined ? " on" : ""}" data-join="${p.id}"${full ? " disabled" : ""}>${e.joined ? "✓ Вы участвуете" : full ? "Мест нет" : "Присоединиться"}</button>`;
    } else if (cat === "meetup") {
      if (x.meta["Место"]) rows.push(cmpRow("pin", esc(x.meta["Место"])));
      if (x.meta["Стоимость"]) rows.push(cmpRow("pay", esc(x.meta["Стоимость"])));
      btn = off ? "" : `<button type="button" class="ck-btn" data-openpost="${p.id}">Подробнее</button>`;
    } else if (cat === "deal") {
      const pr = dealPrice(p, x);
      if (pr) big = `<div class="ck-big" style="--c:${c}">${esc(pr.now)}${pr.old ? `<s>${esc(pr.old)}</s>` : ""}</div>`;
      if (x.meta["До"]) rows.push(cmpRow("clock", "до " + esc(x.meta["До"])));
      btn = off ? "" : `<button type="button" class="ck-btn line" data-openpost="${p.id}">Подробнее</button>`;
    } else if (cat === "job") {
      if (x.meta["Оплата"]) rows.push(cmpRow("pay", esc(x.meta["Оплата"])));
      if (x.meta["График"]) rows.push(cmpRow("clock", esc(x.meta["График"])));
      btn = off ? "" : `<button type="button" class="ck-btn" data-cmt="${p.id}">${x.kind === "Ищу работу" ? "Предложить работу" : "Откликнуться"}</button>`;
    }
    const kind = x.kind ? `<span class="ck-kind">${x.kind}</span>` : "";
    return `<div class="ck${cmpThumb(p) ? "" : " noth"}" style="--c:${c}">${cmpThumb(p)}<div class="ck-c">${kind}${big}<b class="ck-t" data-openpost="${p.id}" translate="no">${esc(x.title)}</b>${x.desc ? `<p class="ck-d" data-openpost="${p.id}" translate="no">${esc(x.desc)}</p>` : ""}${rows.join("")}${btn ? `<div class="ck-b">${btn}</div>` : ""}</div></div>`;
  }
  // обсуждение без фото: первая фраза жирно, остальное обычным текстом
  function talkText(p) {
    const t = String(p.text), m = t.match(/^(.{10,90}?[.!?])\s+([\s\S]{6,})$/) || t.match(/^([^\n]{4,90})\n+([\s\S]+)$/);
    const long = t.length > LONG_TEXT || (t.match(/\n/g) || []).length > 4;
    return m ? `<div class="tt" translate="no"><b>${esc(m[1])}</b><span class="post-d${long ? " clamp" : ""}">${esc(m[2])}</span></div>${long ? '<button class="more-t" data-moretext>Показать полностью</button>' : ""}`
      : `<div class="tt" translate="no"><b>${esc(t)}</b></div>`;
  }
  function card(p) {
    const c = CATS[p.category] || CATS.talk, closed = p.status === "closed", long = p.text.length > LONG_TEXT || (p.text.match(/\n/g) || []).length > 4;
    const catName = c.n;
    const tag = p.is_sos ? `<span class="cat sos" style="--c:#ff4d5e">${CAT_IC.sos}SOS</span>` : `<span class="cat" style="--c:${c.c}">${CAT_IC[p.category] || ""}${catName}</span>`;
    return `<article class="post${closed || expired(p) ? " closed" : ""}${p.is_sos ? " sos" : ""}${CMP_CATS.has(p.category) && !p.is_sos ? " cmpc" : ""}" data-post="${p.id}">
      <header class="post-h"><span class="who-link" data-user="${p.user_id}">${ava(p.author, c.c)}</span>
        <div class="who"><b class="who-link" data-user="${p.user_id}" translate="no"><i class="nk">@${esc(p.author.nickname || p.author.name)}</i>${vBadge(p.author)}</b><span class="who-sub"><span class="ws-d">${esc(nearestDistrict(p) || "Алматы")}</span>&nbsp;·&nbsp;<button type="button" class="dist" data-onmap="${p.id}" aria-label="Показать на карте">${fmtDist(D(p))}</button><em class="ago">&nbsp;·&nbsp;${timeAgo(p.created_at).replace(/\s*назад$/, "").replace("только что", "сейчас")}</em>${p.updated_at && new Date(p.updated_at) - new Date(p.created_at) > 60000 ? " · изм." : ""}${statusChip(p)}</span></div>
        ${tag}
        <button class="pmenu" data-pmenu="${p.id}" aria-label="Меню публикации">${IC.more}</button></header>
      <div class="post-body">
      ${CMP_CATS.has(p.category) && !p.is_sos ? cmpBody(p) + (confirmPill(p) ? `<div class="txt-conf">${confirmPill(p)}</div>` : "") : !p.media.length ? talkText(p) + (confirmPill(p) ? `<div class="txt-conf">${confirmPill(p)}</div>` : "") : `
      <div class="post-d${long ? " clamp" : ""}${!p.media.length && p.text.length <= 140 && !long ? " big" : ""}"${!p.media.length ? ` style="--c:${p.is_sos ? "#ff4d5e" : c.c}"` : ""} translate="no">${esc(p.text)}</div>${long ? '<button class="more-t" data-moretext>Показать полностью</button>' : ""}
      ${galleryHtml(p)}
      ${meetBar(p)}`}
      <div class="acts4"><button class="ab4 lk${p.liked ? " on" : ""}" data-like="${p.id}" aria-pressed="${p.liked}" aria-label="Нравится, ${p.likes}">${p.liked ? IC.heartOn : IC.heart}<b>${p.likes}</b></button>
        <button class="ab4" data-cmt="${p.id}" aria-label="Комментарии, ${p.comments}">${IC.cmt}<b>${p.comments}</b></button>
        <button class="ab4 sh" data-share="${p.id}" aria-label="Отправить, уже отправили: ${p.shares || 0}">${IC.share}<b>${p.shares || 0}</b></button>
        ${user && user.id === p.user_id ? `<button type="button" class="ab4 vw" data-stats="${p.id}" aria-label="Статистика публикации, просмотров: ${p.views || 0}">${IC.eye}<b>${fmtViews(p.views || 0)}</b></button>` : `<span class="ab4 vw" aria-label="Просмотры, ${p.views || 0}">${IC.eye}<b>${fmtViews(p.views || 0)}</b></span>`}
        ${CMP_CATS.has(p.category) ? "" : catAction(p)}
        <button class="ab4 sv${p.saved ? " on" : ""}" data-save="${p.id}" aria-pressed="${p.saved}" aria-label="${p.saved ? "Сохранено" : "Сохранить"}">${p.saved ? IC.saveOn : IC.save}<b>${p.saves || 0}</b></button></div>
      </div>
      ${user && user.id === p.user_id ? `<button type="button" class="own-stats" data-stats="${p.id}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20V12M12 20V5M19 20v-9"/></svg>Посмотреть статистику<span aria-hidden="true">›</span></button>` : ""}
    </article>`;
  }
  // обновление счетчиков без перерисовки (галерея и видео не сбрасываются)
  function patchCard(p) {
    qa(`.post[data-post="${p.id}"]`).forEach((el) => {
      const lk = el.querySelector("[data-like]"); if (lk) { lk.classList.toggle("on", p.liked); lk.setAttribute("aria-pressed", p.liked); lk.innerHTML = (p.liked ? IC.heartOn : IC.heart) + `<b>${p.likes}</b>`; }
      const cm = el.querySelector(".ab4[data-cmt]"); if (cm) cm.innerHTML = IC.cmt + `<b>${p.comments}</b>`;
      const sv = el.querySelector("[data-save]"); if (sv) { sv.classList.toggle("on", p.saved); sv.setAttribute("aria-pressed", p.saved); sv.setAttribute("aria-label", p.saved ? "Сохранено" : "Сохранить"); sv.innerHTML = (p.saved ? IC.saveOn : IC.save) + `<b>${p.saves || 0}</b>`; }
      const shb = el.querySelector("[data-share]"); if (shb && shb.classList.contains("ab4")) shb.innerHTML = IC.share + `<b>${p.shares || 0}</b>`;
      const mb = el.querySelector(".meet-bar"); if (mb && p.event) mb.outerHTML = meetBar(p);
      const cmb = el.querySelector(".ck"); if (cmb && CMP_CATS.has(p.category) && !p.is_sos) cmb.outerHTML = cmpBody(p);
      const cf = el.querySelector(".gal-conf"); if (cf) cf.innerHTML = confirmPill(p);
    });
    const pb = document.querySelector("#pdBody > [data-cmt]");
    if (pb && openPostId === p.id) pb.textContent = "💬 " + (p.comments ? "Комментарии · " + p.comments : "Написать комментарий");
  }
  function refreshCardEverywhere(p) {
    qa(`.post[data-post="${p.id}"]`).forEach((el) => { el.outerHTML = card(p); });
    wireMedia(document);
    if (cur() === "sv-post" && openPostId === p.id) renderDetail(p);
  }

  /* ---------- ленивая загрузка фото и видео ---------- */
  // грузим только то, что близко к экрану: ~1 экран вперед. Сначала маленькое превью, потом полное фото
  function loadSlide(gs) {
    if (!gs || gs.dataset.ld) return; gs.dataset.ld = "1";
    const img = gs.querySelector("img[data-src]"), v = gs.querySelector("video[data-src]");
    if (img) {
      const full = img.dataset.src, th = img.dataset.thumb; img.crossOrigin = "anonymous";
      // если сервер не разрешил CORS — грузим обычным способом (без кэша в фоне)
      img.onerror = () => { if (img.crossOrigin) { img.onerror = null; img.removeAttribute("crossorigin"); img.classList.remove("lq"); img.src = full; } };
      if (th) { img.src = th; const pre = new Image(); pre.crossOrigin = "anonymous"; pre.decoding = "async"; pre.onload = () => { img.src = full; img.classList.remove("lq"); }; pre.onerror = () => img.classList.remove("lq"); pre.src = full; }
      else img.src = full;
      img.removeAttribute("data-src");
    }
    if (v && v.dataset.poster && !v.poster) v.poster = v.dataset.poster;
  }
  function loadNear(track, i) { const ch = track.children; [i, i + 1].forEach((k) => ch[k] && loadSlide(ch[k])); }
  const lazyIOs = new Map();
  function lazyIO(root) {
    if (!("IntersectionObserver" in window)) return null;
    if (!lazyIOs.has(root)) lazyIOs.set(root, new IntersectionObserver((en, io) => en.forEach((x) => {
      if (!x.isIntersecting) return; io.unobserve(x.target);
      const tr = x.target.querySelector(".gal-track"); if (tr) loadNear(tr, 0); else loadSlide(x.target);
    }), { root, rootMargin: "900px 0px 900px 0px" }));
    return lazyIOs.get(root);
  }
  function lazyMedia(root) {
    qa(".gal:not([data-lz])", root).forEach((g) => {
      g.dataset.lz = "1"; const io = lazyIO(g.closest(".view") || null);
      if (io) io.observe(g); else loadNear(g.querySelector(".gal-track"), 0);
    });
  }

  /* ---------- видео: плеер (35-player.js) управляет запуском, жестами и декодерами ---------- */
  function wireMedia(root) { lazyMedia(root); Player.scan(root); watchViews(root); }
  /* ---------- v16.6: подсчет просмотров (NEAR Insights, шаг 1) ----------
     * засчитываем, когда на экране видно не меньше половины min(высота поста, высота экрана)
       непрерывно 1 секунду; при скрытой вкладке или свернутом приложении таймер стоит
     * источник — экран, где человек увидел пост впервые (лента, карта, профиль, поиск)
     * очередь хранится на устройстве и отправляется пачками: через 2,5 с тишины, но не реже
       раза в 10 с, сразу при 30 постах и при уходе со страницы; повтор не создает дублей на сервере */
  const VIEW_SRC = { "v-feed": "feed", "v-map": "map", "v-prof": "profile", "sv-user": "profile", "sv-search": "search", "v-disc": "search", "sv-find": "search", "sv-deals": "search", "sv-events": "search", "sv-lost": "search", "sv-radar": "search" };
  let pdSrc = "other";  // откуда открыли экран публикации (ставит openPost)
  const viewSrcOf = (el) => { const v = (el.closest(".view") || {}).id; return v === "sv-post" ? pdSrc : VIEW_SRC[v] || "other"; };
  const seenIds = new Set(), qualified = new Map(); let viewIO = null;
  const VQ_KEY = "near_vq", VQ_MAX = 200;
  let vq = []; try { vq = JSON.parse(localStorage.getItem(VQ_KEY) || "[]").filter((x) => x && x.id).slice(-VQ_MAX); } catch (e) { vq = []; }
  const vqSave = () => { try { localStorage.setItem(VQ_KEY, JSON.stringify(vq.slice(-VQ_MAX))); } catch (e) {} };
  let vqDebounce = null, vqFirst = 0, vqBusy = false;
  function vqAdd(id, src) {
    if (vq.some((x) => x.id === id)) return;
    vq.push({ id, src }); if (vq.length > VQ_MAX) vq = vq.slice(-VQ_MAX); vqSave();
    if (!vqFirst) vqFirst = Date.now();
    clearTimeout(vqDebounce);
    if (vq.length >= 30) return flushSeen();
    vqDebounce = setTimeout(flushSeen, Math.max(0, Math.min(2500, vqFirst + 10000 - Date.now())));
  }
  async function flushSeen(keepalive) {
    clearTimeout(vqDebounce); vqDebounce = null;
    if (!vq.length || !api.postSeen || (vqBusy && !keepalive)) return;
    const batch = vq.slice(0, 30); vqBusy = true;
    try {
      await api.postSeen(batch, { keepalive: !!keepalive });
      const sent = new Set(batch.map((x) => x.id)); vq = vq.filter((x) => !sent.has(x.id)); vqSave();
      vqFirst = vq.length ? Date.now() : 0;
      if (vq.length) vqDebounce = setTimeout(flushSeen, 1000);
    } catch (e) { vqDebounce = setTimeout(flushSeen, 15000); }   // нет сети: попробуем позже, очередь сохранена
    finally { vqBusy = false; }
  }
  function viewTimer(el) {
    if (el._vt || document.hidden) return;
    el._vt = setTimeout(() => {
      el._vt = null; const id = el.dataset.post;
      if (!qualified.has(el) || seenIds.has(id)) return;
      seenIds.add(id); qualified.delete(el); viewIO.unobserve(el); vqAdd(id, viewSrcOf(el));
    }, 1000);
  }
  function watchViews(root) {
    if (!("IntersectionObserver" in window)) return;
    if (!viewIO) viewIO = new IntersectionObserver((ents) => ents.forEach((en) => {
      const el = en.target, vh = (en.rootBounds && en.rootBounds.height) || innerHeight;
      const ok = en.isIntersecting && en.intersectionRect.height >= 0.5 * Math.min(en.boundingClientRect.height, vh);
      if (ok) { qualified.set(el, 1); viewTimer(el); }
      else { qualified.delete(el); clearTimeout(el._vt); el._vt = null; }
    }), { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    qa(".post[data-post], .pd[data-post]", root).forEach((el) => { if (!seenIds.has(el.dataset.post)) viewIO.observe(el); });
    RecSig.watch(root);
  }
  // свернули приложение — таймеры стоят и очередь уходит; вернулись — продолжаем для видимых постов
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { qualified.forEach((_, el) => { clearTimeout(el._vt); el._vt = null; }); flushSeen(true); }
    else qualified.forEach((_, el) => { if (el.isConnected) viewTimer(el); else qualified.delete(el); });
  });
  window.addEventListener("pagehide", () => flushSeen(true));
  if (vq.length) setTimeout(flushSeen, 3000);   // хвост очереди с прошлого раза
  // счетчик галереи при свайпе
  document.addEventListener("scroll", (e) => {
    const t = e.target; if (!t.classList || !t.classList.contains("gal-track")) return;
    const i = Math.round(t.scrollLeft / t.clientWidth), g = t.parentElement, n = t.children.length;
    loadNear(t, i);
    const lab = g.querySelector(".gal-n"); if (lab) lab.textContent = `${i + 1}/${n}`;
    qa(".gal-dots i", g).forEach((d, k) => d.classList.toggle("on", k === i));
    Player.pick();
  }, true);

  /* ---------- полноэкранный просмотр фото и видео ---------- */
  function openMediaViewer(items, start = 0) {
    qa(".gs video").forEach((v) => v.pause());
    const o = document.createElement("div"); o.className = "mv"; o.id = "mv";
    o.innerHTML = `<div class="mv-track">${items.map((m) => m.type === "video"
      ? `<div class="mv-s"><video src="${esc(m.url)}"${m.poster ? ` poster="${esc(m.poster)}"` : ""} controls playsinline preload="metadata"></video></div>`
      : `<div class="mv-s"><img src="${esc(m.url)}" alt="" decoding="async"></div>`).join("")}</div>
      <button class="mv-x" aria-label="Закрыть">✕</button>${items.length > 1 ? `<span class="mv-n">${start + 1}/${items.length}</span>` : ""}`;
    document.body.appendChild(o);
    const tr = o.querySelector(".mv-track");
    requestAnimationFrame(() => { tr.scrollLeft = start * tr.clientWidth; o.classList.add("on"); });
    tr.addEventListener("scroll", () => { const i = Math.round(tr.scrollLeft / tr.clientWidth); const n = o.querySelector(".mv-n"); if (n) n.textContent = `${i + 1}/${items.length}`; qa("video", tr).forEach((v, k) => { if (k !== i && !v.paused) v.pause(); }); });
    const close = () => { qa("video", o).forEach((v) => v.pause()); o.classList.remove("on"); setTimeout(() => o.remove(), 220); document.removeEventListener("keydown", esc2); };
    const esc2 = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc2);
    o.querySelector(".mv-x").onclick = close;
    o.addEventListener("click", (e) => { if (e.target.classList.contains("mv-s")) close(); });
    // свайп вниз закрывает
    let y0 = null; o.addEventListener("touchstart", (e) => { if (e.touches.length === 1) y0 = e.touches[0].clientY; }, { passive: true });
    o.addEventListener("touchmove", (e) => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) { tr.style.transform = `translateY(${dy}px)`; o.style.background = `rgba(0,0,0,${Math.max(0.3, 0.96 - dy / 400)})`; } }, { passive: true });
    o.addEventListener("touchend", (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; tr.style.transform = ""; o.style.background = ""; if (dy > 110) close(); });
    const v0 = qa("video", tr)[start]; if (v0) setTimeout(() => v0.play().catch(() => {}), 250);
  }
  function openViewer(src) { openMediaViewer([{ type: "image", url: src }], 0); }

  /* ---------- двойное нажатие на фото = лайк ---------- */
  let tapT = null, tapEl = null;
  function photoTap(box, p) {
    if (tapEl === box && tapT) {
      clearTimeout(tapT); tapT = null; tapEl = null;
      const g = box.closest(".gal"), hb = g.querySelector(".heart-burst"); hb.classList.remove("go"); void hb.offsetWidth; hb.classList.add("go");
      if (!p.liked) doLike(p.id); return;
    }
    tapEl = box; tapT = setTimeout(() => { tapT = null; tapEl = null; RecSig.push(p.id, "photo", 1, viewSrcOf(box)); openMediaViewer(p.media.filter((m) => !shieldFor(m, p.user_id) || m.type === "video"), +box.dataset.i); }, 260);
  }

  /* ---------- меню публикации ⋯ ---------- */
  function postMenu(p) {
    const mine = user && user.id === p.user_id;
    const rows = [];
    if (mine) {
      rows.push(`<button class="opt-row" data-m="edit">Редактировать<span>›</span></button>`);
      rows.push(`<button class="opt-row" data-m="close">${p.status === "closed" ? "Снова актуально" : "Отметить неактуальным"}<span></span></button>`);
    }
    rows.push(`<button class="opt-row" data-m="link">Скопировать ссылку<span></span></button>`);
    rows.push(`<button class="opt-row" data-m="share">Поделиться<span></span></button>`);
    if (!mine) {
      rows.push(`<button class="opt-row" data-m="hide">Не интересно<span></span></button>`);
      rows.push(`<button class="opt-row" data-m="why">Почему я это вижу?<span>›</span></button>`);
      rows.push(`<button class="opt-row" data-m="report">Пожаловаться<span>›</span></button>`);
      rows.push(`<button class="opt-row" data-m="block" style="color:#ff8a95">Заблокировать ${esc(p.author.name)}<span></span></button>`);
    } else rows.push(`<button class="opt-row" data-m="del" style="color:#ff8a95">Удалить публикацию<span></span></button>`);
    openSheet("Публикация", rows.join(""));
    $("bsList").onclick = async (e) => {
      const b = e.target.closest("[data-m]"); if (!b) return; const m = b.dataset.m;
      if (m === "edit") { closeSheet(); openCreate({ edit: p }); }
      if (m === "close") { closeSheet(); toggleClosed(p); }
      if (m === "del") { closeSheet(); deletePostFlow(p); }
      if (m === "link") { closeSheet(); try { await navigator.clipboard.writeText(postLink(p)); toast("🔗 Ссылка скопирована"); } catch (er) { toast(postLink(p)); } }
      if (m === "share") { closeSheet(); sharePost(p); }
      if (m === "why") { whySheet(p); return; }
      if (m === "hide") { closeSheet(); hiddenPosts.add(p.id); saveHidden(); RecSig.hide(p); qa(`.post[data-post="${p.id}"]`).forEach((el) => { el.style.transition = "opacity .25s,transform .25s"; el.style.opacity = "0"; el.style.transform = "scale(.97)"; setTimeout(() => el.remove(), 260); }); toast("🙈 Скрыли и учтем это в рекомендациях. Вернуть можно в Настройках → Приватность"); }
      if (m === "report") reportSheet({ type: "post", id: p.id, user_id: p.user_id, label: "публикацию" });
      if (m === "block") blockUser(p.user_id, p.author.name, () => { if (cur() === "sv-post") back(); });
    };
  }
  /* "Почему я это вижу?" — только настоящие факторы текущего порядка (алгоритм v1, одинаковый для всех) */
  function whySheet(p) {
    const v = cur(), L = [], li = (t) => L.push(`<li>${t}</li>`);
    const age = Math.max(0, (Date.now() - new Date(p.created_at)) / 1000), ago = timeAgo(p.created_at);
    const where = { "v-map": "на карте: она находится в видимой части карты", "v-prof": "в профиле", "sv-user": "в профиле автора", "sv-search": "в результатах поиска по вашему запросу" };
    const src = v === "sv-post" ? pdSrc : VIEW_SRC[v];
    if (v === "v-feed" || (v === "sv-post" && pdSrc === "feed")) {
      const a = feedArgs(), d = N.dist({ lat: a.lat, lng: a.lng }, p);
      li(feedMode === "near" ? `Вы смотрите ленту в радиусе <b>${fmtDist(R)}</b> ${pos.src === "gps" ? "от вас" : "от: " + esc(placeName())}. До этой публикации примерно <b>${fmtDist(d)}</b>.`
        : feedMode === "friends" ? "Вы смотрите ленту <b>друзей</b>: здесь только публикации людей, с которыми вы подписаны друг на друга."
        : "Вы смотрите ленту <b>всего Алматы</b>.");
      const sel = selCats(); if (sel.length) li("Включены разделы: <b>" + sel.map((k) => esc((FCATS.find((x) => x[0] === k) || [k, k])[1])).join(", ") + "</b>.");
      if (FS.period) li(FS.period === "today" ? "Показаны публикации <b>за сегодня</b>." : "Показаны публикации <b>за неделю</b>.");
      if (FS.sort === "new") li(`Сортировка <b>"Новое"</b>: сначала свежие. Эта опубликована ${esc(ago)}.`);
      else if (FS.sort === "near") li(`Сортировка <b>"Рядом"</b>: чем ближе к ${feedMode === "near" ? "выбранной точке" : "центру города"}, тем выше. До публикации примерно ${fmtDist(d)}.`);
      else {
        // те же слагаемые, что считает сервер в "Для вас"
        const sos = p.status === "active" && (p.is_sos || (p.category === "incident" && age < 3 * 3600));
        const parts = [["свежесть: опубликована " + esc(ago), 100 * Math.exp(-age / 86400)], ["близость: примерно " + fmtDist(d), 40 * Math.exp(-d / 1500)],
          ["комментарии: " + (p.comments || 0), 8 * Math.log(1 + (p.comments || 0))], ["лайки: " + (p.likes || 0), 3 * Math.log(1 + (p.likes || 0))]]
          .filter((x) => x[1] >= 0.5).sort((x, y) => y[1] - x[1]);
        li(`Сортировка <b>"Для вас"</b>. ${sos ? "Это срочная публикация (SOS или свежее происшествие), такие поднимаются наверх. " : ""}Больше всего на место в ленте повлияли:`);
        L.push(`<ol class="why-ol">${parts.slice(0, 3).map((x) => `<li>${x[0]}</li>`).join("")}</ol>`);
      }
    } else li("Вы видите эту публикацию " + (where[v] || (src === "map" ? where["v-map"] : src === "profile" ? where["sv-user"] : src === "search" ? where["sv-search"] : "потому что открыли ее сами")) + ".");
    L.push(`<li class="why-note">Пока порядок одинаковый для всех: ваши личные интересы еще не влияют на ленту.${user ? ` Действия с публикациями ${RecSig.personal ? "собираются для будущих персональных рекомендаций, отключить можно в Настройках" : "не собираются: персональные рекомендации выключены"}.` : ""}</li>`);
    openSheet("Почему я это вижу?", `<ul class="why">${L.join("")}</ul>`);
  }
  async function toggleClosed(p) {
    try { const np = await api.updatePost(p.id, { status: p.status === "closed" ? "active" : "closed" }); cache.set(p.id, np); refreshCardEverywhere(np); feedDirty = true; wide = null; if (mapReady) loadMapPosts(true); toast(np.status === "closed" ? "✅ Отмечено как неактуальное" : "Публикация снова активна"); }
    catch (e) { toast(e.message); }
  }
  async function deletePostFlow(p) {
    if (!(await confirmSheet("Удалить публикацию?", "Публикация, фото и комментарии будут удалены без возможности восстановления.", "Удалить", true))) return;
    try { await api.deletePost(p.id); cache.delete(p.id); feedPosts = feedPosts.filter((x) => x.id !== p.id); wide = null; feedDirty = true; if (mapReady) loadMapPosts(true); qa(`.post[data-post="${p.id}"]`).forEach((el) => el.remove()); toast("🗑 Публикация удалена"); if (cur() === "sv-post") back(); }
    catch (e) { toast(e.message); }
  }

  /* ---------- комментарии в нижней панели ---------- */
  const CS = { postId: null, list: [], replyTo: null };
  function openComments(id) {
    const p = cache.get(id); if (!p) return;
    CS.postId = id; CS.replyTo = null; CS.t0 = Date.now(); $("csReply").classList.add("hidden");
    $("csTitle").textContent = "Комментарии" + (p.comments ? " · " + p.comments : "");
    $("csList").innerHTML = '<div class="spin"></div>';
    $("csForm").classList.toggle("hidden", !user); $("csLogin").classList.toggle("hidden", !!user);
    if (user) $("csAva").innerHTML = ava(user);
    $("csBg").classList.add("on"); $("csheet").classList.add("on"); document.body.classList.add("cs-open");
    fitSheet();
    api.listComments(id).then((cm) => { if (CS.postId !== id) return; CS.list = cm; if (p.comments !== cm.length) { p.comments = cm.length; patchCard(p); } renderComments(); })
      .catch((e) => { $("csList").innerHTML = `<div class="empty"><b>Не удалось загрузить</b>${esc(e.message)}<br><button class="btn btn-main mt12" id="csRetry">Повторить</button></div>`; $("csRetry").onclick = () => openComments(id); });
  }
  function closeComments() { if (CS.postId && CS.t0) RecSig.comments(CS.postId, Date.now() - CS.t0); CS.t0 = 0; $("csBg").classList.remove("on"); $("csheet").classList.remove("on"); document.body.classList.remove("cs-open"); $("csIn").blur(); CS.postId = null; $("csheet").style.transform = ""; }
  function cmHtml(c, reply) {
    const own = user && user.id === c.user_id;
    const acts = c._state === "failed" ? `<button data-retry="${c.id}" class="red">⚠ Не отправлено · Повторить</button><button data-drop="${c.id}">Удалить</button>`
      : c._state === "sending" ? "" : `<button data-reply="${c.id}">Ответить</button>${own ? `<button data-delc="${c.id}">Удалить</button>` : `<button data-repc="${c.id}" data-uid="${c.user_id}">Пожаловаться</button>`}`;
    return `<div class="cm${reply ? " cm-r" : ""}${c._state ? " " + c._state : ""}" data-cid="${c.id}"><span class="who-link" data-user="${c.user_id}">${ava(c.author)}</span>
      <div class="cm-b"><div class="cm-h"><b class="who-link" data-user="${c.user_id}" translate="no">${esc(c.author.name)}${vBadge(c.author)}</b><span>${c._state === "sending" ? "отправка..." : timeAgo(c.created_at)}</span></div>
      <div class="cm-t" translate="no">${esc(c.text)}</div><div class="cm-a">${acts}</div></div></div>`;
  }
  function renderComments() {
    const p = cache.get(CS.postId); const top = CS.list.filter((c) => !c.parent_id || !CS.list.some((x) => x.id === c.parent_id));
    $("csTitle").textContent = "Комментарии" + (CS.list.length ? " · " + CS.list.length : "");
    $("csList").innerHTML = top.length ? top.map((c) => cmHtml(c) + CS.list.filter((r) => r.parent_id === c.id).map((r) => cmHtml(r, true)).join("")).join("")
      : `<div class="empty cs-empty"><b>Пока нет комментариев</b>${p && user && p.user_id === user.id ? "Здесь появятся ответы соседей" : "Напишите первым!"}</div>`;
  }
  async function sendComment(text, parentId, tmpId) {
    const p = cache.get(CS.postId); const id = CS.postId;
    let tmp = CS.list.find((c) => c.id === tmpId);
    if (!tmp) { tmp = { id: "tmp-" + Date.now(), text, parent_id: parentId, user_id: user.id, author: user, created_at: new Date().toISOString(), _state: "sending" }; CS.list.push(tmp); }
    else tmp._state = "sending";
    renderComments(); const el = $("csList").querySelector(`[data-cid="${tmp.id}"]`); if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    try {
      const real = await api.addComment(id, text, parentId);
      if (CS.postId !== id) return;
      Object.assign(tmp, real || {}, { _state: null }); if (real && real.id) tmp.id = real.id;
      if (p) { p.comments = CS.list.filter((c) => !c._state).length; patchCard(p); }
      renderComments(); Sound.play("send"); Obs.track("comment_created"); usefulAction("comment");
    } catch (e) { if (gateError(e)) { CS.list = CS.list.filter((x) => x !== tmp); renderComments(); return; } tmp._state = "failed"; tmp._err = e.message; renderComments(); toast(e.message); }
  }
  function fitSheet() {
    const vv = window.visualViewport, sh = $("csheet"); if (!sh) return;
    if (!vv) return;
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    sh.style.bottom = kb + "px"; sh.style.maxHeight = Math.round(vv.height * (kb > 0 ? 0.92 : 0.82)) + "px";
  }
  if (window.visualViewport) { visualViewport.addEventListener("resize", () => { if (CS.postId) fitSheet(); }); visualViewport.addEventListener("scroll", () => { if (CS.postId) fitSheet(); }); }
  $("csBg").onclick = closeComments; $("csX").onclick = closeComments;
  $("csLogin").onclick = () => { closeComments(); requireAuth("Войдите, чтобы комментировать", { t: "comments", a: CS.postId }); };
  $("csReplyX").onclick = () => { CS.replyTo = null; $("csReply").classList.add("hidden"); };
  $("csForm").onsubmit = (e) => {
    e.preventDefault(); const v = $("csIn").value.trim(); if (!v || !CS.postId) return;
    if (N.hasBad(v)) toast("🤬 Грубые слова будут скрыты звездочками");
    $("csIn").value = ""; const par = CS.replyTo; CS.replyTo = null; $("csReply").classList.add("hidden");
    sendComment(v, par, null);
  };
  $("csList").onclick = async (e) => {
    let b;
    if ((b = e.target.closest("[data-reply]"))) {
      if (!requireAuth("Войдите, чтобы отвечать")) return;
      const c = CS.list.find((x) => x.id === b.dataset.reply); CS.replyTo = c.parent_id || c.id;
      $("csReply").querySelector("span").innerHTML = `Ответ для <b>${esc(c.author.name)}</b>`; $("csReply").classList.remove("hidden"); $("csIn").focus(); return;
    }
    if ((b = e.target.closest("[data-retry]"))) { const c = CS.list.find((x) => x.id === b.dataset.retry); if (c) sendComment(c.text, c.parent_id, c.id); return; }
    if ((b = e.target.closest("[data-drop]"))) { CS.list = CS.list.filter((x) => x.id !== b.dataset.drop); renderComments(); return; }
    if ((b = e.target.closest("[data-delc]"))) {
      if (!(await confirmSheet("Удалить комментарий?", "Ответы на него тоже удалятся.", "Удалить", true))) return;
      try { await api.deleteComment(b.dataset.delc); CS.list = CS.list.filter((x) => x.id !== b.dataset.delc && x.parent_id !== b.dataset.delc); const p = cache.get(CS.postId); if (p) { p.comments = CS.list.length; patchCard(p); } renderComments(); toast("Комментарий удален"); }
      catch (er) { toast(er.message); } return;
    }
    if ((b = e.target.closest("[data-repc]"))) return reportSheet({ type: "comment", id: b.dataset.repc, user_id: b.dataset.uid, label: "комментарий" });
    if ((b = e.target.closest("[data-user]"))) { closeComments(); openUser(b.dataset.user); }
  };
  // свайп вниз по заголовку закрывает панель
  (() => { let y0 = null; const h = $("csHead"), sh = $("csheet");
    h.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
    h.addEventListener("touchmove", (e) => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
    h.addEventListener("touchend", (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; sh.style.transform = ""; if (dy > 90) closeComments(); });
  })();
  /* ---------- лента порциями + кэш + обновление ---------- */
  const PAGE = 12;
  const F = { ids: new Set(), next: null, done: false, loading: false, seq: 0, newest: null };
  // SEC-06: кэш ленты привязан к аккаунту (или гостю) и версии; при выходе и смене аккаунта стирается
  const feedKey = () => `near_feed_v15_${feedMode}_${N.env || api.mode}_${user ? user.id.slice(0, 12) : "guest"}_${R}_${feedCat}_${FS.sort}_${FS.period || "all"}_${FS.friends ? 1 : 0}_${pos.lat.toFixed(2)}_${pos.lng.toFixed(2)}`;
  let feedCachedAt = 0;
  function saveFeedCache() {
    if (api.mode === "local") return; // в демо фото хранятся внутри данных — кэш не нужен
    try { localStorage.setItem(feedKey(), JSON.stringify({ t: Date.now(), posts: feedPosts.slice(0, PAGE) })); } catch (e) {}
  }
  function readFeedCache() {
    try {
      const c = JSON.parse(localStorage.getItem(feedKey()) || "null");
      if (!c || Date.now() - c.t > 48 * 3600e3) return null;
      feedCachedAt = c.t; const nowS = new Date().toISOString();
      // устаревшие SOS и просроченные происшествия из кэша не показываем
      return c.posts.filter((p) => !p.expires_at || p.expires_at > nowS);
    } catch (e) { return null; }
  }
  const newestOf = (list) => list.reduce((m, p) => (!m || p.created_at > m.ts || (p.created_at === m.ts && p.id > m.id) ? { ts: p.created_at, id: p.id } : m), null);
  function addPosts(list, where) {
    const fresh = list.filter((p) => p && !F.ids.has(p.id)); // без дублей: по уникальному id
    fresh.forEach((p) => F.ids.add(p.id)); remember(fresh);
    if (where === "top") feedPosts = fresh.concat(feedPosts); else feedPosts = feedPosts.concat(fresh);
    if (feedPosts.length) { const n = newestOf(feedPosts); if (!F.newest || n.ts > F.newest.ts || (n.ts === F.newest.ts && n.id > F.newest.id)) F.newest = n; }
    return fresh;
  }
  // UX-02: сортировка ("Новое" по умолчанию — прозрачно), период и "только друзья"; сохраняются для каждого аккаунта
  const FS = { sort: "new", period: null, friends: false };
  // весь город и друзья — от центра Алматы на 25 км; "Рядом" — от вашего места в выбранном радиусе
  const feedArgs = () => feedMode === "near"
    ? { lat: pos.lat, lng: pos.lng, radius: R, category: feedCategory(), sort: FS.sort, period: FS.period, friends: false }
    : { lat: CITY.lat, lng: CITY.lng, radius: CITY_R, category: feedCategory(), sort: FS.sort, period: FS.period, friends: feedMode === "friends" && !!user };
  function loadFeedPrefs() {
    const f = prefs.feed || {};
    FS.sort = ["new", "near", "top"].includes(f.sort) ? f.sort : "new"; FS.period = ["today", "week"].includes(f.period) ? f.period : null; FS.friends = false; // v15: друзей нет
    if ([500, 1000, 3000, 5000, 10000].includes(f.r)) setRadius(f.r);
    feedCat = "all"; feedMode = ["city", "near", "friends"].includes(f.mode) ? f.mode : "city";
    if (feedMode === "friends" && !user) feedMode = "city";
    FS.friends = feedMode === "friends";
    renderModeBar(); renderSortBar();
  }
  function saveFeedPrefs() { prefs.feed = { sort: FS.sort, period: FS.period, friends: FS.friends, r: R, cat: feedCat, mode: feedMode }; savePrefs(); }
  function renderSortBar() {
    const n = (FS.period ? 1 : 0) + (FS.friends ? 1 : 0);
    $("sortBar").innerHTML = `<div class="sort-seg" role="tablist">${[["new", "Новое"], ["near", "Рядом"], ["top", "Для вас"]].map(([k, t]) => `<button role="tab" aria-selected="${FS.sort === k}" data-sort="${k}" class="${FS.sort === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <button class="flt-btn${n ? " on" : ""}" id="fltBtn" aria-label="Фильтры">⚙ Фильтры${n ? ` · ${n}` : ""}</button>`;
  }
  $("sortBar").onclick = (e) => {
    const b = e.target.closest("[data-sort]");
    if (b) { if (FS.sort === b.dataset.sort) return; FS.sort = b.dataset.sort; renderSortBar(); saveFeedPrefs(); Obs.track("filter_changed", { sort: FS.sort }); loadFeed(); return; }
    if (e.target.closest("#fltBtn")) filterSheet();
  };
  function filterSheet() {
    const per = [[null, "Все время"], ["today", "Сегодня"], ["week", "Неделя"]];
    openSheet("Фильтры", `<div class="lbl">Период</div><div class="rad-ch wide" id="fPer">${per.map(([k, t]) => `<button data-per="${k || ""}" class="${FS.period === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="sheet-btns mt12"><button class="btn btn-ghost" id="fReset">Сбросить</button><button class="btn btn-main" id="fApply">Применить</button></div>`);
    let per0 = FS.period, who = FS.friends;
    qa("#fPer [data-per]").forEach((b) => (b.onclick = () => { per0 = b.dataset.per || null; qa("#fPer button").forEach((x) => x.classList.toggle("on", x === b)); }));
    qa("#fWho [data-who]").forEach((b) => (b.onclick = () => { who = b.dataset.who === "1"; qa("#fWho button").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("fReset").onclick = () => { closeSheet(); FS.period = null; FS.friends = false; renderSortBar(); saveFeedPrefs(); loadFeed(); };
    $("fApply").onclick = () => {
      closeSheet(); if (who && !user) { requireAuth("Войдите, чтобы видеть публикации друзей"); return; }
      FS.period = per0; FS.friends = who; renderSortBar(); saveFeedPrefs(); Obs.track("filter_changed", { period: FS.period || "all", filter: who ? "friends" : "all" }); loadFeed();
    };
  }
  // метка "обновлено N мин назад" для ленты из кэша
  function staleNote(on) {
    let el = $("feedStale");
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "feedStale"; el.className = "feed-stale"; el.setAttribute("role", "status"); $("posts").before(el); }
    el.textContent = "Сохраненная лента · обновлено " + (feedCachedAt ? timeAgo(new Date(feedCachedAt).toISOString()) : "ранее");
  }
  async function loadFeed() {
    feedDirty = false;
    if (!api) return;
    // устаревший запрос (сменили радиус, сортировку, место) отменяется
    if (F.ctrl) try { F.ctrl.abort(); } catch (e) {}
    F.ctrl = "AbortController" in window ? new AbortController() : null;
    const seq = ++F.seq, t0 = performance.now(), prev = feedPosts.slice();
    F.loading = true;
    const cached = readFeedCache();
    // показанная лента не стирается до ответа сервера: при ошибке сети она остается на экране
    if (cached && cached.length) { F.ids = new Set(); feedPosts = []; F.newest = null; addPosts(cached); renderFeed(true); staleNote(true); }
    else if (!prev.length) $("posts").innerHTML = '<div class="post sk"></div><div class="post sk"></div>';
    else $("posts").classList.add("reloading");
    try {
      const r = await api.feedPage({ ...feedArgs(), limit: PAGE, signal: F.ctrl && F.ctrl.signal });
      if (seq !== F.seq) return;
      const shown = feedPosts.slice();
      F.ids = new Set(); feedPosts = []; F.newest = null; addPosts(r.posts); F.next = r.next; F.done = r.done;
      F.loading = false; renderFeed(); saveFeedCache(); staleNote(false);
      invalidateGone(shown, r.posts);
      Obs.track("feed_loaded", { ms: Math.round(performance.now() - t0), count: r.posts.length, radius: R, sort: FS.sort });
    } catch (e) {
      if (seq !== F.seq || e.name === "AbortError" || /abort/i.test(e.message)) return;
      if (!feedPosts.length) { $("posts").innerHTML = `<div class="empty"><b>Не удалось загрузить ленту</b>${esc(e.message)}<br><button class="btn btn-main mt12" id="retryFeed">Повторить</button></div>`; $("retryFeed").onclick = loadFeed; }
      else { toast("Нет связи. Показываем последнюю загруженную ленту"); staleNote(true); }
    } finally { if (seq === F.seq) { F.loading = false; $("posts").classList.remove("reloading"); feedTail(); } }
    updateChanges();
  }
  // CACHE-01: публикация была в сохраненной ленте, но сервер ее больше не отдает (скрыта, удалена, истекла) —
  // убираем из памяти и ее фото из кэша телефона. Уже скачанные кем-то копии удалить невозможно.
  function invalidateGone(shown, fresh) {
    if (FS.sort !== "new" || !shown.length || !fresh.length) return;
    const ids = new Set(fresh.map((p) => p.id)), oldest = fresh[fresh.length - 1].created_at;
    const gone = shown.filter((p) => !ids.has(p.id) && p.created_at >= oldest);
    if (!gone.length) return;
    gone.forEach((p) => cache.delete(p.id));
    Cache.purge(gone.flatMap((p) => (p.media || []).flatMap((m) => [m.url, m.thumb, m.poster])).filter(Boolean));
  }
  async function loadMore() {
    if (F.loading || F.done || !feedPosts.length) return;
    const seq = F.seq; F.loading = true; feedTail();
    try {
      const r = await api.feedPage({ ...feedArgs(), limit: PAGE, before: F.next });
      if (seq !== F.seq) return;
      F.next = r.next; F.done = r.done;
      const fresh = addPosts(r.posts).filter((p) => !hiddenPosts.has(p.id));
      if (fresh.length) { $("posts").insertAdjacentHTML("beforeend", fresh.map(card).join("")); wireMedia($("posts")); }
    } catch (e) { toast("Не удалось загрузить еще: " + e.message); F.err = true; }
    finally { if (seq === F.seq) { F.loading = false; feedTail(); } }
  }
  // новые публикации с момента последнего просмотра
  async function refreshNew(silent) {
    // "Рядом" и "Для вас" пересчитываются целиком; "Новое" — догружаются новые сверху
    if (!feedPosts.length || !F.newest || FS.sort !== "new") { await loadFeed(); return 0; }
    const seq = F.seq;
    try {
      const r = await api.feedPage({ ...feedArgs(), after: F.newest });
      if (seq !== F.seq) return 0;
      const fresh = addPosts(r.posts, "top").filter((p) => !hiddenPosts.has(p.id));
      fresh.sort((a, b) => (b.created_at === a.created_at ? (b.id > a.id ? 1 : -1) : b.created_at.localeCompare(a.created_at)));
      if (fresh.length) {
        feedPosts.sort((a, b) => b.created_at.localeCompare(a.created_at));
        const empty = $("posts").querySelector(".empty"); if (empty) empty.remove();
        $("posts").insertAdjacentHTML("afterbegin", fresh.map(card).join("")); wireMedia($("posts")); saveFeedCache();
      }
      if (!silent) toast(fresh.length ? `🆕 ${fresh.length} ${plural(fresh.length, "новая публикация", "новые публикации", "новых публикаций")}` : "Новых публикаций нет");
      updateChanges(); $("refreshBtn").style.background = "";
      return fresh.length;
    } catch (e) { if (!silent) toast("Не удалось обновить: " + e.message); return 0; }
  }
  function feedTail() {
    let t = $("feedTail");
    if (!t) { t = document.createElement("div"); t.id = "feedTail"; t.className = "feed-tail"; $("posts").after(t); }
    if (!feedPosts.length) { t.innerHTML = ""; return; }
    t.innerHTML = F.loading ? '<div class="spin"></div>' : F.done ? `<span>Это все публикации в радиусе ${fmtDist(R)}</span>` : F.err ? '<button class="more" id="tailRetry">Повторить</button>' : "";
    if ($("tailRetry")) $("tailRetry").onclick = () => { F.err = false; loadMore(); };
  }
  // подгрузка следующей порции, когда до конца ленты остается ~1,5 экрана
  const tailIO = "IntersectionObserver" in window ? new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting) && !F.err) loadMore(); }, { root: $("v-feed"), rootMargin: "0px 0px 1200px 0px" }) : null;
  function renderFeed(fromCache) {
    const vis = feedPosts.filter((p) => !hiddenPosts.has(p.id));
    if (!vis.length) {
      $("posts").innerHTML = F.loading ? '<div class="post sk"></div><div class="post sk"></div>' : `<div class="empty"><b>Здесь пока тихо</b>${selCats().length ? `${selCats().length > 1 ? "В разделах" : "В разделе"} ${catNames().map((n) => `"${n}"`).join(", ").replace(/, ([^,]+)$/, " и $1")} пока нет публикаций. Опубликуйте первым!` : feedMode === "friends" ? "Друзья пока ничего не опубликовали." : feedMode === "near" ? `В радиусе ${fmtDist(R)} нет публикаций.<br>Увеличьте радиус или опубликуйте первым!` : "В городе пока нет публикаций. Опубликуйте первым!"}<br><button class="btn btn-main mt12" data-create="${selCats()[0] || "talk"}">+ Опубликовать</button></div>`;
      feedTail(); return;
    }
    $("posts").innerHTML = vis.map(card).join("");
    wireMedia($("posts")); feedTail();
    if (tailIO) { tailIO.disconnect(); tailIO.observe($("feedTail")); }
  }
  async function updateChanges() {
    try {
      const by = await api.recentStats(feedArgs());
      const parts = Object.entries(by).filter(([k]) => CATS[k]);
      $("changesText").textContent = parts.length ? parts.map(([k, v]) => `${CATS[k].e} ${I18N.t(CATS[k].n).toLowerCase()}: ${v}`).join(" · ") : "За последний час новых публикаций нет";
    } catch (e) { $("changesText").textContent = "—"; }
  }
  $("refreshBtn").onclick = () => refreshNew();

  /* ---------- свайпы в ленте: вправо — поиск, влево — уведомления ---------- */
  (() => {
    const v = $("v-feed"); let x0 = null, y0 = 0, t0 = 0;
    const skip = (el) => el.closest(".gal, .fmode, .cats, input, textarea, .leaflet-container, .ev-strip, [data-noswipe]");
    v.addEventListener("touchstart", (e) => { if (e.touches.length > 1 || skip(e.target)) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
    v.addEventListener("touchend", (e) => {
      if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Date.now() - t0 > 700 || Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (dx > 0) openSearch(); else $("bellBtn").click();
    }, { passive: true });
  })();

  /* ---------- обновление свайпом вниз ---------- */
  (() => {
    const v = $("v-feed"), ind = document.createElement("div"); ind.className = "ptr"; ind.innerHTML = '<i class="ptr-ic">↓</i>'; v.parentElement.insertBefore(ind, v);
    let y0 = null, pull = 0, busyP = false;
    const set = (h, anim) => { ind.style.top = v.offsetTop + "px"; v.style.transition = anim ? "transform .25s" : "none"; ind.style.transition = v.style.transition; v.style.transform = h ? `translateY(${h}px)` : ""; ind.style.opacity = Math.min(1, h / 60); ind.querySelector(".ptr-ic").style.transform = `rotate(${h > 70 ? 180 : 0}deg)`; };
    v.addEventListener("touchstart", (e) => { if (busyP || v.scrollTop > 0 || e.touches.length > 1) { y0 = null; return; } y0 = e.touches[0].clientY; pull = 0; }, { passive: true });
    v.addEventListener("touchmove", (e) => {
      if (y0 == null) return; const dy = e.touches[0].clientY - y0;
      if (dy <= 0 || v.scrollTop > 0) { if (pull) set(0); y0 = dy < 0 ? null : y0; pull = 0; return; }
      if (e.cancelable) e.preventDefault();
      pull = Math.min(120, dy * 0.5); set(pull);
    }, { passive: false });
    v.addEventListener("touchend", async () => {
      if (y0 == null) return; y0 = null;
      if (pull > 70) {
        busyP = true; set(56, true); ind.classList.add("spin-on"); if (navigator.vibrate) navigator.vibrate(10);
        await refreshNew(); ind.classList.remove("spin-on"); set(0, true); busyP = false;
      } else set(0, true);
      pull = 0;
    });
  })();

  /* post actions (shared) */
  async function doLike(id, onlyOn) {
    if (!requireAuth("Войдите, чтобы ставить лайки", { t: "like", a: id })) return;
    const p = cache.get(id); if (!p) return;
    if (onlyOn && p.liked) return;
    p.liked = !p.liked; p.likes += p.liked ? 1 : -1; patchCard(p);
    if (p.liked) qa(`.post[data-post="${id}"] [data-like]`).forEach((b) => { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); });
    try { const r = await api.toggleLike(id); p.liked = r.liked; p.likes = r.likes; patchCard(p); }
    catch (e) { p.liked = !p.liked; p.likes += p.liked ? 1 : -1; patchCard(p); toast("Не удалось: " + e.message); }
  }
  async function doConfirm(id) {
    if (!requireAuth("Войдите, чтобы подтвердить")) return;
    const p = cache.get(id); if (!p) return;
    const on = !p.confirmed; p.confirmed = on; p.confirms = Math.max(0, (p.confirms || 0) + (on ? 1 : -1)); patchCard(p);
    try { const r = await api.confirmPost(id, on); p.confirms = r.confirms; p.confirmed = !!r.mine; patchCard(p); if (on) toast("✓ Спасибо! Соседи увидят, что информация подтверждена"); }
    catch (e) { p.confirmed = !on; p.confirms = Math.max(0, p.confirms + (on ? -1 : 1)); patchCard(p); toast(e.message); }
  }
  async function doSave(id) {
    if (!requireAuth("Войдите, чтобы сохранять публикации", { t: "save", a: id })) return;
    const p = cache.get(id); if (!p) return;
    p.saved = !p.saved; p.saves = Math.max(0, (p.saves || 0) + (p.saved ? 1 : -1)); patchCard(p);
    try { const was = p.saved; p.saved = await api.toggleSave(id); if (p.saved !== was) p.saves = Math.max(0, (p.saves || 0) + (p.saved ? 1 : -1)); patchCard(p); toast(p.saved ? "🔖 Сохранено в профиль" : "Убрано из сохраненного"); if (cur() === "v-prof" && profTab === "saved") loadProfList(); }
    catch (e) { p.saved = !p.saved; p.saves = Math.max(0, (p.saves || 0) + (p.saved ? 1 : -1)); patchCard(p); toast("Не удалось: " + e.message); }
  }
  async function doJoin(id) {
    if (!requireAuth("Войдите, чтобы участвовать", { t: "join", a: id })) return;
    const p = cache.get(id); if (!p || !p.event) return;
    if (p.category === "meetup") {
      if (p.event.joined) return meetingSheet(id);
      try { const r = await api.meetingJoin(id); p.event.joined = true; p.event.members++; patchCard(p); toast("🤝 Вы участвуете! Чат события — во вкладке \"Чаты\""); usefulAction("join"); if (r && r.chat_id) refreshChatBadge(); }
      catch (e) { if (!gateError(e)) toast(e.message); }
      return;
    }
    try { const r = await api.toggleJoin(id); p.event.joined = r.joined; p.event.members = r.members; patchCard(p); if (cur() === "sv-events") renderEvents(); toast(r.joined ? "🎉 Вы участвуете! Напомним в календаре" : "Участие отменено"); if (r.joined) usefulAction("join"); }
    catch (e) { toast(e.message); }
  }
  function showOnMap(id) { const p = cache.get(id); if (!p) return; pendingFocus = p; hist = []; go("v-map", false); if (mapReady) focusPost(p); }
  function postClick(e) {
    const t = e.target, art = t.closest(".post[data-post]"), p = art && cache.get(art.dataset.post);
    let b;
    if ((b = t.closest("[data-user]"))) return openUser(b.dataset.user);
    if ((b = t.closest("[data-confirm]"))) return doConfirm(b.dataset.confirm);
    if ((b = t.closest("[data-like]"))) return doLike(b.dataset.like);
    if ((b = t.closest("[data-save]"))) return doSave(b.dataset.save);
    if ((b = t.closest("[data-mymeet]"))) return meetingSheet(b.dataset.mymeet);
    if ((b = t.closest("[data-join]"))) return doJoin(b.dataset.join);
    if ((b = t.closest("[data-meet]"))) return meetingSheet(b.dataset.meet);
    if (t.closest("[data-appeal-media]") && p) return appealSheet("post", p.id);
    if ((b = t.closest("[data-mretry]"))) { api.mediaRetry(b.dataset.mretry).then(() => toast("Повторяем обработку")).catch((er) => toast(er.message)); return; }
    if ((b = t.closest("[data-onmap]"))) return showOnMap(b.dataset.onmap);
    if ((b = t.closest("[data-stats]"))) return openStats(b.dataset.stats);
    if ((b = t.closest("[data-openpost]"))) return openPost(b.dataset.openpost);
    if ((b = t.closest("[data-cmt]"))) return openComments(b.dataset.cmt);
    if ((b = t.closest("[data-share]"))) { const q = cache.get(b.dataset.share); return q && sharePost(q); }
    if ((b = t.closest("[data-pmenu]"))) { const q = cache.get(b.dataset.pmenu); return q && postMenu(q); }
    if ((b = t.closest("[data-moretext]"))) { b.previousElementSibling.classList.remove("clamp"); b.remove(); return; }
    if ((b = t.closest("[data-reveal]"))) { if (t.closest(".shield button")) { b.classList.remove("blur-wrap"); b.removeAttribute("data-reveal"); b.setAttribute("data-img", ""); b.querySelector(".shield").remove(); } return; }
    if (t.closest(".gs.vid")) return;   // жесты видео обрабатывает плеер
    if ((b = t.closest("[data-img]"))) return p && photoTap(b, p);
    if (t.closest(".post-place, .acts4, .gal, .meet-bar, .cmt-prev, .cmt-quick")) return;
    if (art) return openPost(art.dataset.post);
  }
  $("posts").onclick = postClick;

/* ===== 33-recsig.js ===== */
  /* ---------- v16.8: сигналы для рекомендаций (этап 1: только сбор, порядок ленты не меняется) ----------
     Что считаем (только у вошедших и при включенных "Персональных рекомендациях"):
       read — сколько секунд пост был виден (не меньше половины карточки или экрана), с read_s секунд
       skip — быстрый пропуск: пост был виден меньше skip_ms и пролистан вверх
       cm_open / cm_read — открыл комментарии / читал их дольше cm_read_s секунд
       expand — "Показать полностью", photo — открыл фото, video — доля просмотренного видео
       profile — открыл профиль автора из публикации, job_chat — начал личный чат с автором вакансии
     imp (показ) — у всех, включая гостей: пост появился на экране; нужен для Trending, без личных данных.
     Очередь хранится на устройстве, уходит пачками; сервер берет пользователя только из токена,
     повтор не накручивает (одна строка на пользователя, пост, действие и день, хранится максимум). */
  const RecSig = (() => {
    const Q_KEY = "near_rq", Q_MAX = 300;
    let cfg = { read_s: 10, read_max_s: 300, cm_read_s: 8, skip_ms: 800, imp_ratio: 0.3, flush_ms: 4000 };
    let personal = false, collect = true, q = [], timer = null, busy = false, io = null;
    try { q = JSON.parse(localStorage.getItem(Q_KEY) || "[]").filter((x) => x && x.p && x.k).slice(-Q_MAX); } catch (e) { q = []; }
    const save = () => { try { localStorage.setItem(Q_KEY, JSON.stringify(q.slice(-Q_MAX))); } catch (e) {} };
    const impDone = new Set(), skipDone = new Set(), touched = new Set(), jobSeen = new Map();
    const st = new WeakMap();   // элемент → { on, t0, total, sent }

    function push(p, k, v, s) {
      if (!p || !collect || !api) return;
      if (k !== "imp" && !(user && personal)) return;
      const post = cache.get(p); if (post && user && post.user_id === user.id) return;   // свои публикации не считаем
      const ex = q.find((x) => x.p === p && x.k === k);
      if (ex) { if (v != null && !(ex.v >= v)) ex.v = Math.round(v * 100) / 100; save(); schedule(); return; }
      const it = { p, k }; if (v != null) it.v = Math.round(v * 100) / 100; if (s) it.s = s;
      q.push(it); if (q.length > Q_MAX) q = q.slice(-Q_MAX); save(); schedule();
    }
    function schedule() { clearTimeout(timer); if (q.length >= 40) { flush(); return; } timer = setTimeout(flush, cfg.flush_ms || 4000); }
    async function flush(keepalive) {
      clearTimeout(timer); timer = null;
      if (!q.length || !api || !api.recTrack || (busy && !keepalive)) return;
      const batch = q.slice(0, 40); busy = true;
      try {
        await api.recTrack(batch, { keepalive: !!keepalive });
        const sent = new Set(batch); q = q.filter((x) => !sent.has(x)); save();
        if (q.length) timer = setTimeout(flush, 1000);
      } catch (e) { timer = setTimeout(flush, 20000); }   // нет сети: очередь сохранена
      finally { busy = false; }
    }
    const srcOf = (el) => { const s = viewSrcOf(el); return s === "other" && el.classList.contains("pd") ? "post" : s; };
    const idOf = (el) => el && el.dataset && (el.dataset.post || el.dataset.cmsec);

    // время на экране: копится, пока элемент виден наполовину и вкладка активна
    function stop(el, now) {
      const s = st.get(el); if (!s || !s.on) return;
      s.total += (now || Date.now()) - s.t0; s.on = false;
      report(el, s);
    }
    function report(el, s) {
      const id = idOf(el); if (!id) return;
      const sec = s.total / 1000;
      if (el.dataset.cmsec) { if (sec >= cfg.cm_read_s) push(id, "cm_read", Math.min(sec, 600), "post"); return; }
      if (sec >= cfg.read_s) {
        push(id, "read", Math.min(sec, cfg.read_max_s || 300), srcOf(el));
        q = q.filter((x) => !(x.p === id && x.k === "skip")); save();   // прочитал позже — это не пропуск
        const p = cache.get(id); if (p && p.category === "job") jobSeen.set(p.user_id, { id, t: Date.now() });
      }
    }
    function observer() {
      if (io || !("IntersectionObserver" in window)) return io;
      io = new IntersectionObserver((ents) => ents.forEach((en) => {
        const el = en.target, id = idOf(el); if (!id) return;
        const vh = (en.rootBounds && en.rootBounds.height) || innerHeight, h = Math.min(en.boundingClientRect.height, vh);
        let s = st.get(el); if (!s) { s = { on: false, t0: 0, total: 0, seen: false }; st.set(el, s); }
        if (en.isIntersecting && !el.dataset.cmsec && en.intersectionRect.height >= (cfg.imp_ratio || 0.3) * h && !impDone.has(id)) { impDone.add(id); push(id, "imp", null, srcOf(el)); }
        const ok = en.isIntersecting && en.intersectionRect.height >= 0.5 * h;
        if (ok && !s.on) {
          s.on = !document.hidden; s.t0 = Date.now(); s.seen = true;
          if (el.dataset.cmsec) push(id, "cm_open", 1, "post");
        } else if (!ok && (s.on || s.seen)) {
          const was = s.on; stop(el);
          // быстрый пропуск: только карточка ленты, ушла вверх, видна была меньше skip_ms, без действий с ней
          if (was && el.classList.contains("post") && en.boundingClientRect.top < 0 && s.total < (cfg.skip_ms || 800) && !touched.has(id) && !skipDone.has(id)) { skipDone.add(id); push(id, "skip", 1, srcOf(el)); }
          s.seen = false;
        }
      }), { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
      return io;
    }
    function watch(root) {
      const o = observer(); if (!o) return;
      qa(".post[data-post], .pd[data-post], [data-cmsec]", root || document).forEach((el) => { if (!el._rs) { el._rs = 1; o.observe(el); } });
    }
    // свернули приложение — время не идет, очередь уходит
    document.addEventListener("visibilitychange", () => {
      const now = Date.now();
      if (!io) return;
      qa(".post[data-post], .pd[data-post], [data-cmsec]").forEach((el) => {
        const s = st.get(el); if (!s) return;
        if (document.hidden && s.on) { s.total += now - s.t0; s.on = false; s.paused = true; report(el, s); }
        else if (!document.hidden && s.paused) { s.paused = false; s.on = true; s.t0 = now; }
      });
      if (document.hidden) flush(true);
    });
    window.addEventListener("pagehide", () => { qa(".post[data-post], .pd[data-post], [data-cmsec]").forEach((el) => stop(el)); flush(true); });

    // действия с публикацией: раскрыть текст, профиль автора, фото (ловим до обработчиков ленты)
    document.addEventListener("click", (e) => {
      const host = e.target.closest(".post[data-post], .pd[data-post]"); if (!host) return;
      const id = host.dataset.post, src = srcOf(host);
      touched.add(id);
      if (e.target.closest("[data-moretext]")) push(id, "expand", 1, src);
      const u = e.target.closest("[data-user]"); const p = cache.get(id);
      if (u && p && u.dataset.user === p.user_id) push(id, "profile", 1, src);
    }, true);

    async function refresh() {
      try {
        const r = await api.recPrefs(); personal = !!(user && r.personal); collect = r.collect !== false;
        if (r.client) cfg = { ...cfg, ...r.client };
      } catch (e) { personal = false; }
      // "Не интересно" с других устройств — тоже скрываем
      if (user && api.recHiddenList) api.recHiddenList().then((ids) => {
        let n = 0; (ids || []).forEach((id) => { if (!hiddenPosts.has(id)) { hiddenPosts.add(id); n++; } });
        if (n) { saveHidden(); ids.forEach((id) => qa(`.post[data-post="${id}"]`).forEach((el) => el.remove())); }
      }).catch(() => {});
      if (q.length) schedule();
    }
    return {
      watch, flush, refresh, push,
      get personal() { return personal; },
      setPersonal(v) { personal = !!v; if (!v) { q = q.filter((x) => x.k === "imp"); save(); } },
      clearQueue() { q = q.filter((x) => x.k === "imp"); save(); },
      // доля просмотренного видео (0..1); считаем половину и почти полный просмотр
      video(box, frac) {
        const host = box && box.closest(".post[data-post], .pd[data-post]"); if (!host) return;
        const id = host.dataset.post, k = "v" + id; touched.add(id);
        const step = frac >= 0.95 ? 1 : frac >= 0.5 ? 0.5 : 0; if (!step || (box[k] || 0) >= step) return;
        box[k] = step; push(id, "video", step, srcOf(host));
      },
      comments(id, ms) { touched.add(id); push(id, "cm_open", 1, "post"); if (ms != null && ms / 1000 >= cfg.cm_read_s) push(id, "cm_read", Math.min(ms / 1000, 600), "post"); },
      // личный чат с автором вакансии, которую человек недавно читал или открывал
      jobChat(userId) {
        const j = jobSeen.get(userId); if (!j || Date.now() - j.t > 30 * 60e3) return;
        push(j.id, "job_chat", 1, "post"); jobSeen.delete(userId);
      },
      openedPost(p) { if (p) { touched.add(p.id); if (p.category === "job") jobSeen.set(p.user_id, { id: p.id, t: Date.now() }); } },
      async hide(p) {
        if (!user) return;
        try { await api.recHide(p.id, true); } catch (e) {}
      }
    };
  })();

/* ===== 35-player.js ===== */
  /* =====================================================
     ВИДЕОПЛЕЕР (ТЗ плеера v14.9): автозапуск без звука, одно активное видео,
     жесты (тап, двойной тап, удержание края 2×, перемотка), полный экран, просмотры.
     Декодер создается только у видео на экране; остальным src не выдается.
     ===================================================== */
  const vpPref = (k, d) => (prefs[k] === undefined ? d : !!prefs[k]);
  const saveData = () => vpPref("v_saver", false) || !!(navigator.connection && navigator.connection.saveData);
  const autoplayOn = () => vpPref("v_autoplay", true) && !saveData();
  function videoSlide(p, m, i) {
    const dur = m.duration ? fmtDur(m.duration) : "0:00";
    const tall = m.w && m.h && m.h > m.w;
    return `<div class="gs vid${tall ? " tall" : ""}" data-i="${i}" data-mid="${esc(m.id || "")}" data-post="${p.id}" tabindex="0" role="group" aria-label="Видео, ${dur}. Пробел — пауза, стрелки — перемотка">
      <video data-src="${esc(m.url)}"${m.poster ? ` poster="${esc(m.poster)}"` : ""} playsinline muted loop preload="none" disablepictureinpicture></video>
      <div class="vp-hit" aria-hidden="true"></div>
      <button class="vp-big" type="button" aria-label="Смотреть видео">▶</button>
      <span class="vp-rate" aria-hidden="true">2× »</span>
      <span class="vp-load hidden" aria-hidden="true"><i class="mini-spin"></i></span>
      <div class="vp-net hidden"><span>Нет связи</span><button type="button" class="vp-retry">Повторить</button></div>
      <div class="vp-ctl"><button type="button" class="vp-snd" aria-label="Включить звук">${IC.mute || "🔇"}</button><button type="button" class="vp-fs" aria-label="На весь экран">⛶</button></div>
      <div class="vp-bar" role="slider" aria-label="Перемотка" aria-valuemin="0" aria-valuemax="${Math.round(m.duration || 0)}" aria-valuenow="0" tabindex="-1"><div class="vp-track"><i class="vp-fill"></i><b class="vp-knob"></b></div><span class="vp-time">0:00 / ${dur}</span></div>
      <div class="heart-burst">${IC.heartOn}</div>
    </div>`;
  }
  // свои вложения в обработке: другие их не видят (сервер не выдает), автор видит статус
  function stateSlide(p, m, i) {
    const T = { uploading: "Загрузка...", processing: "Обрабатываем видео", pending_review: "На проверке", rejected: "Отклонено" + (m.error ? ": " + m.error : ""), failed: "Не удалось обработать" };
    const bad = m.state === "rejected" || m.state === "failed";
    return `<div class="gs vstate${bad ? " bad" : ""}" data-i="${i}">${m.poster || m.thumb ? `<img src="${esc(m.poster || m.thumb)}" alt="">` : ""}
      <div class="mstate${bad ? " bad" : ""}">${bad ? "⚠️" : '<i class="mini-spin"></i>'} <span>${esc(T[m.state] || m.state)}</span>${m.state === "failed" && m.id ? `<button type="button" data-mretry="${esc(m.id)}">Повторить</button>` : ""}${m.state === "rejected" ? '<button type="button" data-appeal-media>Обжаловать</button>' : ""}</div></div>`;
  }
  const Player = {
    vis: new Map(), manual: new WeakSet(), active: null, io: null, seen: new Set(),
    init() {
      if (this.io || !("IntersectionObserver" in window)) return;
      this.io = new IntersectionObserver((en) => {
        en.forEach((x) => this.vis.set(x.target, x.isIntersecting ? x.intersectionRatio : 0));
        this.pick();
      }, { threshold: [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1] });
      document.addEventListener("visibilitychange", () => { if (document.hidden) this.pauseAll(true); else this.pick(); });
      window.addEventListener("pagehide", () => this.pauseAll(true));
    },
    scan(root) {
      this.init();
      qa(".gs.vid:not([data-pw])", root).forEach((box) => { box.dataset.pw = "1"; if (this.io) this.io.observe(box); this.wire(box); });
    },
    // видимость ≥70% — запуск, <40% — пауза, между — без изменений; только одно видео с максимальной видимостью
    pick() {
      if (document.hidden || document.querySelector(".vfull")) return;
      let best = null, br = 0;
      this.vis.forEach((r, box) => {
        if (!box.isConnected) { this.vis.delete(box); return; }
        const slideOn = this.slideVisible(box);
        const ratio = slideOn ? r : 0;
        if (ratio < 0.4) { this.stop(box); return; }
        if (ratio >= 0.7 && ratio > br && !this.manual.has(box)) { best = box; br = ratio; }
      });
      const view = best && best.closest(".view");
      if (best && best !== this.active && autoplayOn() && (!view || view.classList.contains("on"))) this.play(best, true);
      if (best) this.prefetchNext(best);
    },
    slideVisible(box) { const tr = box.parentElement; if (!tr || !tr.classList.contains("gal-track")) return true; return Math.abs(box.offsetLeft - tr.scrollLeft) < box.clientWidth / 2; },
    // метаданные — максимум у одного следующего видео
    prefetchNext(box) {
      const all = qa(".gs.vid", box.closest(".view") || document); const k = all.indexOf(box), nx = all[k + 1];
      all.forEach((b) => { const v = b.querySelector("video"); if (b !== box && b !== nx && v.dataset.pre) { v.preload = "none"; delete v.dataset.pre; } });
      if (nx && !saveData()) { const v = nx.querySelector("video"); if (!v.src && !v.dataset.pre) { v.dataset.pre = "1"; v.preload = "metadata"; } }
    },
    attach(box) { const v = box.querySelector("video"); if (!v.src && v.dataset.src) { v.src = v.dataset.src; if (v.dataset.t) v.currentTime = +v.dataset.t; } return v; },
    // освобождаем декодер: позиция сохраняется
    release(box) { const v = box.querySelector("video"); if (!v.src) return; v.dataset.t = v.currentTime || 0; v.pause(); v.removeAttribute("src"); v.load(); box.classList.remove("playing", "started"); },
    async play(box, auto) {
      if (this.active && this.active !== box) this.stop(this.active);
      this.active = box; const v = this.attach(box);
      // первый запуск — без звука (muted + playsinline); звук включает человек кнопкой или настройкой
      if (auto || v.dataset.snd !== "1") v.muted = !(vpPref("v_sound", false) && !auto) && v.dataset.snd !== "1";
      v.playbackRate = 1;
      try { await v.play(); box.classList.add("started", "playing"); box.classList.remove("needs-tap"); this.showCtl(box); }
      catch (e) { box.classList.add("needs-tap"); }   // отказ play(): показываем кнопку Play
    },
    stop(box) {
      const v = box.querySelector("video"); if (!v.paused) v.pause(); v.playbackRate = 1; box.classList.remove("playing", "fast");
      if (this.active === box) this.active = null;
      // далеко за экраном — отдаем декодер
      if ((this.vis.get(box) || 0) === 0 && v.src) this.release(box);
    },
    pauseAll(reset) { qa(".gs.vid video").forEach((v) => { if (!v.paused) v.pause(); if (reset) v.playbackRate = 1; v.closest(".gs").classList.remove("playing", "fast"); }); this.active = null; },
    showCtl(box) { box.classList.add("ctl-on"); clearTimeout(box._ct); box._ct = setTimeout(() => { if (!box.querySelector("video").paused) box.classList.remove("ctl-on"); }, 2500); },
    toggle(box) {
      const v = this.attach(box);
      if (v.paused) { this.manual.delete(box); this.play(box, false); }
      else { v.pause(); this.manual.add(box); box.classList.remove("playing"); box.classList.add("ctl-on"); flash(box, "pause"); }
    },
    seekBy(box, s) { const v = this.attach(box); if (isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 0.05, v.currentTime + s)); this.showCtl(box); },
    wire(box) {
      const v = box.querySelector("video"), hit = box.querySelector(".vp-hit"), bar = box.querySelector(".vp-bar"), fill = box.querySelector(".vp-fill"), knob = box.querySelector(".vp-knob"), time = box.querySelector(".vp-time");
      let watched = 0, lastT = null;
      const upd = () => {
        const d = isFinite(v.duration) ? v.duration : 0, f = d ? v.currentTime / d : 0;
        fill.style.width = f * 100 + "%"; knob.style.left = f * 100 + "%";
        time.textContent = fmtDur(v.currentTime) + " / " + fmtDur(d); bar.setAttribute("aria-valuenow", Math.round(v.currentTime));
      };
      v.addEventListener("timeupdate", () => {
        upd();
        // просмотр: 3 секунды видимого воспроизведения, один раз за сутки на зрителя (сервер считает уникальных)
        if (!v.paused && lastT != null && v.currentTime > lastT) watched += Math.min(1, v.currentTime - lastT);
        lastT = v.currentTime;
        if (isFinite(v.duration) && v.duration > 0 && !v.paused) RecSig.video(box, v.currentTime / v.duration);
        const mid = box.dataset.mid; if (mid && watched >= 3 && !this.seen.has(mid)) { this.seen.add(mid); api.mediaView(mid, watched).catch(() => {}); }
      });
      v.addEventListener("loadedmetadata", upd);
      v.addEventListener("waiting", () => box.querySelector(".vp-load").classList.remove("hidden"));
      v.addEventListener("playing", () => { box.querySelector(".vp-load").classList.add("hidden"); box.querySelector(".vp-net").classList.add("hidden"); });
      // потеря сети: обложка и "Повторить" с восстановлением позиции
      v.addEventListener("error", () => { if (!v.src) return; v.dataset.t = v.currentTime || v.dataset.t || 0; box.querySelector(".vp-net").classList.remove("hidden"); box.classList.remove("playing"); });
      box.querySelector(".vp-retry").onclick = (e) => { e.stopPropagation(); const t = +v.dataset.t || 0; v.removeAttribute("src"); v.load(); v.src = v.dataset.src; v.currentTime = t; this.play(box, false); };
      box.querySelector(".vp-big").onclick = (e) => { e.stopPropagation(); this.manual.delete(box); this.play(box, false); };
      box.querySelector(".vp-snd").onclick = (e) => { e.stopPropagation(); const vv = this.attach(box); vv.muted = !vv.muted; e.currentTarget.innerHTML = vv.muted ? IC.mute || "🔇" : IC.sound || "🔊"; e.currentTarget.setAttribute("aria-label", vv.muted ? "Включить звук" : "Выключить звук"); vv.dataset.snd = vv.muted ? "" : "1"; if (vv.paused) this.play(box, false); this.showCtl(box); };
      box.querySelector(".vp-fs").onclick = (e) => { e.stopPropagation(); openVideoFs(box); };
      // полоска: тап и перетаскивание меняют currentTime; свайп галереи при этом не срабатывает
      const seekAt = (x) => { const r = bar.querySelector(".vp-track").getBoundingClientRect(), vv = this.attach(box); if (!isFinite(vv.duration)) return; vv.currentTime = Math.max(0, Math.min(1, (x - r.left) / r.width)) * vv.duration; upd(); };
      bar.addEventListener("pointerdown", (e) => { e.stopPropagation(); bar.setPointerCapture(e.pointerId); box.classList.add("seeking"); seekAt(e.clientX); });
      bar.addEventListener("pointermove", (e) => { if (bar.hasPointerCapture(e.pointerId)) seekAt(e.clientX); });
      const endSeek = (e) => { if (bar.hasPointerCapture && bar.hasPointerCapture(e.pointerId)) bar.releasePointerCapture(e.pointerId); box.classList.remove("seeking"); this.showCtl(box); };
      bar.addEventListener("pointerup", endSeek); bar.addEventListener("pointercancel", endSeek);
      bar.addEventListener("click", (e) => e.stopPropagation());
      // жесты: тап (через 250 мс) — пауза; двойной тап — лайк (не снимает); удержание края 350 мс — 2×
      let x0 = 0, y0 = 0, holdT = null, holding = false, tapT = null, lastTap = 0, moved = false;
      hit.addEventListener("pointerdown", (e) => {
        x0 = e.clientX; y0 = e.clientY; moved = false; holding = false;
        const r = box.getBoundingClientRect(), edge = (e.clientX - r.left) / r.width;
        clearTimeout(holdT);
        if (edge < 0.25 || edge > 0.75) holdT = setTimeout(() => { const vv = this.attach(box); if (vv.paused) return; holding = true; vv.playbackRate = 2; box.classList.add("fast"); }, 350);
      });
      hit.addEventListener("pointermove", (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) { moved = true; clearTimeout(holdT); if (holding) this.endHold(box); holding = false; } });
      const up = (e, cancel) => {
        clearTimeout(holdT);
        if (holding) { holding = false; this.endHold(box); return; }
        if (cancel || moved) return;
        const now = Date.now();
        if (now - lastTap < 250) { clearTimeout(tapT); lastTap = 0; const pid = box.dataset.post; heartBurst(box); doLike(pid, true); return; }
        lastTap = now;
        tapT = setTimeout(() => { if (box.classList.contains("started") || !v.paused) this.toggle(box); else this.play(box, false); }, 250);
      };
      hit.addEventListener("pointerup", (e) => up(e, false));
      hit.addEventListener("pointercancel", (e) => up(e, true));
      hit.addEventListener("contextmenu", (e) => e.preventDefault());
      box.addEventListener("keydown", (e) => {
        if (e.target !== box) return;
        if (e.key === " " || e.key === "k") { e.preventDefault(); this.toggle(box); }
        else if (e.key === "ArrowRight") { e.preventDefault(); this.seekBy(box, 5); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); this.seekBy(box, -5); }
        else if (e.key === "m") box.querySelector(".vp-snd").click();
        else if (e.key === "f") openVideoFs(box);
      });
    },
    endHold(box) { const v = box.querySelector("video"); v.playbackRate = 1; box.classList.remove("fast"); }
  };
  function flash(box, kind) { box.classList.remove("fl-pause"); void box.offsetWidth; if (kind === "pause") box.classList.add("fl-pause"); }
  function heartBurst(box) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hb = box.querySelector(".heart-burst") || (box.closest(".gal") || box).querySelector(".heart-burst"); if (!hb) return;
    hb.classList.remove("go"); void hb.offsetWidth; hb.classList.add("go");
  }

  /* ---------- полный экран внутри приложения: без нижней навигации, оригинальные пропорции ---------- */
  function openVideoFs(box) {
    const v0 = Player.attach(box), pid = box.dataset.post, p = cache.get(pid);
    const t0 = v0.currentTime || 0, wasMuted = v0.muted; Player.stop(box);
    const o = document.createElement("div"); o.className = "vfull"; o.id = "vfull"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Видео на весь экран");
    o.innerHTML = `<div class="vfs-top"><button class="vfs-x" aria-label="Закрыть">‹</button><span>${p && p.media.length > 1 ? (+box.dataset.i + 1) + " из " + p.media.length : ""}</span><button class="vfs-more" aria-label="Пожаловаться">⋯</button></div>
      ${videoSlide(p || { id: pid }, { id: box.dataset.mid, url: v0.dataset.src || v0.src, poster: v0.poster, duration: v0.duration })}
      <div class="vfs-acts"><button class="vfs-c" aria-label="Комментарии">${IC.cmt}<span>${p ? p.comments : ""}</span></button><button class="vfs-l${p && p.liked ? " on" : ""}" aria-label="Нравится">${p && p.liked ? IC.heartOn : IC.heart}<span>${p ? p.likes : ""}</span></button></div>`;
    document.body.appendChild(o); document.body.classList.add("in-vfs");
    const fb = o.querySelector(".gs.vid"); fb.classList.add("fs"); Player.wire(fb);
    const v = Player.attach(fb); v.currentTime = t0; v.muted = wasMuted; v.play().then(() => fb.classList.add("started", "playing")).catch(() => fb.classList.add("needs-tap"));
    requestAnimationFrame(() => o.classList.add("on"));
    const close = () => {
      const t = v.currentTime; v.pause(); o.classList.remove("on"); document.body.classList.remove("in-vfs"); document.removeEventListener("keydown", key);
      setTimeout(() => o.remove(), 200);
      // позиция возвращается в карточку
      v0.dataset.t = t; if (v0.src) v0.currentTime = t; Player.manual.add(box);
    };
    const key = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key);
    o.querySelector(".vfs-x").onclick = close;
    // комментарии поверх полноэкранного видео: панель переносится на верхний уровень (видео продолжает играть)
    o.querySelector(".vfs-c").onclick = () => { if ($("csheet").parentElement !== document.body) document.body.append($("csBg"), $("csheet")); openComments(pid); };
    o.querySelector(".vfs-l").onclick = async (e) => { await doLike(pid); const q = cache.get(pid); if (q) e.currentTarget.innerHTML = (q.liked ? IC.heartOn : IC.heart) + `<span>${q.likes}</span>`; e.currentTarget.classList.toggle("on", !!(q && q.liked)); };
    o.querySelector(".vfs-more").onclick = () => { if (p) reportSheet({ type: "post", id: p.id, user_id: p.user_id, label: "видео", timecode: v.currentTime }); };
    // свайп вниз (вне полоски) закрывает
    let y0 = null;
    o.addEventListener("touchstart", (e) => { if (e.target.closest(".vp-bar")) return; if (e.touches.length === 1) y0 = e.touches[0].clientY; }, { passive: true });
    o.addEventListener("touchend", (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy > 110) close(); });
  }

/* ===== 40-post.js ===== */
/* =====================================================
     POST DETAIL
     ===================================================== */
  let openPostId = null;
  let pdJust = null;   // только что опубликованная: показываем "Опубликовано · Перейти в ленту"
  async function openPost(id, focusComment) {
    pdJust = cr.justPosted === id ? id : null; cr.justPosted = null;
    if (cur() !== "sv-post") pdSrc = VIEW_SRC[cur()] || "other";
    openPostId = id; go("sv-post");
    const p0 = cache.get(id);
    RecSig.openedPost(p0);
    if (p0) renderDetail(p0); else $("pdBody").innerHTML = '<div class="spin"></div>';
    try {
      const p = await api.getPost(id);
      if (openPostId !== id) return;
      cache.set(id, p); renderDetail(p);
      if (focusComment) openComments(id);
    } catch (e) { $("pdBody").innerHTML = `<div class="empty"><b>Не открылось</b>${esc(e.message)}</div>`; }
  }
  /* =====================================================
     экран публикации: заголовок, описание, параметры, место, медиа, действия, комментарии
     ===================================================== */
  const PD_IC = { pin: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>', chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>', share: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>', send: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>', edit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>', check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>', undo: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/></svg>', cmt: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' };
  const LOC_LBL = { incident: "Место происшествия", event: "Место проведения", deal: "Где действует акция", meetup: "Место события", lost: "Место пропажи", found: "Место находки", ad: "Место", talk: "Район" };
  let pdComments = [], pdReply = null;
  function renderDetail(p) {
    const c = CATS[p.category] || CATS.talk, col = p.is_sos ? "#ff3b5c" : c.c, mine = user && user.id === p.user_id;
    const t = pcParse(p), st = pcState(p, t), cfg = PC_CFG[p.category] || PC_CFG.talk, dn = nearestDistrict(p);
    $("pdSub").textContent = c.n;
    const status = cfg.st ? `<span class="pc-st${st.done ? " done" : ""}">${cfg.st[st.done ? 1 : 0]}</span>` : st.done ? `<span class="pc-st done">${cfg.done(st)}</span>` : "";
    const hiddenNote = p.status === "hidden" ? `<div class="warn-banner red" style="margin:0 0 12px">Публикация скрыта и ждет проверки модератора. Ее видите только вы${user && user.is_mod ? " и модераторы" : ""}.${mine ? '<div class="wb-acts"><button id="pdAppeal">Обжаловать</button></div>' : ""}</div>` : "";
    const place = t.kv["место"] || t.kv["где"];
    const locRow = `<button type="button" class="pd-loc" data-onmap="${p.id}"><span class="pd-ic" style="color:${col}">${PD_IC.pin}</span><span class="pd-lt"><b>${place ? esc(place) : dn ? esc(dn) + " район" : "Алматы"}</b><span>${LOC_LBL[p.category] || "Место"}${mine ? "" : " · " + fmtDist(D(p)) + " от вас"}</span></span></button><button type="button" class="pc-2gis pd-route" data-route="${p.id}" aria-label="Маршрут в 2ГИС"><span class="r2-logo sm">2ГИС</span>Маршрут</button>`;
    const info = p.category === "talk" ? "" : pcInfo(p, t, st, col);   // у обсуждения счетчики уже есть в строке действий
    // главное действие: встреча — вступить/чат/управлять; потеряно, найдено, обсуждение — написать в комментарии
    let main = "";
    if (!st.done && !mine && p.category === "meetup" && p.event) {
      const e = p.event;
      main = e.joined ? `<button type="button" class="btn btn-main" data-pd="chat">Открыть чат</button>` : e.capacity && e.members >= e.capacity ? `<button type="button" class="btn pc-done" disabled>Нет свободных мест</button>` : `<button type="button" class="btn btn-main" data-pd="join">Присоединиться</button>`;
    } else if (!st.done && !mine && (p.category === "lost" || p.category === "found")) main = `<button type="button" class="btn btn-main" data-pd="write">${cfg.go}</button>`;
    else if (!st.done && mine && p.category === "meetup") main = `<button type="button" class="btn btn-main" data-pd="manage">Управлять событием</button>`;
    // управление для автора: изменить и действие завершения своей категории
    const closeLbl0 = p.category === "incident" ? "Устранено" : cfg.close || "Неактуально";
    const closeLbl = closeLbl0.length > 13 ? closeLbl0.split(" ")[0] : closeLbl0;   // "Закрыть обсуждение" → "Закрыть": кнопки в один ряд
    const manage = mine ? `<div class="pd-sec pd-mine"><button type="button" class="pd-statrow" data-pd="stats"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><span>Статистика публикации</span><small>${fmtViews(p.views || 0)} ${plural(p.views || 0, "просмотр", "просмотра", "просмотров")}</small><i>›</i></button><div class="pd-own"><button type="button" data-pd="edit">${PD_IC.edit}Изменить</button>${(cfg.close || p.category === "incident") && !(st.ended && !st.closed) ? `<button type="button" class="${st.closed ? "" : "ok"}" data-pd="close">${st.closed ? PD_IC.undo + "Вернуть в актуальные" : PD_IC.check + closeLbl}</button>` : ""}</div></div>` : "";
    $("pdBody").innerHTML = `${hiddenNote}<article class="pd" data-post="${p.id}" style="--c:${col}">
      <div class="pd-au"><button type="button" class="pd-who" data-user="${p.user_id}">${ava(p.author, col)}<span><b translate="no">@${esc(p.author.nickname || p.author.name)}${vBadge(p.author)}</b><small>${timeAgo(p.created_at)}${mine ? " · Автор" : ""}${p.updated_at && new Date(p.updated_at) - new Date(p.created_at) > 60000 ? " · изменено" : ""}</small></span></button>
        <span class="pd-tags"><span class="pc-cat" style="--c:${col}">${CAT_IC[p.is_sos ? "sos" : p.category] || ""}${p.is_sos ? "SOS" : c.n}</span></span></div>
      ${status ? `<div class="pd-status">${status}</div>` : ""}
      ${pdJust === p.id ? `<div class="pd-posted"><span>✓ Опубликовано</span><button type="button" data-pd="tofeed">Перейти в ленту</button></div>` : ""}
      <h1 class="pd-title${st.done ? " done" : ""}" translate="no">${esc(t.title)}</h1>
      ${t.desc ? `<p class="pd-desc" translate="no">${esc(t.desc)}</p>` : ""}
      ${(p.media || []).length ? galleryHtml(p) : ""}
      <div class="pd-stats"><button type="button" class="${p.liked ? "on lk" : ""}" data-like="${p.id}" aria-pressed="${p.liked}">${p.liked ? IC.heartOn : IC.heart}<b>${p.likes || 0}</b></button><button type="button" data-pd="tocm">${IC.cmt}<b>${p.comments || 0}</b></button><button type="button" data-pd="share" aria-label="Поделиться">${IC.share}</button><button type="button" class="${p.saved ? "on sv" : ""}" data-save="${p.id}" aria-label="Сохранить">${p.saved ? IC.saveOn : IC.save}</button></div>
      <div class="pd-box">${info ? `<div class="pc-info">${info}</div><i class="pd-sep"></i>` : ""}<div class="pd-locrow">${locRow}</div></div>
      ${main ? `<div class="pd-main">${main}</div>` : ""}
      ${manage}
      <div class="pd-sec" id="pdCm" data-cmsec="${p.id}"><div class="pd-st big">Комментарии${p.comments ? ` <span>${p.comments}</span>` : ""}</div><div id="pdCmList"><div class="spin"></div></div>
        <div class="pd-reply hidden" id="pdReply"><span></span><button type="button" id="pdReplyX" aria-label="Отменить ответ">✕</button></div>
        <form class="pd-cin" id="pdCin"><input id="pdCmIn" maxlength="500" placeholder="${p.category === "talk" ? "Ваше мнение..." : "Написать комментарий..."}" autocomplete="off" enterkeyhint="send"><button type="submit" aria-label="Отправить">${PD_IC.send}</button></form></div>
    </article>`;
    wireMedia($("pdBody")); bindDetail(p); loadPdComments(p.id);
  }
  async function loadPdComments(id) {
    try {
      pdComments = await api.listComments(id); if (openPostId !== id) return;
      const top = pdComments.filter((c) => !c.parent_id), kids = (pid) => pdComments.filter((c) => c.parent_id === pid);
      $("pdCmList").innerHTML = pdComments.length ? top.map((c) => cmHtml(c) + kids(c.id).map((r) => cmHtml(r, true)).join("")).join("")
        : `<div class="pd-empty">${PD_IC.cmt}<span>Комментариев пока нет</span></div>`;
    } catch (e) { $("pdCmList").innerHTML = `<div class="pd-empty"><span>${esc(e.message)}</span></div>`; }
  }
  function bindDetail(p) {
    const body = $("pdBody");
    body.onclick = async (e) => {
      let b;
      if ((b = e.target.closest("[data-user]"))) return openUser(b.dataset.user);
      if ((b = e.target.closest("[data-like]"))) { await doLike(p.id); const np = cache.get(p.id); if (np) renderDetail(np); return; }
      if ((b = e.target.closest("[data-save]"))) { await doSave(p.id); const np = cache.get(p.id); if (np) renderDetail(np); return; }
      if ((b = e.target.closest("[data-onmap]"))) return showOnMap(p.id);
      if ((b = e.target.closest("[data-reveal]"))) { b.classList.remove("blur-wrap"); const sh = b.querySelector(".shield"); if (sh) sh.remove(); return; }
      if (e.target.closest(".gs.vid")) return;
      if ((b = e.target.closest("[data-img]"))) return photoTap(b, p);
      // комментарии: ответить, удалить свой, пожаловаться
      if ((b = e.target.closest("[data-reply]"))) { pdReply = pdComments.find((c) => c.id === b.dataset.reply); if (pdReply) { $("pdReply").querySelector("span").innerHTML = `Ответ <b>${esc(pdReply.author.name)}</b>`; $("pdReply").classList.remove("hidden"); $("pdCmIn").focus(); } return; }
      if ((b = e.target.closest("[data-delc]"))) { if (!(await confirmSheet("Удалить комментарий?", "Комментарий исчезнет у всех.", "Удалить", true))) return; try { await api.deleteComment(b.dataset.delc); p.comments = Math.max(0, (p.comments || 1) - 1); loadPdComments(p.id); } catch (er) { toast(er.message); } return; }
      if ((b = e.target.closest("[data-repc]"))) return reportSheet({ type: "comment", id: b.dataset.repc, user_id: b.dataset.uid, label: "комментарий" });
      if (!(b = e.target.closest("[data-pd]"))) return;
      const a = b.dataset.pd;
      if (a === "share") return sharePost(p);
      if (a === "tofeed") { pdJust = null; hist = ["v-feed"]; go("v-feed", false); const f = $("v-feed"); if (f) f.scrollTo({ top: 0, behavior: "smooth" }); feedDirty = true; loadFeed(); return; }
      if (a === "tocm" || a === "write") { $("pdCm").scrollIntoView({ block: "start", behavior: "smooth" }); setTimeout(() => $("pdCmIn").focus(), 350); return; }
      if (a === "stats") return openStats(p.id);
      if (a === "edit") return openCreate({ edit: p });
      if (a === "close") { await toggleClosed(p); const np = await api.getPost(p.id).catch(() => cache.get(p.id)); if (np) { cache.set(np.id, np); renderDetail(np); } return; }
      if (a === "join") { await doJoin(p.id); const np = cache.get(p.id); if (np) renderDetail(np); return; }
      if (a === "chat") { if (p.event && p.event.chat_id) return openConv(p.event.chat_id); return; }
      if (a === "manage") return meetingSheet(p.id);
    };
    $("pdReplyX").onclick = () => { pdReply = null; $("pdReply").classList.add("hidden"); };
    $("pdCin").onsubmit = async (e) => {
      e.preventDefault(); const inp = $("pdCmIn"), text = inp.value.trim(); if (!text) return;
      if (!requireAuth("Войдите, чтобы комментировать", { t: "comments", a: p.id })) return;
      const btn = $("pdCin").querySelector("button"); btn.disabled = true;
      try { await api.addComment(p.id, text, pdReply && pdReply.id); inp.value = ""; pdReply = null; $("pdReply").classList.add("hidden"); p.comments = (p.comments || 0) + 1; cache.set(p.id, p); await loadPdComments(p.id); }
      catch (er) { toast(er.message); } finally { btn.disabled = false; }
    };
    $("pdMore").onclick = () => postMenu(p); // удаление — в меню, с подтверждением
    if ($("pdAppeal")) $("pdAppeal").onclick = () => appealSheet("post", p.id);
  }
  // SEC-08: апелляция автора на решение модератора
  function appealSheet(type, id) {
    openSheet("Обжаловать решение", `<p class="muted" style="font-size:13px;margin-bottom:10px">Объясните, почему решение стоит пересмотреть. Модератор ответит уведомлением.</p>
      <div class="fld"><textarea id="apTx" maxlength="1000" placeholder="Например: это не реклама, а объявление соседям" style="min-height:90px"></textarea></div>
      <div class="err" id="apErr"></div><div class="sheet-btns"><button class="btn btn-ghost" id="apNo">Отмена</button><button class="btn btn-main" id="apYes">Отправить</button></div>`);
    $("apNo").onclick = closeSheet;
    $("apYes").onclick = async () => {
      const t = $("apTx").value.trim(); if (t.length < 5) { $("apErr").textContent = "Напишите хотя бы пару слов"; $("apErr").classList.add("on"); return; }
      try { await busy($("apYes"), () => api.appeal(type, id, t)); closeSheet(); toast("Апелляция отправлена модератору"); } catch (e) { $("apErr").textContent = e.message; $("apErr").classList.add("on"); }
    };
  }

  function postLink(p) { return location.origin + location.pathname + "#post=" + p.id; }
  async function sharePost(p, direct) {
    if (!direct && user) {
      openSheet("Поделиться", `<button class="opt-row" id="shFriend">💬 Отправить другу<span>›</span></button><button class="opt-row" id="shLink">🔗 Поделиться ссылкой<span>›</span></button>`);
      $("shLink").onclick = () => { closeSheet(); sharePost(p, true); };
      $("shFriend").onclick = async () => {
        const f = await pickFriend("Отправить другу"); if (!f) return;
        try { const cid = await api.dmOpen(f.id); await api.chatSendMedia(cid, { kind: "post", post: p.id, key: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) }); toast("✓ Отправлено @" + (f.nickname || f.name)); refreshChatBadge(); p.shares = (p.shares || 0) + 1; const cp = cache.get(p.id); if (cp && cp !== p) cp.shares = p.shares; patchCard(cp || p); }
        catch (e) { toast(e.message); }
      };
      return;
    }
    const data = { title: "NEAR", text: p.text.slice(0, 120), url: postLink(p) };
    try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { if (e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(data.url); toast("🔗 Ссылка скопирована"); } catch (e) { toast(data.url); }
  }
  function addToCalendar(p) {
    const s = new Date(p.event.starts_at), e = new Date(s.getTime() + 2 * 3600e3);
    const f = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NEAR//RU", "BEGIN:VEVENT", "UID:" + p.id + "@near", "DTSTAMP:" + f(new Date()), "DTSTART:" + f(s), "DTEND:" + f(e),
      "SUMMARY:" + p.text.slice(0, 60).replace(/[\n,;]/g, " "), "DESCRIPTION:" + postLink(p), "GEO:" + p.lat + ";" + p.lng, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "near-event.ics"; document.body.appendChild(a); a.click(); a.remove(); toast("📅 Файл события скачан, откройте его, чтобы добавить в календарь"); }
    catch (e) { toast("Не удалось создать событие календаря"); }
  }

  /* =====================================================
     CREATE / EDIT — единая форма: категория → название и описание → медиа →
     параметры категории → место → приватность → кнопка
     ===================================================== */
  // v16: четыре раздела. Старые категории (происшествие, потеряно и т.д.) входят в "Обсуждение"
  const ORDER = ["talk", "meetup", "deal", "job"];
  const LEGACY_TALK = ["incident", "lost", "found", "ad", "complaint"];
  const CR_IC = {
    cal: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>', clock: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>', users: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>', money: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>', tag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>', pin: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>', chat: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>', chev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'
  };
  // иконки типов встреч (значения — как на сервере: events.meet_cat)
  const MEET_IC = {
    sport: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.4 14.4 9.6 9.6M18.7 21.5a2 2 0 1 1-2.8-2.8l-1.8 1.8a2 2 0 1 1-2.8-2.8l6.4-6.4a2 2 0 1 1 2.8 2.8l1.8-1.8a2 2 0 1 1 2.8 2.8zM5.3 2.5a2 2 0 1 1 2.8 2.8l1.8-1.8a2 2 0 1 1 2.8 2.8L6.3 12.7a2 2 0 1 1-2.8-2.8l-1.8 1.8a2 2 0 1 1-2.8-2.8z"/></svg>', games: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect x="2" y="6" width="20" height="12" rx="4"/></svg>', walk: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16v-2.4C4 11.5 3 10.5 3 8c0-2.7 1.5-6 4.5-6C9.4 2 10 3.8 10 5.5c0 3.1-2 5.7-2 8.7V16a2 2 0 1 1-4 0zM20 20v-2.4c0-2.1 1-3.1 1-5.6 0-2.7-1.5-6-4.5-6C14.6 6 14 7.8 14 9.5c0 3.1 2 5.7 2 8.7V20a2 2 0 1 0 4 0zM16 17h4M4 13h4"/></svg>', food: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2"/></svg>', study: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    creative: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2a10 10 0 0 0 0 20 1.7 1.7 0 0 0 1.7-1.7c0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.7 1.7 0 0 1 1.6-1.7h2A5.6 5.6 0 0 0 22 10.8C22 6 17.5 2 12 2z"/></svg>', volunteer: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>', family: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="5" r="2.5"/><circle cx="17" cy="8" r="2"/><path d="M5 21v-6a4 4 0 0 1 8 0v6M14 21v-4a3 3 0 0 1 6 0v4"/></svg>', other: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>'
  };
  const MEET_N = { sport: "Спорт", games: "Игры", walk: "Прогулка", food: "Еда и кофе", study: "Учеба", creative: "Творчество", volunteer: "Волонтерство", family: "Семья и дети", other: "Другое" };
  const CR_IC2 = { cal: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>', chatS: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>', plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>', users: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>', info: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg>' };
  // конфигурация категорий. fx — поля категории; opt: true — скрыто, пока не нажмут "+ ..."
  const FORM = {
    incident: { head: "Что случилось?", name: { ph: "Коротко: например, ДТП на проспекте Абая", req: false }, text: { ph: "Опишите, что происходит и где именно", req: true }, btn: "Сообщить о происшествии",
      loc: "Место происшествия", fuzzy: false,
      fields: [
        { k: "kind", t: "chips", label: "Тип происшествия", req: true, opts: [["dtp", "ДТП"], ["road", "Перекрытие, пробка"], ["util", "Нет воды или света"], ["fire", "Пожар"], ["noise", "Шум"], ["other", "Другое"]] },
        { k: "when", t: "chips", label: "Когда", def: "now", opts: [["now", "Прямо сейчас"], ["30m", "Полчаса назад"], ["1h", "Час назад"], ["today", "Раньше сегодня"]] },
        { k: "until", t: "chips", label: "Актуально", def: "3h", opts: [["1h", "1 час"], ["3h", "3 часа"], ["6h", "6 часов"], ["day", "До конца дня"]] }] },
    event: { head: "Расскажите о событии", name: { ph: "Название события", req: true }, text: { ph: "Что будет, для кого, что взять с собой" }, btn: "Опубликовать событие",
      loc: "Место проведения", place: "Название места, например: Арбат Live", fuzzy: false,
      fields: [
        { k: "start", t: "when2", label: "Дата и время начала", req: true, ev: true },
        { k: "end", t: "datetime", label: "Окончание", icon: "clock", opt: "Добавить окончание", ev: true },
        { k: "price", t: "price", label: "Стоимость входа", free: "Бесплатно" }] },
    deal: { head: "Какая акция?", name: { ph: "Название: товар или услуга", req: true }, text: { ph: "Подробности для покупателей" }, btn: "Опубликовать акцию",
      loc: "Где действует акция", place: "Название заведения (необязательно)", fuzzy: false,
      fields: [
        { k: "discount", t: "text", label: "Условия", icon: "tag", ph: "−30%, 1+1, 500 ₸", req: true },
        { k: "old", t: "number", label: "Цена без скидки", icon: "money", ph: "₸", max: 10000000, opt: "Указать цены", grp: "price" },
        { k: "new", t: "number", label: "Цена со скидкой", icon: "money", ph: "₸", max: 10000000, grp: "price" },
        { k: "valid", t: "date", label: "Действует до", icon: "cal", req: true }] },
    meetup: { head: "Создайте событие", name: { ph: "Название: футбол, прогулка, концерт", req: true }, text: { ph: "Расскажите подробнее: кого и куда приглашаете" }, btn: "Создать событие", chat: true,
      loc: "Место события", place: "Название места, например: Атакент", fuzzy: true,
      fields: [
        { k: "act", t: "activity", label: "Тип активности", req: true, ev: true },
        { k: "start", t: "when2", label: "Дата и время", req: true, ev: true },
        { k: "cap", t: "limit", label: "Участники", icon: "users", ev: true },
        { k: "price", t: "price", label: "Стоимость участия", free: "Бесплатно", per: "с человека" }] },
    lost: { head: "Что потерялось?", name: { ph: "Что потеряли: рюкзак, ключи, кошка", req: true }, text: { ph: "Где примерно потеряли и как связаться через комментарии. Телефон указывать не обязательно" }, btn: "Сообщить о пропаже",
      loc: "Место пропажи", place: "Ориентир, например: у входа в парк", fuzzy: true,
      fields: [
        { k: "when", t: "datetime", label: "Когда потеряли", icon: "clock" },
        { k: "signs", t: "area", label: "Приметы", ph: "Цвет, размер, особые детали", opt: "Добавить приметы" },
        { k: "reward", t: "text", label: "Вознаграждение", icon: "money", ph: "необязательно", opt: "Указать вознаграждение" }] },
    found: { head: "Что нашли?", name: { ph: "Что нашли: кошелек, ключи, собака", req: true }, text: { ph: "Как владельцу связаться с вами. Не пишите все приметы — пусть владелец назовет их сам" }, btn: "Сообщить о находке", privacy: true,
      loc: "Место находки", place: "Ориентир, например: у остановки", fuzzy: true,
      fields: [
        { k: "when", t: "datetime", label: "Когда нашли", icon: "clock" },
        { k: "signs", t: "area", label: "Приметы", ph: "Только общие: цвет, размер. Уникальные признаки оставьте для проверки владельца", opt: "Добавить приметы" }] },
    ad: { head: "Ваше объявление", name: { ph: "Заголовок: отдам, продам, ищу...", req: true }, text: { ph: "Подробности: состояние, как забрать" }, btn: "Опубликовать объявление",
      loc: "Место", fuzzy: true,
      fields: [{ k: "price", t: "price", label: "Цена", free: "Бесплатно", none: "Не указывать" }, { k: "until", t: "chips", label: "Актуально", def: "7d", opts: [["1d", "1 день"], ["3d", "3 дня"], ["7d", "Неделя"], ["14d", "2 недели"]] }] },
    talk: { head: "О чем хотите рассказать?", name: { ph: "Заголовок", req: false }, text: { ph: "Новость, вопрос, потеря, находка, объявление — пишите как есть", req: true }, btn: "Опубликовать",
      loc: "Место", fuzzy: true, autoLoc: true, fields: [] },
    job: { head: "Работа", name: { ph: "Должность: бариста, курьер, няня", req: true }, text: { ph: "Условия: график, обязанности, как связаться через комментарии", req: true }, btn: "Опубликовать",
      loc: "Где работа", fuzzy: true, autoLoc: true,
      fields: [
        { k: "kind", t: "chips", label: "Что публикуете", req: true, def: "hire", opts: [["hire", "Ищу сотрудника"], ["seek", "Ищу работу"]] },
        { k: "pay", t: "text", label: "Оплата", icon: "money", ph: "например: от 250 000 ₸ или 8 000 ₸ в день", opt: "Указать оплату" },
        { k: "sched", t: "text", label: "График", icon: "clock", ph: "например: 2/2, с 9 до 18", opt: "Указать график" }] }
  };
  // локальная дата для полей datetime-local / date
  const localISO = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  const nowRounded = () => { const d = new Date(); d.setSeconds(0, 0); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5); return d; };
  const cr = { type: null, files: [], loc: null, edit: null, key: null, started: false, v: {}, open: {}, prev: "v-feed", busy: false };
  const val = (k) => ((cr.v[cr.type] || {})[k]);
  const setVal = (k, x) => { (cr.v[cr.type] = cr.v[cr.type] || {})[k] = x; queueDraft(); };
  // дата и время начала из быстрого выбора; локальное время телефона (Алматы), переход через полночь — обычной датой
  function syncStart() {
    const day = val("sDay"), tm = val("sTime"); let date = null;
    if (day === "today" || day === "tomorrow") { const d = new Date(); if (day === "tomorrow") d.setDate(d.getDate() + 1); date = localISO(d).slice(0, 10); }
    else if (day === "other") date = val("sDate");
    setVal("start", date && tm ? date + "T" + tm : null);
  }

  /* ---------- черновик: категория, общие поля, поля категорий, место ---------- */
  const draftKey = () => "near_draft_" + (user ? user.id.slice(0, 12) : "guest");
  function saveDraft() {
    try {
      if (cr.edit) return;
      const d = { type: cr.type, v: cr.v, open: cr.open, name: $("crName").value, text: $("crText").value, place: $("crPlace").value, loc: cr.loc, fuzzy: $("crFuzzy").classList.contains("on"), fzTouched: !!cr.fzTouched, priv: cr.priv || null, t: Date.now() };
      if (d.type || d.name.trim() || d.text.trim()) localStorage.setItem(draftKey(), JSON.stringify(d)); else localStorage.removeItem(draftKey());
    } catch (e) {}
  }
  function queueDraft() { clearTimeout(cr.dt); cr.dt = setTimeout(saveDraft, 400); }
  function clearDraft() { try { localStorage.removeItem(draftKey()); } catch (e) {} }

  /* ---------- категория: сетка до выбора, компактная строка после ---------- */
  const TYPE_SUB = { talk: "Новости, вопросы, потери и находки, объявления", meetup: "Собрать людей: спорт, прогулка, концерт", deal: "Скидки и акции заведений рядом", job: "Вакансии и поиск работы" };
  $("typeGrid").innerHTML = ORDER.map((k) => `<button type="button" data-type="${k}" class="tg-${k}" style="--c:${CATS[k].c}"><i>${CAT_IC[k] || ""}</i><b>${CATS[k].n}</b><small>${TYPE_SUB[k]}</small></button>`).join("");
  $("typeGrid").onclick = async (e) => {
    const b = e.target.closest("[data-type]"); if (!b || cr.edit) return;
    const t = b.dataset.type;
    if (cr.type && t !== cr.type && hasSpecific(cr.type)) {
      if (!(await confirmSheet("Сменить категорию?", "Дата, цены и другие поля категории \"" + CATS[cr.type].n + "\" не перенесутся. Название, описание, фото и место сохранятся.", "Сменить"))) return;
      delete cr.v[cr.type];
    }
    setType(t, true);
  };
  // v16: тип меняется в нижней шторке, форма остается на экране
  async function pickType(t) {
    if (cr.type && t !== cr.type && hasSpecific(cr.type)) {
      if (!(await confirmSheet("Сменить тип?", "Дата, цены и другие поля раздела \"" + CATS[cr.type].n + "\" не перенесутся. Текст, фото и место сохранятся.", "Сменить"))) return;
      delete cr.v[cr.type];
    }
    setType(t, true);
  }
  function typeSheet() {
    openSheet("Тип публикации", `<div class="cat-pick">${ORDER.map((k) => `<button type="button" data-pt="${k}" class="${k === cr.type ? "on" : ""}" style="--c:${CATS[k].c}"><i>${CAT_IC[k] || ""}</i><b>${CATS[k].n}</b><small>${TYPE_SUB[k]}</small></button>`).join("")}</div>`);
    qa("[data-pt]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); if (b.dataset.pt !== cr.type) pickType(b.dataset.pt); }));
  }
  $("crTypeRow").onclick = () => { if (!cr.edit) typeSheet(); };
  // заполнено ли что-то, кроме значений по умолчанию
  // предупреждаем только если пользователь сам что-то заполнил (значения по умолчанию не считаются)
  function hasSpecific(t) { const f = FORM[t], v = cr.v[t] || {}; return f.fields.some((fd) => (fd.t === "when2" ? v.sDay || v.sTime : v[fd.k] != null && v[fd.k] !== "" && v[fd.k] !== fd.def)); }

  function setType(t, byUser) {
    cr.type = t; const f = FORM[t];
    qa("#typeGrid [data-type]").forEach((x) => x.classList.toggle("on", x.dataset.type === t));
    clearErrs();
    $("crTypeBox").classList.toggle("hidden", !!t); $("crForm").classList.toggle("hidden", !t);
    $("crTypeRow").classList.toggle("hidden", !t); $("crTypeRow").classList.toggle("fixed", !!cr.edit);
    if (!t) { $("crTitle").textContent = "Создание"; return; }
    $("crTypeIc").innerHTML = CAT_IC[t] || ""; $("crTypeIc").style.setProperty("--c", CATS[t].c); $("crTypeName").textContent = CATS[t].n;
    $("crTitle").textContent = cr.edit ? "Редактирование" : "Создание";
    $("crHead").textContent = cr.edit ? "Редактирование" : f.head;
    $("crNameBox").classList.toggle("hidden", !!cr.edit || t === "talk");
    $("crName").placeholder = f.name.ph + (f.name.req ? " *" : " (необязательно)");
    $("crText").placeholder = f.text.ph + (f.text.req ? " *" : "");
    $("pubBtn").textContent = cr.edit ? "Сохранить изменения" : f.btn;
    $("crLocT").textContent = f.loc;
    $("crPlaceBox").classList.toggle("hidden", !f.place || !!cr.edit); $("crPlace").placeholder = f.place || "";
    // приватность по умолчанию: приблизительно для потерь, находок, объявлений, обсуждений
    // приватность: при смене категории — значение по умолчанию новой категории, если пользователь сам не менял
    if (byUser && !cr.edit && !cr.fzTouched) $("crFuzzy").classList.toggle("on", !!f.fuzzy);
    const pm = t === "meetup" && !cr.edit; $("crPrivM").classList.toggle("hidden", !pm); $("crFuzzyRow").classList.toggle("hidden", pm);
    if (pm && !cr.priv) cr.priv = "members";
    renderPriv(); fuzzyNote();
    // обсуждение: приблизительное место по текущей геолокации, если она уже разрешена
    if (f.autoLoc && !cr.loc && pos.real) { cr.loc = { lat: pos.lat, lng: pos.lng, how: "here" }; }
    // значения по умолчанию; дата и время начала — ближайшие 5 минут, потеря/находка — сейчас
    f.fields.forEach((fd) => {
      const v = cr.v[t] && cr.v[t][fd.k];
      if (!cr.edit && fd.k === "start" && v && new Date(v) < Date.now()) { Object.assign(cr.v[t], { start: null, sDay: null, sTime: null, sDate: null }); }
      if (cr.v[t] && cr.v[t][fd.k] != null) return;
      const d = fd.def; // даты и время не подставляем: пользователь выбирает сам
      if (d != null) (cr.v[t] = cr.v[t] || {})[fd.k] = d;
    });
    renderDetails(byUser); renderLoc();
    if (byUser) queueDraft();
  }
  const PRIV_HINT = { all: "Точка и название места видны всем в ленте и на карте", members: "Всем видно примерное место. Точное место и название придут участникам в чат события", approx: "Всем виден только район. Точное место обсудите в чате события" };
  function renderPriv() { qa("#crPrivM [data-priv]").forEach((b) => b.classList.toggle("on", b.dataset.priv === cr.priv)); $("crPrivHint").textContent = PRIV_HINT[cr.priv] || ""; }
  $("crPrivM").onclick = (e) => { const b = e.target.closest("[data-priv]"); if (!b) return; cr.priv = b.dataset.priv; renderPriv(); queueDraft(); };
  function fuzzyNote() { $("crFuzzyS").textContent = $("crFuzzy").classList.contains("on") ? "Точка смещается примерно на 200 м" + (cr.type === "meetup" ? ". Точное место напишите в чате события" : "") : "Показывается точная точка"; }

  /* ---------- поля категории ---------- */
  const fmtDT = (v, time = true) => { const d = new Date(v); if (isNaN(d)) return ""; return d.toLocaleString(LOC(), time ? { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "long" }); };
  function fieldHtml(fd) {
    const v = val(fd.k), id = "crf_" + fd.k, req = fd.req ? '<em class="req">*</em>' : "", err = `<div class="ferr" data-ferr="${fd.k}"></div>`;
    const ic = fd.icon ? `<span class="cr-row-ic">${CR_IC[fd.icon] || CR_IC2[fd.icon]}</span>` : "";
    if (fd.t === "chips") return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}${req}</div><div class="cr-chips">${fd.opts.map(([k, n]) => `<button type="button" data-opt="${k}" class="${v === k ? "on" : ""}">${n}</button>`).join("")}</div>${err}</div>`;
    if (fd.t === "activity") return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}${req}</div><div class="cr-chips act-chips">${Object.keys(MEET_N).map((k) => `<button type="button" data-opt="${k}" class="${v === k ? "on" : ""}">${MEET_IC[k]}${MEET_N[k]}</button>`).join("")}</div>${err}</div>`;
    if (fd.t === "when2") {
      // дата: сегодня / завтра / другая; время выбирает пользователь, по умолчанию ничего не ставим
      const day = val("sDay"), tm = val("sTime"), od = val("sDate"), today = localISO(new Date()).slice(0, 10);
      return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}${req}</div>
        <div class="cr-chips" data-day><button type="button" data-d="today" class="${day === "today" ? "on" : ""}">Сегодня</button><button type="button" data-d="tomorrow" class="${day === "tomorrow" ? "on" : ""}">Завтра</button>
          <label class="cr-chipdate${day === "other" ? " on" : ""}">${CR_IC2.cal}<span>${day === "other" && od ? fmtDT(od + "T12:00", false) : "Другая дата"}</span><input type="date" class="cr-native" data-sdate min="${today}" value="${esc(od || "")}"></label></div>
        <label class="cr-row cr-pick cr-time"><span class="cr-row-ic">${CR_IC.clock}</span><span class="cr-row-t"><b>Время начала</b></span><span class="cr-val">${tm || "Выбрать"}</span><span class="cr-chev">${CR_IC.chev}</span><input type="time" class="cr-native" data-stime value="${esc(tm || "")}"></label>${err}</div>`;
    }
    if (fd.t === "price") {
      const paid = v && v !== "free" && v !== "none", sum = paid && v !== "paid" ? String(v) : "";
      const opts = [["free", fd.free || "Бесплатно"], ["paid", "Платно"]].concat(fd.none ? [["none", fd.none]] : []);
      const cur = !v ? (fd.none ? "none" : "free") : paid ? "paid" : v;
      return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}</div><div class="cr-chips">${opts.map(([k, n]) => `<button type="button" data-opt="${k}" class="${cur === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="cr-sum${paid ? "" : " hidden"}"><input id="${id}" type="number" inputmode="numeric" min="1" max="10000000" placeholder="Сумма" value="${esc(sum)}"><span>₸${fd.per ? " " + fd.per : ""}</span></div>${err}</div>`;
    }
    if (fd.t === "limit") {
      // всего участников, включая организатора; на сервер уходит лимит без организатора
      const on = v != null && v !== "", n = on ? +v || 10 : 10;
      return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}</div>
        <div class="cr-chips"><button type="button" data-lim="off" class="${on ? "" : "on"}">Без лимита</button><button type="button" data-lim="on" class="${on ? "on" : ""}">С ограничением</button></div>
        ${on ? `<div class="cr-step"><span class="cr-row-t"><b>Всего участников</b><span>Включая организатора</span></span><button type="button" data-step="-1" aria-label="Меньше">−</button><input id="${id}" type="number" inputmode="numeric" min="2" max="1000" value="${n}"><button type="button" data-step="1" aria-label="Больше">+</button></div>
          <div class="cr-hint">После создания будет доступно ${n - 1} ${plural(n - 1, "свободное место", "свободных места", "свободных мест")}</div>` : ""}${err}</div>`;
    }
    if (fd.t === "area") return `<div class="cr-fld" data-f="${fd.k}"><div class="cr-flbl">${fd.label}</div><textarea id="${id}" class="cr-area" maxlength="300" placeholder="${esc(fd.ph || "")}">${esc(v || "")}</textarea>${err}</div>`;
    if (fd.t === "datetime" || fd.t === "date") {
      // строка со значением; прозрачное поле поверх открывает системный выбор даты
      const past = cr.type === "lost" || cr.type === "found", now = localISO(new Date()), dOnly = fd.t === "date";
      const lim = cr.edit ? "" : past ? ` max="${dOnly ? now.slice(0, 10) : now}"` : ` min="${dOnly ? now.slice(0, 10) : now}"`;
      return `<div class="cr-fld" data-f="${fd.k}"><label class="cr-row cr-pick">${ic}<span class="cr-row-t"><b>${fd.label}${req}</b></span><span class="cr-val">${v ? fmtDT(v, !dOnly) : "Выбрать"}</span><span class="cr-chev">${CR_IC.chev}</span>
        <input id="${id}" class="cr-native" type="${dOnly ? "date" : "datetime-local"}"${lim} value="${esc(v || "")}"></label>${err}</div>`;
    }
    const type = fd.t === "number" ? "number" : "text";
    const extra = fd.t === "number" ? ` inputmode="numeric" min="1" max="${fd.max || 10000}"` : ' maxlength="60"';
    return `<div class="cr-fld" data-f="${fd.k}"><label class="cr-row cr-in">${ic}<span class="cr-row-t"><b>${fd.label}${req}</b></span><input id="${id}" type="${type}"${extra} placeholder="${esc(fd.ph || "")}" value="${esc(v || "")}"></label>${err}</div>`;
  }
  function renderDetails(animate) {
    const box = $("crDetails"), f = FORM[cr.type];
    if (!f) { box.innerHTML = ""; return; }
    const fields = f.fields.filter((fd) => !cr.edit || fd.ev);
    // необязательные поля прячем за "+ ...", пока их не открыли или в них нет значения
    const isOpen = (fd) => { const g = fd.grp || fd.k, open = cr.open[cr.type + ":" + g]; return open || fields.some((x) => (x.grp || x.k) === g && val(x.k) != null && val(x.k) !== ""); };
    let html = "", shownOpt = new Set();
    fields.forEach((fd) => {
      const g = fd.grp || fd.k, optField = fields.find((x) => (x.grp || x.k) === g && x.opt);
      if (optField && !isOpen(fd)) { if (!shownOpt.has(g)) { shownOpt.add(g); html += `<button type="button" class="cr-add" data-crshow="${g}">${CR_IC2.plus}${optField.opt}</button>`; } return; }
      html += fieldHtml(fd);
    });
    html += f.privacy ? `<div class="cr-note warn">${CR_IC2.info}<div><b>Не раскрывайте личные данные</b><span>Не публикуйте номера документов, банковских карт, ИИН и фото с ними. Владелец должен сам назвать уникальные приметы.</span></div></div>` : "";
    html += f.chat && !cr.edit ? `<div class="cr-line">${CR_IC2.chatS}Чат события создастся автоматически</div>` : "";
    box.innerHTML = html;
    box.classList.toggle("hidden", !html);
    if (animate) { box.classList.remove("cr-anim"); void box.offsetWidth; box.classList.add("cr-anim"); }
  }
  $("crDetails").addEventListener("click", (e) => {
    const op = e.target.closest("[data-crshow]");
    if (op) { cr.open[cr.type + ":" + op.dataset.crshow] = true; renderDetails(false); queueDraft(); return; }
    const lim = e.target.closest("[data-lim]");
    if (lim) { const k = lim.closest("[data-f]").dataset.f; setVal(k, lim.dataset.lim === "on" ? +(val(k) || 10) || 10 : null); fieldErr(k, ""); renderDetails(false); return; }
    const st = e.target.closest("[data-step]");
    if (st) { const k = st.closest("[data-f]").dataset.f; setVal(k, Math.max(2, Math.min(1000, (+val(k) || 10) + +st.dataset.step))); fieldErr(k, ""); renderDetails(false); return; }
    const dd = e.target.closest("[data-d]");
    if (dd) { setVal("sDay", dd.dataset.d); syncStart(); fieldErr("start", ""); renderDetails(false); return; }
    const b = e.target.closest("[data-opt]"); if (!b) return;
    const fw = b.closest("[data-f]"), k = fw.dataset.f, fd = FORM[cr.type].fields.find((x) => x.k === k);
    qa("[data-opt]", fw).forEach((x) => x.classList.toggle("on", x === b));
    if (fd.t === "price") {
      const paid = b.dataset.opt === "paid", box = fw.querySelector(".cr-sum");
      box.classList.toggle("hidden", !paid);
      if (paid) { const inp = box.querySelector("input"); setVal(k, inp.value ? +inp.value : "paid"); setTimeout(() => inp.focus(), 50); } else setVal(k, b.dataset.opt);
    } else setVal(k, b.dataset.opt);
    fieldErr(k, "");
  });
  $("crDetails").addEventListener("input", (e) => {
    const inp = e.target.closest("input,textarea"); if (!inp) return;
    if (inp.hasAttribute("data-sdate")) { setVal("sDate", inp.value); setVal("sDay", inp.value ? "other" : null); syncStart(); fieldErr("start", ""); renderDetails(false); return; }
    if (inp.hasAttribute("data-stime")) { setVal("sTime", inp.value); syncStart(); fieldErr("start", ""); renderDetails(false); return; }
    const fw = inp.closest("[data-f]"), k = fw.dataset.f, fd = FORM[cr.type].fields.find((x) => x.k === k);
    setVal(k, fd.t === "price" ? (inp.value ? +inp.value : "paid") : fd.t === "limit" ? (inp.value ? +inp.value : 10) : inp.value);
    if (fd.t === "limit") { const h = fw.querySelector(".cr-hint"), n = +inp.value || 0; if (h) h.textContent = n >= 2 ? `После создания будет доступно ${n - 1} ${plural(n - 1, "свободное место", "свободных места", "свободных мест")}` : ""; }
    if (inp.classList.contains("cr-native")) { const out = fw.querySelector(".cr-val"); if (out) out.textContent = inp.value ? fmtDT(inp.value, fd.t !== "date") : "Выбрать"; }
    fieldErr(k, "");
  });

  /* ---------- ошибки под полями ---------- */
  function fieldErr(k, m) {
    const el = document.querySelector(`#v-create [data-ferr="${k}"]`); if (!el) return;
    el.textContent = m; el.classList.toggle("on", !!m);
    const w = el.closest(".cr-fld, #crTypeBox, #crLocBlock"); if (w) w.classList.toggle("bad", !!m);
  }
  function clearErrs() { qa("#v-create .ferr").forEach((x) => { x.textContent = ""; x.classList.remove("on"); }); qa("#v-create .bad").forEach((x) => x.classList.remove("bad")); $("crErr").classList.remove("on"); }
  function crError(m) { $("crErr").textContent = m; $("crErr").classList.add("on"); $("crErr").scrollIntoView({ block: "center", behavior: "smooth" }); }

  /* ---------- открыть форму ---------- */
  function openCreate({ type, edit } = {}) {
    if (upJob && !edit) { if (upJob.err) { go("v-create"); return; } toast("Подождите, предыдущая публикация еще загружается"); return; }
    cr.files.forEach((f) => f._url && URL.revokeObjectURL(f._url));
    cr.files = []; cr.fmt = "orig"; cr.fsel = 0; cr.edit = edit || null; $("crProg").textContent = "";
    if (cr.key && cr.started && !edit) api.abandonDraft && api.abandonDraft(cr.key).catch(() => {});
    cr.key = edit ? null : N.rid() + N.rid(); cr.started = false;
    cr.v = {}; cr.open = {}; cr.loc = null; cr.had = edit ? (edit.media || []).length : 0; cr.fzTouched = false; cr.priv = null;
    $("crName").value = ""; $("crText").value = edit ? edit.text : ""; $("crPlace").value = "";
    $("crLocBlock").classList.toggle("hidden", !!edit);
    $("crFootNote").textContent = edit ? "Новые фото пройдут проверку и появятся в публикации" : "Публикация появится в ленте и на карте";
    let t = edit ? edit.category : type || null;
    if (edit && edit.event) {
      const st = localISO(edit.event.starts_at);
      cr.v[t] = { start: st, sDay: "other", sDate: st.slice(0, 10), sTime: st.slice(11, 16), cap: edit.event.capacity ? (t === "meetup" ? edit.event.capacity + 1 : edit.event.capacity) : null, act: edit.event.meet_cat || null };
      if (edit.event.ends_at) cr.v[t].end = localISO(edit.event.ends_at);
    }
    let dr = null; if (!edit) { try { dr = JSON.parse(localStorage.getItem(draftKey()) || "null"); } catch (e) {} }
    if (dr && Date.now() - dr.t < 7 * 86400e3 && (!type || type === dr.type)) {
      cr.v = dr.v || {}; cr.open = dr.open || {}; t = t || dr.type; cr.loc = dr.loc || null;
      // черновик прошлой версии хранил название и описание по категориям — берем строку для нужной категории
      const pick = (x) => (typeof x === "string" ? x : x && typeof x === "object" ? x[t] || "" : "");
      $("crName").value = pick(dr.name); $("crText").value = pick(dr.text); $("crPlace").value = pick(dr.place);
      $("crFuzzy").classList.toggle("on", dr.fuzzy !== false); cr.fzTouched = !!dr.fzTouched; cr.priv = dr.priv || null;
      if (dr.type || dr.name || dr.text) toast("Восстановлен черновик");
    } else if (t && FORM[t]) $("crFuzzy").classList.toggle("on", !!FORM[t].fuzzy);
    $("crCount").textContent = $("crText").value.length;
    if (!edit && (LEGACY_TALK.includes(t) || t === "event")) t = t === "event" ? "meetup" : "talk";
    if (!edit && !t) t = "talk"; // по умолчанию сразу форма "Обсуждения", тип меняется в шторке
    setType(t, false);
    renderMedia();
    if (edit) go("v-create"); else { const c = cur(); if (c !== "v-create" && c !== "v-auth") cr.prev = TABS.includes(c) ? c : "v-feed"; hist = []; go("v-create", false); }
    $("v-create").scrollTop = 0;
  }
  $("crClose").onclick = () => { saveDraft(); if (cr.edit) back(); else go(cr.prev || "v-feed", false); };
  $("crMore").onclick = () => {
    openSheet("Публикация", `<button class="opt-row" data-crx="clear">Очистить форму<span>›</span></button><button class="opt-row" data-crx="rules">Правила публикаций<span>›</span></button>`);
    qa("[data-crx]", $("bsList")).forEach((b) => (b.onclick = () => {
      closeSheet();
      if (b.dataset.crx === "rules") return showRules();
      clearDraft(); cr.v = {}; cr.open = {}; cr.loc = null; $("crName").value = ""; $("crText").value = ""; $("crPlace").value = ""; $("crCount").textContent = "0";
      cr.files.forEach((f) => f._url && URL.revokeObjectURL(f._url)); cr.files = []; renderMedia(); setType(null, false); toast("Форма очищена");
    }));
  };
  $("crText").oninput = () => { $("crCount").textContent = $("crText").value.length; fieldErr("text", ""); queueDraft(); };
  $("crName").oninput = () => { fieldErr("name", ""); queueDraft(); };
  $("crPlace").oninput = () => { fieldErr("place", ""); queueDraft(); };
  $("addGallery").onclick = () => $("fileGallery").click();
  $("addCamera").onclick = () => $("fileCamera").click();
  $("addVideo").onclick = () => $("fileVideo").click();
  function addFiles(list) {
    const max = (CFG.MAX_FILES || 5) - (cr.edit ? cr.had || 0 : 0);
    for (const f of list) {
      if (cr.files.length >= max) { toast(`Можно добавить не больше ${max} файлов`); break; }
      try {
        const kind = N.validateFile(f); f._url = URL.createObjectURL(f); cr.files.push(f);
        if (kind === "image") { const im = new Image(); im.onload = () => { f._iw = im.naturalWidth; f._ih = im.naturalHeight; applyFmt(); renderFmt(); }; im.src = f._url; }
        if (kind === "video") {
          // проверяем видео сразу, до публикации: формат, длительность, обложка
          f._state = "check";
          N.probeVideo(f).then((m) => {
            f._meta = m; f._state = "ok";
            try { const sv = JSON.parse(localStorage.getItem("near_vedit_" + [f.name, f.size, f.lastModified].join(":")) || "null"); if (sv) f._edit = sv; } catch (e) {}
            if (m.duration > 30.05 && !f._edit) { f._edit = { start: 0, end: 30, cover: 0, rotate: 0, aspect: "orig", mute: false }; toast("Видео длиннее 30 секунд: взяли первые 30. Нажмите ✂, чтобы выбрать фрагмент"); }
            renderMedia();
          })
            .catch((er) => { cr.files = cr.files.filter((x) => x !== f); URL.revokeObjectURL(f._url); renderMedia(); crError(er.message); });
        }
      } catch (e) { toast(e.message); }
    }
    renderMedia();
  }
  ["fileGallery", "fileCamera", "fileVideo"].forEach((id) => ($(id).onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; }));
  function renderMedia() {
    const row = $("mediaRow"); row.innerHTML = "";
    if (cr.edit) (cr.edit.media || []).forEach((m) => { const d = document.createElement("div"); d.className = "m-prev had"; d.style.backgroundImage = `url('${(m.thumb || m.url || "").replace(/'/g, "")}')`; if (m.type === "video") d.innerHTML = "<i>▶</i>"; row.appendChild(d); });
    cr.files.forEach((f, i) => {
      const d = document.createElement("div"); d.className = "m-prev";
      if (/^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name)) d.innerHTML = `<video src="${f._url}#t=0.3" muted playsinline preload="metadata"></video><i>${f._state === "check" ? '<span class="mini-spin"></span>' : f._meta ? "▶ " + fmtDur(f._meta.duration) : "🎬"}</i>`;
      else d.style.backgroundImage = `url('${f._url}')`;
      d.insertAdjacentHTML("beforeend", `<button type="button" data-rm="${i}" aria-label="Убрать">✕</button>`);
      if (f._meta) d.insertAdjacentHTML("beforeend", `<button type="button" class="m-edit" data-ved="${i}" aria-label="Редактировать видео">✂ ${f._edit && f._edit.end ? fmtDur(editLen(f)) : "Изменить"}</button>`);
      row.appendChild(d);
    });
    row.classList.toggle("empty", !cr.files.length && !(cr.edit && cr.had));
    qa(".m-prev", row).forEach((d, i) => { const k = i - (cr.edit ? (cr.edit.media || []).length : 0); if (k >= 0 && cr.files[k] && isImgFile(cr.files[k])) { d.dataset.fsel = k; d.classList.toggle("sel", k === cr.fsel); } });
    applyFmt(); renderFmt();
  }
  /* формат фото как в Instagram: превью ровно в том кадре, в котором фото будет в ленте.
     Формат один на публикацию (все фото в галерее одного размера), кадр каждого фото можно сдвинуть пальцем.
     Обрезка делается на устройстве перед загрузкой — в ленте будет то же, что в превью. */
  const FMTS = [["orig", "Оригинал"], ["1:1", "1:1"], ["4:5", "4:5"], ["16:9", "16:9"]];
  const isImgFile = (f) => !(/^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name));
  const clampR = (r) => Math.max(0.5625, Math.min(1.25, r));
  function postRatio() {
    if (cr.edit && (cr.edit.media || []).length) { const m = cr.edit.media[0]; return m.w && m.h ? clampR(m.h / m.w) : 1; }   // к готовой галерее — в ее формате
    const f0 = cr.files[0]; if (!f0) return 1;
    const fm = cr.fmt || "orig";
    if (fm === "1:1") return 1; if (fm === "4:5") return 1.25; if (fm === "16:9") return 0.5625;
    if (isImgFile(f0)) return f0._iw ? clampR(f0._ih / f0._iw) : 1;
    const m = f0._meta || {}; return m.w && m.h ? clampR(m.h / m.w) : 1.25;
  }
  function applyFmt() {
    const R = postRatio();
    const fm = cr.fmt || "orig";
    // v16.9: "Оригинал" никогда не обрезает фото — в ленте оно показывается целиком (вытянутое — на размытом фоне)
    cr.files.forEach((f) => { if (!isImgFile(f)) return; const c = (f._edit && f._edit.crop) || f._fc || {}; if (f._edit && f._edit.crop) f._fc = f._edit.crop; f._edit = { ...(f._edit || {}), aspect: fm, crop: fm === "orig" ? null : { r: +R.toFixed(4), fx: c.fx == null ? 0.5 : c.fx, fy: c.fy == null ? 0.5 : c.fy } }; });
  }
  function renderFmt() {
    const box = $("crFmt"), imgs = cr.files.map((f, i) => [f, i]).filter(([f]) => isImgFile(f));
    if (!imgs.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    if (!imgs.some(([, i]) => i === cr.fsel)) cr.fsel = imgs[0][1];
    const f = cr.files[cr.fsel], R = postRatio(), fm = cr.fmt || "orig", orig = fm === "orig" && !(cr.edit && (cr.edit.media || []).length), c = (f._edit && f._edit.crop) || { fx: 0.5, fy: 0.5 };
    const fr = f._iw ? f._ih / f._iw : R, fits = Math.abs(fr - R) / R < 0.03;
    box.classList.remove("hidden");
    box.innerHTML = `<div class="crf-h"><b>Как будет в ленте</b><div class="crf-seg${cr.edit && (cr.edit.media || []).length ? " hidden" : ""}" role="radiogroup" aria-label="Формат фото">${FMTS.map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === fm}" class="${k === fm ? "on" : ""}" data-fmt="${k}">${t}</button>`).join("")}</div></div>
      <div class="crf-box${orig ? " fit" : ""}" id="crfBox" style="aspect-ratio:1/${R.toFixed(4)}">${orig && !fits ? `<i class="gs-bg" style="background-image:url('${f._url}')"></i>` : ""}<img src="${f._url}" alt="" draggable="false" style="object-position:${(c.fx * 100).toFixed(1)}% ${(c.fy * 100).toFixed(1)}%">${orig ? "" : '<i class="crf-grid"></i><button type="button" class="crf-hint">Нажмите, чтобы сдвинуть кадр</button>'}</div>
      <small class="crf-note">${orig ? (fits ? "Фото выйдет целиком, без обрезки" : "Фото выйдет целиком, по краям будет размытый фон. Чтобы заполнить кадр, выберите " + (fr > 1.25 ? "4:5" : "1:1")) : "Нажмите на фото и перетащите, чтобы выбрать кадр"}${imgs.length > 1 ? ` · фото ${imgs.findIndex(([, i]) => i === cr.fsel) + 1} из ${imgs.length}, нажмите на миниатюру, чтобы выбрать другое` : ""}</small>`;
    const b = $("crfBox"), img = b.querySelector("img");
    // v16.9: кадр двигается только после нажатия на фото — при прокрутке формы фото случайно не сдвигается
    let s0 = null, act = false;
    const setAct = (v) => { act = v; b.classList.toggle("act", v); const h = b.querySelector(".crf-hint"); if (h) h.textContent = v ? "Готово" : "Нажмите, чтобы сдвинуть кадр"; if (!v) queueDraft(); };
    const offAct = (e) => { if (!document.body.contains(b)) return document.removeEventListener("pointerdown", offAct, true); if (act && !b.contains(e.target)) setAct(false); };
    document.addEventListener("pointerdown", offAct, true);
    b.onpointerdown = (e) => {
      if (!f._iw || orig) return;
      if (e.target.closest(".crf-hint")) { e.stopPropagation(); if (act) { setAct(false); s0 = null; return; } }
      if (!act) { s0 = { tap: true, x: e.clientX, y: e.clientY }; return; }
      b.setPointerCapture(e.pointerId); s0 = { x: e.clientX, y: e.clientY, fx: c.fx, fy: c.fy }; b.classList.add("drag");
    };
    b.onpointermove = (e) => {
      if (!s0) return;
      if (s0.tap) { if (Math.abs(e.clientX - s0.x) + Math.abs(e.clientY - s0.y) > 8) s0 = null; return; }   // это прокрутка, а не нажатие
      const W = b.clientWidth, H = b.clientHeight, k = Math.max(W / f._iw, H / f._ih), ox = f._iw * k - W, oy = f._ih * k - H;
      if (ox > 1) c.fx = Math.min(1, Math.max(0, s0.fx - (e.clientX - s0.x) / ox));
      if (oy > 1) c.fy = Math.min(1, Math.max(0, s0.fy - (e.clientY - s0.y) / oy));
      img.style.objectPosition = `${(c.fx * 100).toFixed(1)}% ${(c.fy * 100).toFixed(1)}%`;
    };
    b.onpointerup = (e) => { if (!s0) return; const tap = s0.tap; s0 = null; b.classList.remove("drag"); if (tap && e.type === "pointerup") setAct(true); };
    b.onpointercancel = () => { s0 = null; b.classList.remove("drag"); };
    qa("[data-fmt]", box).forEach((x) => (x.onclick = () => { cr.fmt = x.dataset.fmt; applyFmt(); renderFmt(); }));
  }
  $("mediaRow").addEventListener("click", (e) => {
    const sel = e.target.closest("[data-fsel]"); if (sel && !e.target.closest("[data-rm], [data-ved]")) { cr.fsel = +sel.dataset.fsel; renderMedia(); return; }
    const ve = e.target.closest("[data-ved]"); if (ve) { const f = cr.files[+ve.dataset.ved]; return openEditor(f, () => renderMedia()); }
    const b = e.target.closest("[data-rm]"); if (!b) return;
    const f = cr.files.splice(+b.dataset.rm, 1)[0]; if (f && f._url) URL.revokeObjectURL(f._url); renderMedia();
  });

  /* ---------- место публикации (не путать с местом автора) ---------- */
  function nearestDistrict(p) { let best = null, bd = Infinity; DISTRICTS.forEach((d) => { const x = N.dist(p, { lat: d[1], lng: d[2] }); if (x < bd) { bd = x; best = d[0]; } }); return best; }
  function renderLoc() {
    const f = FORM[cr.type]; if (!f) return;
    if (!cr.loc) { $("crLocS").textContent = "Не выбрано"; $("crLocS").classList.add("dim"); $("crLocBtns").classList.remove("hidden"); return; }
    const dist = pos.real && cr.loc.how !== "here" ? N.dist(pos, cr.loc) : null, dn = nearestDistrict(cr.loc);
    const where = cr.loc.addr ? cr.loc.addr : cr.loc.how === "here" ? "Ваше текущее место" : dist != null && dist > 30 ? "Точка на карте · " + fmtDist(dist) + " от вас" : "Точка на карте";
    $("crLocS").textContent = where + (dn ? " · " + dn + " район" : ""); $("crLocS").classList.remove("dim");
    $("crLocBtns").classList.add("hidden");
    fieldErr("loc", "");
  }
  $("crHere").onclick = async () => {
    $("crLocS").textContent = "Определяем...";
    try { const g = await getGeo(true); cr.loc = { lat: g.lat, lng: g.lng, acc: g.acc, how: "here" }; renderLoc(); queueDraft(); }
    catch (e) { toast(e.message + ". Выберите точку на карте"); renderLoc(); }
  };
  const pickFor = () => { pickTitle = FORM[cr.type] ? FORM[cr.type].loc : "Выберите место"; openPicker(cr.loc || pos); };
  $("crPick").onclick = pickFor; $("crPickBtn").onclick = pickFor;
  $("crFuzzy").onclick = () => { $("crFuzzy").classList.toggle("on"); cr.fzTouched = true; fuzzyNote(); queueDraft(); };

  /* ---------- текст публикации: название, строка параметров, описание ---------- */
  const optN = (k, v) => { const fd = FORM[cr.type].fields.find((x) => x.k === k); const o = fd && fd.opts && fd.opts.find((x) => x[0] === v); return o ? o[1] : ""; };
  const priceTx = (v) => (v && v !== "free" && v !== "paid" && v !== "none" ? Number(v).toLocaleString("ru-RU") + " ₸" : v === "free" ? "бесплатно" : "");
  function untilTx(code) {
    const now = new Date(), h = { "1h": 1, "3h": 3, "6h": 6 }[code], dd = { "1d": 1, "3d": 3, "7d": 7, "14d": 14 }[code];
    if (h) return "до " + new Date(now.getTime() + h * 3600e3).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    if (code === "day") return "до конца дня";
    if (dd) return "до " + fmtDT(new Date(now.getTime() + dd * 86400e3), false);
    return "";
  }
  function compose() {
    const t = cr.type, f = FORM[t], name = $("crName").value.trim(), desc = $("crText").value.trim(), place = $("crPlace").value.trim(), meta = [], L = [];
    if (cr.edit) return desc;
    const hm = (d) => d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    if (t === "incident") {
      // заголовок — тип или короткое название; время и срок — отдельной строкой
      L.push(name || optN("kind", val("kind")));
      const back = { now: 0, "30m": 30, "1h": 60 }[val("when")];
      if (back != null) meta.push("Когда: " + (back ? "около " : "в ") + hm(new Date(Date.now() - back * 60e3))); else if (val("when") === "today") meta.push("Когда: сегодня, раньше " + hm(new Date()));
      const u = untilTx(val("until")); if (u) meta.push("Актуально " + u);
    } else if (name) L.push(name);
    // у встречи название места публикуем, только если точное место видно всем
    if (place && f.place && !(t === "meetup" && cr.priv !== "all")) meta.push((t === "lost" || t === "found" ? "Где: " : "Место: ") + place);
    if (t === "event" || t === "meetup") { const p = priceTx(val("price")); if (p) meta.push("Стоимость: " + p + (t === "meetup" && p !== "бесплатно" ? " с человека" : "")); }
    if (t === "deal") {
      if (val("discount")) meta.push("Скидка: " + String(val("discount")).trim());
      const o = +val("old") || 0, n = +val("new") || 0, rub = (x) => x.toLocaleString("ru-RU") + " ₸";
      if (o && n) meta.push(`Цена: ${rub(o)} → ${rub(n)}`); else if (n) meta.push("Цена: " + rub(n));
      if (val("valid")) meta.push("Действует до " + fmtDT(val("valid"), false));
    }
    if ((t === "lost" || t === "found") && val("when")) meta.push("Когда: " + fmtDT(val("when")));
    if (t === "job") {
      L.length = 0; L.push((val("kind") === "seek" ? "Ищу работу: " : "Вакансия: ") + (name || ""));
      if (val("pay") && String(val("pay")).trim()) meta.push("Оплата: " + String(val("pay")).trim());
      if (val("sched") && String(val("sched")).trim()) meta.push("График: " + String(val("sched")).trim());
    }
    if (t === "ad") { const pr = val("price"); if (pr && pr !== "none") meta.push("Цена: " + (priceTx(pr) || "бесплатно")); const u = untilTx(val("until")); if (u) meta.push("Актуально " + u); }
    if (meta.length) L.push(meta.join(" · "));
    if ((t === "lost" || t === "found") && val("signs") && String(val("signs")).trim()) L.push("Приметы: " + String(val("signs")).trim());
    if (t === "lost" && val("reward") && String(val("reward")).trim()) L.push("Вознаграждение: " + String(val("reward")).trim());
    if (desc) L.push((L.length ? "\n" : "") + desc);
    return L.join("\n");
  }
  /* ---------- проверка: все ошибки сразу, под своими полями ---------- */
  function validate() {
    clearErrs();
    const t = cr.type, f = FORM[t], errs = [];
    const bad = (k, m) => { errs.push(k); fieldErr(k, m); };
    if (!t) { bad("type", "Выберите тип публикации"); return errs; }
    if (f.name.req && !cr.edit && !$("crName").value.trim()) bad("name", "Заполните название");
    if (f.text.req && !$("crText").value.trim()) bad("text", "Добавьте описание");
    f.fields.filter((fd) => !cr.edit || fd.ev).forEach((fd) => {
      const v = val(fd.k);
      if (fd.t === "when2") {
        if (!val("sDay")) return bad(fd.k, "Выберите дату");
        if (!val("sTime")) return bad(fd.k, "Укажите время начала");
        if (!cr.edit && new Date(v) < Date.now() + 60e3) return bad(fd.k, "Это время уже прошло. Выберите время в будущем");
        return;
      }
      if (fd.req && (v == null || v === "")) return bad(fd.k, fd.t === "activity" ? "Выберите тип активности" : fd.t === "chips" ? "Выберите вариант" : fd.t === "datetime" ? "Укажите дату и время" : fd.t === "date" ? "Укажите дату" : "Заполните поле");
      if (fd.t === "price" && v === "paid") return bad(fd.k, "Укажите сумму или выберите \"" + (fd.free || "Бесплатно") + "\"");
      if (fd.t === "price" && typeof v === "number" && (v < 1 || v > 10000000)) return bad(fd.k, "Проверьте сумму");
      if (fd.t === "limit" && v != null && (+v < 2 || +v > 1000)) return bad(fd.k, "От 2 до 1000 человек, включая вас");
      if (fd.t === "datetime" && v) {
        const d = new Date(v); if (isNaN(d)) return bad(fd.k, "Проверьте дату");
        if (fd.k === "start" && !cr.edit && d < Date.now() - 3600e3) return bad(fd.k, "Это время уже прошло");
        if (fd.k === "end" && val("start") && d <= new Date(val("start"))) return bad(fd.k, "Окончание должно быть позже начала");
        if ((t === "lost" || t === "found") && d > Date.now() + 600e3) return bad(fd.k, "Это время еще не наступило");
      }
      if (fd.t === "date" && v && new Date(v + "T23:59") < Date.now()) return bad(fd.k, "Дата уже прошла");
      if (fd.t === "number" && v !== "" && v != null && (+v < 1 || +v > (fd.max || 10000))) return bad(fd.k, "Проверьте сумму");
    });
    if (t === "deal" && +val("old") && +val("new") && +val("new") >= +val("old")) bad("new", "Цена со скидкой должна быть меньше");
    if (t === "deal" && val("valid")) { const d = new Date(String(val("valid")).slice(0, 10) + "T23:59:00+05:00").getTime(); if (!(d > Date.now()) || d > Date.now() + 60 * 864e5) bad("valid", "Срок акции: от сегодня до 60 дней"); }
    if (!cr.edit && !cr.loc) bad("loc", "Укажите " + f.loc.toLowerCase() + ": \"Я сейчас на месте\" или точку на карте");
    const tx = compose(); if (!errs.length && !tx) bad("text", "Добавьте описание");
    if (tx.length > 1000) bad("text", `Слишком длинно: ${tx.length} из 1000 знаков вместе с полями. Сократите описание`);
    // номера карт (13–19 цифр) и ИИН (12 цифр) в находках и потерях не публикуем
    if ((t === "found" || t === "lost") && /(?:\d[ -]?){12,19}/.test(tx)) bad("text", "Похоже на номер документа, ИИН или карты. Уберите его — владелец назовет данные сам");
    return errs;
  }

  /* ---------- v16.9: фоновая загрузка публикации (карточка сверху ленты) ---------- */
  let upJob = null;
  function upDraw(st, msg, frac) {
    const el = $("upCard"); if (!el || !upJob) return;
    el.classList.remove("hidden", "done", "err", "gone"); if (st !== "run") el.classList.add(st);
    const th = upJob.thumb ? `<span class="up-th" style="background-image:url('${upJob.thumb}')"></span>` : `<span class="up-th ic" style="--c:${upJob.col}">${CAT_IC[upJob.args.category] || ""}</span>`;
    const head = st === "done" ? "✓ Опубликовано" : st === "err" ? "Не удалось опубликовать" : "Публикуем...";
    const sub = st === "err" ? esc(msg || "") : esc(upJob.title.slice(0, 60));
    el.innerHTML = `<div class="up-in">${th}<div class="up-t"><b>${head}</b><small>${sub}</small></div>${st === "err" ? '<div class="up-acts"><button type="button" data-up="edit">Изменить</button><button type="button" class="pri" data-up="retry">Повторить</button></div>' : ""}</div>${st === "err" ? "" : `<div class="up-bar${frac == null && st === "run" ? " ind" : ""}"><i style="width:${st === "done" ? 100 : Math.round(Math.min(1, frac || 0) * 100)}%"></i></div>`}`;
  }
  $("upCard").addEventListener("click", (e) => {
    const b = e.target.closest("[data-up]"); if (!b || !upJob) return;
    if (b.dataset.up === "retry") runUpload();
    else { hist = ["v-feed"]; go("v-create"); }
  });
  async function runUpload() {
    const job = upJob; if (!job) return;
    job.err = false; cr.busy = true; cr.started = true; upDraw("run", "", 0.02);
    try {
      const p = await api.createPost(job.args, (m, frac) => upDraw("run", m, frac));
      cache.set(p.id, p); cr.started = false; cr.key = N.rid() + N.rid();
      const privPlace = job.privPlace;
      if (privPlace && p.event && p.event.chat_id) {
        const txt = "📍 Точное место события: " + [...new Set([privPlace.name, privPlace.addr].filter(Boolean))].join(", ") + (privPlace.name || privPlace.addr ? "\n" : "") + `https://2gis.kz/almaty/geo/${privPlace.lng.toFixed(6)}%2C${privPlace.lat.toFixed(6)}`;
        api.chatSend(p.event.chat_id, txt, N.rid() + N.rid()).catch(() => toast("Не удалось отправить точное место в чат. Напишите его участникам сами"));
      }
      job.args.files.forEach((f) => f._url && URL.revokeObjectURL(f._url)); if (cr.files === job.args.files || cr.files.every((f) => job.args.files.includes(f))) cr.files = [];
      $("crProg").textContent = ""; $("crText").value = ""; $("crName").value = ""; $("crPlace").value = ""; cr.v = {}; cr.open = {}; cr.loc = null; clearDraft();
      Obs.track("post_created", { category: p.category, count: p.media.length }); usefulAction("post");
      const waits = p.status === "draft" || p.media.some((m) => m.state && m.state !== "approved");
      upDraw("done");
      if (waits) toast("⏳ Отправлено. Видео обрабатывается и проверяется — опубликуем, когда все файлы пройдут проверку");
      wide = null; feedDirty = true;
      if (N.dist(pos, p) > R) setRadius(Math.min(10000, Math.max(R, Math.ceil(N.dist(pos, p) / 1000) * 1000)));
      if (mapReady) loadMapPosts(true);
      upJob = null;
      await loadFeed();
      const el = document.querySelector(`#posts .post[data-post="${p.id}"]`); if (el) { el.classList.add("just"); setTimeout(() => el.classList.remove("just"), 2200); }
      setTimeout(() => { const c = $("upCard"); if (!c || upJob) return; c.classList.add("gone"); setTimeout(() => { if (!upJob) c.classList.add("hidden"); }, 260); }, 900);
    } catch (e) {
      if (gateError(e)) { upJob = null; $("upCard").classList.add("hidden"); hist = ["v-feed"]; go("v-create"); return; }
      job.err = true; saveDraft(); upDraw("err", e.message || "Нет соединения");
    } finally { cr.busy = false; }
  }
  /* ---------- публикация ---------- */
  $("pubBtn").onclick = async () => {
    if (cr.busy) return; // повторное нажатие во время отправки
    if (!requireAuth("Войдите, чтобы публиковать")) return;
    const errs = validate();
    if (errs.length) { const first = document.querySelector("#v-create .ferr.on"); if (first) first.closest(".cr-fld, #crTypeBox, #crLocBlock, #crForm").scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    const text = compose(), t = cr.type;
    let event = null;
    if ((t === "event" || t === "meetup") && val("start")) {
      const cap = parseInt(val("cap"), 10) - (t === "meetup" ? 1 : 0); // организатор не входит в лимит на сервере
      event = { starts_at: new Date(val("start")).toISOString(), ends_at: val("end") ? new Date(val("end")).toISOString() : cr.edit && cr.edit.event ? cr.edit.event.ends_at || null : null, capacity: cap > 0 ? cap : null, meet_cat: t === "meetup" ? val("act") || null : null };
    }
    const long = cr.files.find((f) => f._meta && f._meta.duration && editLen(f) > 30.05);
    if (long) return crError("Видео длиннее 30 секунд. Нажмите ✂ на превью и обрежьте его");
    if (cr.files.some((f) => f._state === "check")) return crError("Подождите, проверяем видео...");
    if (N.hasBad(text)) toast("🤬 Грубые слова будут скрыты звездочками");
    const btn = $("pubBtn"); btn.disabled = true; cr.busy = true;
    const prog = (m, frac) => { $("crProg").innerHTML = `<div>${esc(m)}</div>${frac != null ? `<div class="pbar"><i style="width:${Math.round(Math.min(1, frac) * 100)}%"></i></div>` : ""}`; };
    try {
      // v16.8: срок акции и тип объявления о работе — отдельными полями (для правил актуальности)
      const vRaw = t === "deal" ? val("valid") : null;
      const validUntil = vRaw ? (/T/.test(vRaw) ? new Date(vRaw).toISOString() : vRaw + "T23:59:00+05:00") : null;
      const jobKind = t === "job" ? (val("kind") === "seek" ? "seek" : "hire") : null;
      if (cr.edit) {
        let np = await api.updatePost(cr.edit.id, { text, category: t, event, ...(t === "deal" ? { validUntil } : {}), ...(jobKind ? { jobKind } : {}) });
        if (cr.files.length) { np = await api.addMedia(cr.edit.id, cr.files, cr.files.map((f) => f._edit || {}), prog); cr.files.forEach((f) => f._url && URL.revokeObjectURL(f._url)); cr.files = []; $("crProg").textContent = ""; }
        cache.set(np.id, np); toast("✓ Изменения сохранены"); feedDirty = true; wide = null; if (mapReady) loadMapPosts(true);
        hist.pop(); openPostId = np.id; go("sv-post", false); openPost(np.id);
        return;
      }
      const { lat, lng } = cr.loc, exact = t === "meetup" ? cr.priv === "all" : !$("crFuzzy").classList.contains("on");
      const privPlace = t === "meetup" && cr.priv === "members" ? { lat, lng, name: $("crPlace").value.trim(), addr: cr.loc.addr || "" } : null;
      // v16.9: как в Instagram — сразу в ленту, загрузка идет карточкой сверху ленты
      const files = cr.files.slice(), f0 = files.find(isImgFile);
      upJob = { args: { category: t, text, lat, lng, files, edits: files.map((f) => f._edit || {}), event, exact, clientKey: cr.key, validUntil, jobKind }, privPlace, thumb: f0 ? f0._url : null, col: (CATS[t] || CATS.talk).c, title: pcParse({ text, category: t }).title || "" };
      feedCat = "all"; renderModeBar(); hist = ["v-feed"]; go("v-feed", false); const fv = $("v-feed"); if (fv) fv.scrollTo({ top: 0 });
      btn.disabled = false; runUpload();
      return;
    } catch (e) { if (gateError(e)) { $("crProg").textContent = ""; return; } crError(e.message + (cr.started ? " · Нажмите кнопку еще раз — загрузка продолжится без дублей. Введенные данные сохранены" : "")); $("crProg").textContent = ""; saveDraft(); }
    finally { btn.disabled = false; cr.busy = false; }
  };

/* ===== 45-editor.js ===== */
  /* =====================================================
     РЕДАКТОР ВИДЕО: обрезка, обложка, поворот, пропорции, без звука, возврат оригинала.
     Оригинал не меняется: параметры уходят на сервер, где их применяет FFmpeg worker.
     ===================================================== */
  const ASPECTS = [["orig", "Оригинал"], ["9:16", "9:16"], ["1:1", "1:1"], ["4:5", "4:5"]];
  const editLen = (f) => { const d = (f._meta && f._meta.duration) || 0, e = f._edit || {}; return Math.max(0, (e.end || d) - (e.start || 0)); };
  const edKey = (f) => "near_vedit_" + [f.name, f.size, f.lastModified].join(":");
  function openEditor(f, onDone) {
    const dur = (f._meta && f._meta.duration) || 0;
    let saved = null; try { saved = JSON.parse(localStorage.getItem(edKey(f)) || "null"); } catch (e) {}
    const st = { start: 0, end: Math.min(dur, 30), cover: 0, rotate: 0, aspect: "orig", mute: false, ...(f._edit || saved || {}) };
    let mode = "trim";
    const o = document.createElement("div"); o.className = "ved"; o.id = "ved"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Редактирование видео");
    o.innerHTML = `<div class="ved-top"><button class="ved-x" aria-label="Закрыть без сохранения">✕</button><b>Редактирование</b><button class="ved-done lnk">Готово</button></div>
      <div class="ved-stage"><div class="ved-frame"><video src="${f._url}" playsinline muted preload="auto"></video></div><button class="ved-play" aria-label="Воспроизвести">▶</button></div>
      <div class="ved-time"><span class="ved-pt">0:00</span> / <span class="ved-len"></span></div>
      <div class="ved-tl" aria-label="Таймлайн: перетащите края, чтобы обрезать"><div class="ved-thumbs"></div><div class="ved-sel"><b class="h l" role="slider" aria-label="Начало" tabindex="0"></b><b class="h r" role="slider" aria-label="Конец" tabindex="0"></b></div><i class="ved-ph"></i><i class="ved-cv" title="Обложка"></i>
        <div class="ved-scale"><span>0:00</span><span>${fmtDur(dur)}</span></div></div>
      <div class="ved-tools"><button data-m="trim" class="on">✂<span>Обрезать</span></button><button data-m="cover">🖼<span>Обложка</span></button><button data-m="sound">🔊<span>Звук</span></button><button data-m="format">⬚<span>Формат</span></button><button data-m="rotate">⟳<span>Поворот</span></button></div>
      <div class="ved-hint"></div>
      <div class="ved-btns"><button class="btn btn-ghost" id="vedReset">Вернуть оригинал</button><button class="btn btn-main" id="vedSave">Сохранить видео</button></div>`;
    document.body.appendChild(o); requestAnimationFrame(() => o.classList.add("on"));
    const v = o.querySelector("video"), tl = o.querySelector(".ved-tl"), sel = o.querySelector(".ved-sel"), ph = o.querySelector(".ved-ph"), cv = o.querySelector(".ved-cv"), hint = o.querySelector(".ved-hint");
    const pct = (t) => (dur ? (t / dur) * 100 : 0);
    const draw = () => {
      sel.style.left = pct(st.start) + "%"; sel.style.width = pct(st.end - st.start) + "%"; cv.style.left = pct(st.cover) + "%";
      const len = st.end - st.start; o.querySelector(".ved-len").textContent = fmtDur(len);
      o.querySelector(".ved-len").classList.toggle("bad", len > 30.05);
      const fr = o.querySelector(".ved-frame"); fr.dataset.aspect = st.aspect; fr.style.setProperty("--rot", st.rotate + "deg");
      v.muted = true; o.querySelector('[data-m="sound"] span').textContent = st.mute ? "Без звука" : "Звук"; o.querySelector('[data-m="sound"]').classList.toggle("off", st.mute);
      o.querySelector('[data-m="format"] span').textContent = (ASPECTS.find((a) => a[0] === st.aspect) || ASPECTS[0])[1];
      hint.textContent = mode === "cover" ? "Передвиньте кадр на таймлайне — он станет обложкой" : len > 30.05 ? "Итоговое видео — не длиннее 30 секунд" : "Перетащите края, чтобы выбрать фрагмент";
    };
    // миниатюры таймлайна (без загрузки на сервер)
    (async () => {
      const th = o.querySelector(".ved-thumbs"), n = 8, tv = document.createElement("video"); tv.src = f._url; tv.muted = true; tv.playsInline = true; tv.preload = "auto";
      await new Promise((r) => { tv.onloadeddata = r; tv.onerror = r; setTimeout(r, 4000); });
      for (let i = 0; i < n && o.isConnected; i++) {
        await new Promise((r) => { tv.onseeked = r; tv.currentTime = (dur * (i + 0.5)) / n; setTimeout(r, 1500); });
        try { const c = document.createElement("canvas"); c.width = 80; c.height = 80; const k = Math.max(80 / tv.videoWidth, 80 / tv.videoHeight); c.getContext("2d").drawImage(tv, (80 - tv.videoWidth * k) / 2, (80 - tv.videoHeight * k) / 2, tv.videoWidth * k, tv.videoHeight * k); th.insertAdjacentHTML("beforeend", `<img src="${c.toDataURL("image/jpeg", 0.6)}" alt="">`); } catch (e) { th.insertAdjacentHTML("beforeend", "<i></i>"); }
      }
    })();
    v.addEventListener("timeupdate", () => {
      ph.style.left = pct(v.currentTime) + "%"; o.querySelector(".ved-pt").textContent = fmtDur(Math.max(0, v.currentTime - st.start));
      if (v.currentTime >= st.end - 0.05) { v.currentTime = st.start; }
    });
    const playBtn = o.querySelector(".ved-play");
    playBtn.onclick = () => { if (v.paused) { if (v.currentTime < st.start || v.currentTime > st.end) v.currentTime = st.start; v.play(); playBtn.classList.add("hide"); } else { v.pause(); playBtn.classList.remove("hide"); } };
    v.onclick = () => playBtn.click();
    const tAt = (x) => { const r = tl.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * dur; };
    let drag = null;
    tl.addEventListener("pointerdown", (e) => {
      tl.setPointerCapture(e.pointerId); const t = tAt(e.clientX);
      if (mode === "cover") drag = "cover";
      else drag = e.target.classList.contains("l") ? "l" : e.target.classList.contains("r") ? "r" : Math.abs(t - st.start) < Math.abs(t - st.end) ? "l" : "r";
      move(e);
    });
    const move = (e) => {
      if (!drag) return; const t = tAt(e.clientX);
      if (drag === "cover") { st.cover = Math.max(st.start, Math.min(st.end, t)); v.currentTime = st.cover; }
      else if (drag === "l") { st.start = Math.max(0, Math.min(t, st.end - 0.5)); if (st.end - st.start > 30) st.end = st.start + 30; v.currentTime = st.start; }
      else { st.end = Math.min(dur, Math.max(t, st.start + 0.5)); if (st.end - st.start > 30) st.start = st.end - 30; v.currentTime = st.end - 0.1; }
      if (st.cover < st.start || st.cover > st.end) st.cover = st.start;
      draw();
    };
    tl.addEventListener("pointermove", move);
    tl.addEventListener("pointerup", () => (drag = null)); tl.addEventListener("pointercancel", () => (drag = null));
    qa(".h", sel).forEach((h) => h.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 0.5 : e.key === "ArrowLeft" ? -0.5 : 0; if (!d) return; e.preventDefault();
      if (h.classList.contains("l")) st.start = Math.max(0, Math.min(st.start + d, st.end - 0.5)); else st.end = Math.min(dur, Math.max(st.end + d, st.start + 0.5)); draw();
    }));
    o.querySelector(".ved-tools").onclick = (e) => {
      const b = e.target.closest("[data-m]"); if (!b) return; const m = b.dataset.m;
      if (m === "trim" || m === "cover") { mode = m; qa(".ved-tools [data-m]", o).forEach((x) => x.classList.toggle("on", x.dataset.m === m)); }
      if (m === "sound") st.mute = !st.mute;
      if (m === "format") { const i = ASPECTS.findIndex((a) => a[0] === st.aspect); st.aspect = ASPECTS[(i + 1) % ASPECTS.length][0]; }
      if (m === "rotate") st.rotate = (st.rotate + 90) % 360;
      draw();
    };
    const close = () => { v.pause(); o.classList.remove("on"); setTimeout(() => o.remove(), 200); };
    o.querySelector(".ved-x").onclick = close;
    $("vedReset").onclick = () => { Object.assign(st, { start: 0, end: Math.min(dur, 30), cover: 0, rotate: 0, aspect: "orig", mute: false }); draw(); toast("Вернули оригинал"); };
    const save = () => {
      if (st.end - st.start > 30.05) return toast("Итоговое видео — не длиннее 30 секунд");
      f._edit = { start: +st.start.toFixed(2), end: +st.end.toFixed(2), cover: +st.cover.toFixed(2), rotate: st.rotate, aspect: st.aspect, mute: st.mute };
      try { localStorage.setItem(edKey(f), JSON.stringify(f._edit)); } catch (e) {}   // параметры — в черновике
      close(); onDone && onDone(); toast("✂ Изменения сохранены в черновике");
    };
    $("vedSave").onclick = save; o.querySelector(".ved-done").onclick = save;
    draw();
  }

/* ===== 46-stats.js ===== */
  /* =====================================================
     v16.7: СТАТИСТИКА ПУБЛИКАЦИИ (NEAR Insights) — видит только автор
     просмотры, уникальные зрители, реакции, график по дням и источники за 7 или 30 дней
     ===================================================== */
  let stPost = null, stDays = 7;
  const ST_IC = {
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    ppl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.9.7 3 2.5 3.5 5.2"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.5-5.6A8.5 8.5 0 1 1 21 12z"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
  };
  const nfmt = (n) => Number(n || 0).toLocaleString("ru-RU");
  // окно статистики: "half" — быстрый просмотр, "full" — во весь экран; свайп вниз закрывает
  let ssState = null;
  function ssSet(st) {
    const sh = $("statSheet"), bk = $("ssBack");
    if (!st) {
      sh.classList.remove("ss-half", "ss-full", "dragging"); sh.style.translate = ""; bk.classList.remove("on"); ssState = null;
      setTimeout(() => { if (!ssState) { sh.hidden = true; bk.hidden = true; } }, 260);
      document.body.classList.remove("ss-open"); return;
    }
    sh.hidden = false; bk.hidden = false; document.body.classList.add("ss-open");
    requestAnimationFrame(() => { sh.classList.toggle("ss-half", st === "half"); sh.classList.toggle("ss-full", st === "full"); bk.classList.add("on"); });
    ssState = st; if (st === "full") requestAnimationFrame(drawChart);
  }
  async function openStats(id) {
    stPost = id; if (!ssState) { stDays = 7; ssSet("half"); }
    $("stBody").innerHTML = '<div class="spin"></div>';
    try { const d = await api.postInsights(id, stDays); if (stPost === id) renderStats(d); }
    catch (e) { $("stBody").innerHTML = `<div class="empty"><b>Статистика не загрузилась</b>${esc(e.message)}</div>`; }
  }
  const closeStats = () => ssSet(null);
  $("ssClose").onclick = closeStats; $("ssBack").onclick = closeStats;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ssState) closeStats(); });
  // перетаскивание: за ручку/заголовок всегда, за содержимое — когда оно прокручено к началу
  (function () {
    const sh = $("statSheet"), body = $("stBody"); let y0 = null, dy = 0, fromBody = false;
    sh.addEventListener("touchstart", (e) => {
      if (e.target.closest(".st-plot, .st-per")) return;          // график и переключатель не тянут окно
      fromBody = !!e.target.closest(".ss-body");
      if (fromBody && body.scrollTop > 0) return;
      y0 = e.touches[0].clientY; dy = 0;
    }, { passive: true });
    sh.addEventListener("touchmove", (e) => {
      if (y0 == null) return; dy = e.touches[0].clientY - y0;
      if (fromBody && dy < 0 && ssState === "full") { y0 = null; return; }   // в полном виде вверх — обычная прокрутка
      if (Math.abs(dy) > 6) { sh.classList.add("dragging"); sh.style.translate = `0 ${Math.max(dy, ssState === "half" ? -120 : 0)}px`; if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    sh.addEventListener("touchend", () => {
      if (y0 == null) return; y0 = null; sh.classList.remove("dragging"); sh.style.translate = "";
      if (dy > 90) ssSet(ssState === "full" ? "half" : null);
      else if (dy < -50 && ssState === "half") ssSet("full");
    });
    $("ssTitle").parentElement.addEventListener("click", (e) => { if (!e.target.closest(".ss-x") && ssState === "half") ssSet("full"); });
  })();
  // v16.7: точный график — прямые отрезки между днями, шкала значений, выбор дня касанием или ползунком
  const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const MON_G = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const dayOf = (s) => new Date(s + "T12:00:00");
  const dShort = (s) => { const d = dayOf(s); return d.getDate() + " " + MON[d.getMonth()]; };
  const dLong = (s) => { const d = dayOf(s); return d.getDate() + " " + MON_G[d.getMonth()]; };
  const actsWord = (n) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? "действие" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "действия" : "действий"; };
  const viewsWord = (n) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? "просмотр" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "просмотра" : "просмотров"; };
  // "красивый" шаг шкалы: 1, 2, 2.5, 5 × 10^k
  function niceMax(max) {
    if (max <= 4) return 4;
    const raw = max / 4, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
    return step * 4;
  }
  let stSeries = [], stSel = 0;
  function drawChart() {
    const box = $("stPlot"); if (!box || !stSeries.length) return;
    const W = Math.max(box.clientWidth || 320, 240), H = 170, L = 40, R = 18, T = 10, B = 26, n = stSeries.length;
    const top = niceMax(Math.max(...stSeries.map((x) => x.views)));
    const X = (i) => L + (n > 1 ? (i * (W - L - R)) / (n - 1) : (W - L - R) / 2), Y = (v) => T + (H - T - B) * (1 - v / top);
    const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
    const pts = stSeries.map((x, i) => [X(i), Y(x.views)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    const area = `${line} L${pts[n - 1][0].toFixed(1)},${Y(0)} L${pts[0][0].toFixed(1)},${Y(0)} Z`;
    const step = n <= 7 ? 1 : Math.ceil(n / 5);
    const xl = stSeries.map((x, i) => (i === n - 1 || (!(i % step) && !(n > 7 && n - 1 - i < step * 0.9))) ? `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="${n > 7 && i === 0 ? "start" : n > 7 && i === n - 1 ? "end" : "middle"}">${dShort(x.day)}</text>` : "").join("");
    const sx = X(stSel), sy = Y(stSeries[stSel].views);
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Просмотры по дням">
      <defs><linearGradient id="stGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a855f7" stop-opacity=".38"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" class="st-gl"/><text x="${L - 8}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end" class="st-yl">${nfmt(Math.round(t))}</text>`).join("")}
      <path d="${area}" fill="url(#stGrad)"/>
      <path d="${line}" class="st-line"/>
      <line x1="${sx.toFixed(1)}" x2="${sx.toFixed(1)}" y1="${T}" y2="${Y(0)}" class="st-cur"/>
      ${n <= 31 ? pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${n <= 7 ? 4 : 2.5}" class="st-pt"/>`).join("") : ""}
      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="8" class="st-sel"/>
      <g class="st-xl">${xl}</g></svg>`;
    box._geo = { L, R, W, n };
    const v = stSeries[stSel].views;
    $("stPick").innerHTML = `<span>${dLong(stSeries[stSel].day)}</span><b>${nfmt(v)} ${viewsWord(v)}</b>`;
  }
  function pickAt(clientX) {
    const box = $("stPlot"), g = box && box._geo; if (!g) return;
    const r = box.getBoundingClientRect(), x = clientX - r.left;
    stSel = Math.max(0, Math.min(g.n - 1, Math.round(((x - g.L) / (g.W - g.L - g.R)) * (g.n - 1)))); drawChart();
  }
  function chartHtml(d) {
    stSeries = d.series || [];
    stSel = stSeries.length - 1;   // по умолчанию — сегодня
    return `<div class="st-plot" id="stPlot"></div><div class="st-pick" id="stPick" aria-live="polite"></div>`;
  }
  const MON_G2 = MON_G;
  function rangeLabel(series) {
    if (!series || !series.length) return "";
    const a = dayOf(series[0].day), b = dayOf(series[series.length - 1].day);
    return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MON_G2[b.getMonth()]}` : `${a.getDate()} ${MON_G2[a.getMonth()]} – ${b.getDate()} ${MON_G2[b.getMonth()]}`;
  }
  function renderStats(d) {
    const src = d.sources || {}, sum = Object.values(src).reduce((a, b) => a + (b || 0), 0);
    const SRC = [["feed", "Лента", "#a855f7"], ["map", "Карта", "#3da5ff"], ["profile", "Профиль", "#2bd47d"], ["search", "Поиск", "#ffb020"], ["other", "Другое", "#8b8ba7"]].filter(([k]) => k !== "other" || src.other);
    const pc = (v) => (sum ? Math.round(((v || 0) / sum) * 100) : 0);
    // вовлеченность: (лайки + комментарии + отправки + сохранения) / просмотры за тот же период
    const acts = (d.likes || 0) + (d.comments || 0) + (d.shares || 0) + (d.saves || 0);
    const er = d.views ? ((acts / d.views) * 100).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + "%" : acts ? "—" : "0%";
    const job = d.category === "job", meet = d.joins != null && (d.category === "meetup" || d.category === "event");
    const mini = (ic, col, v, lab) => `<div class="ss-m" style="--c:${col}"><span class="st-ic">${ST_IC[ic]}</span><b>${nfmt(v)}</b><small>${lab}</small></div>`;
    const big = (ic, col, v, lab) => `<div class="ss-b" style="--c:${col}"><span class="st-ic">${ST_IC[ic]}</span><b>${v}</b><small>${lab}</small></div>`;
    const pk = (d.series || []).reduce((a, x) => (x.views > a.views ? x : a), { views: 0 });
    $("stBody").innerHTML = `<div class="ss-in">
      <div class="st-per" role="tablist">${[7, 30].map((n) => `<button type="button" role="tab" data-days="${n}" aria-selected="${d.days === n}" class="${d.days === n ? "on" : ""}">${n} дней</button>`).join("")}</div>
      <div class="st-cap" title="Все показатели — за этот период">${rangeLabel(d.series)}</div>
      <div class="ss-row2">${big("eye", "#a855f7", nfmt(d.views), "Просмотры")}${big("ppl", "#3da5ff", nfmt(d.reach), "Уникальные зрители")}</div>
      <div class="ss-four">${mini("heart", "#ff4d8d", d.likes, "Лайки")}${mini("cmt", "#3da5ff", d.comments, job ? "Отклики" : "Комменты")}${mini("send", "#ffb020", d.shares, "Отправки")}${mini("save", "#2bd47d", d.saves, "Сохранили")}</div>
      <div class="ss-row2">${meet ? big("ppl", "#a63cff", nfmt(d.joins), "Присоединились") : ""}<div class="ss-b ss-er${meet ? "" : " wide"}" style="--c:#ff9a6b" title="(лайки + комментарии + отправки + сохранения) / просмотры"><span class="st-ic">${ST_IC.bolt}</span><b>${er}</b><small>Вовлеченность</small>${d.views ? `<small class="ss-er-n">${nfmt(acts)} ${actsWord(acts)} на ${nfmt(d.views)} ${viewsWord(d.views)}</small>` : '<small class="ss-er-n">появится после первых просмотров</small>'}</div></div>
      <div class="ss-sec"><div class="ss-h"><span>Динамика просмотров</span>${d.views ? `<small>Пик: ${nfmt(pk.views)}</small>` : ""}</div>${d.views ? chartHtml(d) : '<div class="st-empty">Пока нет просмотров за этот период</div>'}</div>
      <div class="ss-sec"><div class="ss-h"><span>Источники просмотров</span></div>${sum ? `<div class="ss-stack">${SRC.map(([k, , c]) => (src[k] ? `<i style="flex:${src[k]};background:${c}"></i>` : "")).join("")}</div>
        <div class="ss-leg">${SRC.map(([k, n, c]) => `<div><span><i style="background:${c}"></i>${n}</span><b>${pc(src[k])}%</b></div>`).join("")}</div>` : '<div class="st-empty">Появятся, когда публикацию начнут смотреть</div>'}</div>
    </div>`;
    if (d.views) {
      requestAnimationFrame(drawChart);
      const plot = $("stPlot");
      plot.addEventListener("pointerdown", (e) => { plot.setPointerCapture(e.pointerId); pickAt(e.clientX); });
      plot.addEventListener("pointermove", (e) => { if (e.buttons) pickAt(e.clientX); });
    }
  }
  window.addEventListener("resize", () => { if (ssState) drawChart(); });
  $("stBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-days]"); if (b && +b.dataset.days !== stDays) { stDays = +b.dataset.days; openStats(stPost); }
  });

/* ===== 50-map.js ===== */
/* =====================================================
     MAP (MapLibre GL + OpenFreeMap: векторная карта, без ключей)
     ===================================================== */
  const ML_VER = "5.24.1", OFM = "https://tiles.openfreemap.org/styles/";
  let mlP = null, map = null, mapReady = false, mapPosts = [], mapT = null, pendingFocus = null, meMarker = null, selId = null;
  let loadedArea = null, reqSeq = 0;
  const htmlMarkers = new Map();
  // карта по умолчанию в теме приложения; кнопка 🌓 запоминает выбор отдельно
  const appTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
  // v15: карта всегда темная, переключателя светлой темы нет
  let mapTheme = "dark"; void appTheme;
  async function syncMapTheme() {
    const want = "dark"; if (want === mapTheme) return;
    mapTheme = want; $("v-map").classList.toggle("light-map", mapTheme === "light");
    if (mapReady) { try { map.setStyle(await mapStyle(mapTheme), { diff: false }); } catch (e) {} }
  }
  function loadML() {
    if (!mlP) mlP = (async () => {
      if (!document.getElementById("mlcss")) { const l = document.createElement("link"); l.id = "mlcss"; l.rel = "stylesheet"; l.href = `https://unpkg.com/maplibre-gl@${ML_VER}/dist/maplibre-gl.css`; document.head.appendChild(l); }
      if (!window.maplibregl) await loadScript(`https://unpkg.com/maplibre-gl@${ML_VER}/dist/maplibre-gl.js`, 20000);
      return window.maplibregl;
    })().catch((e) => { mlP = null; throw e; });
    return mlP;
  }
  // подписи на русском, где есть перевод в OpenStreetMap
  function ruLabels(st) {
    st.layers.forEach((l) => {
      const lay = l.layout || {}; const tf = lay["text-field"];
      if (tf && JSON.stringify(tf).includes("name")) lay["text-field"] = ["coalesce", ["get", "name:ru"], ["get", "name"]];
    });
    return st;
  }
  // фирменная ночная палитра NEAR
  function tuneDark(st) {
    const C = { bg: "#12131c", res: "#161723", water: "#13233d", waterLine: "#1b3152", park: "#132a20", bld: "#1d1f2e", bldLine: "#272a3c",
      minor: "#272b3f", path: "#22263a", major: "#3b405e", motor: "#6a4fa0", casing: "#0c0d14", rail: "#2c2f45", label: "#9aa0bd", place: "#e2e4f3", wlabel: "#5f86bd" };
    st.layers.forEach((l) => {
      const id = l.id, p = (l.paint = l.paint || {});
      if (l.type === "background") p["background-color"] = C.bg;
      else if (id === "water") p["fill-color"] = C.water;
      else if (id === "waterway") p["line-color"] = C.waterLine;
      else if (id === "landuse_residential") { p["fill-color"] = C.res; p["fill-opacity"] = 1; }
      else if (id === "landcover_wood" || id === "landuse_park") { delete p["fill-pattern"]; p["fill-color"] = C.park; p["fill-opacity"] = 0.95; }
      else if (id === "building") { p["fill-color"] = C.bld; p["fill-outline-color"] = C.bldLine; }
      else if (id.startsWith("aeroway")) { if (l.type === "fill") p["fill-color"] = C.bld; else p["line-color"] = C.minor; }
      else if (id.includes("casing")) p["line-color"] = C.casing;
      else if (id.startsWith("highway_motorway")) p["line-color"] = C.motor;
      else if (id.startsWith("highway_major")) p["line-color"] = C.major;
      else if (id === "highway_minor" || id === "road_pier") p["line-color"] = C.minor;
      else if (id === "highway_path") p["line-color"] = C.path;
      else if (id.startsWith("railway")) p["line-color"] = C.rail;
      else if (id.startsWith("boundary")) p["line-color"] = "#3a3d55";
      else if (l.type === "symbol") {
        p["text-color"] = id.startsWith("place") ? C.place : id === "water_name" ? C.wlabel : C.label;
        p["text-halo-color"] = C.bg; p["text-halo-width"] = 1.3;
      }
    });
    return st;
  }
  // v16.9: подробная ночная карта на основе OpenFreeMap Liberty — заведения (значки и названия), названия улиц, номера домов
  function tuneLib(st) {
    const C = { bg: "#12131c", res: "#161723", land: "#181a27", water: "#13233d", waterLine: "#1b3152", park: "#132a20", bld: "#1d1f2e", bldLine: "#2a2d42",
      minor: "#2a2e44", path: "#262a3f", sec: "#353a56", major: "#454b6e", motor: "#6a4fa0", casing: "#0c0d14", rail: "#2c2f45", label: "#a3a9c6", poi: "#c7b8f0", place: "#e2e4f3", wlabel: "#5f86bd" };
    st.layers = st.layers.filter((l) => l.type !== "raster" && l.type !== "fill-extrusion");
    st.layers.forEach((l) => {
      const id = l.id, p = (l.paint = l.paint || {});
      if (l.type === "background") { p["background-color"] = C.bg; return; }
      if (l.type === "fill") {
        delete p["fill-pattern"]; p["fill-opacity"] = 1;
        if (id === "water") p["fill-color"] = C.water;
        else if (id === "building") { p["fill-color"] = C.bld; p["fill-outline-color"] = C.bldLine; }
        else if (/grass|wetland/.test(id)) { p["fill-color"] = "#17201f"; p["fill-opacity"] = 0.9; }   // газоны во дворах — едва заметно, чтобы карта не была зеленой
        else if (/park|wood/.test(id)) { p["fill-color"] = C.park; p["fill-opacity"] = 0.95; }
        else if (id === "landuse_residential") p["fill-color"] = C.res;
        else if (/aeroway/.test(id)) p["fill-color"] = C.bld;
        else if (/road_area/.test(id)) p["fill-color"] = C.path;
        else p["fill-color"] = C.land;
        return;
      }
      if (l.type === "line") {
        delete p["line-pattern"];
        let c = C.minor;
        if (/casing/.test(id)) c = C.casing;
        else if (/waterway/.test(id)) c = C.waterLine;
        else if (/park_outline/.test(id)) c = C.park;
        else if (/boundary/.test(id)) c = "#3a3d55";
        else if (/rail|hatching|cablecar/.test(id)) c = C.rail;
        else if (/motorway/.test(id)) c = C.motor;
        else if (/trunk_primary/.test(id)) c = C.major;
        else if (/secondary_tertiary/.test(id)) c = C.sec;
        else if (/path|pedestrian/.test(id)) c = C.path;
        else if (/aeroway/.test(id)) c = C.minor;
        p["line-color"] = c;
        return;
      }
      if (l.type === "symbol") {
        p["text-color"] = /place|label_city|label_town|label_village|label_other/.test(id) ? C.place : /water/.test(id) ? C.wlabel : /poi|airport/.test(id) ? C.poi : C.label;
        p["text-halo-color"] = C.bg; p["text-halo-width"] = 1.3;
        if (/shield/.test(id)) l.layout = { ...(l.layout || {}), visibility: "none" };
      }
    });
    return st;
  }
  const styleCache = {};
  function mapStyle(theme) {
    const name = theme === "light" ? "liberty" : "dark";
    if (!styleCache[name]) styleCache[name] = fetch(OFM + "liberty").then((r) => { if (!r.ok) throw new Error("Стиль карты недоступен"); return r.json(); })
      .then((st) => (name === "dark" ? tuneLib(ruLabels(st)) : ruLabels(st))).catch((e) => { delete styleCache[name]; throw e; });
    return styleCache[name].then((s) => JSON.parse(JSON.stringify(s)));
  }
  function circlePoly(lat, lng, r, n = 72) {
    const c = [], dLat = r / 111320, dLng = r / (111320 * Math.cos((lat * Math.PI) / 180));
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; c.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]); }
    return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [c] } };
  }
  const radBounds = (r = R) => { const b = N.boundsAround(pos.lat, pos.lng, r); return [[b.w, b.s], [b.e, b.n]]; };
  const MAP_PAD = () => ({ top: 150, bottom: 130, left: 24, right: 24 });
  function fitRadius(anim = true) { if (mapReady) map.fitBounds(radBounds(), { padding: MAP_PAD(), duration: anim ? 600 : 0 }); }

  // v16.4: та же панель разделов, что и в ленте; выбор общий
  function renderMapCats() { $("mapCats").innerHTML = fcatsHtml(); }
  renderMapCats();
  $("mapCats").onclick = (e) => { const b = e.target.closest("[data-fc]"); if (b) onCatTap(b.dataset.fc); };
  $("mapRad").onclick = (e) => { const b = e.target.closest("[data-r]"); if (!b) return; setRadius(+b.dataset.r); feedDirty = true; fitRadius(); };

  function addOverlays() {
    const empty = { type: "FeatureCollection", features: [] };
    if (!map.getSource("radius")) {
      map.addSource("radius", { type: "geojson", data: empty });
      map.addLayer({ id: "radius-fill", type: "fill", source: "radius", paint: { "fill-color": "#ff2e88", "fill-opacity": 0.05 } });
      map.addLayer({ id: "radius-line", type: "line", source: "radius", paint: { "line-color": "#ff2e88", "line-width": 1.6, "line-opacity": 0.75, "line-dasharray": [3, 2] } });
    }
    if (!map.getSource("acc")) {
      map.addSource("acc", { type: "geojson", data: empty });
      map.addLayer({ id: "acc-fill", type: "fill", source: "acc", paint: { "fill-color": "#3da5ff", "fill-opacity": 0.12 } });
      map.addLayer({ id: "acc-line", type: "line", source: "acc", paint: { "line-color": "#3da5ff", "line-width": 1, "line-opacity": 0.5 } });
    }
    // v15: в кластере считаем публикации по категориям — цвет кластера по самой частой
    const CLP = {}; Object.keys(CATS).forEach((k) => (CLP["n_" + k] = ["+", ["case", ["==", ["get", "cat"], k], 1, 0]]));
    if (!map.getSource("posts")) map.addSource("posts", { type: "geojson", data: empty, cluster: true, clusterRadius: 46, clusterMaxZoom: 16, clusterProperties: CLP });
    // тепловая карта активности: отдельный источник без кластеров
    if (!map.getSource("heat")) map.addSource("heat", { type: "geojson", data: empty });
    if (!map.getLayer("heat")) map.addLayer({ id: "heat", type: "heatmap", source: "heat", layout: { visibility: heatOn ? "visible" : "none" }, paint: {
      "heatmap-weight": ["get", "w"], "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 15, 2.2],
      "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 9, 16, 13, 34, 16, 60], "heatmap-opacity": 0.85,
      "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.15, "rgba(110,60,255,.35)", 0.35, "#a63cff", 0.55, "#ff2e88", 0.8, "#ff7a3d", 1, "#ffd23d"] } });
    // невидимый слой: без него MapLibre не строит кластеры для HTML-меток
    if (!map.getLayer("posts-hit")) map.addLayer({ id: "posts-hit", type: "circle", source: "posts", paint: { "circle-radius": 1, "circle-opacity": 0 } });
    drawMe(); setPostsData();
  }
  async function initMap() {
    if (mapReady) { setTimeout(() => { map.resize(); if (pendingFocus) focusPost(pendingFocus); }, 60); return; }
    $("mapMsg").classList.remove("hidden"); $("mapMsg").innerHTML = '<div><div class="spin"></div>Загружаем карту...</div>';
    let style;
    try { await loadML(); style = await mapStyle(mapTheme); }
    catch (e) { $("mapMsg").innerHTML = `<div>🗺️<br>Карта не загрузилась. Проверьте интернет.<br><button class="btn btn-main mt12" id="mapRetry">Повторить</button></div>`; $("mapRetry").onclick = initMap; return; }
    map = new maplibregl.Map({ container: "map", style, bounds: radBounds(), fitBoundsOptions: { padding: MAP_PAD() }, minZoom: 9, maxZoom: 18.5,
      attributionControl: { compact: true }, dragRotate: false, touchPitch: false, pitchWithRotate: false, fadeDuration: 150 });
    map.touchZoomRotate.disableRotation();
    map.on("style.load", addOverlays);
    map.on("load", () => { $("mapMsg").classList.add("hidden"); });
    // MAP-01: при перемещении карта не грузит данные сама — появляется кнопка "Искать здесь"
    // v15.5: запрос только после окончания движения (debounce 400 мс) и только если вышли за загруженную область;
    // предыдущий запрос отменяется (AbortController), устаревший ответ отбрасывается по номеру
    map.on("movestart", () => clearTimeout(mapT));
    map.on("moveend", () => { clearTimeout(mapT); mapT = setTimeout(() => { if (mapMode === "screen" && needsArea()) loadMapPosts(); else updateCount(); if (heatOn) setHeatData(); }, 400); });
    map.on("render", () => { if (map.getSource("posts") && map.isSourceLoaded("posts")) syncMarkers(); });
    map.on("click", (e) => { if (!e.originalEvent.target.closest(".ml-pin,.ml-cl")) hideMapCard(); });
    map.on("error", (e) => console.warn("map", e && e.error));
    const me = document.createElement("div"); me.className = "me-dot";
    meMarker = new maplibregl.Marker({ element: me }).setLngLat([pos.lng, pos.lat]).addTo(map);
    mapReady = true; geoBanner();
    await new Promise((r) => (map.loaded() ? r() : map.once("load", r)));
    NLive.refresh(map);   // v16.10: метки NEAR Live
    await loadMapPosts(true);
    if (pendingFocus) focusPost(pendingFocus);
  }
  $("mapTheme").onclick = async () => {
    mapTheme = mapTheme === "dark" ? "light" : "dark"; try { localStorage.setItem("near_map_theme", mapTheme); } catch (e) {}
    $("v-map").classList.toggle("light-map", mapTheme === "light");
    if (!mapReady) return;
    try { map.setStyle(await mapStyle(mapTheme), { diff: false }); } catch (e) { toast("Не удалось сменить стиль карты"); }
  };
  $("v-map").classList.toggle("light-map", mapTheme === "light");

  function drawMe() {
    geoBanner();
    if (!mapReady || !map.getSource("radius")) return;
    map.getSource("radius").setData(circlePoly(pos.lat, pos.lng, R));
    map.getSource("acc").setData(pos.src === "gps" && pos.acc ? circlePoly(pos.lat, pos.lng, Math.max(pos.acc, 15)) : { type: "FeatureCollection", features: [] });
    meMarker.setLngLat([pos.lng, pos.lat]);
    meMarker.getElement().className = "me-dot" + (pos.src === "gps" ? "" : " approx");
  }
  // индикатор: откуда взято местоположение
  function geoText() {
    if (pos.src === "gps") return pos.acc > 500 ? { k: "warn", t: `📡 GPS неточный: ±${fmtDist(pos.acc)}` } : { k: "ok", t: `📍 GPS · точность ±${fmtDist(Math.max(pos.acc || 0, 5))}` };
    if (pos.src === "district") return { k: "warn", t: `📍 ${pos.name} район · примерно, по центру района` };
    if (pos.src === "place") return { k: "warn", t: `⭐ ${pos.name} · избранное место` };
    return { k: "bad", t: "⚠️ Местоположение не определено — показан центр Алматы" };
  }
  function geoBanner() {
    const g = geoText(), el = $("mapGeo"); // v15: плашка скрыта, данные нужны для подсказки в шапке
    if (el) { el.className = "map-geo hidden " + g.k; el.innerHTML = `<span>${g.t}</span>${pos.src === "gps" ? "" : '<button type="button" id="geoFix">Определить</button>'}`; }
    const pill = $("locBtn"); if (pill) { pill.dataset.src = pos.src; pill.title = g.t.replace(/^\S+\s/, ""); }
    renderModeBar();
    // постоянная подпись: район/GPS, радиус и точность; без GPS — кнопка "Рядом со мной" (разрешение спрашиваем только по нажатию)
    const fl = $("feedLoc");
    if (fl) {
      const where = pos.src === "gps" ? "📍 Рядом с вами" : pos.src === "district" ? `📍 ${pos.name} район` : pos.src === "place" ? `⭐ ${esc(pos.name)}` : "📍 Центр Алматы";
      const acc = pos.src === "gps" ? (pos.acc ? ` · точность ±${fmtDist(Math.max(pos.acc, 5))}` : "") : " · примерно";
      fl.className = "feed-loc " + g.k;
      fl.innerHTML = `<button type="button" class="fl-t" id="feedLocPick" aria-label="Выбрать место">${where} · ${fmtDist(R)}${acc}</button>${pos.src === "gps" ? "" : '<button type="button" class="fl-b" id="feedGeoFix">Рядом со мной</button>'}`;
    }
  }
  document.addEventListener("click", (e) => { if (e.target.closest("#feedLocPick")) $("locBtn").click(); });
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#geoFix,#feedGeoFix")) return;
    if (await useMyLocation()) { wide = null; feedDirty = true; drawMe(); fitRadius(); loadFeed(); toast("📍 " + geoText().t.replace(/^\S+\s/, "")); }
  });

  /* ---------- тепловая карта: где сейчас происходят события ---------- */
  let heatOn = false;
  function heatWeight(p) {
    const h = (Date.now() - new Date(p.created_at)) / 3600e3, fresh = h < 3 ? 1 : h < 24 ? 0.6 : 0.3;
    const imp = p.is_sos ? 2 : p.category === "incident" ? 1.5 : p.event ? 1.3 : 1;
    return Math.min(3, fresh * imp * (1 + Math.min(1, ((p.likes || 0) + (p.comments || 0) * 2 + (p.views || 0) / 50) / 20)));
  }
  function setHeatData() {
    if (!mapReady || !map.getSource("heat")) return;
    map.getSource("heat").setData({ type: "FeatureCollection", features: mapPosts.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: { w: heatWeight(p) } })) });
  }
  function setHeat(on) {
    heatOn = on; $("mapHeat").classList.toggle("on", on); $("v-map").classList.toggle("heat-on", on); $("heatLegend").classList.toggle("hidden", !on);
    if (!mapReady || !map.getLayer("heat")) return;
    map.setLayoutProperty("heat", "visibility", on ? "visible" : "none"); if (on) setHeatData();
    Obs.track("filter_changed", { filter: on ? "map_heat" : "map_pins" });
  }
  $("mapHeat").onclick = () => setHeat(!heatOn);
  $("heatLegend").onclick = () => setHeat(false);

  /* ---------- маршрут в 2ГИС: понятно, что откроется 2ГИС ---------- */
  const R2_MODES = [["pedestrian", "🚶", "Пешком", 4.5], ["bus", "🚌", "На транспорте", 14], ["car", "🚗", "На машине", 24]];
  function routeUrl(p, mode) {
    const from = pos.real ? `${pos.lng.toFixed(6)}%2C${pos.lat.toFixed(6)}` : "";
    return `https://2gis.kz/almaty/directions/tab/${mode}/points/${from}%7C${p.lng.toFixed(6)}%2C${p.lat.toFixed(6)}`;
  }
  function routeSheet(p) {
    const c = CATS[p.category] || CATS.talk, d = D(p), km = d / 1000, approx = !p.exact;
    const eta = (v) => { const m = Math.max(1, Math.round((km * 1.25) / v * 60)); return m < 60 ? m + " мин" : Math.floor(m / 60) + " ч " + (m % 60 ? (m % 60) + " мин" : ""); };
    openSheet("Маршрут", `<div class="r2-head"><span class="r2-logo" aria-hidden="true">2ГИС</span><div><b>Откроется 2ГИС</b><small>приложение или сайт 2gis.kz — NEAR передаст только точку назначения${pos.real ? " и ваше текущее место" : ""}</small></div></div>
      <div class="r2-dest"><span style="--c:${c.c}">${c.e}</span><div><b translate="no">${esc((p.text || c.n).split("\n")[0].slice(0, 60))}</b><small>${pos.real ? "≈ " + fmtDist(d) + " от вас" : "от центра " + (pos.src === "district" ? pos.name + " района" : "Алматы")}${approx ? " · место примерное, ~200 м" : ""}</small></div></div>
      ${R2_MODES.map(([m, e, n, v]) => `<a class="r2-row" href="${routeUrl(p, m)}" target="_blank" rel="noopener" data-r2="${m}"><span class="r2-ic">${e}</span><b>${n}</b><i>${pos.real ? "~" + eta(v) : ""}</i><span class="r2-go">Открыть в 2ГИС ↗</span></a>`).join("")}
      <p class="r2-note">${pos.real ? "Время примерное — точный маршрут построит 2ГИС" : "Включите геолокацию, чтобы 2ГИС построил маршрут от вас"}</p>`);
    qa("[data-r2]", $("bsList")).forEach((a) => (a.onclick = () => { Obs.track("route_2gis", { mode: a.dataset.r2, cat: p.category }); setTimeout(closeSheet, 300); }));
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-route]"); if (!b) return; e.preventDefault(); const p = cache.get(b.dataset.route); if (p) routeSheet(p); });

  function setPostsData() {
    if (!mapReady || !map.getSource("posts")) return;
    map.getSource("posts").setData({ type: "FeatureCollection", features: mapPosts.map((p) => {
      const c = CATS[p.category] || CATS.talk;
      return { type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] },
        properties: { id: p.id, cat: p.category, color: c.c, sos: p.is_sos ? 1 : 0, fresh: Date.now() - new Date(p.created_at) < 3600e3 ? 1 : 0, old: isOld(p) ? 1 : 0, ended: postEnded(p) ? 1 : 0, label: pinLabel(p) } };
    }) });
  }
  function syncMarkers() {
    const feats = map.querySourceFeatures("posts"), seen = new Set();
    for (const f of feats) {
      const pr = f.properties, cl = !!pr.cluster, key = cl ? "c" + pr.cluster_id : "p" + pr.id;
      if (seen.has(key)) continue; seen.add(key);
      let mk = htmlMarkers.get(key);
      if (!mk) {
        const el = document.createElement("button"); el.type = "button";
        if (cl) {
          el.className = "ml-cl"; el.style.setProperty("--s", Math.round(36 + Math.min(24, Math.log2(pr.point_count) * 5)) + "px"); el.textContent = pr.point_count_abbreviated;
          const top = Object.keys(CATS).reduce((b, k) => ((pr["n_" + k] || 0) > (pr["n_" + b] || 0) ? k : b), "talk"); el.style.setProperty("--c", (CATS[top] || CATS.talk).c);
          el.onclick = (ev) => { ev.stopPropagation(); map.getSource("posts").getClusterExpansionZoom(pr.cluster_id).then((z) => map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.3, 18) })).catch(() => {}); };
        } else {
          // завершенное событие — другая форма (квадрат) и подпись, а не только цвет
          el.className = "ml-pin" + (pr.ended ? " ended" : pr.sos ? " sos" : pr.fresh ? " fresh" : pr.old ? " old" : ""); el.style.setProperty("--c", pr.sos ? "#ff3b5c" : pr.color);
          el.innerHTML = `<span>${CAT_IC[pr.sos ? "sos" : pr.cat] || CAT_IC.talk}</span>${pr.ended ? "<em>завершено</em>" : pr.label ? `<em class="t">${esc(pr.label)}</em>` : ""}`; el.setAttribute("aria-label", pr.ended ? "Завершенное событие" : pr.sos ? "SOS" : "Публикация");
          el.onclick = (ev) => { ev.stopPropagation(); const p = cache.get(pr.id); if (p) selectPost(p); };
        }
        mk = new maplibregl.Marker({ element: el, anchor: cl ? "center" : "bottom" }).setLngLat(f.geometry.coordinates).addTo(map);
        htmlMarkers.set(key, mk);
      }
      if (!cl) mk.getElement().classList.toggle("sel", pr.id === selId);
    }
    for (const [k, mk] of htmlMarkers) if (!seen.has(k)) { mk.remove(); htmlMarkers.delete(k); }
  }
  // запрос только при выходе за загруженную область (с запасом 35%) или через 90 сек
  // MAP-01: кто и за какой период (идея "Все / Друзья / Горячее" и "Сегодня / Неделя"); сохраняется для аккаунта
  const MF = { who: "all", period: null };
  // событие закончилось: по времени окончания, если указано, иначе через 3 часа после начала
  const postEnded = (p) => !!(p.event && (p.event.ends_at ? new Date(p.event.ends_at).getTime() : new Date(p.event.starts_at).getTime() + 3 * 3600e3) < Date.now());
  // v15: свежесть. Публикация живет столько, сколько актуальна ее категория (CATS.ttl, часы);
  // события и встречи — до окончания. Старше суток — полупрозрачная метка
  const ageH = (p) => (Date.now() - new Date(p.created_at)) / 3600e3;
  function isAlive(p) {
    // срок из текста ("актуально до 02:30", "действует до 10 декабря") — после него публикация уходит с карты
    if (!p.event && typeof pcParse === "function") { const t = pcParse(p); if (t.untilDate && t.untilDate < Date.now()) return false; }
    if (p.is_sos) return !p.expires_at || new Date(p.expires_at) > Date.now();
    if (p.event) return !postEnded(p);
    if (p.expires_at && new Date(p.expires_at) < Date.now()) return false;
    const c = CATS[p.category]; return !c || !c.ttl || ageH(p) < c.ttl;
  }
  const isOld = (p) => !p.event && !p.is_sos && ageH(p) > 24;
  // подпись под меткой: время события сегодня или "завтра"
  function pinLabel(p) {
    if (!p.event || postEnded(p)) return "";
    const d = new Date(p.event.starts_at), n = new Date(), dd = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / 86400e3);
    if (d < n) return "идет сейчас";
    return dd === 0 ? d.toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" }) : dd === 1 ? "завтра" : "";
  }
  /* шторка "Рядом сейчас": публикации в видимой области, сначала свежие */
  let msOpen = false;
  function sheetRow(p) {
    const c = CATS[p.category] || CATS.talk, first = String(p.text).split("\n")[0], lab = pinLabel(p);
    return `<button class="ms-row${isOld(p) ? " old" : ""}" data-post="${p.id}"><span class="ms-ic" style="--c:${p.is_sos ? "#ff3b5c" : c.c}">${CAT_IC[p.is_sos ? "sos" : p.category] || CAT_IC.talk}</span>
      <span class="ms-tx"><b translate="no">${esc(first)}</b><span>${p.is_sos ? "SOS" : c.n} · ${lab ? lab + " · " : ""}${timeAgo(p.created_at)} · ${fmtDist(D(p))}</span></span>${ageH(p) < 1 && !p.event ? '<i class="ms-new">новое</i>' : ""}</button>`;
  }
  // v16.4: карточки "Рядом с вами" лентой (фото, суть, расстояние)
  function nearCard(p) {
    const c = CATS[p.category] || CATS.talk, x = parsePost(p), cat = p.category === "event" ? "meetup" : p.category;
    const m = (p.media || []).find((y) => (y.type === "image" || y.type === "video") && (!y.state || y.state === "approved") && !shieldFor(y, p.user_id));
    const src = m && (m.type === "video" ? m.poster || m.thumb : m.thumb || m.url);
    let sub = "";
    if (p.event) { const lab = pinLabel(p); sub = lab === "идет сейчас" ? '<i class="nc-live">идет сейчас</i>' : esc(lab ? (lab === "завтра" ? "Завтра, " + new Date(p.event.starts_at).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" }) : "Сегодня, " + lab) : fmtWhen(p.event.starts_at)); }
    else if (cat === "deal") { const pr = dealPrice(p, x); if (pr) sub = `<b class="nc-pr" style="color:${c.c}">${esc(pr.now)}</b>`; }
    else if (cat === "job" && x.meta["Оплата"]) sub = esc(x.meta["Оплата"]);
    else sub = timeAgo(p.created_at);
    return `<button type="button" class="nc" data-post="${p.id}" style="--c:${p.is_sos ? "#ff3b5c" : c.c}"><span class="nc-im">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `<span class="nc-ic">${CAT_IC[p.is_sos ? "sos" : p.category] || CAT_IC.talk}</span>`}</span><span class="nc-t" translate="no">${esc(x.title)}</span><span class="nc-s">${sub}</span><span class="nc-d">${fmtDist(D(p))}</span></button>`;
  }
  function renderSheet() {
    if (!mapReady) return;
    const list = inView().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), n = list.length;
    $("msCnt").textContent = n ? "· " + n : "";
    const fresh = list.filter((p) => ageH(p) < 1).length;
    $("msSub").textContent = !n ? "здесь пока тихо" : fresh ? `${fresh} за последний час` : "";
    // в ленте карточек сначала ближайшие
    const near = list.slice().sort((a, b) => D(a) - D(b)).slice(0, 15);
    $("msCards").innerHTML = n ? near.map(nearCard).join("") : '<div class="ms-empty">Здесь пока тихо. Отдалите карту или опубликуйте первым.</div>';
    $("msList").innerHTML = n ? list.map(sheetRow).join("") : '<div class="ms-empty">В этой части города сейчас ничего не происходит. Отдалите карту или опубликуйте первым.</div>';
  }
  // v16.4: три положения шторки — свернута (только заголовок), карточки, полный список
  let msState = "cards";
  function setSheetState(st) {
    msState = st; msOpen = st === "open";
    const sh = $("mapSheet"); sh.classList.toggle("open", st === "open"); sh.classList.toggle("min", st === "min");
    $("msHead").setAttribute("aria-expanded", st === "open");
    $("v-map").classList.toggle("sheet-open", st === "open"); $("v-map").classList.toggle("sheet-min", st === "min");
    if (st === "open") $("msList").scrollTop = 0;
  }
  function setSheet(open) { setSheetState(open ? "open" : msState === "min" ? "min" : "cards"); }
  $("msHead").onclick = () => setSheetState(msState === "min" ? "cards" : msState === "cards" ? "open" : "cards");
  $("msCards").onclick = (e) => { const b = e.target.closest("[data-post]"); if (!b) return; const p = cache.get(b.dataset.post); if (p && mapReady) focusPost(p); };
  $("msList").onclick = (e) => { const b = e.target.closest("[data-post]"); if (!b) return; const p = cache.get(b.dataset.post); setSheet(false); if (p && mapReady) focusPost(p); };
  // свайп по шторке: вверх — открыть, вниз — закрыть
  (() => { let y0 = null; const h = $("mapSheet");
    h.addEventListener("touchstart", (e) => { if (e.target.closest(".ms-list") && msOpen && $("msList").scrollTop > 0) return; y0 = e.touches[0].clientY; }, { passive: true });
    h.addEventListener("touchend", (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy < -40) setSheetState(msState === "min" ? "cards" : "open"); else if (dy > 40) setSheetState(msState === "open" ? "cards" : "min"); });
  })();
  const isHot = (p) => p.is_sos || (p.category === "incident" && Date.now() - new Date(p.created_at) < 3 * 3600e3) || (p.likes || 0) + (p.comments || 0) * 2 >= 4;
  // v15: фильтры "Все / Друзья / Горячее / период" убраны — на карте все публикации; радиус меняется в шапке
  function loadMapFilters() { MF.who = "all"; MF.period = null; renderMapFlt(); }
  function renderMapFlt() {
    $("mapFlt").innerHTML = [["all", "Все"], ["friends", "Друзья"], ["hot", "🔥 Горячее"]].map(([k, t]) => `<button data-who="${k}" class="${MF.who === k ? "on" : ""}">${t}</button>`).join("")
      + '<span class="sep"></span>' + [[null, "Все время"], ["today", "Сегодня"], ["week", "Неделя"]].map(([k, t]) => `<button data-per="${k || ""}" class="${MF.period === k ? "on" : ""}">${t}</button>`).join("");
  }
  $("mapFlt").onclick = (e) => {
    const w = e.target.closest("[data-who]"), pe = e.target.closest("[data-per]");
    if (w) { if (w.dataset.who === "friends" && !requireAuth("Войдите, чтобы видеть публикации друзей")) return; MF.who = w.dataset.who; }
    else if (pe) MF.period = pe.dataset.per || null; else return;
    prefs.map = { who: MF.who, period: MF.period }; savePrefs(); renderMapFlt(); Obs.track("filter_changed", { filter: "map_" + MF.who, period: MF.period || "all" }); loadMapPosts(true);
  };
  // нужна ли новая выборка для текущей области экрана
  function needsArea() {
    const A = loadedArea; if (!A || A.mode !== "screen") return true;
    const bb = map.getBounds();
    return !(bb.getSouth() >= A.b.s && bb.getNorth() <= A.b.n && bb.getWest() >= A.b.w && bb.getEast() <= A.b.e);
  }
  $("mapHere").onclick = () => { $("mapHere").classList.add("hidden"); loadMapPosts(true); };
  let mapCtrl = null;
  async function loadMapPosts(force) {
    if (!mapReady) return;
    $("mapHere").classList.add("hidden");
    const bb = map.getBounds(), v = { s: bb.getSouth(), n: bb.getNorth(), w: bb.getWest(), e: bb.getEast() };
    const A = loadedArea;
    if (mapMode === "radius") {
      if (!force && A && A.mode === "radius" && A.cat === feedCat && A.r === R && A.lat === pos.lat && Date.now() - A.at < 90000) return updateCount();
    } else if (!force && A && A.mode === "screen" && A.cat === feedCat && A.fm === feedMode && Date.now() - A.at < 90000 && v.s >= A.b.s && v.n <= A.b.n && v.w >= A.b.w && v.e <= A.b.e) return updateCount();
    const dy = (v.n - v.s) * 0.35, dx = (v.e - v.w) * 0.35, b = { s: v.s - dy, n: v.n + dy, w: v.w - dx, e: v.e + dx };
    // устаревший ответ (пользователь уже сдвинул карту) отбрасывается по номеру запроса
    const seq = ++reqSeq; $("mapCount").innerHTML = '<i class="mini-spin"></i> Загружаем...';
    if (mapCtrl) try { mapCtrl.abort(); } catch (e) {}
    mapCtrl = "AbortController" in window ? new AbortController() : null;
    try {
      const ext = { period: MF.period, friends: (MF.who === "friends" || feedMode === "friends") && !!user, signal: mapCtrl && mapCtrl.signal };
      const args = mapMode === "radius" ? { lat: pos.lat, lng: pos.lng, radius: R, category: feedCategory(), limit: 400, ...ext } : { bounds: b, category: feedCategory(), limit: 400, ...ext };
      const list = remember(await api.listPosts(args));
      if (seq !== reqSeq) return;
      loadedArea = { b, cat: feedCat, at: Date.now(), mode: mapMode, r: R, lat: pos.lat, fm: feedMode };
      mapPosts = list.filter((p) => p.status !== "closed" && isAlive(p));
      setPostsData(); updateCount(); if (heatOn) setHeatData();
      if (!$("mapList").classList.contains("hidden")) renderMapList();
    } catch (e) { if (seq === reqSeq && e.name !== "AbortError" && !/abort/i.test(e.message)) $("mapCount").textContent = "Не удалось загрузить: " + e.message; }
  }
  function inView() { if (mapMode === "radius") return mapPosts.slice(); const b = map.getBounds(); return mapPosts.filter((p) => b.contains([p.lng, p.lat])); }
  $("mapMode").onclick = (e) => {
    const b = e.target.closest("[data-mm]"); if (!b) return;
    mapMode = b.dataset.mm; prefs.map_mode = mapMode; savePrefs();
    qa("#mapMode [data-mm]").forEach((x) => x.classList.toggle("on", x === b));
    if (mapReady) { if (mapMode === "radius") fitRadius(); loadMapPosts(true); }
  };
  function updateCount() {
    renderSheet();
    const n = inView().length, where = mapMode === "radius" ? `в радиусе ${fmtDist(R)}` : "на карте";
    $("mapCount").textContent = n ? `${n} ${plural(n, "публикация", "публикации", "публикаций")} ${where}` : `${where[0].toUpperCase() + where.slice(1)} пока пусто — опубликуйте первым`;
  }

  /* =====================================================
     v15: карточка публикации на карте — один компонент для всех категорий.
     Фото справа 96×96 только если оно есть; без фото текст на всю ширину.
     ===================================================== */
  const PC_IC = { x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>', clock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>', heart: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>', cmt: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>', share: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>', eye: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', cal: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>', pin: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>', users: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>', ticket: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v2M13 16v2M13 11v2"/></svg>', money: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>', route: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 22 2l-9 19-2-8z"/></svg>', save: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>', saveOn: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>', tag: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/></svg>', edit: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>', photo: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>' };
  const pcRevealed = new Set(); // фото, которые пользователь согласился посмотреть
  const RU_M = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  // "до 02:30" / "до 10 декабря" / "до конца дня" → дата окончания, считая от времени публикации
  function untilAt(p, s) {
    const c = new Date(p.created_at); let m = s.match(/до\s+(\d{1,2}):(\d{2})/);
    if (m) { const d = new Date(c); d.setHours(+m[1], +m[2], 0, 0); if (d < c) d.setDate(d.getDate() + 1); return d; }
    m = s.match(/до\s+(\d{1,2})\s+([а-яё]+)/i);
    if (m) { const mi = RU_M.indexOf(m[2].toLowerCase()); if (mi < 0) return null; const d = new Date(c.getFullYear(), mi, +m[1], 23, 59); if (d < c) d.setFullYear(d.getFullYear() + 1); return d; }
    if (/до конца дня/i.test(s)) { const d = new Date(c); d.setHours(23, 59, 0, 0); return d; }
    return null;
  }
  const PC_KEYS = ["скидка", "цена", "стоимость", "когда", "где", "место", "приметы", "вознаграждение"];
  // разбор текста публикации (так его собирает форма): заголовок, поля "Ключ: значение", срок и описание
  function pcParse(p) {
    const lines = String(p.text || "").split("\n").map((x) => x.trim()).filter(Boolean), kv = {}, desc = [];
    let until = "", untilDate = null, title = "";
    lines.forEach((line, i) => {
      const free = line.split(" · ").filter((part) => {
        const u = part.match(/^(актуально|действует)\s+(до\s+.+)$/i);
        if (u) { until = u[1][0].toUpperCase() + u[1].slice(1).toLowerCase() + " " + u[2]; untilDate = untilAt(p, u[2]); return false; }
        const k = part.match(/^([А-ЯЁа-яё]+):\s*(.+)$/);
        if (k && PC_KEYS.includes(k[1].toLowerCase())) { kv[k[1].toLowerCase()] = k[2]; return false; }
        return true;
      }).join(" · ");
      if (!free) return;
      if (i === 0) title = free; else desc.push(free);
    });
    return { title: title || (CATS[p.category] || CATS.talk).n, desc: desc.join(" "), until, untilDate, kv };
  }
  const pcPhotos = (p) => (p.media || []).filter((m) => m.type === "image" && (!m.state || m.state === "approved" || (user && user.id === p.user_id)));
  // состояние публикации: идет / завершена (и почему)
  function pcState(p, t) {
    const closed = p.status === "closed", ended = (p.event && postEnded(p)) || (t.untilDate && t.untilDate < Date.now());
    return { closed, ended, done: closed || ended };
  }
  // подписи кнопок и статусов по категориям (таблица 27.3)
  // v16: четыре раздела; старые категории ведут себя как "Обсуждение"
  const PC_TALK = { go: "Обсудить", done: () => "Обсуждение закрыто", close: "Закрыть обсуждение" };
  const PC_CFG = {
    talk: PC_TALK, incident: PC_TALK, lost: PC_TALK, found: PC_TALK, ad: PC_TALK,
    meetup: { go: "Присоединиться", done: () => "Событие завершено" },
    event: { go: "Подробнее", done: () => "Событие прошло" },
    deal: { go: "Посмотреть акцию", done: () => "Акция завершена", close: "Завершить акцию" },
    job: { go: "Откликнуться", done: () => "Вакансия закрыта", close: "Закрыть вакансию", st: ["Актуально", "Закрыто"] }
  };
  const pcLine = (ic, html, cls = "") => `<span class="pc-line ${cls}">${PC_IC[ic]}<span>${html}</span></span>`;
  const rub = (n) => Number(n).toLocaleString("ru-RU") + " ₸";
  function pcInfo(p, t, st, col) {
    const k = p.category, e = p.event, kv = t.kv, dn = nearestDistrict(p), L = [];
    if (k === "incident") { if (kv["когда"]) L.push(pcLine("clock", "Произошло " + esc(kv["когда"]))); if (t.until) L.push(pcLine("clock", esc(t.until), "acc")); }
    if (k === "meetup" && e) {
      L.push(pcLine("cal", `${whenTx(e.starts_at)}${kv["место"] ? " · " + esc(kv["место"]) : dn ? " · " + esc(dn) + " район" : ""}`, "acc"));
      if (kv["стоимость"] && !/бесплатно/i.test(kv["стоимость"])) L.push(pcLine("money", "Стоимость: " + esc(kv["стоимость"])));
      const free = e.capacity ? Math.max(0, e.capacity - e.members) : null, tot = meetTotal(e), cnt = meetCount(e), pct = tot ? Math.min(100, Math.round((cnt / tot) * 100)) : 0;
      L.push(`<div class="pc-box"><div class="pc-box-h">${PC_IC.users}<b>${tot ? `${cnt} из ${tot} ${plural(tot, "участника", "участников", "участников")}` : `${cnt} ${plural(cnt, "участник", "участника", "участников")}`}</b>${free != null ? `<span class="${free ? "" : "full"}">${free ? free + " " + plural(free, "место", "места", "мест") : "мест нет"}</span>` : ""}</div>${tot ? `<i class="pc-bar"><s style="width:${pct}%"></s></i>` : ""}</div>`);
    }
    if (k === "event" && e) {
      const end = e.ends_at ? "–" + new Date(e.ends_at).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" }) : "";
      L.push(pcLine("cal", whenTx(e.starts_at) + end, "acc"));
      if (kv["место"] || dn) L.push(pcLine("pin", (kv["место"] ? esc(kv["место"]) : esc(dn) + " район") + " · " + fmtDist(D(p))));
      const pr = kv["стоимость"]; L.push(`<div class="pc-box">${`<div class="pc-box-h">${PC_IC.ticket}<b>${!pr || /бесплатно/i.test(pr) ? "Вход свободный" : "Вход: " + esc(pr)}</b></div>`}</div>`);
    }
    if (k === "deal") {
      const disc = kv["скидка"], pr = kv["цена"], pm = pr && pr.match(/^(.+?)\s*→\s*(.+)$/);
      if (disc || pr) L.push(`<div class="pc-deal">${pm ? `<s>${esc(pm[1])}</s><b>${esc(pm[2])}</b>` : pr ? `<b>${esc(pr)}</b>` : ""}${disc ? `<em style="--c:${col}">${esc(disc)}</em>` : ""}</div>`);
      if (t.until) L.push(pcLine("tag", esc(t.until), "acc"));
      if (kv["место"]) L.push(pcLine("pin", esc(kv["место"]) + " · " + fmtDist(D(p))));
    }
    if (k === "lost") { if (kv["где"]) L.push(pcLine("pin", "Где: " + esc(kv["где"]))); if (kv["приметы"]) L.push(pcLine("tag", "Приметы: " + esc(kv["приметы"]))); if (kv["когда"]) L.push(pcLine("clock", "Потеряно: " + esc(kv["когда"]))); if (kv["вознаграждение"]) L.push(pcLine("money", "Вознаграждение: " + esc(kv["вознаграждение"]), "acc")); }
    if (k === "found") { if (kv["приметы"]) L.push(pcLine("tag", "Приметы: " + esc(kv["приметы"]))); if (kv["где"]) L.push(pcLine("pin", "Где: " + esc(kv["где"]))); if (kv["когда"]) L.push(pcLine("clock", "Найдено: " + esc(kv["когда"]))); }
    if (k === "ad") { const pr = kv["цена"]; if (pr) L.push(pcLine("money", /бесплатно/i.test(pr) ? "Бесплатно" : esc(pr), "acc")); if (t.until && !st.done) L.push(pcLine("clock", esc(t.until))); }
    if (k === "talk") L.push(pcLine("cmt", `${p.comments || 0} ${plural(p.comments || 0, "комментарий", "комментария", "комментариев")} · ${p.likes || 0} ${plural(p.likes || 0, "реакция", "реакции", "реакций")}`, "acc"));
    return L.join("");
  }
  // главная кнопка и маленькие кнопки справа
  function pcActions(p, t, st) {
    const k = p.category, cfg = PC_CFG[k] || PC_CFG.talk, e = p.event, mine = user && user.id === p.user_id;
    let main = `<button type="button" class="btn btn-main" data-act="open">${cfg.go}</button>`;
    if (st.done) main = `<button type="button" class="btn pc-done" disabled>${cfg.done(st)}</button>`;
    else if (k === "meetup" && e) {
      const host = mine || (user && (e.host_id === user.id || e.cohost_id === user.id));
      main = host ? `<button type="button" class="btn btn-main" data-act="manage">Управлять событием</button>`
        : e.joined ? `<button type="button" class="btn btn-main" data-act="chat">Открыть чат</button>`
        : e.capacity && e.members >= e.capacity ? `<button type="button" class="btn pc-done" disabled>Нет свободных мест</button>`
        : `<button type="button" class="btn btn-main" data-act="join">Присоединиться</button>`;
    } else if (mine) main = `<button type="button" class="btn btn-main" data-act="open">Подробнее</button>`;
    else if (PC_CFG[k] === PC_TALK || k === "job") main = `<button type="button" class="btn btn-main" data-act="comments">${cfg.go}</button>`;
    const side = `<button type="button" class="pc-2gis" data-act="route" aria-label="Маршрут в 2ГИС"><span class="r2-logo sm">2ГИС</span>Маршрут</button>`
      + ((k === "event" || k === "deal" || k === "meetup") ? `<button type="button" class="pc-ib${p.saved ? " on" : ""}" data-act="save" aria-label="${p.saved ? "Сохранено" : "Сохранить"}">${p.saved ? PC_IC.saveOn : PC_IC.save}</button>` : `<button type="button" class="pc-ib" data-act="share" aria-label="Поделиться">${PC_IC.share}</button>`);
    // автор: изменить, добавить фото, закрыть; остальные — подтвердить или сообщить об устранении происшествия
    const links = [];
    if (mine) {
      links.push(`<button type="button" data-act="edit">${PC_IC.edit}Изменить</button>`);
      if (!pcPhotos(p).length) links.push(`<button type="button" data-act="edit">${PC_IC.photo}Добавить фото</button>`);
      if (cfg.close && !(st.ended && !st.closed)) links.push(`<button type="button" data-act="close">${st.closed ? "Вернуть в актуальные" : cfg.close}</button>`);
    } else if (p.is_sos && !st.done && user) {
      links.push(`<button type="button" data-act="confirm">${p.confirmed ? "✓ Вы подтвердили" : "Подтверждаю"} · ${p.confirms || 0}</button><button type="button" data-act="fixed">Уже устранено</button>`);
    }
    return `<div class="pc-acts">${main}${side}</div>${links.length ? `<div class="pc-links">${links.join("")}</div>` : ""}`;
  }
  function postSheetHtml(p) {
    const c = CATS[p.category] || CATS.talk, col = p.is_sos ? "#ff3b5c" : c.c, t = pcParse(p), st = pcState(p, t), ph = pcPhotos(p), m = ph[0], cfg = PC_CFG[p.category] || {};
    const blur = m && shieldFor(m, p.user_id) && !pcRevealed.has(m.id || m.url);
    const media = m ? `<button type="button" class="pc-media${blur ? " blur" : ""}" data-pc-gal aria-label="${blur ? "Показать фото" : "Открыть фото"}">
        <img src="${esc(m.thumb || m.url)}" alt="" decoding="async" loading="lazy" data-pc-img>${blur ? `<span class="pc-veil">${PC_IC.eye}<i>Показать</i></span>` : ""}${ph.length > 1 ? `<span class="pc-more">+${ph.length - 1}</span>` : ""}</button>` : "";
    const status = cfg.st ? `<span class="pc-st${st.done ? " done" : ""}">${cfg.st[st.done ? 1 : 0]}</span>` : st.done ? `<span class="pc-st done">${(cfg.done || (() => "Завершено"))(st)}</span>` : "";
    return `<div class="mc-grab"></div>
      <div class="pc-top"><span class="pc-cat" style="--c:${col}">${CAT_IC[p.is_sos ? "sos" : p.category] || ""}${p.is_sos ? "SOS" : c.n}</span>${status}<span class="pc-meta">${fmtDist(D(p))} · ${timeAgo(p.created_at)}</span><button type="button" class="pc-x" id="mcX" aria-label="Закрыть">${PC_IC.x}</button></div>
      <div class="pc-body${st.done ? " done" : ""}" style="--c:${col}"><div class="pc-tx"><b translate="no">${esc(t.title)}</b>${t.desc ? `<p translate="no">${esc(t.desc)}</p>` : ""}</div>${media}</div>
      ${(() => { const info = pcInfo(p, t, st, col); return info ? `<div class="pc-info" style="--c:${col}">${info}</div>` : ""; })()}
      <div class="pc-foot"><button type="button" class="pc-author" data-user="${p.user_id}">${ava(p.author, col)}<span translate="no">${esc(p.author.nickname || p.author.name)}</span></button><span class="pc-stats"><span>${PC_IC.heart}${p.likes || 0}</span><span>${PC_IC.cmt}${p.comments || 0}</span></span></div>
      ${pcActions(p, t, st)}`;
  }
  function selectPost(p) {
    selId = p.id; syncMarkers();
    const el = $("mapCard"); el.innerHTML = postSheetHtml(p); el.dataset.pid = p.id;
    // фото не загрузилось — карточка становится текстовой
    const img = el.querySelector("[data-pc-img]"); if (img) img.onerror = () => { const b = el.querySelector(".pc-media"); if (b) b.remove(); };
    setSheet(false); el.classList.remove("hidden"); $("v-map").classList.add("carded");
    $("mcX").onclick = (e) => { e.stopPropagation(); hideMapCard(); };
  }
  async function pcGallery(p) {
    const ph = pcPhotos(p), m = ph[0]; if (!m) return;
    if (shieldFor(m, p.user_id) && !pcRevealed.has(m.id || m.url)) {
      if (!(await confirmSheet("Показать фото?", "Фото скрыто: оно может быть неприятным или еще проверяется модератором.", "Показать"))) return;
      ph.forEach((x) => pcRevealed.add(x.id || x.url)); selectPost(p);
    }
    openMediaViewer((p.media || []).filter((x) => x.type === "image" || x.type === "video").map((x) => ({ type: x.type, url: x.url, poster: x.thumb })), 0);
  }
  function hideMapCard() { $("mapCard").classList.add("hidden"); $("v-map").classList.remove("carded"); if (selId) { selId = null; if (mapReady) syncMarkers(); } }
  async function pcRefresh(id) { const np = await api.getPost(id).catch(() => cache.get(id)); if (np) { cache.set(id, np); if (selId === id) selectPost(np); } }
  $("mapCard").onclick = async (e) => {
    const p = cache.get($("mapCard").dataset.pid); let b;
    if (!p) return;
    if (e.target.closest("[data-pc-gal]")) return pcGallery(p);
    if ((b = e.target.closest("[data-act]"))) {
      const a = b.dataset.act;
      if (a === "open") return openPost(p.id);
      if (a === "share") return sharePost(p);
      if (a === "comments") return openComments(p.id);
      if (a === "route") return routeSheet(p);
      if (a === "save") { await doSave(p.id); return pcRefresh(p.id); }
      if (a === "edit") return openCreate({ edit: p });
      if (a === "close") { await toggleClosed(p); return pcRefresh(p.id); }
      if (a === "join") { await doJoin(p.id); return pcRefresh(p.id); }
      if (a === "manage") return meetingSheet(p.id);
      if (a === "chat") { if (p.event && p.event.chat_id) return openConv(p.event.chat_id); chTab = "meet"; hist = []; return go("v-chats", false); }
      if (a === "confirm") { await doConfirm(p.id); return pcRefresh(p.id); }
      if (a === "fixed") {
        if (!requireAuth("Войдите, чтобы ответить")) return;
        try { await api.addComment(p.id, "🟢 Сообщаю: уже устранено"); toast("Спасибо! Автор получит уведомление"); pcRefresh(p.id); }
        catch (er) { toast(er.message); }
        return;
      }
    }
    if ((b = e.target.closest("[data-user]"))) return openUser(b.dataset.user);
  };
  // свайп вниз закрывает карточку
  (() => { let y0 = null; const el = $("mapCard");
    el.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchmove", (e) => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) el.style.transform = `translateY(${dy}px)`; }, { passive: true });
    el.addEventListener("touchend", (e) => { const dy = y0 == null ? 0 : e.changedTouches[0].clientY - y0; el.style.transform = ""; y0 = null; if (dy > 70) hideMapCard(); else if (dy < -60 && el.dataset.pid) openPost(el.dataset.pid); });
  })();
  function focusPost(p) {
    pendingFocus = null; $("mapList").classList.add("hidden"); $("mapListBtn").textContent = "☰";
    map.flyTo({ center: [p.lng, p.lat], zoom: 16.3, offset: [0, -60], duration: 700 });
    if (!mapPosts.some((x) => x.id === p.id) && p.status !== "closed") { mapPosts.push(p); setPostsData(); }
    selectPost(p);
  }
  $("mapZoomIn").onclick = () => { if (mapReady) map.zoomIn({ duration: 250 }); };
  $("mapZoomOut").onclick = () => { if (mapReady) map.zoomOut({ duration: 250 }); };
  $("mapLocate").onclick = async () => { if (await useMyLocation()) { feedDirty = true; wide = null; drawMe(); fitRadius(); } else fitRadius(); };
  $("mapListBtn").onclick = () => { const l = $("mapList"); l.classList.toggle("hidden"); $("mapListBtn").textContent = l.classList.contains("hidden") ? "☰" : "🗺"; if (!l.classList.contains("hidden")) renderMapList(); };
  function rowPost(p) {
    const c = CATS[p.category] || CATS.talk, m = p.media[0];
    return `<button class="row-post" data-post="${p.id}"><span class="th" style="${m && m.type === "image" ? `background-image:url('${esc(m.url)}')` : `background:${c.c}33`}">${m && m.type === "image" ? "" : c.e}</span><div><b>${esc(p.text)}</b><span>${c.e} ${c.n} · ${fmtDist(D(p))} · ${timeAgo(p.created_at)}${p.status === "closed" ? " · закрыто" : ""}</span></div></button>`;
  }
  function renderMapList() {
    const list = (mapReady ? inView() : mapPosts).sort((a, b) => D(a) - D(b));
    $("mapList").innerHTML = '<div class="lbl">На карте, по расстоянию</div>' + (list.length ? list.map(rowPost).join("") : '<div class="empty"><b>Пусто</b>В видимой области нет публикаций. Отдалите карту или смените категорию.</div>');
  }
  $("mapList").onclick = (e) => { const b = e.target.closest("[data-post]"); if (b) openPost(b.dataset.post); };

  /* =====================================================
     выбор места: карта NEAR, метка в центре, поиск, адрес
     ===================================================== */
  let pick = null, pickTitle = "Выберите место", pickOkAllowed = false, pickRevT = null, pickSeq = 0, pickName = "";
  const GEO = "https://nominatim.openstreetmap.org/";
  const geoCache = new Map();
  // адрес по точке (OpenStreetMap); без адреса — район
  async function reverseAddr(lat, lng) {
    const key = lat.toFixed(4) + "," + lng.toFixed(4);
    if (geoCache.has(key)) return geoCache.get(key);
    try {
      const r = await fetch(`${GEO}reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=ru`, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error();
      const j = await r.json(), a = j.address || {};
      const street = [a.road || a.pedestrian || a.footway, a.house_number].filter(Boolean).join(", ");
      const res = { name: j.name && j.name !== a.road ? j.name : "", street };
      geoCache.set(key, res); return res;
    } catch (e) { return null; }
  }
  function pickSetAddr(c, name, street) {
    const dn = nearestDistrict({ lat: c.lat, lng: c.lng }), d = pos.real ? N.dist(pos, { lat: c.lat, lng: c.lng }) : null;
    $("pickAddr").textContent = name || street || (dn ? dn + " район" : "Алматы");
    $("pickHint").textContent = [name && street ? street : "", dn ? dn + " район, Алматы" : "Алматы", d != null ? fmtDist(d) + " от вас" : ""].filter(Boolean).join(" · ");
  }
  function pickMoved() {
    const c = pick.getCenter(); pickOkAllowed = true; $("pickOk").disabled = false;
    pickSetAddr(c, pickName, ""); clearTimeout(pickRevT);
    const seq = ++pickSeq;
    pickRevT = setTimeout(async () => { const r = await reverseAddr(c.lat, c.lng); if (seq !== pickSeq || !r) return; pickSetAddr(c, pickName || r.name, r.street); pick._addr = { name: pickName || r.name, street: r.street }; }, 600);
  }
  async function openPicker(center) {
    go("sv-pick");
    $("pickTitle").textContent = pickTitle; pickTitle = "Выберите место";
    $("pickQ").value = ""; $("pickRes").classList.add("hidden"); $("pickQx").classList.add("hidden"); pickName = "";
    // уже выбранная точка или ваша реальная геолокация — можно подтвердить сразу; центр города — нет
    const has = !!(cr.loc) || pos.real;
    pickOkAllowed = has; $("pickOk").disabled = !has;
    $("pickAddr").textContent = has ? "…" : "Выберите точку"; $("pickHint").textContent = has ? "" : "Передвиньте карту или найдите адрес";
    let style;
    try { await loadML(); style = await mapStyle(mapTheme); } catch (e) { toast("Карта не загрузилась. Проверьте интернет и попробуйте еще раз"); back(); return; }
    const start = cr.loc || center;
    if (!pick) {
      pick = new maplibregl.Map({ container: "pickMap", style, center: [start.lng, start.lat], zoom: 16, minZoom: 9, dragRotate: false, touchPitch: false, attributionControl: { compact: true } });
      pick.touchZoomRotate.disableRotation();
      pick.on("dragstart", () => { pickName = ""; });
      pick.on("moveend", (e) => { if (e.originalEvent || e.byUser) pickMoved(); });
    } else pick.jumpTo({ center: [start.lng, start.lat], zoom: 16 });
    setTimeout(() => pick.resize(), 80);
    if (has) { const c = { lat: start.lat, lng: start.lng }; if (cr.loc && cr.loc.addr) { $("pickAddr").textContent = cr.loc.addr; pickSetAddr(c, cr.loc.addr, ""); } else { pickSetAddr(c, "", ""); reverseAddr(c.lat, c.lng).then((r) => r && pickSetAddr(c, r.name, r.street)); } }
  }
  /* v16.9: поиск мест — Photon (ищет по началу слова: "Шымбу" → Шымбулак) + Nominatim как запасной; Алматы и горы вокруг */
  const PH_BBOX = "76.55,42.95,77.35,43.55";
  const PH_KIND = { amenity: "Заведение", shop: "Магазин", tourism: "Туризм", leisure: "Отдых", aerialway: "Канатная дорога", highway: "Улица", building: "Здание", place: "Район", landuse: "Место", natural: "Природа", railway: "Станция", office: "Офис" };
  const kzRu = (t) => (t || "").replace(/ ауданы$/, " район").replace(/ көшесі$/, "").replace(/ даңғылы$/, " проспект");
  async function geoSearch(q, c) {
    const lat = (c && c.lat) || 43.238, lng = (c && c.lng) || 76.945, out = [], seen = new Set();
    const add = (x) => { const k = x.name.toLowerCase() + "|" + x.lat.toFixed(3) + "," + x.lng.toFixed(3); if (seen.has(k)) return; seen.add(k); out.push(x); };
    const ph = fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lat=${lat}&lon=${lng}&bbox=${PH_BBOX}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const nm = fetch(`${GEO}search?format=jsonv2&q=${encodeURIComponent(q)}&limit=6&accept-language=ru&viewbox=76.55,43.55,77.35,42.95&bounded=1&addressdetails=1`, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [a, b] = await Promise.all([ph, nm]);
    if (!a && !b) throw new Error("geo");
    ((a && a.features) || []).forEach((f) => {
      const pr = f.properties || {}, [x, y] = f.geometry.coordinates;
      const nm2 = pr.name || [pr.street, pr.housenumber].filter(Boolean).join(", "); if (!nm2) return;
      const street = pr.name && pr.street ? [kzRu(pr.street), pr.housenumber].filter(Boolean).join(", ") : "";
      if (pr.city && !/Алматы|Almaty/i.test(pr.city) && pr.osm_key === "highway") return;   // улицы других городов (Каскелен и т. п.) не показываем
      if (pr.osm_key === "highway") { const k = "st|" + nm2.toLowerCase() + "|" + (pr.district || ""); if (seen.has(k)) return; seen.add(k); }   // одна улица — одна строка, а не каждый ее отрезок
      add({ name: nm2, sub: [PH_KIND[pr.osm_key] && pr.osm_key !== "highway" ? PH_KIND[pr.osm_key] : "", street, kzRu(pr.district)].filter(Boolean).join(" · "), lat: y, lng: x, big: !!pr.extent && Math.abs(pr.extent[2] - pr.extent[0]) > 0.01 });
    });
    (b || []).forEach((x) => {
      const ad = x.address || {}, nm2 = x.name || [ad.road, ad.house_number].filter(Boolean).join(", ") || x.display_name.split(",")[0];
      add({ name: nm2, sub: [ad.road && nm2 !== ad.road ? [ad.road, ad.house_number].filter(Boolean).join(", ") : "", ad.suburb || ad.city_district || ""].filter(Boolean).join(" · "), lat: +x.lat, lng: +x.lon, big: x.boundingbox && Math.abs(x.boundingbox[3] - x.boundingbox[2]) > 0.01 });
    });
    // сначала то, что начинается с запроса
    const ql = q.toLowerCase();
    return out.sort((u, v) => (v.name.toLowerCase().startsWith(ql) ? 1 : 0) - (u.name.toLowerCase().startsWith(ql) ? 1 : 0)).slice(0, 8);
  }
  // поиск адреса и заведений в Алматы
  let pickQT = null;
  $("pickQ").oninput = () => {
    const q = $("pickQ").value.trim(); $("pickQx").classList.toggle("hidden", !q); clearTimeout(pickQT);
    if (q.length < 2) { $("pickRes").classList.add("hidden"); return; }
    pickQT = setTimeout(async () => {
      $("pickRes").classList.remove("hidden"); $("pickRes").innerHTML = '<div class="pk-msg">Ищем...</div>';
      try {
        const list = await geoSearch(q, pick ? pick.getCenter() : pos);
        if ($("pickQ").value.trim() !== q) return;
        $("pickRes").innerHTML = list.length ? list.map((x, i) => `<button type="button" data-i="${i}"><b>${esc(x.name)}</b><span>${esc(x.sub || "Алматы")}</span></button>`).join("") : '<div class="pk-msg">Ничего не нашли. Попробуйте другое название или передвиньте карту к нужному месту</div>';
        $("pickRes")._list = list;
      } catch (e) { $("pickRes").innerHTML = '<div class="pk-msg">Поиск сейчас недоступен. Выберите место на карте</div>'; }
    }, 350);
  };
  $("pickQ").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = $("pickRes").querySelector("[data-i]"); if (b) b.click(); } });
  $("pickQx").onclick = () => { $("pickQ").value = ""; $("pickQx").classList.add("hidden"); $("pickRes").classList.add("hidden"); };
  $("pickRes").onclick = (e) => {
    const b = e.target.closest("[data-i]"); if (!b || !pick) return;
    const x = ($("pickRes")._list || [])[+b.dataset.i]; if (!x) return;
    pickName = x.name; $("pickRes").classList.add("hidden"); $("pickQ").blur();
    pick.jumpTo({ center: [x.lng, x.lat], zoom: x.big ? 15 : 17 }); pickMoved();
  };
  $("pickLoc").onclick = async () => {
    try { const g = await getGeo(true); pickName = ""; if (pick) { pick.jumpTo({ center: [g.lng, g.lat], zoom: 17 }); pickMoved(); } }
    catch (e) { toast("Не удалось определить местоположение. Включите геолокацию или выберите точку на карте"); }
  };
  $("pickBack").onclick = back;
  // подтверждаем только выбранную точку (не центр города по умолчанию)
  $("pickOk").onclick = () => {
    if (!pick || !pickOkAllowed) return;
    const c = pick.getCenter(), ad = pick._addr || {}, addr = ad.name || ad.street || "";
    cr.loc = { lat: c.lat, lng: c.lng, how: "map", addr };
    if (ad.name && FORM[cr.type] && FORM[cr.type].place && !$("crPlace").value.trim()) $("crPlace").value = ad.name;
    renderLoc(); saveDraft(); back();
  };

/* ===== 52-live.js ===== */
  /* ---------- v16.10: NEAR Live — живое состояние мест (пилот: Шымбулак и Медеу) ---------- */
  const NLive = (() => {
    const S = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const IC = {
      lift: S('<path d="M3 4l18 4M12 6v5"/><rect x="7" y="11" width="10" height="8" rx="2"/><path d="M7 15h10"/>'),
      queue: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
      parking: S('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>'),
      crowd: S('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'),
      eye: S('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
      ice: S('<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/>'),
      share: S('<path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
      ext: S('<path d="M14 3h7v7M21 3l-9 9M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>'),
      pin: S('<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/>'),
      ask: S('<path d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4"/><circle cx="12" cy="12" r="1.5"/>'),
      shield: S('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4M12 16h.01"/>')
    };
    let cur = null, curId = null, places = [], farOk = false, busy = false;
    const ago = (iso) => { if (!iso) return ""; const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 1 ? "только что" : m < 60 ? m + " мин назад" : m < 1440 ? Math.round(m / 60) + " ч назад" : Math.round(m / 1440) + " дн назад"; };
    const agoS = (iso) => ago(iso).replace(" назад", "").replace("только что", "сейчас");
    const dist = (pl) => (pos && pl ? N.dist(pos, pl) : null);
    const onSite = (pl) => { const d = dist(pl); return d != null && d <= (pl.radius_m || 2000); };
    const fresh = (m) => m.state === "single" || m.state === "confirmed" || m.state === "mixed";
    // главный показатель места для карты и ленты: первый свежий, иначе первый с данными
    const head = (pl) => (pl.metrics || []).find(fresh) || null;

    // собственные иллюстрации мест (без чужих фото): горы, канатка, каток
    const ART = {
      shymbulak: `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="shS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b6fd8"/><stop offset="1" stop-color="#9cc6f2"/></linearGradient></defs><rect width="400" height="200" fill="url(#shS)"/><path d="M0 150 70 70 120 115 190 40 260 110 310 75 400 140V200H0z" fill="#e9f1fb"/><path d="M70 70 90 92 78 90 60 100zM190 40 214 68 198 64 178 78zM310 75 330 96 316 92 298 102z" fill="#fff"/><path d="M0 165 60 130 140 160 220 120 300 155 400 125V200H0z" fill="#25456b"/><path d="M0 185 90 160 180 182 270 158 400 178V200H0z" fill="#16304d"/><path d="M20 20 380 120" stroke="#1d2433" stroke-width="2"/><g transform="translate(232 66)"><path d="M0 0v12" stroke="#1d2433" stroke-width="2"/><rect x="-11" y="12" width="22" height="18" rx="5" fill="#e94b4b"/><rect x="-7" y="16" width="14" height="7" rx="2" fill="#bfe1ff"/></g></svg>`,
      medeu: `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="mdS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a7de0"/><stop offset="1" stop-color="#b4d6f5"/></linearGradient></defs><rect width="400" height="200" fill="url(#mdS)"/><path d="M0 120 80 55 140 95 210 35 290 90 350 60 400 100V200H0z" fill="#e6eef9"/><path d="M80 55 98 74 86 72 70 80zM210 35 232 60 218 57 198 70z" fill="#fff"/><path d="M0 130 70 110 150 128 230 105 320 126 400 112V200H0z" fill="#2c5a3e"/><ellipse cx="200" cy="172" rx="190" ry="34" fill="#dcecff"/><ellipse cx="200" cy="172" rx="150" ry="22" fill="none" stroke="#a9c9ee" stroke-width="2"/><g fill="#e94bd8"><circle cx="140" cy="166" r="4"/><circle cx="250" cy="176" r="4"/></g><g fill="#3d7bff"><circle cx="190" cy="180" r="4"/><circle cx="300" cy="166" r="4"/></g><g fill="#ffb020"><circle cx="105" cy="178" r="4"/><circle cx="220" cy="162" r="4"/></g></svg>`
    };
    const art = (pl) => ART[pl.id] || `<span class="lv-art-em">${pl.emoji || "📍"}</span>`;
    // главный текст показателя: свежий статус — значение; устаревший — "Неизвестно" (последнее известное не выдаем за текущее)
    const big = (m) => (m.state === "mixed" ? "Мнения расходятся" : fresh(m) ? m.value : m.state === "stale" ? "Неизвестно" : "Нет данных");
    const sub = (m) => m.state === "none" ? "Пока никто не отметил"
      : m.state === "stale" ? `Последнее: ${String(m.value).toLowerCase()}, ${ago(m.at)}`
      : m.state === "mixed" ? `${m.value} или ${String(m.alt).toLowerCase()} · ${agoS(m.at)} назад`.replace("сейчас назад", "только что")
      : `${agoS(m.at)} назад · ${m.total || m.voters} ${plural(m.total || m.voters, "наблюдение", "наблюдения", "наблюдений")}${m.on_site ? " · с места" : ""}`.replace("сейчас назад", "только что");
    function geo(pl) {
      if (pos.src !== "gps") return { k: "unk", t: "Местоположение неизвестно", s: "Разрешите доступ, чтобы подтвердить, что вы на месте" };
      return onSite(pl) ? { k: "on", t: "Вы на месте", s: "Геолокация подтверждена" } : { k: "off", t: "Вы не на месте", s: `${fmtDist(dist(pl))} отсюда · можно смотреть и запрашивать статусы` };
    }

    // быстрый ответ на востребованный вопрос — прямо на странице, без лишних окон
    function quick(pl) {
      const m = pl.metrics.filter((x) => x.requests > 0 && !x.mine && !x.my_request_at).sort((a, b) => b.requests - a.requests)[0]; if (!m) return "";
      return `<div class="lv-quick"><div class="lv-qh">${IC.crowd}<b>${m.requests} ${plural(m.requests, "человек ждет", "человека ждут", "человек ждут")} ответа</b></div>
        <p>Хотят узнать: ${esc(m.label.toLowerCase())} на ${esc(pl.name)}. Если вы там — помогите одним нажатием.</p>
        <div class="lv-qo">${m.options.map((o) => `<button type="button" data-lvq="${esc(m.key)}" data-lvv="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>`;
    }
    // состояние моего запроса: создан → ждем наблюдения → свежий статус получен (или честно: ответа не было)
    function tracker(pl) {
      const mine = pl.metrics.filter((m) => m.my_request_at); if (!mine.length) return "";
      const at = Math.max(...mine.map((m) => +new Date(m.my_request_at))), left = Math.max(0, 60 - Math.round((Date.now() - at) / 60000));
      const done = mine.filter((m) => m.my_request_answered), all = done.length === mine.length;
      if (!all && !left) return `<div class="lv-trk end"><div class="lv-trh">${IC.ask}<b>Ваш запрос закрыт</b><small>${ago(new Date(at).toISOString())}</small></div><p>За час никто не ответил: свежих данных о ${esc(mine.filter((m) => !m.my_request_answered).map((m) => m.label.toLowerCase()).join(", "))} нет. Попробуйте позже или подпишитесь на место.</p></div>`;
      const st = (ok, cur2, t) => `<li class="${ok ? "ok" : cur2 ? "cur" : ""}"><i></i>${t}</li>`;
      return `<div class="lv-trk"><div class="lv-trh">${IC.ask}<b>Ваш запрос</b><small>${ago(new Date(at).toISOString())}</small></div>
        <span class="lv-trw">${esc(mine.map((m) => m.label).join(" · "))}</span>
        <ul>${st(true, false, "Запрос создан")}${st(done.length > 0, !done.length, done.length ? "Есть наблюдения" : "Ожидаем наблюдения")}${st(all, done.length > 0 && !all, all ? "Свежий статус получен" : "Получение свежего статуса")}</ul>
        ${all ? "" : `<small class="lv-trl">Запрос актуален еще ${left} ${plural(left, "минуту", "минуты", "минут")}. Сообщим, когда кто-то ответит.</small>`}</div>`;
    }
    async function open(id) {
      curId = id; go("sv-live"); $("lvBody").innerHTML = '<div class="spin"></div>';
      try { cur = await api.liveState(id); if (!cur) throw new Error("Место не найдено"); draw(); Obs.track("live_open", { place: id }); }
      catch (e) { $("lvBody").innerHTML = `<div class="empty"><b>Не удалось загрузить</b>${esc(e.message || "")}</div>`; }
    }
    function draw() {
      const pl = cur, hm = head(pl), g = geo(pl);
      $("lvSub").textContent = "Состояние места сейчас";
      $("lvBody").innerHTML = `
        <div class="lv-card"><div class="lv-art">${art(pl)}</div>
          <div class="lv-head"><div><b>${esc(pl.name)}</b><span class="lv-live${hm ? "" : " off"}"><i></i>${hm ? "Есть свежие наблюдения" : "Нет свежих наблюдений"}</span></div>${hm ? `<small>${agoS(hm.at)} назад</small>` : ""}</div>
          <button type="button" class="lv-geo ${g.k}" id="lvGeo">${IC.pin}<span><b>${g.t}</b><small>${esc(g.s)}</small></span></button></div>
        ${quick(pl)}${tracker(pl)}
        <div class="lv-grid">${pl.metrics.map((m) => `<button type="button" class="lv-t ${m.state}" data-lvt="${esc(m.key)}">
          <span class="lv-th">${IC[m.icon] || IC.queue}${esc(m.label)}</span><b>${esc(big(m))}</b><small>${esc(sub(m))}</small>${m.flags && fresh(m) ? `<i class="lv-fl">⚠ сомневаются: ${m.flags}</i>` : m.mine ? '<i class="lv-mine">✓ ваш ответ учтен</i>' : m.requests ? `<i class="lv-rq">ждут ${m.requests}</i>` : ""}</button>`).join("")}</div>
        ${g.k === "on" ? `<button type="button" class="lv-main" id="lvUpd">＋ Обновить статус</button><button type="button" class="lv-sec" id="lvAsk">${IC.ask}Запросить информацию</button>`
          : `<button type="button" class="lv-main" id="lvAsk">${IC.ask}Запросить информацию</button><button type="button" class="lv-sec${pl.subscribed ? " on" : ""}" id="lvSub2">${pl.subscribed ? "✓ Вы подписаны на обновления" : "🔔 Подписаться на место"}</button><button type="button" class="lv-link" id="lvUpd">Я на месте — обновить статус</button>`}
        <p class="lv-hint">Статус живет ${Math.min(...pl.metrics.map((m) => m.ttl_min))}–${Math.max(...pl.metrics.map((m) => m.ttl_min))} минут, потом помечается как неизвестный. Показываем вариант большинства.</p>
        ${pl.official_url ? `<a class="lv-off" href="${esc(pl.official_url)}" target="_blank" rel="noopener">${IC.ext}<span>${esc(pl.official_label || "Официальная информация")}</span><i>›</i></a>` : ""}
        ${pl.safety_note ? `<div class="lv-safe">${IC.shield}<span>${esc(pl.safety_note)}</span></div>` : ""}`;
      $("lvUpd").onclick = () => updSheet();
      if ($("lvSub2")) $("lvSub2").onclick = async () => {
        if (!requireAuth("Войдите, чтобы подписаться на место", { live: curId })) return;
        try { const on = !cur.subscribed; cur = await api.liveSubscribe(curId, on); draw(); toast(on ? "🔔 Сообщим о свежих статусах в ближайшие 6 часов" : "Подписка отключена"); Obs.track("live_subscribe", { place: curId, on }); }
        catch (e) { if (!gateError(e)) toast(e.message || "Не получилось"); }
      };
      qa("[data-lvq]", $("lvBody")).forEach((b) => (b.onclick = () => report(b.dataset.lvq, b.dataset.lvv)));
      $("lvAsk").onclick = () => askSheet();
      $("lvGeo").onclick = async () => { if (pos.src === "gps") return; const ok = await useMyLocation(); if (ok !== false) draw(); };
      qa("[data-lvt]", $("lvBody")).forEach((t) => (t.onclick = () => updSheet(t.dataset.lvt)));
    }
    // обновление: общий статус отдельно, ваше наблюдение — отдельно
    function updSheet(focus) {
      if (!requireAuth("Войдите, чтобы обновить статус", { live: curId })) return;
      const pl = cur;
      openSheet(pl.name + " · обновить статус", `<div class="lv-us">${pl.metrics.map((m) => `<div class="lv-u${focus === m.key ? " focus" : ""}" id="lvu-${esc(m.key)}">
        <div class="lv-uh">${IC[m.icon] || IC.queue}<b>${esc(m.label)}</b></div>
        <div class="lv-ug"><b>${esc(big(m))}</b><small>Общий статус · ${esc(sub(m))}</small></div>
        <div class="lv-ul">Ваше наблюдение</div>
        <div class="lv-opts">${m.options.map((o) => `<button type="button" class="lv-o${o === m.mine ? " on" : ""}" data-lvm="${esc(m.key)}" data-lvv="${esc(o)}">${esc(o)}</button>`).join("")}</div>
        ${m.mine ? `<div class="lv-ok">✓ Ваш ответ учтен · ${ago(m.mine_at)}${m.mine !== m.value && fresh(m) ? ". Общий статус пока другой — у большинства иначе" : ""}</div>` : fresh(m) ? `<button type="button" class="lv-flag" data-lvf="${esc(m.key)}">Статус неверный? Сообщить</button>` : ""}</div>`).join("")}</div>
        <p class="lv-hint">Отмечайте только то, что видите сами.</p>`);
      const f = focus && $("lvu-" + focus); if (f) setTimeout(() => f.scrollIntoView({ block: "center" }), 60);
      qa("[data-lvm]", $("bsList")).forEach((b) => (b.onclick = () => report(b.dataset.lvm, b.dataset.lvv)));
      qa("[data-lvf]", $("bsList")).forEach((b) => (b.onclick = async () => {
        try { cur = await api.liveFlag(curId, b.dataset.lvf); draw(); updSheet(b.dataset.lvf); toast("Спасибо! Попросим тех, кто на месте, обновить статус"); Obs.track("live_flag", { place: curId, metric: b.dataset.lvf }); }
        catch (e) { if (!gateError(e)) toast(e.message || "Не получилось"); }
      }));
    }
    function askSheet() {
      if (!requireAuth("Войдите, чтобы запросить обновление", { live: curId })) return;
      const pl = cur, need = pl.metrics.filter((m) => !fresh(m)), pre = new Set((need.length ? need : pl.metrics).map((m) => m.key));
      openSheet("Запросить свежий статус", `<p class="sheet-p">Спросим тех, кто недавно был на ${esc(pl.name)}, а людям на месте покажем, что вам нужен ответ.</p>
        <div class="lv-ask">${pl.metrics.map((m) => `<label class="lv-ak${m.my_request ? " done" : ""}"><input type="checkbox" value="${esc(m.key)}"${pre.has(m.key) && !m.my_request ? " checked" : ""}${m.my_request ? " disabled" : ""}><span>${IC[m.icon] || IC.queue}${esc(m.label)}</span><small>${m.my_request ? "уже запрошено" : fresh(m) ? "есть свежий: " + esc(m.value) : "нет свежих данных"}</small></label>`).join("")}</div>
        <button class="btn btn-main full mt12" id="lvAskGo">Запросить</button>`);
      $("lvAskGo").onclick = async () => {
        const keys = qa(".lv-ask input:checked", $("bsList")).map((i) => i.value); if (!keys.length) return toast("Выберите, что узнать");
        try { cur = await api.liveRequest(curId, keys); closeSheet(); draw(); toast("✓ Запрос отправлен. Ответ появится здесь"); Obs.track("live_request", { place: curId, n: keys.length }); }
        catch (e) { if (!gateError(e)) toast(e.message || "Не удалось отправить запрос"); }
      };
    }
    async function report(metric, value) {
      if (busy || !cur) return;
      if (!requireAuth("Войдите, чтобы отметить статус", { live: curId })) return;
      const here = onSite(cur);
      if (!here && !farOk) {
        const d = dist(cur);
        openSheet("Вы сейчас не на месте?", `<p class="sheet-p">${d != null && pos.src === "gps" ? `Вы примерно в ${fmtDist(d)} от места. ` : "Мы не знаем, где вы сейчас. "}Отмечайте статус, только если видите это сами — от этого зависят планы других людей.</p>
          <button class="btn btn-main full" id="lvFarOk">Я там, отметить</button><button class="btn btn-ghost full mt8" id="lvFarNo">Отмена</button>`);
        $("lvFarNo").onclick = () => updSheet(metric);
        $("lvFarOk").onclick = () => { farOk = true; updSheet(metric); report(metric, value); };
        return;
      }
      busy = true;
      try { cur = await api.liveReport(curId, metric, value, here); draw(); if ($("lvu-" + metric)) updSheet(metric); toast("✓ Спасибо! Ответ учтен"); Obs.track("live_report", { place: curId, metric, on_site: here }); refresh(); }
      catch (e) { if (!gateError(e)) toast(e.message || "Не удалось отметить"); }
      finally { busy = false; }
    }
    /* лента: полоска мест пилота сверху; карта: метки мест с главным статусом */
    let markers = [];
    const SHORT = { ice: "Лед", visibility: "Видимость", crowd: "Людей" };   // "15–30 мин", "Мало мест", "Лед хороший" — коротко, без обрезания   // "Очередь 15–30 мин", "Лед хороший"
    function strip() {
      const box = $("liveStrip"); if (!box) return;
      if (!places.length) { box.innerHTML = ""; box.classList.add("hidden"); return; }
      box.classList.remove("hidden");
      box.innerHTML = `<div class="ls-h"><i></i>NEAR Live<button type="button" class="ls-all" id="lsAll">Все места ›</button></div><div class="ls-row">${places.map((pl) => {
        const fr = pl.metrics.filter((m) => m.state === "single" || m.state === "confirmed").slice(0, 2), h = head(pl);
        return `<button type="button" class="ls-c" data-live="${esc(pl.id)}"><span class="ls-art">${art(pl)}</span><span class="ls-b"><b>${esc(pl.name)}</b>
          ${fr.length ? fr.map((m) => `<span class="ls-s">${IC[m.icon] || IC.queue}${esc(SHORT[m.key] ? SHORT[m.key] + " " + String(m.value).toLowerCase() : m.value)}</span>`).join("") : '<span class="ls-s dim">Нет свежих отметок</span>'}
          <span class="ls-f${h ? "" : " off"}"><i></i>${h ? agoS(h.at) + " назад" : "отметьте первым"}</span></span></button>`; }).join("")}</div>`;
      $("lsAll").onclick = allSheet;
    }
    function allSheet() {
      openSheet("NEAR Live · места", places.map((pl) => { const h = head(pl); return `<button type="button" class="opt-row" data-live="${esc(pl.id)}">${pl.emoji} ${esc(pl.name)}<span>${h ? esc(h.value) + " · " + agoS(h.at) : "нет свежих"}</span></button>`; }).join("") + '<p class="lv-hint">Пилот: Шымбулак и Медеу. Скоро добавим Кок-Тобе и катки города.</p>');
      qa("[data-live]", $("bsList")).forEach((b) => b.addEventListener("click", () => closeSheet()));
    }
    function pins(map) {
      if (!map || !window.maplibregl) return;
      markers.forEach((m) => m.remove()); markers = [];
      places.forEach((pl) => {
        const h = head(pl), el = document.createElement("button");
        el.type = "button"; el.className = "live-pin" + (h ? "" : " stale"); el.setAttribute("aria-label", pl.name + " — NEAR Live");
        el.innerHTML = `<span class="lp-em">${pl.emoji}</span><span class="lp-t"><b>${esc(pl.name)}</b><small>${h ? esc(h.value) + " · " + agoS(h.at) : "Live"}</small></span>`;
        el.onclick = (e) => { e.stopPropagation(); open(pl.id); };
        markers.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pl.lng, pl.lat]).addTo(map));
      });
    }
    let mapRef = null;
    async function refresh(map) {
      if (map) mapRef = map;
      try { places = (await api.livePlacesList()) || []; } catch (e) { places = []; }
      strip(); if (mapRef) pins(mapRef);
    }
    document.addEventListener("click", (e) => { const b = e.target.closest("[data-live]"); if (b) open(b.dataset.live); });
    setInterval(() => { if (!document.hidden) refresh(); }, 180000);
    return { open, refresh };
  })();

/* ===== 60-discover.js ===== */
/* =====================================================
     DISCOVER (реальные данные)
     ===================================================== */
  let wide = null, wideAt = 0;
  async function loadWide() {
    if (wide && Date.now() - wideAt < 60000) return wide;
    wide = remember(await api.listPosts({ lat: pos.lat, lng: pos.lng, radius: 10000, limit: 500 })); wideAt = Date.now(); return wide;
  }
  function setCnt(id, n) { const e = $(id); e.textContent = n; e.classList.toggle("hidden", !n); }
  function upcoming(list) { return list.filter((p) => p.event && p.status !== "closed" && new Date(p.event.starts_at) > Date.now() - 3 * 3600e3).sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at)); }
  function updateDiscCounts() {
    if (!wide) return; const act = wide.filter((p) => p.status !== "closed");
    setCnt("cntRadar", act.filter((p) => D(p) <= 10000 && Date.now() - new Date(p.created_at) < 86400e3).length);
    setCnt("cntEvents", upcoming(wide).length);
    setCnt("cntDeals", act.filter((p) => p.category === "deal").length);
    setCnt("cntLost", act.filter((p) => p.category === "lost" || p.category === "found").length);
  }
  async function withWide(boxId, fn) {
    $(boxId).innerHTML = '<div class="spin"></div>';
    try { fn(await loadWide()); } catch (e) { $(boxId).innerHTML = `<div class="empty"><b>Ошибка</b>${esc(e.message)}</div>`; }
  }
  // радар до 10 км; шкала нелинейная, чтобы ближние точки не слипались в центре
  const RINGS = [[0, 0], [500, 0.22], [1000, 0.40], [3000, 0.62], [5000, 0.80], [10000, 1]];
  function radarFrac(d) {
    for (let i = 1; i < RINGS.length; i++) if (d <= RINGS[i][0]) { const [d0, f0] = RINGS[i - 1], [d1, f1] = RINGS[i]; return f0 + ((d - d0) / (d1 - d0)) * (f1 - f0); }
    return 1;
  }
  function renderRadar() {
    withWide("radarRows", (list) => {
      const act = list.filter((p) => p.status === "active" && D(p) <= 10000);
      const box = $("radarBox"); qa(".bl", box).forEach((x) => x.remove());
      act.slice(0, 60).forEach((p) => {
        const dy = (p.lat - pos.lat) * 111320, dx = (p.lng - pos.lng) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
        const d = Math.hypot(dx, dy) || 1, f = radarFrac(d) * 0.5, c = CATS[p.category] || CATS.talk;
        box.insertAdjacentHTML("beforeend", `<span class="bl" data-post="${p.id}" style="left:${50 + (dx / d) * f * 100}%;top:${50 - (dy / d) * f * 100}%;background:${c.c};cursor:pointer">${c.e}</span>`);
      });
      const rings = [[0, 500, "500 м"], [500, 1000, "1 км"], [1000, 3000, "3 км"], [3000, 5000, "5 км"], [5000, 10000, "10 км"]];
      $("radarSub").textContent = `${act.length} ${plural(act.length, "публикация", "публикации", "публикаций")} в радиусе 10 км` + (pos.src === "gps" ? "" : " · от центра " + (pos.src === "district" ? "района" : "Алматы"));
      $("radarRows").innerHTML = rings.map(([a, b, n]) => {
        const ps = act.filter((p) => D(p) > a && D(p) <= b); const by = {};
        ps.forEach((p) => (by[p.category] = (by[p.category] || 0) + 1));
        const txt = ps.length ? Object.entries(by).map(([k, v]) => `${(CATS[k] || CATS.talk).e} ${v}`).join("  ") : "тихо";
        return `<button class="rrow" data-rr="${b}"><span class="rd2">${n}</span><span>${ps.length ? ps.length + " · " : ""}${txt}</span></button>`;
      }).join("");
    });
  }
  $("radarRows").onclick = (e) => { const b = e.target.closest("[data-rr]"); if (!b) return; setRadius(+b.dataset.rr); hist = []; go("v-feed", false); loadFeed(); };
  $("radarBox").onclick = (e) => { const b = e.target.closest("[data-post]"); if (b) openPost(b.dataset.post); };

  // события по дням (идея из Posse): колонка даты слева, карточки справа; "Все / Сегодня / Неделя"
  let evPeriod = "all";
  qa("#evSeg [data-ev]").forEach((b) => (b.onclick = () => { evPeriod = b.dataset.ev; qa("#evSeg button").forEach((x) => x.classList.toggle("on", x === b)); renderEvents(); }));
  const dayKey = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Almaty" });
  function renderEvents() {
    withWide("eventsList", (list) => {
      const now = new Date(), today = dayKey(now), wk = Date.now() + 7 * 86400e3;
      const ev = upcoming(list).filter((p) => { const t = new Date(p.event.starts_at); return evPeriod === "all" || (evPeriod === "today" ? dayKey(t) === today : t.getTime() < wk); });
      if (!ev.length) { $("eventsList").innerHTML = `<div class="empty"><b>${evPeriod === "today" ? "Сегодня событий нет" : "Ближайших событий нет"}</b>Создайте первое: футбол, прогулку или концерт</div>`; return; }
      const groups = []; ev.forEach((p) => { const k = dayKey(new Date(p.event.starts_at)); const g = groups.find((x) => x.k === k); if (g) g.items.push(p); else groups.push({ k, items: [p] }); });
      const tomorrow = dayKey(new Date(Date.now() + 86400e3));
      $("eventsList").innerHTML = groups.map((g) => {
        const d = new Date(g.items[0].event.starts_at);
        const lbl = g.k === today ? "Сегодня" : g.k === tomorrow ? "Завтра" : "";
        return `<section class="ev-day${g.k === today ? " today" : ""}"><div class="ev-date"><small>${lbl}</small><b>${dfmt(d, { day: "numeric", timeZone: "Asia/Almaty" })}</b><span>${dfmt(d, { weekday: "short", timeZone: "Asia/Almaty" })}</span></div>
          <div class="ev-items">${g.items.map((p) => {
            const c = CATS[p.category], m = p.media[0], img = m && (m.thumb || (m.type === "image" ? m.url : m.poster));
            const t = new Date(p.event.starts_at).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
            const full = p.event.capacity && p.event.members >= p.event.capacity;
            return `<article class="ev2" data-post="${p.id}"><div class="ev2-im" style="${img ? `background-image:url('${esc(img)}')` : `background:linear-gradient(135deg,${c.c}cc,${c.c}55)`}">${img ? "" : `<span>${c.e}</span>`}${p.event.members >= 10 ? `<i class="ev2-hot">🔥 ${p.event.members} идут</i>` : ""}</div>
              <div class="ev2-b"><b translate="no">${esc(p.text.split("\n")[0].slice(0, 70))}</b><span>📍 ${fmtDist(D(p))} · <span translate="no">${esc(p.author.name)}</span></span>
                <div class="ev2-t"><b>${t}</b> · ${p.event.members}${p.event.capacity ? " из " + p.event.capacity : ""} ${plural(p.event.members, "участник", "участника", "участников")}</div>
                <div class="ev2-a"><button class="go${p.event.joined ? " in" : ""}" data-join="${p.id}" ${full && !p.event.joined ? "disabled" : ""}>${p.event.joined ? "✓ Иду" : full ? "Мест нет" : "Иду"}</button><button data-cal="${p.id}" aria-label="В календарь">📅</button><button data-share="${p.id}" aria-label="Поделиться">↗</button></div></div></article>`;
          }).join("")}</div></section>`;
      }).join("");
    });
  }
  $("eventsList").onclick = (e) => {
    let b;
    if ((b = e.target.closest("[data-mymeet]"))) return meetingSheet(b.dataset.mymeet);
    if ((b = e.target.closest("[data-join]"))) return doJoin(b.dataset.join);
    if ((b = e.target.closest("[data-cal]"))) return addToCalendar(cache.get(b.dataset.cal));
    if ((b = e.target.closest("[data-share]"))) { const q = cache.get(b.dataset.share); return q && sharePost(q); }
    if ((b = e.target.closest("[data-post]"))) return openPost(b.dataset.post);
  };

  let cTimer = null;
  function renderDeals() {
    withWide("dealsList", (list) => {
      const ds = list.filter((p) => p.category === "deal" && p.status !== "closed").sort((a, b) => D(a) - D(b));
      $("dealsList").innerHTML = ds.length ? ds.map((p) => {
        const m = p.media[0];
        return `<div class="deal" data-post="${p.id}"><span class="di" style="${m && m.type === "image" ? `background:url('${esc(m.url)}') center/cover` : "background:rgba(255,176,32,.15)"}">${m && m.type === "image" ? "" : "🏷️"}</span><div style="flex:1;min-width:0"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.text)}</b><span>${esc(p.author.name)} · ${fmtDist(D(p))}</span></div><button class="ac" data-coupon="${p.id}">Купон</button></div>`;
      }).join("") : '<div class="empty"><b>Акций рядом пока нет</b>Есть кафе или магазин? Добавьте свою акцию</div>';
    });
  }
  $("dealsList").onclick = (e) => {
    const b = e.target.closest("[data-coupon]");
    if (b) {
      const p = cache.get(b.dataset.coupon); let h = 0; for (const ch of p.id + (user ? user.id : "guest")) h = (h * 31 + ch.charCodeAt(0)) % 9000;
      $("cpName").textContent = p.author.name + " · " + p.text.slice(0, 50); $("cpCode").textContent = "NEAR-" + (1000 + h);
      $("coupon").classList.add("on"); $("sv-deals").scrollTop = 0;
      let t = 899; clearInterval(cTimer); $("ctm").textContent = "14:59";
      cTimer = setInterval(() => { t--; $("ctm").textContent = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); if (t <= 0) { clearInterval(cTimer); $("coupon").classList.remove("on"); } }, 1000);
      toast("🧪 Демо-купон: заведение пока не подключено к NEAR"); return;
    }
    const c = e.target.closest("[data-post]"); if (c) openPost(c.dataset.post);
  };

  let lfMode = "lost";
  function renderLost() {
    withWide("lfGrid", (list) => {
      const ls = list.filter((p) => p.category === lfMode && p.status !== "closed").sort((a, b) => b.created_at.localeCompare(a.created_at));
      $("lfGrid").innerHTML = ls.length ? ls.map((p) => {
        const c = CATS[p.category], m = p.media[0];
        return `<button class="lf" data-post="${p.id}"><div class="im" style="${m && m.type === "image" ? `background:url('${esc(m.url)}') center/cover` : `background:linear-gradient(135deg,${c.c}88,#1f1f2e)`}">${m && m.type === "image" ? "" : c.e}</div><div class="t"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.text)}</b><span>${fmtDist(D(p))} · ${timeAgo(p.created_at)}</span></div></button>`;
      }).join("") : `<div class="empty" style="grid-column:span 2"><b>Пока пусто</b>${lfMode === "lost" ? "Никто ничего не потерял рядом 🙂" : "Находок рядом пока нет"}</div>`;
    });
  }
  qa("#lfSeg [data-lf]").forEach((b) => (b.onclick = () => { qa("#lfSeg button").forEach((x) => x.classList.toggle("on", x === b)); lfMode = b.dataset.lf; renderLost(); }));
  $("lfGrid").onclick = (e) => { const b = e.target.closest("[data-post]"); if (b) openPost(b.dataset.post); };
  $("lfAdd").onclick = () => { if (requireAuth("Войдите, чтобы публиковать")) openCreate({ type: lfMode }); };
  $("parkBtn").onclick = () => toast("🅿️ Парковки появятся на следующих этапах");

  /* =====================================================
     SEARCH
     ===================================================== */
  // v15.4: поиск как в Instagram — сетка публикаций всего города; по запросу — люди и публикации
  let qT = null, cityList = null, cityAt = 0;
  async function loadCity() {
    if (cityList && Date.now() - cityAt < 60000) return cityList;
    cityList = remember(await api.listPosts({ lat: CITY.lat, lng: CITY.lng, radius: 25000, limit: 500 })); cityAt = Date.now(); return cityList;
  }
  function openSearch() { $("q").value = ""; go("sv-search"); runSearch(); }
  qa("[data-search]").forEach((b) => (b.onclick = () => { openSearch(); setTimeout(() => $("q").focus(), 150); }));
  function tile(p, big) {
    const c = CATS[p.category] || CATS.talk, m = p.media[0], src = m && !(m.sensitive || m.mod_status !== "ok") ? m.thumb || m.poster || (m.type === "image" ? m.url : "") : "";
    return `<button class="xg${big ? " big" : ""}" data-post="${p.id}" style="${src ? `background-image:url('${esc(src)}')` : `--c:${c.c}`}">${src ? "" : `<span class="xg-t" translate="no">${esc(p.text.slice(0, 90))}</span>`}
      ${m && m.type === "video" ? '<i class="xg-ic">▶</i>' : p.media.length > 1 ? '<i class="xg-ic">❐</i>' : ""}<em class="xg-cat" style="--c:${c.c}">${c.e}</em></button>`;
  }
  const grid = (list) => `<div class="xgrid">${list.map((p, i) => tile(p, i % 10 === 2 || i % 10 === 5)).join("")}</div>`;
  async function runSearch() {
    const q = $("q").value.trim().toLowerCase().replace(/^@/, ""), seq = (runSearch.seq = (runSearch.seq || 0) + 1);
    $("qTags").classList.toggle("hidden", !!q);
    if (!$("qRes").querySelector(".xgrid")) $("qRes").innerHTML = '<div class="spin"></div>';
    try {
      const list = await loadCity();
      if (seq !== runSearch.seq) return;
      if (!q) {
        const r = list.filter((p) => p.status !== "closed").sort((a, b) => (b.media.length ? 1 : 0) - (a.media.length ? 1 : 0) || b.created_at.localeCompare(a.created_at)).slice(0, 90);
        $("qRes").innerHTML = r.length ? grid(r) : '<div class="empty"><b>Пока пусто</b>Публикации города появятся здесь</div>';
        return;
      }
      const words = q.split(/\s+/).filter(Boolean);
      const r = list.filter((p) => { const hay = (p.text + " " + CATS[p.category].n + " " + (p.author.nickname || "") + " " + p.author.name).toLowerCase(); return words.every((w) => hay.includes(w)); });
      const people = q.length >= 2 ? await api.searchUsers(q).catch(() => []) : [];
      if (seq !== runSearch.seq) return;
      $("qRes").innerHTML = (people.length ? `<div class="lbl">Люди</div><div class="xpeople">${people.slice(0, 12).map((u) => `<button class="xp" data-user="${u.id}">${ava(u)}<b translate="no">@${esc(u.nickname || u.name)}</b></button>`).join("")}</div>` : "")
        + (r.length ? `<div class="lbl">Публикации · ${r.length}</div>` + grid(r) : `<div class="empty"><b>Ничего не нашли</b>Попробуйте другое слово${people.length ? "" : " или никнейм"}</div>`);
    } catch (e) { $("qRes").innerHTML = `<div class="empty"><b>Ошибка поиска</b>${esc(e.message)}</div>`; }
  }
  $("q").oninput = () => { clearTimeout(qT); qT = setTimeout(runSearch, 250); };
  $("qTags").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("q").value = b.textContent; runSearch(); } };
  $("qRes").onclick = (e) => { const u = e.target.closest("[data-user]"); if (u) return openUser(u.dataset.user); const b = e.target.closest("[data-post]"); if (b) openPost(b.dataset.post); };


  /* =====================================================
     NOTIFICATIONS
     ===================================================== */
  async function refreshBadge() {
    if (!api || !user) { $("bellBadge").classList.add("hidden"); return; }
    try { const n = await api.unreadCount(); $("bellBadge").textContent = n > 9 ? "9+" : n; $("bellBadge").classList.toggle("hidden", !n); } catch (e) {}
  }
  $("bellBtn").onclick = () => { if (!requireAuth("Войдите, чтобы видеть уведомления", { t: "notif" })) return; go("sv-notif"); };
  /* v16.8: уведомления — компактно, как в Instagram и Threads, в цветах NEAR.
     Аватар 44 px + значок действия, текст до трех строк, превью публикации 48 px, точка — непрочитанное.
     Разделы "Сегодня / Вчера / На этой неделе / Ранее"; лайки и участники одной публикации — одной строкой.
     Нажатие: лайк и встреча — публикация, комментарий — сам комментарий, подписка — профиль,
     статистика — окно аналитики, модерация — причина. Свайп влево: прочитать или удалить
     (удаляется только уведомление, сам лайк, комментарий и публикация остаются). */
  const NF_C = { pink: "#ff4d8d", blue: "#3da5ff", violet: "#a855f7", green: "#2bd47d", orange: "#ffa53d", red: "#ff4d5e" };
  const NF_SVG = {
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.5 3 5 6.6 5c2.1 0 3.7 1.2 4.4 2.6h2C13.7 6.2 15.3 5 17.4 5 21 5 23.1 8.5 21.6 11.8 19.5 16.4 12 21 12 21z"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
    ppl: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="4"/><path d="M1 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z"/><circle cx="18" cy="9" r="3"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4.5"/><path d="M3 22c0-5 4-7.5 9-7.5s9 2.5 9 7.5z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><path d="m5 12 5 5 9-10"/></svg>',
    trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="15.5" cy="15.5" r="2.5"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };
  // тип → цвет, значок, раздел (что открывать)
  const NF_T = {
    like: ["pink", "heart", "post"], likes: ["pink", "heart", "post"],
    comment: ["blue", "cmt", "cmt"], comments: ["blue", "cmt", "cmt"], reply: ["blue", "cmt", "cmt"],
    join: ["violet", "ppl", "post"], event_members: ["violet", "ppl", "post"],
    follow: ["green", "user", "user"], friend_accept: ["green", "user", "user"],
    post_hidden: ["red", "shield", "mod"], media: ["red", "shield", "mod"], appeal: ["red", "shield", "mod"], sos_closed: ["green", "check", "post"],
    stats_popular: ["violet", "trend", "stats"], event_soon: ["violet", "cal", "post"], event_full: ["violet", "ppl", "post"],
    job_interest: ["green", "bag", "post"], deal_expiring: ["orange", "clock", "post"], live_request: ["green", "trend", "live"], live_answer: ["green", "check", "live"], live_update: ["green", "trend", "live"]
  };
  const NF_SMART = { live_request: "NEAR Live: нужен свежий статус", live_answer: "NEAR Live: ответ на ваш запрос", live_update: "NEAR Live: свежий статус", stats_popular: "Ваша публикация набирает популярность", event_soon: "Скоро начнется встреча", event_full: "Все места на встречу заняты", job_interest: "Вашей вакансией заинтересовались", deal_expiring: "Срок вашей акции скоро истекает" };
  const NF_GROUP = new Set(["like", "likes", "join", "event_members"]);
  // фильтры вверху: все / комментарии / оценки / встречи
  const NF_F = { all: null, cmt: ["comment", "comments", "reply"], like: ["like", "likes"], meet: ["join", "event_members", "event_soon", "event_full"] };
  let nfData = [], nfGroups = [], nfPosts = new Map(), nfFilter = "all";
  // v16.9: группировка по публикации (лайки, комментарии, участники одного поста за день — одной строкой) и порядок списка
  const NF_POSTY = new Set(["like", "likes", "comment", "comments", "reply", "join", "event_members"]);
  const NF_KIND = (t) => (t === "like" || t === "likes" ? "like" : t === "join" || t === "event_members" ? "join" : "cmt");
  const NF_SORTS = [["new", "Сначала новые"], ["unread", "Сначала непрочитанные"], ["old", "Сначала старые"]];
  const nfGone = new Set();
  let nfSort = (() => { try { return localStorage.getItem("near_nf_sort") || "new"; } catch (e) { return "new"; } })();
  function nfSection(iso) {
    const d = new Date(iso), now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    return diff <= 0 ? "Сегодня" : diff === 1 ? "Вчера" : diff < 7 ? "На этой неделе" : "Ранее";
  }
  const nfShort = (iso) => { const s = (Date.now() - new Date(iso)) / 1000; return s < 60 ? "сейчас" : s < 3600 ? Math.floor(s / 60) + " мин" : s < 86400 ? Math.floor(s / 3600) + " ч" : s < 7 * 86400 ? Math.floor(s / 86400) + " д" : new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", ""); };
  const nfQuote = (p) => { const t = p ? (p.text || "").split("\n")[0].trim() : ""; return t ? `"${esc(t.length > 32 ? t.slice(0, 32).trim() + "…" : t)}"` : "публикации"; };
  // текст комментария: после первого ":" (старые и новые тексты сервера)
  const nfBody = (n) => { const i = (n.text || "").indexOf(":"); return i >= 0 ? n.text.slice(i + 1).trim() : ""; };
  function nfThumb(p) {
    if (!p) return "";
    const m = (p.media || []).find((x) => !x.state || x.state === "approved"), c = CATS[p.category] || CATS.talk, col = p.is_sos ? "#ff4d5e" : c.c;
    const src = m && (m.type === "video" ? m.poster || m.thumb : m.thumb || m.url);
    return src && !shieldFor(m, p.user_id) ? `<span class="nf-th"><img src="${esc(src)}" alt="" loading="lazy"></span>`
      : `<span class="nf-th nf-tile" style="--c:${col}">${CAT_IC[p.is_sos ? "sos" : p.category] || ""}</span>`;
  }
  const nfAgo = (iso) => { const t = nfShort(iso); return t === "сейчас" ? "только что" : / (мин|ч|д)$/.test(t) ? t + " назад" : t; };
  const nfTitle = (p) => (p ? (p.text || "").split("\n")[0].trim() : "");
  const nfNum = (v) => Number(v || 0).toLocaleString("ru-RU");
  const nfWhen = (iso) => {
    const d = new Date(iso), now = new Date(), same = (x, y) => x.toDateString() === y.toDateString(), tm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Almaty" });
    return same(d, now) ? "сегодня в " + tm : same(d, new Date(now.getTime() + 864e5)) ? "завтра в " + tm : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + " в " + tm;
  };
  // что написать в каждой строке: без окончаний "(а)", содержание комментария не сокращаем
  function nfLines(n, p, many) {
    const t = nfTitle(p), m = n.meta || {}, k = n.kinds || {}, all = [n, ...(n.more || [])];
    const mixed = (k.like ? 1 : 0) + (k.cmt ? 1 : 0) + (k.join ? 1 : 0) > 1 || k.cmt > 1;
    if (mixed) {
      const cm = all.find((x) => NF_KIND(x.type) === "cmt" && nfBody(x)), parts = [];
      if (k.like) parts.push(k.like + " " + plural(k.like, "лайк", "лайка", "лайков"));
      if (k.cmt) parts.push(k.cmt + " " + plural(k.cmt, "комментарий", "комментария", "комментариев"));
      if (k.join) parts.push(k.join + " " + plural(k.join, "новый участник", "новых участника", "новых участников"));
      return [parts.join(" · "), cm ? `"${nfBody(cm)}"` : t, !!cm];
    }
    const body = nfBody(n);
    switch (n.type) {
      case "like": case "likes": return [many ? "Оценили вашу публикацию" : "Новый лайк вашей публикации", t];
      case "comment": case "comments": return ["Новый комментарий", body ? `"${body}"` : t, !!body];
      case "reply": return ["Ответ на ваш комментарий", body ? `"${body}"` : t, !!body];
      case "join": case "event_members": return [many ? "Новые участники вашей встречи" : "Новый участник вашей встречи", t];
      case "follow": return ["Новый подписчик", ""];
      case "friend_accept": return ["Теперь вы друзья", ""];
      case "stats_popular": return [m.views ? `${nfNum(m.views)} ${plural(+m.views, "просмотр", "просмотра", "просмотров")} за сутки` : body, t];
      case "event_soon": return [m.starts_at ? "Начало " + nfWhen(m.starts_at) : body, t];
      case "event_full": return [m.capacity ? `${m.going} из ${m.capacity} участников` : body, t];
      case "job_interest": return [m.chats ? `${m.chats} ${plural(+m.chats, "человек начал", "человека начали", "человек начали")} общение` : body, t];
      case "deal_expiring": return [m.expires_at ? "Действует до " + nfWhen(m.expires_at).replace(/^(сегодня|завтра) в/, "$1,") : body, t];
      default: return [n.text || "", ""];
    }
  }
  function nfRow(n, posts) {
    const cmN = [n, ...n.more].find((x) => NF_POSTY.has(x.type) && NF_KIND(x.type) === "cmt");
    let [ck, ic, act] = NF_T[n.type] || ["violet", "", "post"]; if (cmN && act === "post") act = "cmt";
    const col = NF_C[ck];
    const p = posts.get(n.post_id), smart = NF_SMART[n.type], sys = !smart && !n.actor_id && !(n.actor && n.actor.id);
    const actors = []; [n, ...n.more].forEach((x) => { const a = x.actor || {}; if (!actors.some((y) => y.id === a.id && y.name === a.name)) actors.push(a); });
    const a0 = actors[0] || { name: "NEAR" }, many = actors.length > 1;
    // буква аватара — по тому же имени, что написано рядом (@ник)
    const face1 = (a) => ava({ ...a, name: a.nickname || a.name });
    const handle = (a) => esc(a.nickname ? "@" + a.nickname : a.name || "NEAR");
    let face, head;
    if (smart) { face = `<span class="nf-ic" style="--c:${col}">${NF_SVG[ic]}</span>`; head = smart; }
    else if (sys) { face = `<span class="nf-ic" style="--c:${col}">${NF_SVG[ic] || NF_SVG.shield}</span>`; head = "NEAR"; }
    else { face = (many ? `<span class="nf-stack">${face1(actors[1])}${face1(a0)}</span>` : face1(a0)) + (ic ? `<i class="nf-b" style="--c:${col}">${NF_SVG[ic]}</i>` : ""); head = many ? `${handle(a0)} и еще ${actors.length - 1}` : handle(a0); }
    const [l2, l3, isQuote] = nfLines(n, p, many);
    const m0 = p && (p.media || []).find((x) => !x.state || x.state === "approved"), hasPic = m0 && (m0.type === "video" ? m0.poster || m0.thumb : m0.thumb || m0.url);
    const ids = [n.id, ...n.more.map((x) => x.id)].join(",");
    const nb = n.read ? 1 : 2;
    return `<div class="nf-w" data-ids="${ids}" style="--nb:${nb}"><div class="nf-acts">${n.read ? "" : `<button type="button" data-nfread aria-label="Прочитать"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 13 4 4 8-9M10 15l2 2 9-10"/></svg>Прочитать</button>`}<button type="button" class="del" data-nfdel aria-label="Удалить"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>Удалить</button></div>
      <button type="button" class="nf${n.read ? "" : " unread"}" data-act="${act}" data-post="${n.post_id || ""}" data-user="${(act === "user" && (a0.id || n.actor_id)) || ""}" data-cid="${esc(((cmN || n).meta && (cmN || n).meta.comment_id) || "")}">
        <span class="nf-face"${a0.id && !sys && !smart ? ` data-face="${a0.id}"` : ""}>${face}</span>
        <span class="nf-t"><b class="nf-1${smart ? " sm" : ""}" translate="no">${head}</b>${l2 ? `<span class="nf-2${sys ? " sys" : ""}">${esc(l2)}</span>` : ""}${l3 ? `<span class="nf-3${isQuote ? " q" : ""}">${esc(l3)}</span>` : ""}<time>${nfAgo(n.created_at)}</time></span>
        ${hasPic ? nfThumb(p) : ""}${n.read ? (hasPic ? "" : '<i class="nf-chev" aria-hidden="true">›</i>') : '<i class="nf-dot" aria-label="Не прочитано"></i>'}</button></div>`;
  }
  async function renderNotifs() {
    if (typeof nfFlush === "function") nfFlush();
    $("nfList").innerHTML = '<div class="spin"></div>';
    try {
      const list = (await api.notifications()).filter((n) => n.type !== "friend_request");
      nfData = list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)); nfGone.clear();
      const posts = new Map();
      try { (await (api.postBriefs ? api.postBriefs([...new Set(list.map((n) => n.post_id).filter(Boolean))]) : [])).forEach((p) => { posts.set(p.id, p); if (!cache.get(p.id)) cache.set(p.id, p); }); } catch (e) {}
      nfPosts = posts;
      nfDraw();
    } catch (e) { $("nfList").innerHTML = `<div class="empty"><b>Ошибка</b>${esc(e.message)}</div>`; }
  }
  function nfBuild() {
    const f = NF_F[nfFilter], groups = [], byKey = new Map();
    nfData.forEach((n) => {
      if (nfGone.has(n.id) || (f && !f.includes(n.type))) return;
      const key = NF_POSTY.has(n.type) && n.post_id ? n.post_id + "|" + nfSection(n.created_at) : "id|" + n.id;
      const g = byKey.get(key);
      if (g) g.more.push(n); else { const ng = { ...n, more: [] }; byKey.set(key, ng); groups.push(ng); }
    });
    groups.forEach((g) => {
      g.unread = [g, ...g.more].some((x) => !x.read); g.read = !g.unread;
      g.kinds = { like: 0, cmt: 0, join: 0 }; [g, ...g.more].forEach((x) => { if (NF_POSTY.has(x.type)) g.kinds[NF_KIND(x.type)]++; });
    });
    if (nfSort === "old") groups.reverse();
    else if (nfSort === "unread") groups.sort((a, b) => (b.unread ? 1 : 0) - (a.unread ? 1 : 0) || new Date(b.created_at) - new Date(a.created_at));
    return groups;
  }
  function nfDraw() {
    nfGroups = nfBuild();
    const list = nfGroups;
    qa("[data-nff]").forEach((b) => { const on = b.dataset.nff === nfFilter; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("nfSort").innerHTML = NF_SORT_IC; $("nfSort").classList.toggle("on", nfSort !== "new"); $("nfSort").setAttribute("aria-label", "Порядок: " + (NF_SORTS.find(([k]) => k === nfSort) || NF_SORTS[0])[1].toLowerCase());
    let sec = "";
    const secOf = (n) => (nfSort === "unread" && n.unread ? "Непрочитанные" : nfSection(n.created_at));
    $("nfList").innerHTML = list.length ? list.map((n) => { const s0 = secOf(n), h = s0 !== sec ? `<div class="nf-sec">${(sec = s0)}</div>` : ""; return h + nfRow(n, nfPosts); }).join("")
      : nfData.length ? '<div class="empty"><b>Здесь пока пусто</b>В этом разделе уведомлений нет</div>'
      : '<div class="empty"><b>Уведомлений пока нет</b>Здесь появятся лайки, комментарии и участники ваших событий</div>';
    nfCount();
  }
  const NF_SORT_IC = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>';
  $("nfSort").onclick = () => {
    openSheet("Порядок уведомлений", NF_SORTS.map(([k, t]) => `<button type="button" class="opt-row${k === nfSort ? " on" : ""}" data-nfsort="${k}">${t}<span>${k === nfSort ? "✓" : ""}</span></button>`).join(""));
    qa("[data-nfsort]", $("bsList")).forEach((b) => (b.onclick = () => { nfFlush(); nfSort = b.dataset.nfsort; try { localStorage.setItem("near_nf_sort", nfSort); } catch (e) {} closeSheet(); nfDraw(); }));
  };
  qa("[data-nff]").forEach((b) => (b.onclick = () => { nfFlush(); nfFilter = b.dataset.nff; nfDraw(); }));
  const nfGroupOf = (w) => nfGroups.find((g) => [g.id, ...g.more.map((x) => x.id)].join(",") === w.dataset.ids);
  function nfCount(drop) {
    const k = nfGroups.filter((g) => !g.gone && g.unread).length;
    if (drop) { const bb = $("bellBadge"), cur0 = parseInt(bb.textContent, 10) || 0, v = Math.max(0, cur0 - drop); bb.textContent = v > 9 ? "9+" : v; bb.classList.toggle("hidden", !v); }
    $("nfSub").textContent = k ? k + " " + plural(k, "новое", "новых", "новых") : "все прочитано";
    $("nfAll").hidden = !k;
  }
  function nfMarkRead(w, on = true) {
    const ids = w.dataset.ids.split(","), b = w.querySelector(".nf");
    const was = b.classList.contains("unread"); b.classList.toggle("unread", !on); const g0 = nfGroupOf(w); if (g0 && on) { g0.unread = false; g0.read = true; }
    const ch = b.querySelector(".nf-chev"); if (on && !b.querySelector(".nf-th") && !ch) b.insertAdjacentHTML("beforeend", '<i class="nf-chev" aria-hidden="true">›</i>'); const d = b.querySelector(".nf-dot"); if (on && d) d.remove();
    const rb = w.querySelector("[data-nfread]"); if (on && rb) { rb.remove(); w.style.setProperty("--nb", 1); }
    nfCount(on && was ? ids.length : 0);
    if (on) { nfData.forEach((x) => { if (ids.includes(x.id)) x.read = true; }); api.notifRead(ids).then(refreshBadge).catch(() => {}); }
  }
  $("nfAll").onclick = async () => { nfData.forEach((x) => (x.read = true)); nfGroups.forEach((g) => { g.unread = false; g.read = true; }); qa(".nf-w", $("nfList")).forEach((w) => { const b = w.querySelector(".nf"); b.classList.remove("unread"); const d = b.querySelector(".nf-dot"); if (d) d.remove(); const rb = w.querySelector("[data-nfread]"); if (rb) { rb.remove(); w.style.setProperty("--nb", 1); } }); $("bellBadge").classList.add("hidden"); nfCount(); try { await api.notifRead(null); } catch (e) {} refreshBadge(); };
  async function nfOpen(b) {
    const act = b.dataset.act, pid = b.dataset.post;
    if (act === "user" && b.dataset.user) return openUser(b.dataset.user);
    if (act === "live") { const w = b.closest(".nf-w"), n = nfData.find((x) => x.id === (w && w.dataset.ids || "").split(",")[0]) || {}; if (n.meta && n.meta.place) return NLive.open(n.meta.place); return; }
    if (act === "stats" && pid) { if (!cache.get(pid)) { try { const [p] = await api.postBriefs([pid]); if (p) cache.set(pid, p); } catch (e) {} } return openStats(pid); }
    if (act === "mod") {
      const w = b.closest(".nf-w"), n = nfData.find((x) => x.id === w.dataset.ids.split(",")[0]) || {};
      openSheet("Почему ограничено", `<div class="nf-mod"><p>${esc(n.text || "Материал не прошел проверку правил NEAR.")}</p>${pid ? `<button type="button" class="btn btn-main" id="nfModPost">Открыть публикацию</button>` : ""}<button type="button" class="btn" id="nfModRules">Правила NEAR</button></div>`);
      if ($("nfModPost")) $("nfModPost").onclick = () => { closeSheet(); openPost(pid); };
      $("nfModRules").onclick = () => { closeSheet(); showRules(); };
      return;
    }
    if (!pid) return;
    if (act === "cmt") {
      await openPost(pid, true);
      const cid = b.dataset.cid;
      if (cid) { for (let i = 0; i < 20; i++) { const el = $("csList").querySelector(`[data-cid="${cid}"]`); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 2200); break; } await new Promise((r) => setTimeout(r, 150)); } }
      return;
    }
    openPost(pid);
  }
  $("nfList").onclick = (e) => {
    const w = e.target.closest(".nf-w"); if (!w) return;
    if (e.target.closest("[data-nfdel]")) { nfDelete(w); return; }
    if (e.target.closest("[data-nfread]")) { nfMarkRead(w, true); nfSwipe(w, 0); return; }
    if (w.classList.contains("open")) { nfSwipe(w, 0); return; }
    const b = w.querySelector(".nf");
    if (b.classList.contains("unread")) nfMarkRead(w, true);
    const f = e.target.closest("[data-face]"); if (f) return openUser(f.dataset.face);
    nfOpen(b);
  };
  // удаление: строка скрывается сразу, на сервер уходит через 5 секунд, пока можно нажать "Отменить"
  let nfUndo = null;
  function nfFlush() { if (!nfUndo) return; const u = nfUndo; nfUndo = null; clearTimeout(u.t); $("nfUndo").classList.remove("on"); u.w.remove(); api.notifDelete(u.ids).then(refreshBadge).catch((er) => toast(er.message)); }
  function nfDelete(w) {
    nfFlush();
    const ids = w.dataset.ids.split(","), unread = w.querySelector(".nf.unread") ? ids.length : 0;
    nfSwipe(w, 0); w.classList.add("gone"); ids.forEach((i) => nfGone.add(i)); const g0 = nfGroupOf(w); if (g0) g0.gone = true;
    nfUndo = { w, ids, unread, t: setTimeout(nfFlush, 5000) };
    const bar = $("nfUndo"); bar.classList.remove("on"); void bar.offsetWidth; bar.classList.add("on"); nfCount(unread);
  }
  $("nfUndoBtn").onclick = () => { if (!nfUndo) return; const u = nfUndo; nfUndo = null; clearTimeout(u.t); $("nfUndo").classList.remove("on"); u.w.classList.remove("gone"); u.ids.forEach((i) => nfGone.delete(i)); const g0 = nfGroupOf(u.w); if (g0) g0.gone = false; nfCount(); if (u.unread) refreshBadge(); };
  window.addEventListener("pagehide", nfFlush);
  // свайп влево открывает "Прочитать" и "Удалить", вправо — закрывает; открыт только один
  function nfSwipe(w, x) { if (x < 0) x = -78 * (+getComputedStyle(w).getPropertyValue("--nb") || 1); qa(".nf-w.open", $("nfList")).forEach((o) => { if (o !== w) { o.classList.remove("open"); o.querySelector(".nf").style.transform = ""; } }); w.classList.toggle("open", x < 0); w.querySelector(".nf").style.transform = x < 0 ? `translateX(${x}px)` : ""; }
  (function () {
    let w = null, x0 = 0, y0 = 0, dx = 0, lock = null;
    const list = $("nfList"); let OPEN = -144;
    list.addEventListener("touchstart", (e) => { w = e.target.closest(".nf-w"); if (!w) return; OPEN = -78 * (+getComputedStyle(w).getPropertyValue("--nb") || 1); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; lock = null; }, { passive: true });
    list.addEventListener("touchmove", (e) => {
      if (!w) return; const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (lock == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) lock = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (lock !== "x") return;
      dx = Math.min(0, Math.max(OPEN - 30, mx + (w.classList.contains("open") ? OPEN : 0)));
      const b = w.querySelector(".nf"); w.classList.add("swiping"); b.style.transition = "none"; b.style.transform = `translateX(${dx}px)`;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    list.addEventListener("touchend", () => { if (!w || lock !== "x") { w = null; return; } const b = w.querySelector(".nf"); b.style.transition = ""; const ww = w; setTimeout(() => ww.classList.remove("swiping"), 250); nfSwipe(w, dx < OPEN / 2 ? OPEN : 0); w = null; });
  })();

/* ===== 70-profile.js ===== */
/* =====================================================
     PROFILE
     ===================================================== */
  // SEC-06: настройки хранятся отдельно для каждого аккаунта (и для гостя)
  const prefsKey = () => "near_prefs_" + (user ? user.id.slice(0, 12) : "guest");
  let PREFS_KEY = prefsKey();
  const prefs = {};
  function loadPrefs() {
    PREFS_KEY = prefsKey();
    Object.keys(prefs).forEach((k) => delete prefs[k]);
    try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY)) || (user ? {} : JSON.parse(localStorage.getItem("near_prefs") || "{}"))); } catch (e) {}
    mapMode = "screen"; // v15: карта показывает публикации в видимой области, переключателя нет
    qa("#mapMode [data-mm]").forEach((x) => x.classList.toggle("on", x.dataset.mm === mapMode));
    loadFeedPrefs(); loadMapFilters();
  }
  function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {} }
  loadPrefs();
  const PREF_LIST = [["sound", "🔊 Звуки и вибрация", true], ["n_like", "❤️ Лайки", true], ["n_comment", "💬 Комментарии и ответы", true], ["n_msg", "✉️ Сообщения", true], ["incident", "🚨 Сигнал: происшествия рядом", true], ["event", "🎉 Сигнал: события рядом", true], ["deal", "🏷️ Сигнал: акции", false], ["quiet", "🌙 Тихие часы 23:00–08:00 (без звука)", true]];
  const prefOn = (k) => { const d = PREF_LIST.find((x) => x[0] === k); return prefs[k] ?? (d ? d[2] : false); };
  /* ---------- звуки (синтез WebAudio, без файлов) ---------- */
  const Sound = (() => {
    let ctx = null;
    const SEQ = { message: [[880, 0, 0.09], [1320, 0.09, 0.14]], notif: [[660, 0, 0.1], [990, 0.1, 0.16]], send: [[520, 0, 0.06], [780, 0.05, 0.09]],
      post: [[740, 0, 0.1], [988, 0.1, 0.12]], sos: [[880, 0, 0.16], [660, 0.18, 0.16], [880, 0.36, 0.22]] };
    const quietNow = () => { const h = new Date().getHours(); return prefOn("quiet") && (h >= 23 || h < 8); };
    const getCtx = () => { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = ctx || new A(); if (ctx.state === "suspended") ctx.resume(); return ctx; };
    // iPhone разрешает звук только после первого касания
    document.addEventListener("pointerdown", () => { try { getCtx(); } catch (e) {} }, { once: true, capture: true });
    let last = 0;
    function play(kind) {
      if (!prefOn("sound") || quietNow() || document.hidden) return;
      const now = Date.now(); if (kind !== "send" && now - last < 1200) return; last = now; // без дублей подряд
      try {
        const c = getCtx(); if (!c) return; const t0 = c.currentTime + 0.01;
        (SEQ[kind] || SEQ.notif).forEach(([f, dt, d]) => {
          const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.16, t0 + dt + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + d);
          o.connect(g); g.connect(c.destination); o.start(t0 + dt); o.stop(t0 + dt + d + 0.03);
        });
        if (navigator.vibrate && (kind === "message" || kind === "sos")) navigator.vibrate(kind === "sos" ? [90, 60, 90] : 35);
      } catch (e) {}
    }
    return { play };
  })();
  let profTab = "posts", profCounts = null;
  async function renderProfile() {
    const b = $("profBody");
    if (!user) {
      b.innerHTML = `<div class="pf"><div class="big"><div>?</div></div><b>Вы не вошли</b><div class="since">Войдите, чтобы публиковать, комментировать и сохранять</div></div>
        <div class="prof-btns"><button id="pLogin">Войти</button><button id="pSignup">Регистрация</button></div>
        <button class="srow guest-set" id="pGuestSet"><span class="si">⚙</span><span class="st2"><b>Настройки</b><small>тема, язык, правила</small></span><span class="sr">›</span></button>
        ${api.mode === "local" ? '<button class="logout" style="color:var(--muted);border-color:var(--line)" id="pReset">Сбросить демо-данные</button>' : ""}`;
      $("pLogin").onclick = () => showAuth("login"); $("pSignup").onclick = () => showAuth("signup"); $("pGuestSet").onclick = () => go("sv-settings");
      if ($("pReset")) $("pReset").onclick = resetDemo;
      return;
    }
    const cnt = (k) => (profCounts ? profCounts[k] : "…");
    if (profTab === "media") profTab = "posts";
    const nick = user.nickname || user.name, IC2 = {
      share: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
      gear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
      pin: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>',
      cal: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
      save: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
      com: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>'
    };
    // v16.9: профиль в одном понятном формате — шапка, цифры, действия, репутация, разделы, вкладки
    b.innerHTML = `<div class="pv">
      <div class="pv-top"><b translate="no">@${esc(nick)}</b><button type="button" class="pv-ib" id="pShareTop" aria-label="Поделиться профилем">${IC2.share}</button><button type="button" class="pv-ib" id="pGear" aria-label="Настройки">${IC2.gear}</button></div>
      <div class="pv-hero"><button type="button" class="pv-ava" id="pAva" aria-label="Изменить фото">${user.avatar_url ? `<img src="${esc(user.avatar_url)}" alt="">` : esc(initial(nick))}</button>
        <div class="pv-who"><b class="pv-name" translate="no">${esc(user.name || nick)}${vBadge(user)}</b><span class="pv-loc">${IC2.pin}${esc(user.district ? user.district + " район" : "Алматы")}</span><span class="pv-since">В NEAR с ${(() => { const d = new Date(user.created_at || Date.now()); return ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][d.getMonth()] + " " + d.getFullYear(); })()}</span>${user.verified ? "" : '<button type="button" class="pv-warn" id="pVerify">Почта не подтверждена</button>'}</div></div>
      ${user.bio ? `<p class="pv-bio" translate="no">${esc(user.bio)}</p>` : '<button type="button" class="pv-bio add" id="pBioAdd">+ Добавить пару слов о себе</button>'}
      ${instaBtn(user)}
      ${followStats(user.id, { posts: cnt("posts") }, "pc")}
      <div class="pv-acts"><button type="button" class="pv-edit" id="pEdit">Редактировать профиль</button><button type="button" class="pv-sq" id="pShare" aria-label="Поделиться профилем">${IC2.share}</button></div>
      <div id="repBox"><div class="rep-mini sk"></div></div>
      <div class="pv-tiles"><button type="button" id="pMeet"><span style="color:#c79bff">${IC2.cal}</span><b>Мои встречи</b></button><button type="button" id="pSaved"><span style="color:#2bd47d">${IC2.save}</span><b>Сохраненное</b></button><button type="button" id="pCom"><span style="color:#5aa9ff">${IC2.com}</span><b>Сообщества</b></button></div>
      ${api.mode === "local" ? '<div class="demo-strip">🧪 Демо-режим: аккаунт и публикации хранятся только на этом устройстве</div>' : ""}
      <div class="pv-tabs" id="pSeg" role="tablist">${[["posts", "Публикации"], ["meets", "Встречи"], ["reviews", "Отзывы"]].map(([k, t]) => `<button type="button" role="tab" data-t="${k}" class="${profTab === k ? "on" : ""}" aria-selected="${profTab === k}">${t}</button>`).join("")}</div>
      <div id="pList"><div class="spin"></div></div></div>`;
    $("pEdit").onclick = () => editProfile(); $("pGear").onclick = () => go("sv-settings"); $("pAva").onclick = () => editProfile();
    if ($("pBioAdd")) $("pBioAdd").onclick = () => editProfile();
    if ($("pVerify")) $("pVerify").onclick = () => go("sv-settings");
    $("pMeet").onclick = () => myMeetings(); $("pCom").onclick = () => { hist = []; go("v-chats", false); };
    $("pSaved").onclick = () => { profTab = "saved"; qa("#pSeg button").forEach((y) => { y.classList.remove("on"); y.setAttribute("aria-selected", "false"); }); loadProfList(); $("pSeg").scrollIntoView({ block: "start", behavior: "smooth" }); };
    loadRepMini($("repBox"), user.id, true);
    const share = async () => { const url = location.origin + location.pathname + "#user=" + user.id; try { if (navigator.share) { await navigator.share({ title: "NEAR", text: (user.name || nick) + " в NEAR", url }); return; } } catch (e) { if (e.name === "AbortError") return; } try { await navigator.clipboard.writeText(url); toast("🔗 Ссылка на профиль скопирована"); } catch (e) { toast(url); } };
    $("pShare").onclick = share; $("pShareTop").onclick = share;
    qa("#pSeg [data-t]").forEach((x) => (x.onclick = () => { profTab = x.dataset.t; qa("#pSeg button").forEach((y) => { y.classList.toggle("on", y === x); y.setAttribute("aria-selected", y === x); }); loadProfList(); }));
    $("pList").onclick = (e) => { const g = e.target.closest("[data-gpost]"); if (g) return openPost(g.dataset.gpost); postClick(e); };
    api.stats().then((s) => { profCounts = s; const el = $("pcPosts"); if (el) el.textContent = s.posts; }).catch(() => {});
    wireFollowStats(user.id, "pc");
    api.followState(user.id).then((st) => fillFollowStats(st, "pc")).catch(() => {});
    loadProfList();
  }
  async function loadProfList() {
    const box = $("pList"); if (!box) return; box.innerHTML = '<div class="spin"></div>';
    const tab = profTab;
    if (tab === "reviews") { fillReviews(box, user.id); return; }
    try {
      let list = remember(tab === "saved" ? await api.savedPosts() : await api.myPosts());
      if (tab !== profTab) return;
      if (tab === "meets") {
        list = list.filter((p) => p.category === "meetup" || p.category === "event");
        box.innerHTML = list.length ? list.map(card).join("") : '<div class="empty"><b>Встреч пока нет</b>Соберите людей на прогулку, игру или спорт рядом<br><button class="btn btn-main mt12" data-create="meetup">+ Создать встречу</button></div>';
        wireMedia(box); return;
      }
      if (tab === "media") {
        const withM = list.filter((p) => p.media.length);
        box.innerHTML = withM.length ? `<div class="mgrid">${withM.map((p) => { const m = p.media[0]; const src = m.thumb || m.poster || (m.type === "image" ? m.url : ""); return `<button class="mg" data-gpost="${p.id}" style="${src ? `background-image:url('${esc(src)}')` : "background:#000"}">${m.type === "video" ? `<span class="mg-v">▶${m.duration ? " " + fmtDur(m.duration) : ""}</span>` : ""}${p.media.length > 1 ? '<span class="mg-n">❐</span>' : ""}</button>`; }).join("")}</div>`
          : '<div class="empty"><b>Нет фото и видео</b>Публикации с медиа появятся здесь сеткой</div>';
        return;
      }
      box.innerHTML = (tab === "saved" ? '<div class="pv-saved">🔒 Сохраненное · видите только вы</div>' : "") + (list.length ? list.map(card).join("") : `<div class="empty">${tab === "posts" ? '<b>Вы еще ничего не публиковали</b>Расскажите соседям, что происходит рядом<br><button class="btn btn-main mt12" data-create="talk">+ Опубликовать</button>' : "<b>Сохраненного пока нет</b>Нажмите 🔖 на публикации, чтобы сохранить. Это видите только вы"}</div>`);
      wireMedia(box);
      if (profCounts) { profCounts[tab === "saved" ? "saved" : "posts"] = list.length; const el = $(tab === "saved" ? "pcSaved" : "pcPosts"); if (el) el.textContent = list.length; }
    } catch (e) { box.innerHTML = `<div class="empty"><b>Не удалось загрузить</b>${esc(e.message)}<br><button class="btn btn-main mt12" id="plRetry">Повторить</button></div>`; $("plRetry").onclick = loadProfList; }
  }
  function editProfile(focusCover) {
    let avatarFile = null, coverFile = null, removeCover = false;
    openSheet("Редактировать профиль", `<div class="cv-edit" id="cvPrev" style="${user.cover_url ? `background-image:url('${esc(user.cover_url)}')` : ""}"><button class="btn btn-ghost" id="cvBtn" type="button">🖼 ${user.cover_url ? "Сменить обложку" : "Добавить обложку"}</button>${user.cover_url ? '<button class="btn btn-ghost" id="cvDel" type="button">Убрать</button>' : ""}<input type="file" id="cvFile" accept="image/*" hidden></div>
      <div class="av-edit"><span class="ava" id="avPrev" style="background:#ff2e8822;color:#ff6aa8">${user.avatar_url ? `<img src="${esc(user.avatar_url)}" alt="">` : esc(initial(user.name))}</span><button class="btn btn-ghost" id="avBtn" type="button">📷 Сменить фото</button><input type="file" id="avFile" accept="image/*" hidden></div>
      <div class="fld"><label>О себе</label><textarea id="peBio" maxlength="160" placeholder="Пара слов о себе: чем занимаетесь, что любите в районе" style="min-height:64px">${esc(user.bio || "")}</textarea><div class="hint" id="peBioN">${(user.bio || "").length}/160</div></div>
      <div class="fld"><label>Район</label><select id="peDist"><option value="">Не показывать</option>${DISTRICTS.map((d) => `<option ${user.district === d[0] ? "selected" : ""}>${d[0]}</option>`).join("")}</select></div>
      <div class="fld"><label>Instagram</label><input id="peInsta" value="${esc(user.instagram || "")}" placeholder="ваш_ник (без @)" autocapitalize="off" autocomplete="off"></div>
      <div class="err" id="peErr"></div>
      <div class="sheet-btns"><button class="btn btn-ghost" id="peCancel">Отмена</button><button class="btn btn-main" id="peSave">Сохранить</button></div>`);
    $("peBio").oninput = () => ($("peBioN").textContent = $("peBio").value.length + "/160");
    $("avBtn").onclick = () => $("avFile").click();
    $("cvBtn").onclick = () => $("cvFile").click();
    $("cvFile").onchange = (e) => { const f = e.target.files[0]; if (!f) return; try { N.validateFile(f); coverFile = f; removeCover = false; $("cvPrev").style.backgroundImage = `url('${URL.createObjectURL(f)}')`; } catch (err) { toast(err.message); } };
    if ($("cvDel")) $("cvDel").onclick = () => { coverFile = null; removeCover = true; $("cvPrev").style.backgroundImage = ""; $("cvDel").remove(); };
    if (focusCover === true) setTimeout(() => $("cvFile").click(), 50);
    $("avFile").onchange = (e) => { const f = e.target.files[0]; if (!f) return; try { N.validateFile(f); avatarFile = f; $("avPrev").innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; } catch (err) { toast(err.message); } };
    $("peCancel").onclick = closeSheet;
    $("peSave").onclick = async () => {
      try { user = await busy($("peSave"), () => api.updateProfile({ district: $("peDist").value || null, avatarFile, coverFile, removeCover, instagram: $("peInsta").value, bio: $("peBio").value })); closeSheet(); toast("✓ Профиль обновлен"); renderProfile(); if (cur() === "sv-settings") renderSettings(); }
      catch (e) { $("peErr").textContent = e.message; $("peErr").classList.add("on"); }
    };
  }
  /* ---------- экран настроек ---------- */
  // тема и язык — доступны и гостю
  const appearanceGrp = () => `<div class="sgrp"><div class="sg-t">Внешний вид</div>
        <div class="srow"><span class="si">🌓</span><span class="st2"><b>Тема</b></span><span class="rad-ch" id="sTheme">${[["system", "Системная"], ["light", "Светлая"], ["dark", "Темная"]].map(([k, n]) => `<button data-theme="${k}" class="${themeChoice() === k ? "on" : ""}">${n}</button>`).join("")}</span></div>
        <div class="srow"><span class="si">🌐</span><span class="st2"><b>Язык</b><small>${I18N.lang === "kz" ? "казахский перевод — бета, проверяется" : ""}</small></span><span class="rad-ch" id="sLang"><button data-lang="ru" class="${I18N.lang === "ru" ? "on" : ""}">Русский</button><button data-lang="kz" class="${I18N.lang === "kz" ? "on" : ""}">Қазақша</button></span></div>
        ${user ? `<button class="srow" id="sLike"><span class="si">${IC.heartOn}</span><span class="st2"><b>Иконка лайка</b><small>сердце, апорт, огонь, горы, звезда, NEAR</small></span><span class="sr">›</span></button>` : ""}</div>`;
  function bindAppearance() {
    qa("#sTheme [data-theme]").forEach((b) => (b.onclick = () => { try { localStorage.setItem(THEME_KEY, b.dataset.theme); } catch (e) {} themeAnim(); applyTheme(); qa("#sTheme button").forEach((x) => x.classList.toggle("on", x === b)); syncMapTheme(); }));
    if ($("sLike")) $("sLike").onclick = () => likePicker();
    qa("#sLang [data-lang]").forEach((b) => (b.onclick = () => { if (b.dataset.lang !== I18N.lang) I18N.setLang(b.dataset.lang); }));
  }
  function renderSettings() {
    if (!user) {
      $("setBody").innerHTML = appearanceGrp() + `<div class="sgrp"><div class="sg-t">О приложении</div>
        <button class="srow" id="sRules"><span class="si">📜</span><span class="st2"><b>Правила сообщества</b></span><span class="sr">›</span></button>
        <button class="srow" id="sPriv"><span class="si">🔏</span><span class="st2"><b>Политика конфиденциальности</b></span><span class="sr">›</span></button>
        <button class="srow" id="sOnb"><span class="si">▶️</span><span class="st2"><b>Как пользоваться NEAR</b><small>видео на 12 секунд</small></span><span class="sr">›</span></button>
        <button class="srow" id="sBug"><span class="si">🐞</span><span class="st2"><b>Сообщить об ошибке</b></span><span class="sr">›</span></button>
        <div class="s-ver">NEAR ${APP_VERSION}${api.mode === "local" ? " · демо-режим" : ""}</div></div>`;
      bindAppearance(); $("sBug").onclick = bugSheet; $("sRules").onclick = showRules; $("sPriv").onclick = showPrivacy; $("sOnb").onclick = () => maybeOnboard(true);
      return;
    }
    const row = (id, ico, t, sub, right = "›", cls = "") => `<button class="srow ${cls}" id="${id}"><span class="si">${ico}</span><span class="st2"><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span><span class="sr">${right}</span></button>`;
    const tg = (k, on) => `<span class="tg${on ? " on" : ""}" data-tg="${k}"></span>`;
    const notif = PREF_LIST.map(([k, n, d]) => `<div class="srow"><span class="st2"><b>${n}</b></span>${tg(k, prefs[k] ?? d)}</div>`).join("");
    $("setBody").innerHTML = `
      <div class="sgrp"><div class="sg-t">Аккаунт</div>
        ${row("sEmail", "✉️", "Email", esc(user.email || "—") + (user.verified ? ' · <span class="ok-t">подтвержден</span>' : ' · <span class="warn-t">не подтвержден</span>'), "")}
        ${user.provider === "google" ? row("sGoogle", "🔐", "Вход через Google", "пароль не нужен", "") : row("sPass", "🔑", "Сменить пароль", "")}
        ${row("sRecover", "🛟", "Восстановление доступа", "отправить ссылку для сброса пароля на почту")}
        ${row("sOut", "🚪", "Выйти из аккаунта", "", "", "danger")}
        ${row("sDel", "🗑", "Удалить аккаунт", "навсегда, вместе с публикациями и перепиской", "›", "danger")}</div>
      <div class="sgrp"><div class="sg-t">Профиль</div>
        ${row("sEdit", "👤", "Фото, имя, описание", "")}
        ${row("sDist", "📍", "Район", user.district ? esc(user.district) : "не показывается")}
        ${row("sInsta", "📷", "Instagram", user.instagram ? "@" + esc(user.instagram) : "не указан")}
        ${row("sPlaces", "⭐", "Избранные места", "Дом, работа — видите только вы")}</div>
      <div class="sgrp"><div class="sg-t">Приватность</div>
        <div class="srow"><span class="si">🟢</span><span class="st2"><b>Показывать, когда я был(а) в сети</b><small>если выключить, вы тоже не будете видеть статус других</small></span>${tg("show_seen", user.show_seen !== false)}</div>
        <div class="srow"><span class="si">🎯</span><span class="st2"><b>Скрывать точное место в новых публикациях</b><small>метка смещается примерно на 200 м</small></span>${tg("fuzz_default", prefs.fuzz_default ?? true)}</div>
        ${row("sBlocked", "🚫", "Заблокированные", "")}
        <div class="srow"><span class="si">✨</span><span class="st2"><b>Персональные рекомендации</b><small>учитывать, что вы читаете, сохраняете и пропускаете. Если выключить, действия перестанут собираться</small></span>${tg("rec_personal", RecSig.personal)}</div>
        ${row("sRecReset", "♻️", "Сбросить рекомендации", "удалить историю действий и профиль интересов", "")}
        ${row("sHidden", "🙈", "Скрытые публикации", hiddenPosts.size ? hiddenPosts.size + " скрыто · нажмите, чтобы вернуть все" : "нет скрытых", "")}
        <div class="srow"><span class="si">📊</span><span class="st2"><b>Анонимная статистика</b><small>помогает улучшать NEAR: без email, текстов и точного места</small></span>${tg("stats", Obs.on())}</div></div>
      ${pushSection()}
      <div class="sgrp"><div class="sg-t">Уведомления в приложении</div>${notif}
        <div class="s-note">Звуки и сигналы — пока NEAR открыт. Уведомления на заблокированный телефон — в разделе выше.</div></div>
      ${appearanceGrp()}
      <div class="sgrp"><div class="sg-t">Видео</div>
        <div class="srow"><span class="si">▶️</span><span class="st2"><b>Автозапуск без звука</b><small>видео в ленте запускается, когда видно на экране</small></span>${tg("v_autoplay", prefs.v_autoplay ?? true)}</div>
        <div class="srow"><span class="si">📶</span><span class="st2"><b>Экономия трафика</b><small>без автозапуска и предзагрузки видео</small></span>${tg("v_saver", prefs.v_saver ?? false)}</div>
        <div class="srow"><span class="si">🔊</span><span class="st2"><b>Звук при ручном запуске</b><small>автозапуск всегда без звука</small></span>${tg("v_sound", prefs.v_sound ?? false)}</div>
        <div class="srow disabled"><span class="si">💬</span><span class="st2"><b>Субтитры</b><small>появятся вместе с субтитрами RU/KZ/EN</small></span>${tg("v_subs", false)}</div></div>
      <div class="sgrp"><div class="sg-t">Безопасность</div>
        ${row("sSec", "🛡", "Центр безопасности", "сессия, история входов, решения, апелляции")}
        ${user.is_mod ? row("sShield", "🛡", "NEAR Shield", "санкции, апелляции, связанные аккаунты, журнал") : ""}
        ${user.is_mod ? row("sMod", "🚩", "Модерация", "жалобы, публикации, апелляции", '<span class="mini-badge hidden" id="modBadge"></span> ›') : ""}</div>
      <div class="sgrp"><div class="sg-t">О приложении</div>
        ${row("sRules", "📜", "Правила сообщества", "")}
        ${row("sPriv", "🔏", "Политика конфиденциальности", "")}
        ${row("sOnb", "▶️", "Как пользоваться NEAR", "видео на 12 секунд")}
        ${row("sBug", "🐞", "Сообщить об ошибке", "опишите, что пошло не так — ответим в приложении")}
        ${CFG.SUPPORT_EMAIL ? row("sHelp", "💬", "Поддержка по email", esc(CFG.SUPPORT_EMAIL)) : ""}
        <div class="s-ver">NEAR ${APP_VERSION}${api.mode === "local" ? " · демо-режим" : ""}</div>
        ${api.mode === "local" ? row("sReset", "🧹", "Сбросить демо-данные", "", "", "danger") : ""}</div>`;
    const on = (id, f) => { const el = $(id); if (el) el.onclick = f; };
    on("sPass", changePassword); on("sOut", logout); on("sEdit", editProfile); on("sDist", editProfile); on("sInsta", editProfile);
    on("sRecover", () => {
      openSheet("Восстановление доступа", `<div class="dim" style="font-size:13px;margin-bottom:12px">Отправим ссылку для нового пароля на <b>${esc(user.email)}</b>.</div><div class="cap" id="recCap"></div><div class="err" id="recErr"></div><div class="sheet-btns"><button class="btn btn-ghost" id="recNo">Отмена</button><button class="btn btn-main" id="recYes">Отправить</button></div>`);
      if (Cap.on) Cap.mount($("recCap"));
      $("recNo").onclick = closeSheet;
      $("recYes").onclick = async () => { try { await busy($("recYes"), async () => api.resetPassword(user.email, await Cap.token($("recCap")))); closeSheet(); toast("📬 Письмо отправлено"); } catch (e) { $("recErr").textContent = e.message; $("recErr").classList.add("on"); Cap.reset($("recCap")); } };
    });
    on("sDel", deleteAccountFlow);
    on("sBug", bugSheet);
    on("sPlaces", async () => {
      openSheet("Избранные места", '<div class="spin"></div>');
      try {
        const list = await api.placesList();
        $("bsList").innerHTML = (list.length ? list.map((p) => `<button class="opt-row" data-pl="${p.id}">⭐ <span translate="no">${esc(p.name)}</span> · ${fmtDist(p.radius)}${p.notify ? " · 🔔" : ""}<span>›</span></button>`).join("")
          : '<div class="empty"><b>Пока пусто</b>Откройте "Где смотреть?" в ленте и сохраните место</div>') + '<div class="s-note">Места видите только вы. Push о происшествиях рядом — только если вы их включили для места.</div>';
        qa("[data-pl]", $("bsList")).forEach((b) => (b.onclick = () => placeSheet(list.find((x) => x.id === b.dataset.pl))));
      } catch (e) { $("bsList").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    });
    bindPushSection();
    on("sBlocked", blockedSheet); on("sRules", showRules); on("sPriv", showPrivacy); on("sOnb", () => maybeOnboard(true)); on("sReset", resetDemo);
    on("sRecReset", async () => {
      if (!(await confirmSheet("Сбросить рекомендации?", "Удалим историю ваших действий с публикациями и сформированный профиль интересов. Скрытые публикации останутся скрытыми, подписки не изменятся.", "Сбросить", true))) return;
      try { RecSig.clearQueue(); await api.recReset(); toast("♻️ Рекомендации сброшены"); } catch (e) { toast(e.message); }
    });
    on("sHidden", () => { if (!hiddenPosts.size) return; hiddenPosts.clear(); saveHidden(); if (api.recUnhideAll) api.recUnhideAll().catch(() => {}); renderSettings(); feedDirty = true; toast("Скрытые публикации снова в ленте"); });
    on("sHelp", () => { if (CFG.SUPPORT_EMAIL) location.href = "mailto:" + CFG.SUPPORT_EMAIL + "?subject=" + encodeURIComponent("NEAR: вопрос"); else toast("Пока поддержка через модераторов: нажмите ⚑ на любой публикации"); });
    on("sAll", async () => { if (!(await confirmSheet("Выйти на всех устройствах?", "Сеансы на всех телефонах и компьютерах завершатся. Войти можно будет снова.", "Выйти везде", true))) return; try { const was = user.id; Conv.unsub(); await api.signOutAll(); user = null; Cache.wipe(was); cache.clear(); onUserChange(); hist = []; go("v-feed", false); toast("Вы вышли на всех устройствах"); } catch (e) { toast(e.message); } });
    on("sMod", () => go("sv-mod")); on("sSec", () => Shield.center()); on("sShield", () => ShieldAdmin.open());
    if (user.is_mod) api.openReportsCount().then((n) => { if ($("modBadge") && n) { $("modBadge").textContent = n; $("modBadge").classList.remove("hidden"); } }).catch(() => {});
    qa("[data-tg]", $("setBody")).forEach((t) => (t.onclick = async () => {
      const k = t.dataset.tg, val = !t.classList.contains("on"); t.classList.toggle("on", val);
      if (k === "show_seen") { try { user = await api.updateProfile({ show_seen: val }); toast(val ? "Статус \"в сети\" виден соседям" : "Статус \"в сети\" скрыт"); } catch (e) { t.classList.toggle("on", !val); toast(e.message); } return; }
      if (k === "stats") { try { localStorage.setItem("near_stats", val ? "1" : "0"); } catch (e) {} return; }
      if (k === "rec_personal") {
        try { await api.recSetPersonal(val); RecSig.setPersonal(val); toast(val ? "Персональные рекомендации включены" : "Персональные рекомендации выключены. Действия больше не собираются"); }
        catch (e) { t.classList.toggle("on", !val); toast(e.message); }
        return;
      }
      if (k === "v_subs") { t.classList.remove("on"); toast("Субтитры появятся в следующем обновлении"); return; }
      prefs[k] = val; savePrefs();
      if (k === "sound" && val) Sound.play("notif");
      if (k === "v_autoplay" || k === "v_saver") { if (!val || k === "v_saver") Player.pauseAll(); }
    }));
    bindAppearance();
  }
  // поддержка: сообщение об ошибке уходит в приложение (без email и паролей)
  function bugSheet() {
    openSheet("Сообщить об ошибке", `<p class="muted" style="font-size:13px;margin-bottom:10px">Что вы делали и что пошло не так? Не пишите пароли и коды из SMS.</p>
      <div class="fld"><textarea id="bugTx" maxlength="1000" style="min-height:110px" placeholder="Например: не открывается карта после входа"></textarea></div>
      <div class="err" id="bugErr"></div><div class="sheet-btns"><button class="btn btn-ghost" id="bugNo">Отмена</button><button class="btn btn-main" id="bugYes">Отправить</button></div>`);
    $("bugNo").onclick = closeSheet;
    $("bugYes").onclick = async () => {
      const t = $("bugTx").value.trim(); if (t.length < 3) { $("bugErr").textContent = "Опишите проблему подробнее"; $("bugErr").classList.add("on"); return; }
      try { await busy($("bugYes"), () => api.sendFeedback(t, APP_VERSION)); closeSheet(); toast("Спасибо! Сообщение отправлено"); } catch (e) { $("bugErr").textContent = e.message; $("bugErr").classList.add("on"); }
    };
  }
  function showPrivacy() {
    openSheet("Политика конфиденциальности", `<div class="rules" style="font-size:13px;line-height:1.5">
      <p><b>Что мы храним:</b> email, имя, пол, район (если указан), фото профиля, ваши публикации, комментарии, сообщения и место публикаций.</p>
      <p><b>Местоположение:</b> используется, чтобы показать, что рядом. Точное место можно скрыть — метка сместится примерно на 200 м.</p>
      <p><b>Кто что видит:</b> публикации и профиль видят пользователи NEAR. Сохраненное, настройки и заблокированные видите только вы. Файлы из переписки доступны только ее участникам по временной ссылке.</p>
      <p><b>Модерация:</b> модераторы видят жалобы и отмеченные ИИ материалы, но не читают все переписки.</p>
      <p><b>Удаление:</b> публикации и комментарии можно удалить в любой момент. Аккаунт целиком — в Настройках → Аккаунт → "Удалить аккаунт": данные и файлы стираются безвозвратно.</p></div>
      <button class="btn btn-main full" id="privOk">Понятно</button>`);
    $("privOk").onclick = closeSheet;
  }
  function changePassword() {
    openSheet("Сменить пароль", `<div class="fld"><label>Новый пароль</label><div class="pw"><input id="npw" type="password" minlength="6" placeholder="Не короче 6 символов" autocomplete="new-password"><button type="button" data-eye2>👁</button></div></div><div class="err" id="npErr"></div>
      <div class="sheet-btns"><button class="btn btn-ghost" id="npCancel">Отмена</button><button class="btn btn-main" id="npSave">Сохранить</button></div>`);
    document.querySelector("[data-eye2]").onclick = () => { const i = $("npw"); i.type = i.type === "password" ? "text" : "password"; };
    $("npCancel").onclick = closeSheet;
    $("npSave").onclick = async () => {
      try { await busy($("npSave"), () => api.updatePassword($("npw").value)); closeSheet(); toast("✓ Пароль изменен"); }
      catch (e) { $("npErr").textContent = e.message; $("npErr").classList.add("on"); }
    };
  }
  async function logout() {
    if (!(await confirmSheet("Выйти из аккаунта?", "Вы сможете войти снова с тем же email и паролем.", "Выйти", true))) return;
    try { const s = await Push.sub(); if (s) await api.pushRemove(s.endpoint); } catch (e) {}
    const was = user && user.id;
    Conv.unsub(); await api.signOut(); user = null; Cache.wipe(was); cache.clear(); wide = null;
    onUserChange(); hist = []; go("v-feed", false); toast("Вы вышли из аккаунта. Можно смотреть ленту как гость");
  }
  async function resetDemo() {
    if (!(await confirmSheet("Сбросить демо-данные?", "Удалятся все аккаунты и публикации, созданные на этом устройстве, и вернутся примеры.", "Сбросить", true))) return;
    api.resetDemo(); user = null; wide = null; cache.clear(); onUserChange(); toast("Демо-данные сброшены");
  }


  /* =====================================================
     ПРАВИЛА, ЖАЛОБЫ, БЛОКИРОВКИ
     ===================================================== */
  function showRules() {
    openSheet("Правила сообщества NEAR", `<ol class="rules">
      <li>Уважайте соседей: без оскорблений, угроз, травли и дискриминации.</li>
      <li>Публикуйте правду. Ложные ДТП, SOS и фейки удаляются, автор блокируется.</li>
      <li>Без спама, мошенничества и навязчивой рекламы.</li>
      <li>Без откровенных, жестоких и шокирующих фото и видео.</li>
      <li>Не публикуйте чужие личные данные: адреса, номера, документы, лица детей.</li>
      <li>При угрозе жизни сначала звоните 112.</li>
      <li>Грубые слова скрываются автоматически. Фото и сообщения могут проверяться автоматически.</li>
      <li>Нарушения: жалоба ⚑ → проверка модератором → скрытие контента или блокировка аккаунта.</li>
    </ol><button class="btn btn-main full" id="rulesOk">Понятно</button>`);
    $("rulesOk").onclick = () => { closeSheet(); const cb = document.querySelector('#f-signup [name=rules]'); if (cb && $("v-auth").classList.contains("on")) cb.checked = true; };
  }
  function reportSheet({ type, id, user_id, label, timecode }) {
    if (!requireAuth("Войдите, чтобы отправить жалобу")) return;
    const R2 = N.REASONS; let reason = null;
    openSheet("Пожаловаться на " + label, `<div class="reason-list">${Object.entries(R2).map(([k, v]) => `<button class="opt-row" data-reason="${k}">${v}<span></span></button>`).join("")}</div>
      ${timecode != null ? `<div class="s-note">⏱ Момент в видео: <b>${fmtDur(timecode)}</b> — модератор откроет ролик с этого места</div>` : ""}
      <div class="fld mt8"><textarea id="repDet" maxlength="500" placeholder="Подробности (необязательно)" style="min-height:70px"></textarea></div>
      ${user_id && user && user_id !== user.id ? `<label class="rules-check" style="margin:0 0 12px"><input type="checkbox" id="repBlock"> <span>Также заблокировать этого пользователя</span></label>` : ""}
      <div class="err" id="repErr"></div>
      <div class="sheet-btns"><button class="btn btn-ghost" id="repNo">Отмена</button><button class="btn btn-main" id="repYes">Отправить</button></div>`);
    qa("[data-reason]", $("bsList")).forEach((b) => (b.onclick = () => { reason = b.dataset.reason; qa("[data-reason]", $("bsList")).forEach((x) => { x.classList.toggle("on", x === b); x.querySelector("span").textContent = x === b ? "✓" : ""; }); }));
    $("repNo").onclick = closeSheet;
    $("repYes").onclick = async () => {
      if (!reason) { $("repErr").textContent = "Выберите причину"; $("repErr").classList.add("on"); return; }
      try {
        await busy($("repYes"), () => api.report({ type, id, user_id, reason, details: (timecode != null ? `[таймкод ${fmtDur(timecode)}] ` : "") + $("repDet").value }));
        const alsoBlock = $("repBlock") && $("repBlock").checked;
        if (alsoBlock) await api.block(user_id);
        closeSheet(); toast("🛡 Спасибо! Модератор проверит жалобу" + (alsoBlock ? ", пользователь заблокирован" : ""));
        if (alsoBlock) { wide = null; feedDirty = true; loadFeed(); }
      } catch (e) { $("repErr").textContent = e.message; $("repErr").classList.add("on"); }
    };
  }
  async function blockUser(id, name, after) {
    if (!requireAuth("Войдите, чтобы блокировать")) return;
    if (!(await confirmSheet("Заблокировать " + name + "?", "Вы не будете видеть публикации и комментарии этого человека, он не сможет писать вам. Дружба будет удалена. Разблокировать можно в профиле.", "Заблокировать", true))) return;
    try { await api.block(id); toast("🚫 " + name + " заблокирован(а)"); wide = null; feedDirty = true; loadFeed(); if (mapReady) loadMapPosts(); refreshChatBadge(); if (after) after(); }
    catch (e) { toast(e.message); }
  }
  async function blockedSheet() {
    openSheet("Заблокированные", '<div class="spin"></div>');
    try {
      const list = await api.blockedList();
      $("bsList").innerHTML = list.length ? list.map((u) => `<div class="u-row">${ava(u)}<div class="tx"><b>${esc(u.name)}</b><span>${esc(u.district || "")}</span></div><button class="pill-btn ghost" data-unblock="${u.id}">Разблокировать</button></div>`).join("") : '<div class="empty"><b>Список пуст</b>Вы никого не блокировали</div>';
      qa("[data-unblock]", $("bsList")).forEach((b) => (b.onclick = async () => { try { await api.unblock(b.dataset.unblock); b.closest(".u-row").remove(); toast("Пользователь разблокирован"); wide = null; feedDirty = true; } catch (e) { toast(e.message); } }));
    } catch (e) { $("bsList").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }

  /* ---------- обложка, Instagram, подписки ---------- */
  function coverHtml(u, own) {
    const bg = u.cover_url ? ` style="background-image:url('${esc(u.cover_url)}')"` : "";
    return `<div class="pcover${u.cover_url ? " has" : ""}"${bg}>${own ? `<button class="pcover-btn" id="pCoverBtn" aria-label="Обложка">🖼 ${u.cover_url ? "Сменить" : "Добавить обложку"}</button>` : ""}</div>`;
  }
  function instaBtn(u) {
    if (!u.instagram) return "";
    const nick = String(u.instagram).replace(/^@/, "");
    return `<a class="insta-btn" href="https://instagram.com/${encodeURIComponent(nick)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg><span translate="no">@${esc(nick)}</span></a>`;
  }
  const fmtN = (n) => (n == null ? "…" : n >= 10000 ? Math.round(n / 1000) + "K" : n >= 1000 ? (n / 1000).toFixed(1).replace(".0", "") + "K" : n);
  // элементы создаются здесь: id="pcPosts" id="pcFollowers" id="pcFollowing" id="pcFriends" id="ucPosts" id="ucFollowers" id="ucFollowing" id="ucFriends"
  function followStats(id, c, px) {
    return `<div class="ph-stats4"><div><b id="${px}Posts">${fmtN(c.posts)}</b><span>Публикации</span></div><button data-fl="followers"><b id="${px}Followers">${fmtN(c.followers)}</b><span>Подписчики</span></button><button data-fl="following"><b id="${px}Following">${fmtN(c.following_count)}</b><span>Подписки</span></button><button data-fl="friends"><b id="${px}Friends">${fmtN(c.friends)}</b><span>Друзья</span></button></div>`;
  }
  function fillFollowStats(st, px) {
    [["Followers", "followers"], ["Following", "following_count"], ["Friends", "friends"]].forEach(([k, f]) => { const el = $(px + k); if (el) el.textContent = fmtN(st[f]); });
  }
  function wireFollowStats(id, px) {
    const box = $(px + "Followers") && $(px + "Followers").closest(".ph-stats4"); if (!box) return;
    qa("[data-fl]", box).forEach((b) => (b.onclick = () => followListSheet(id, b.dataset.fl)));
  }
  async function followListSheet(id, kind) {
    const T = { followers: "Подписчики", following: "Подписки", friends: "Друзья" };
    openSheet(T[kind], '<div class="spin"></div>');
    try {
      const list = await api.followList(id, kind);
      $("bsList").innerHTML = list.length ? `${kind === "friends" ? '<p class="muted fl-note">Друзья — те, кто подписан друг на друга</p>' : ""}${list.map((x) => `<button class="u-row" data-ou="${x.id}">${ava(x)}<div class="tx"><b translate="no">@${esc(x.nickname || x.name)}${vBadge(x)}</b><span>${esc(x.name || "")}${x.district ? " · " + esc(x.district) : ""}</span></div><span class="chev">›</span></button>`).join("")}`
        : `<div class="empty"><b>${kind === "followers" ? "Подписчиков пока нет" : kind === "following" ? "Подписок пока нет" : "Друзей пока нет"}</b>${kind === "friends" ? "Друзьями становятся, когда подписаны друг на друга" : ""}</div>`;
      qa("[data-ou]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); openUser(b.dataset.ou); }));
    } catch (e) { $("bsList").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }
  function followLabel(u) {
    return u.following && u.followed_by ? ["✓ Друзья", "fb-friends"] : u.following ? ["Вы подписаны", "fb-on"] : u.followed_by ? ["Подписаться в ответ", "fb-back"] : ["Подписаться", "fb-main"];
  }
  function followBtn(u) { const [t, c] = followLabel(u); return `<button class="btn fbtn ${c}" id="uFollow">${t}</button>`; }
  function relLine(u) {
    if (!user || u.blocked) return "";
    if (u.following && u.followed_by) return `<div class="rel-line">🤝 Вы подписаны друг на друга${u.mutual ? ` · ${u.mutual} ${plural(u.mutual, "общий друг", "общих друга", "общих друзей")}` : ""}</div>`;
    if (u.followed_by) return `<div class="rel-line">Подписан(а) на вас</div>`;
    if (u.mutual) return `<div class="rel-line">${u.mutual} ${plural(u.mutual, "общий друг", "общих друга", "общих друзей")}</div>`;
    return "";
  }
  async function toggleFollow(u, btn) {
    if (!requireAuth("Войдите, чтобы подписаться")) return;
    if (u.following) {
      const friends = u.followed_by;
      if (!(await confirmSheet(friends ? "Убрать из друзей?" : "Отписаться?", friends ? "Вы отпишетесь от @" + (u.nickname || u.name) + " и перестанете быть друзьями. Личные сообщения будут недоступны." : "Публикации @" + (u.nickname || u.name) + " пропадут из ленты \"Друзья\".", "Отписаться", true))) return;
    }
    try {
      const st = await busy(btn, () => api.follow(u.id, !u.following));
      Object.assign(u, st);
      if (st.following && st.followed_by) toast("🤝 Теперь вы друзья"); else if (st.following) toast("✓ Вы подписались");
      feedDirty = true;
      if (openUserId === u.id) renderUser(u);
    } catch (e) { toast(e.message); }
  }

  /* =====================================================
     ПРОФИЛЬ ДРУГОГО ПОЛЬЗОВАТЕЛЯ
     ===================================================== */
  let openUserId = null;
  async function openUser(id) {
    if (!id) return;
    if (user && id === user.id) { hist = []; go("v-prof", false); return; }
    openUserId = id; go("sv-user"); $("uBody").innerHTML = '<div class="spin"></div>'; $("uSub").textContent = "";
    try { const u = await api.getProfile(id); if (openUserId === id) renderUser(u); }
    catch (e) { $("uBody").innerHTML = `<div class="empty"><b>Не открылось</b>${esc(e.message)}</div>`; }
  }
  function renderUser(u) {
    // v15.2: подписки и друзья (друзья = взаимная подписка)
    $("uSub").textContent = "";
    const nk = u.nickname || u.name, since = (() => { const d = new Date(u.created_at || Date.now()); return ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][d.getMonth()] + " " + d.getFullYear(); })();
    const pin = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>';
    $("uSub").textContent = "@" + nk;
    // v16.9: чужой профиль в том же формате, что и свой
    $("uBody").innerHTML = `<div class="pv pv-u">
      <div class="pv-hero"><span class="pv-ava">${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="">` : esc(initial(nk))}${isOnline(u) ? '<i class="on-dot"></i>' : ""}</span>
        <div class="pv-who"><b class="pv-name" translate="no">${esc(u.name || nk)}${vBadge(u)}</b><span class="pv-loc">${pin}${esc(u.district ? u.district + " район" : "Алматы")}</span><span class="pv-since">В NEAR с ${since}</span>${seenText(u) ? `<span class="pv-seen${isOnline(u) ? " on" : ""}">${seenText(u)}</span>` : ""}</div></div>
      ${u.bio ? `<p class="pv-bio" translate="no">${esc(u.bio)}</p>` : ""}
      ${instaBtn(u)}
      ${relLine(u)}
      ${followStats(u.id, { posts: u.posts, followers: u.followers, following_count: u.following_count, friends: u.friends }, "uc")}
      ${u.blocked ? `<div class="warn-banner red" style="margin:0 0 12px">🚫 Вы заблокировали этого пользователя<div class="wb-acts"><button id="uUnblock">Разблокировать</button></div></div>` : `<div class="pv-acts">${followBtn(u)}${u.following && u.followed_by ? '<button class="btn btn-ghost pv-2" id="uWrite">Написать</button>' : ""}<button type="button" class="pv-sq" id="uMore" aria-label="Еще">⋯</button></div>`}
      <div id="uRep"><div class="rep-mini sk"></div></div>
      ${user && user.is_mod && user.id !== u.id ? `<button class="more" id="uBan">🛡 Открыть в NEAR Shield</button>` : ""}
      <div class="pv-tabs" id="uSeg" role="tablist">${[["posts", "Публикации"], ["meets", "Встречи"], ["reviews", "Отзывы"]].map(([k, t], i) => `<button type="button" role="tab" data-ut="${k}" class="${i ? "" : "on"}" aria-selected="${!i}">${t}</button>`).join("")}</div>
      <div id="uPosts"><div class="spin"></div></div></div>`;
    wireFollowStats(u.id, "uc");
    if ($("uFollow")) $("uFollow").onclick = () => toggleFollow(u, $("uFollow"));
    if ($("uWrite")) $("uWrite").onclick = () => startChat(u.id);
    const reload = () => openUser(u.id);
    if ($("uBan")) $("uBan").onclick = async () => { await ShieldAdmin.open(); ShieldAdmin.card(u.id); };
    loadRepMini($("uRep"), u.id, false);
    if ($("uUnblock")) $("uUnblock").onclick = async () => { try { await api.unblock(u.id); toast("Разблокирован(а)"); wide = null; feedDirty = true; reload(); } catch (e) { toast(e.message); } };

    if ($("uMore")) $("uMore").onclick = () => {
      openSheet(u.name, `<button class="opt-row" id="umShare">Поделиться профилем<span></span></button><button class="opt-row" id="umRep">⚑ Пожаловаться на пользователя<span>›</span></button><button class="opt-row" id="umBlock" style="color:#ff8a95">🚫 Заблокировать<span></span></button>`);
      $("umShare").onclick = async () => { closeSheet(); const url = location.origin + location.pathname + "#user=" + u.id; try { if (navigator.share) { await navigator.share({ title: "NEAR", text: (u.name || nk) + " в NEAR", url }); return; } } catch (e) { if (e.name === "AbortError") return; } try { await navigator.clipboard.writeText(url); toast("🔗 Ссылка на профиль скопирована"); } catch (e) { toast(url); } };
      $("umRep").onclick = () => reportSheet({ type: "user", id: u.id, user_id: u.id, label: "пользователя" });
      $("umBlock").onclick = () => blockUser(u.id, u.name, reload);
    };
    let uList = null;
    const uTab = async (t) => {
      const box = $("uPosts"); if (!box) return;
      if (t === "reviews") return fillReviews(box, u.id);
      box.innerHTML = '<div class="spin"></div>';
      try { if (!uList) uList = remember(await api.userPosts(u.id)); } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      const list = t === "meets" ? uList.filter((p) => p.category === "meetup" || p.category === "event") : uList;
      box.innerHTML = list.length ? list.map(card).join("") : `<div class="empty">${t === "meets" ? "Встреч пока нет" : "Публикаций пока нет"}</div>`;
      wireMedia(box);
    };
    qa("#uSeg [data-ut]").forEach((x) => (x.onclick = () => { qa("#uSeg button").forEach((y) => { y.classList.toggle("on", y === x); y.setAttribute("aria-selected", y === x); }); uTab(x.dataset.ut); }));
    $("uPosts").onclick = (e) => postClick(e);
    uTab("posts");
  }
  $("uBody").addEventListener("click", (e) => { const b = e.target.closest("[data-post]"); if (b && b.classList.contains("row-post")) openPost(b.dataset.post); });

/* ===== 75-reputation.js ===== */
  /* =====================================================
     NEAR REPUTATION, отзывы после встречи, встречи (Host, co-host, посещаемость)
     ===================================================== */
  const REP_TXT = { high: "Высокая репутация", good: "Хорошая репутация", medium: "Средняя репутация", low: "Низкая репутация", new: "Новый участник · недостаточно данных" };
  const repSkeleton = () => '<div class="rep-card"><div class="spin"></div></div>';
  // полукруглая шкала; заполнение 600 мс (без анимации при reduced motion)
  function gauge(score) {
    const L = 157, v = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
    return `<svg class="gauge" viewBox="0 0 120 70" aria-hidden="true"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#FF7848"/><stop offset=".55" stop-color="#EC398E"/><stop offset="1" stop-color="#A54EE7"/></linearGradient></defs>
      <path d="M10 62a50 50 0 0 1 100 0" fill="none" stroke="var(--line)" stroke-width="10" stroke-linecap="round"/>
      <path class="g-fill" d="M10 62a50 50 0 0 1 100 0" fill="none" stroke="url(#gg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L}" style="--to:${(L * (1 - v)).toFixed(1)}"/></svg>`;
  }
  const stars = (r) => (r == null ? "—" : "★ " + String(r).replace(".", ","));
  async function loadRep(box, uid, mine) {
    if (!box) return;
    let r; try { r = await api.reputation(uid); } catch (e) { box.innerHTML = ""; return; }
    const fresh = r.score == null;
    box.innerHTML = `<div class="rep-card">
      <div class="rep-h"><b>Репутация</b><button class="rep-i" id="repInfo" aria-label="Как считается репутация">ⓘ</button></div>
      <div class="rep-g">${gauge(r.score)}<div class="rep-n">${fresh ? '<b class="new">Новый</b>' : `<b>${r.score}</b><small>из 100</small>`}</div></div>
      <div class="rep-l lvl-${r.level}">${REP_TXT[r.level]}</div>
      <div class="rep-2"><div><small>Организатор</small><b>${stars(r.host_rating)}</b><span>${r.host_reviews} ${plural(r.host_reviews, "отзыв", "отзыва", "отзывов")}</span></div>
        <div><small>Участник</small><b>${stars(r.member_rating)}</b><span>${r.member_reviews} ${plural(r.member_reviews, "отзыв", "отзыва", "отзывов")}</span></div></div>
      <div class="rep-3"><div><small>Посещаемость событий</small><b>${r.attendance_pct == null ? "—" : r.attendance_pct + "%"}</b></div><div><small>Благодарности</small><b>${r.thanks}</b></div></div>
      <p class="rep-note">${fresh ? "Балл появится после 3 отзывов от разных людей и 3 завершенных событий." : "Репутация не является гарантией безопасности."}</p></div>`;
    requestAnimationFrame(() => { const f = box.querySelector(".g-fill"); if (f) f.style.strokeDashoffset = f.style.getPropertyValue("--to"); });
    $("repInfo").onclick = () => openSheet("Из чего складывается репутация", `<div class="rep-parts">${[["Отзывы участников", 30], ["Посещаемость событий", 25], ["Соблюдение правил", 25], ["Полезная активность", 10], ["История аккаунта", 10]]
      .map(([t, w]) => `<div><span>${t}</span><b>${w}%</b><i style="width:${w * 2.4}%"></i></div>`).join("")}</div>
      <p class="dim" style="font-size:12.5px;margin-top:8px">Неподтвержденные жалобы, мало лайков или отсутствие активности балл не снижают. Учитываются только решения модераторов. Начальные веса уточняются по итогам пилота.</p>
      ${mine && r.components ? `<p class="dim" style="font-size:12px;margin-top:6px">Ваши компоненты: отзывы ${r.components.V ?? "—"}, посещаемость ${r.components.A ?? "—"}, правила ${r.components.S ?? "—"}, активность ${r.components.U ?? "—"}, история ${r.components.H ?? "—"}</p>` : ""}`);
  }
  // v16.9: компактная карточка репутации для профиля — подробности по нажатию
  const REP_PILL = { high: "Высокая", good: "Хорошая", medium: "Средняя", low: "Низкая", new: "Новый участник" };
  async function loadRepMini(box, uid, mine) {
    if (!box) return;
    let r; try { r = await api.reputation(uid); } catch (e) { box.innerHTML = ""; return; }
    const pill = r.score == null ? REP_PILL.new : `${REP_PILL[r.level] || ""} · ${r.score}`;
    const cell = (ic, v, t) => `<div><span class="rm-v">${ic}<b>${v}</b></span><small>${t}</small></div>`;
    box.innerHTML = `<button type="button" class="rep-mini" id="repMini">
      <span class="rm-h"><span class="rm-ic">${PV_IC.shield}</span><b>Репутация</b><span class="rm-pill">${pill}</span><i class="rm-chev">›</i></span>
      <span class="rm-row">${cell(PV_IC.star, r.host_rating == null ? "—" : String(r.host_rating).replace(".", ","), "Организатор")}${cell(PV_IC.ppl, r.member_rating == null ? "—" : String(r.member_rating).replace(".", ","), "Участник")}${cell(PV_IC.heart, r.thanks || 0, "Благодарности")}</span></button>`;
    $("repMini").onclick = () => { openSheet("Репутация", '<div id="repFull"><div class="spin"></div></div>'); loadRep($("repFull"), uid, mine); };
  }
  const PV_IC = {
    shield: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
    star: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>',
    ppl: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>'
  };
  async function openReviews(uid, title) {
    go("sv-reviews"); $("rvSub").textContent = title || ""; fillReviews($("rvBody"), uid);
  }
  async function fillReviews(box, uid) {
    if (!box) return; box.innerHTML = '<div class="spin"></div>';
    try {
      const list = await api.userReviews(uid);
      box.innerHTML = list.length ? list.map((r) => `<div class="rv-row"><div class="rv-h">${ava({ name: (r.reviewer && r.reviewer.nickname) || "?", avatar_url: r.reviewer && r.reviewer.avatar_url })}<div><b translate="no">@${esc((r.reviewer && r.reviewer.nickname) || "")}</b><small>${r.target_role === "host" ? "об организаторе" : "об участнике"} · ${timeAgo(r.created_at)}</small></div><span class="rv-s">${"★".repeat(r.rating)}<i>${"★".repeat(5 - r.rating)}</i></span></div>
        ${r.meeting_title ? `<div class="rv-m" translate="no">🤝 ${esc(r.meeting_title.slice(0, 70))}</div>` : ""}${(r.tags || []).length ? `<div class="rv-tags">${r.tags.map((t) => `<span>${esc(N.REVIEW_TAGS[t] || t)}</span>`).join("")}</div>` : ""}
        ${r.comment ? `<p translate="no">${esc(r.comment)}</p>` : ""}<button class="lnk rv-rep" data-rvrep="${r.id}">Пожаловаться</button></div>`).join("")
        : '<div class="empty"><b>Отзывов пока нет</b>Отзывы оставляют участники после события</div>';
      box.onclick = (e) => { const b = e.target.closest("[data-rvrep]"); if (b) reportSheet({ type: "review", id: b.dataset.rvrep, user_id: uid, label: "отзыв" }); };
    } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }
  /* ---------- оценка после встречи ---------- */
  async function reviewSheet(postId) {
    if (!requireAuth("Войдите, чтобы оставить отзыв")) return;
    const [targets, p] = await Promise.all([api.reviewTargets(postId).catch(() => []), api.getPost(postId).catch(() => null)]);
    const left = targets.filter((t) => !t.done);
    if (!left.length) return toast(targets.length ? "Вы уже оценили всех участников этого события 💜" : "Отзыв могут оставить только подтвержденные участники в течение 7 дней после события");
    const t = left[0]; let rating = 0; const tags = new Set();
    const mc = p && p.event && N.MEET_CATS[p.event.meet_cat];
    openSheet("Оцените событие", `<div class="rvf">
      <div class="rvf-meet"><span>${mc ? mc.e : "🤝"}</span><div><b translate="no">${esc(p ? p.text.slice(0, 60) : "Событие")}</b><small>Событие завершено</small></div></div>
      <div class="rvf-who">${ava({ name: t.nickname || "?", avatar_url: t.avatar_url })}<b translate="no">@${esc(t.nickname || "")}</b><small>${t.role === "host" ? "Организатор события" : "Участник события"}</small></div>
      <div class="rvf-stars" role="radiogroup" aria-label="Оценка">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-st="${n}" role="radio" aria-checked="false" aria-label="${n} из 5">☆</button>`).join("")}</div>
      <div class="rvf-n" id="rvN">Выберите оценку</div>
      <div class="lbl">Что вам понравилось?</div>
      <div class="rvf-tags">${Object.entries(N.REVIEW_TAGS).map(([k, v]) => `<button type="button" data-tag="${k}">${v}</button>`).join("")}</div>
      <textarea id="rvTx" maxlength="500" rows="3" placeholder="Расскажите о событии..."></textarea><div class="rvf-cnt"><span id="rvCnt">0</span>/500</div>
      <button class="btn btn-main big" id="rvSend" disabled>Отправить отзыв</button>
      <p class="dim center" style="font-size:12px;margin-top:8px">Отзыв могут оставить только подтвержденные участники. ${left.length > 1 ? `Еще ${left.length - 1} — после этого.` : ""}</p></div>`);
    const L = $("bsList");
    qa("[data-st]", L).forEach((b) => (b.onclick = () => {
      rating = +b.dataset.st; qa("[data-st]", L).forEach((x) => { const on = +x.dataset.st <= rating; x.textContent = on ? "★" : "☆"; x.classList.toggle("on", on); x.setAttribute("aria-checked", +x.dataset.st === rating ? "true" : "false"); });
      b.classList.remove("pick"); void b.offsetWidth; b.classList.add("pick");
      $("rvN").textContent = rating + "/5"; $("rvSend").disabled = false;
    }));
    qa("[data-tag]", L).forEach((b) => (b.onclick = () => { b.classList.toggle("on"); if (tags.has(b.dataset.tag)) tags.delete(b.dataset.tag); else tags.add(b.dataset.tag); }));
    $("rvTx").oninput = () => ($("rvCnt").textContent = $("rvTx").value.length);
    $("rvSend").onclick = async () => {
      try { await busy($("rvSend"), () => api.reviewSubmit(postId, t.user_id, rating, [...tags], $("rvTx").value)); closeSheet(); toast("⭐ Спасибо за отзыв!"); if (left.length > 1) setTimeout(() => reviewSheet(postId), 400); }
      catch (e) { toast(e.message); }
    };
  }
  /* ---------- встреча: участники, отметки, организатор ---------- */
  async function meetingSheet(postId) {
    const [mi, p] = await Promise.all([api.meetingInfo(postId), api.getPost(postId).catch(() => null)]);
    if (!mi) return toast("Событие не найдено");
    const role = mi.role, started = new Date(mi.starts_at) < Date.now(), going = mi.members.filter((m) => m.status === "going");
    const mc = N.MEET_CATS[mi.meet_cat] || N.MEET_CATS.other;
    const ATT = { attended: "✓ был(а)", missed: "не пришел(ла)", disputed: "спорно — проверит модератор", unknown: "не отмечено" };
    openSheet("Событие", `<div class="mt-h"><span class="mt-c">${mc.e} ${mc.n}</span><b translate="no">${esc(p ? p.text.slice(0, 80) : "")}</b>
      <small>${fmtWhen(mi.starts_at)}${mi.ends_at ? " — " + fmtWhen(mi.ends_at) : ""} · ${going.length}${mi.capacity ? "/" + mi.capacity : ""} участников</small>
      ${mi.status === "cancelled" ? `<div class="warn-banner red">Событие отменено${mi.cancel_reason ? ": " + esc(mi.cancel_reason) : ""}</div>` : ""}</div>
      <div class="lbl">Организатор</div><div class="u-row" data-user="${mi.host_id}">${ava({ name: (mi.host && mi.host.nickname) || "?", avatar_url: mi.host && mi.host.avatar_url })}<div class="tx"><b translate="no">@${esc((mi.host && mi.host.nickname) || "")}</b><span>Host${mi.cohost_id ? " · есть co-host" : ""}</span></div></div>
      <div class="lbl mt8">Участники</div>${going.length ? going.map((m) => `<div class="u-row mt-m"><span data-user="${m.user_id}">${ava({ name: m.nickname || "?", avatar_url: m.avatar_url })}</span><div class="tx"><b translate="no">@${esc(m.nickname || "")}${m.user_id === mi.cohost_id ? " · co-host" : ""}</b><span>${started ? ATT[m.attendance] : "идет"}</span></div>
        ${role === "host" || role === "cohost" ? (started ? `<button class="pill-btn" data-mark="${m.user_id}" data-v="1" aria-label="Был">✓</button><button class="pill-btn ghost" data-mark="${m.user_id}" data-v="0" aria-label="Не пришел">✕</button>` : `<button class="pill-btn ghost" data-mact="${m.user_id}" aria-label="Действия с участником">⋯</button>`) : ""}</div>`).join("") : '<div class="empty-mini">Пока никто не вступил</div>'}
      <div class="mt-btns">
        ${role === "member" && started ? '<button class="btn btn-ghost" id="mtSelfY">Я был(а) на событии</button><button class="btn btn-ghost" id="mtSelfN">Я не пришел(ла)</button>' : ""}
        ${mi.chat_id && role ? '<button class="btn btn-ghost" id="mtChat">💬 Чат события</button>' : ""}
        ${role === "member" && !started && mi.status !== "cancelled" ? '<button class="btn btn-ghost" id="mtLeave">Не смогу прийти</button>' : ""}
        ${role === "host" && !started && mi.status !== "cancelled" ? '<button class="btn btn-ghost danger-o" id="mtCancel">Отменить событие</button>' : ""}
      </div>
      <p class="dim" style="font-size:12px;margin-top:8px">Организатор может исключить участника только из своего события или ограничить его в чате события. Блокировка аккаунта — только решение модератора.</p>`);
    const L = $("bsList");
    qa("[data-mark]", L).forEach((b) => (b.onclick = async () => { try { const r = await api.meetingMark(postId, b.dataset.mark, b.dataset.v === "1"); toast(r === "disputed" ? "Отметки расходятся — решит модератор" : "Отмечено"); meetingSheet(postId); } catch (e) { toast(e.message); } }));
    qa("[data-mact]", L).forEach((b) => (b.onclick = () => {
      const uid2 = b.dataset.mact;
      openSheet("Участник", `${role === "host" ? '<button class="opt-row" id="mcCo">⭐ Сделать co-host</button>' : ""}<button class="opt-row danger" id="mcEx">🚪 Исключить из события</button>`);
      if ($("mcCo")) $("mcCo").onclick = async () => { try { await api.meetingSetCohost(postId, uid2); toast("Co-host назначен"); meetingSheet(postId); } catch (e) { toast(e.message); } };
      $("mcEx").onclick = async () => { if (!(await confirmSheet("Исключить участника?", "Он не сможет снова вступить в это событие. Это не блокирует аккаунт в NEAR.", "Исключить", true))) return; try { await api.meetingExclude(postId, uid2, "Исключен организатором"); toast("Участник исключен из события"); meetingSheet(postId); } catch (e) { toast(e.message); } };
    }));
    if ($("mtSelfY")) $("mtSelfY").onclick = async () => { try { await api.meetingMark(postId, user.id, true); toast("Спасибо! Посещаемость учтена"); closeSheet(); } catch (e) { toast(e.message); } };
    if ($("mtSelfN")) $("mtSelfN").onclick = async () => { try { await api.meetingMark(postId, user.id, false); toast("Отмечено"); closeSheet(); } catch (e) { toast(e.message); } };
    if ($("mtChat")) $("mtChat").onclick = () => { closeSheet(); openConv(mi.chat_id); };
    if ($("mtLeave")) $("mtLeave").onclick = async () => { try { await api.meetingLeave(postId); toast(new Date(mi.starts_at) - Date.now() > 2 * 3600e3 ? "Участие отменено — спасибо, что предупредили" : "Участие отменено"); closeSheet(); const q = cache.get(postId); if (q && q.event) { q.event.joined = false; q.event.members--; patchCard(q); } } catch (e) { toast(e.message); } };
    if ($("mtCancel")) $("mtCancel").onclick = async () => { if (!(await confirmSheet("Отменить событие?", "Участники получат уведомление.", "Отменить событие", true))) return; try { await api.meetingCancel(postId, "Организатор отменил(а) событие"); toast("Событие отменено, участники уведомлены"); closeSheet(); } catch (e) { toast(e.message); } };
    L.onclick = (e) => { const u2 = e.target.closest("[data-user]"); if (u2 && !e.target.closest("button[data-mark],button[data-mact]")) { closeSheet(); openUser(u2.dataset.user); } };
  }
  async function myMeetings() {
    const [mine, pend] = await Promise.all([api.myPosts().catch(() => []), api.reviewsPending().catch(() => [])]);
    const hosted = mine.filter((p) => p.category === "meetup");
    openSheet("Мои события", `${pend.length ? '<div class="lbl">Ждут вашего отзыва</div>' + pend.map((x) => `<button class="opt-row" data-rv="${x.post_id}">⭐ <span translate="no">${esc(x.title)}</span><span>${x.left_count}</span></button>`).join("") : ""}
      <div class="lbl mt8">Организую</div>${hosted.length ? hosted.map((p) => `<button class="opt-row" data-mt="${p.id}">🤝 <span translate="no">${esc(p.text.slice(0, 50))}</span><span>${p.event ? fmtWhen(p.event.starts_at) : ""}</span></button>`).join("") : '<div class="empty-mini">Вы еще не создавали событий</div>'}
      <button class="btn btn-main full mt12" data-create="meetup">+ Создать событие</button>`);
    qa("[data-rv]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); reviewSheet(b.dataset.rv); }));
    qa("[data-mt]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); meetingSheet(b.dataset.mt); }));
  }
  // после встречи: предложение оставить отзыв (один раз на встречу в этой вкладке)
  async function promptReviews() {
    if (!user) return;
    const list = await api.reviewsPending().catch(() => []);
    const seen = JSON.parse(sessionStorage.getItem("near_rv_seen") || "[]");
    const x = list.find((r) => !seen.includes(r.post_id)); if (!x) return;
    seen.push(x.post_id); sessionStorage.setItem("near_rv_seen", JSON.stringify(seen));
    const t = $("toast"); t.innerHTML = `⭐ Событие "${esc(x.title.slice(0, 30))}" завершено. <button class="lnk" id="rvGo">Оценить</button>`; t.classList.add("on");
    $("rvGo").onclick = () => { t.classList.remove("on"); reviewSheet(x.post_id); };
    setTimeout(() => t.classList.remove("on"), 7000);
  }

/* ===== 80-chat.js ===== */
/* =====================================================
     ЧАТЫ: общий чат города и района (только текст), личные чаты друзей (v15.3), чаты встреч
     ===================================================== */
  let chTab = "general", chatSeen = -1, convId = null, convInfo = null, replyTo = null, genRoom = null, meetOld = false;
  const meetCache = new Map();
  qa("#chSeg [data-t]").forEach((b) => (b.onclick = () => { if (chTab === b.dataset.t) return; chTab = b.dataset.t; renderChats(); }));
  $("chBell").onclick = () => $("bellBtn").click();
  $("chPin").onclick = () => showRules();
  const shortTime = (iso) => { const d = new Date(iso), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" }) : dfmt(d, { day: "numeric", month: "short" }); };
  const CH_IC = { city: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18zM6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4"/></svg>', district: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>', meeting: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>' };
  const firstLine = (t) => String(t || "").split("\n")[0].trim() || "Чат";
  // "Сегодня, 19:00", "Завтра, 10:00", "2 декабря, 18:00"
  function whenTx(iso) {
    const d = new Date(iso), n = new Date(), t = d.toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" });
    const dd = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / 86400e3);
    return (dd === 0 ? "Сегодня" : dd === 1 ? "Завтра" : dd === -1 ? "Вчера" : dfmt(d, { day: "numeric", month: "long" })) + ", " + t;
  }
  const meetEnded = (p) => !p || !p.event || p.status === "closed" || p.event.status === "cancelled" || (p.event.ends_at ? new Date(p.event.ends_at) : new Date(new Date(p.event.starts_at).getTime() + 3 * 3600e3)) < Date.now();
  async function meetPost(c) {
    if (!c.post_id) return null;
    if (meetCache.has(c.post_id)) return meetCache.get(c.post_id);
    const p = await api.getPost(c.post_id).catch(() => null); if (p) meetCache.set(c.post_id, p); return p;
  }
  function meetRow(c, p) {
    const e = p && p.event, ic = e && e.meet_cat && MEET_IC[e.meet_cat] ? MEET_IC[e.meet_cat] : CH_IC.meeting;
    const host = (c.role && ["host", "cohost"].includes(c.role)) || (p && user && (p.user_id === user.id || (e && e.host_id === user.id)));
    const cnt = e ? `${meetCount(e)}${e.capacity ? "/" + meetTotal(e) : ""} ${plural(meetTotal(e) || meetCount(e), "участник", "участника", "участников")}` : "";
    return `<button class="mt-row${c.unread ? " unread" : ""}" data-conv="${c.id}"><span class="mt-ic">${ic}</span>
      <span class="mt-tx"><b translate="no">${esc(firstLine(c.title))}</b><span><i class="${host ? "org" : ""}">${host ? "Организатор" : "Участник"}</i>${cnt ? " · " + cnt : ""}</span>
        ${e ? `<span class="mt-when"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>${whenTx(e.starts_at)}</span>` : ""}<span class="mt-last" translate="no">${c.last_text ? `${esc(c.last_nick || "")}: ${esc(c.last_text)}` : "Начните общение с участниками"}</span></span>
      ${c.unread ? `<span class="badge-n">${c.unread > 99 ? "99+" : c.unread}</span>` : ""}</button>`;
  }
  function setChMode() {
    qa("#chSeg button").forEach((x) => x.classList.toggle("on", x.dataset.t === chTab));
    const gen = chTab === "general" && !!user;
    $("v-chats").classList.toggle("gen", gen); $("chGeneral").classList.toggle("hidden", !gen); $("chBody").classList.toggle("hidden", gen);
  }
  async function renderChats() {
    setChMode();
    const box = $("chBody");
    if (!user) { box.innerHTML = `<div class="empty"><b>Общий чат и чаты событий</b>Общайтесь с соседями и участниками событий после входа<br><button class="btn btn-main mt12" id="chLogin">Войти</button></div>`; $("chLogin").onclick = () => showAuth("login"); return; }
    try {
      const list = await api.chatList();
      const meets = list.filter((c) => c.kind === "meeting"), mu = meets.reduce((t, c) => t + (c.unread || 0), 0);
      $("meetBadge").textContent = mu > 99 ? "99+" : mu; $("meetBadge").classList.toggle("hidden", !mu);
      const dms = list.filter((c) => c.kind === "dm"), du = dms.reduce((t, c) => t + (c.unread || 0), 0);
      $("dmBadge").textContent = du > 99 ? "99+" : du; $("dmBadge").classList.toggle("hidden", !du);
      if (chTab === "general") return renderGeneral(list);
      if (chTab === "dm") return renderDms(list, dms);
      if (chTab === "meet") {
        if (!box.querySelector(".mt-row")) box.innerHTML = '<div class="spin"></div>';
        const posts = await Promise.all(meets.map(meetPost));
        const rows = meets.map((c, i) => ({ c, p: posts[i] })), act = rows.filter((r) => !meetEnded(r.p)), old = rows.filter((r) => meetEnded(r.p));
        if (chTab !== "meet") return;
        box.innerHTML = (act.length ? `<div class="mt-h"><b>Активные события</b><span>${act.length}</span></div>` + act.map((r) => meetRow(r.c, r.p)).join("")
          : `<div class="empty mt-empty"><b>Активных событий нет</b>Вступите в событие или создайте свое — чат участников появится здесь<div class="row2 mt12"><button class="btn btn-ghost" id="mtFind">Найти событие</button><button class="btn btn-main" id="mtNew">Создать</button></div></div>`)
          + (old.length ? `<button class="mt-old" id="mtOld"><span class="mt-ic sm">${CH_IC.meeting}</span><span><b>Завершенные события</b><em>${old.length} ${plural(old.length, "чат", "чата", "чатов")}</em></span><i class="${meetOld ? "open" : ""}">›</i></button>${meetOld ? old.map((r) => meetRow(r.c, r.p)).join("") : ""}` : "");
        if ($("mtOld")) $("mtOld").onclick = () => { meetOld = !meetOld; renderChats(); };
        if ($("mtFind")) $("mtFind").onclick = () => { feedCat = "meetup"; renderModeBar(); hist = []; go("v-feed", false); loadFeed(); };
        if ($("mtNew")) $("mtNew").onclick = () => openCreate({ type: "meetup" });
        return;
      }
    } catch (e) { box.classList.remove("hidden"); $("chGeneral").classList.add("hidden"); box.innerHTML = `<div class="empty"><b>Ошибка</b>${esc(e.message)}<br><button class="btn btn-main mt12" id="chRetry">Повторить</button></div>`; $("chRetry").onclick = renderChats; }
  }
  // "Личные": закрепленный общий чат Алматы и переписки с друзьями
  function renderDms(list, dms) {
    const city = list.find((c) => c.kind === "city");
    $("chBody").innerHTML = `<button class="dm-new" id="dmNew"><span>✏️</span><b>Написать другу</b><small>друзья — те, кто подписан друг на друга</small></button>
      ${city ? `<button class="dm-row dm-pin" data-gotab="general"><span class="ch-room-ic k-city">${CH_IC.city}</span><span class="dm-tx"><b>📌 ${esc(firstLine(city.title))}</b><span translate="no">${city.last_text ? esc(city.last_nick || "") + ": " + esc(city.last_text) : "Общий чат города · только текст"}</span></span>${city.last_message_at ? `<i class="dm-time">${shortTime(city.last_message_at)}</i>` : ""}</button>` : ""}
      ${dms.length ? dms.map((c) => `<button class="dm-row${c.unread ? " unread" : ""}" data-conv="${c.id}"><span class="ava-w">${ava({ name: c.other_nick || "?", avatar_url: c.other_avatar })}${c.other_seen && Date.now() - new Date(c.other_seen) < 5 * 60e3 ? '<i class="on-dot"></i>' : ""}</span>
        <span class="dm-tx"><b translate="no">@${esc(c.other_nick || "пользователь")}</b><span translate="no">${c.last_nick && user && c.last_nick === user.nickname ? "Вы: " : ""}${esc(c.last_text || "")}</span></span>
        <span class="dm-side">${c.last_message_at ? `<i class="dm-time">${shortTime(c.last_message_at)}</i>` : ""}${c.unread ? `<span class="badge-n">${c.unread > 99 ? "99+" : c.unread}</span>` : ""}</span></button>`).join("")
        : `<div class="empty dm-empty"><b>Личных переписок пока нет</b>Писать можно друзьям — тем, кто подписан на вас и на кого подписаны вы. Можно отправлять фото, видео, голосовые, место и публикации</div>`}`;
    $("dmNew").onclick = () => pickFriend("Написать другу").then((f) => f && openDm(f.id)).catch((e) => toast(e.message));
  }
  // выбор друга: для новой переписки и для отправки публикации
  function pickFriend(title) {
    return new Promise(async (res) => {
      openSheet(title, '<div class="spin"></div>');
      try {
        const list = await api.friends();
        $("bsList").innerHTML = list.length ? `<input class="qin" id="pfQ" placeholder="Поиск по никнейму" autocomplete="off"><div id="pfList">${list.map((x) => `<button class="u-row" data-pf="${x.id}" data-n="${esc((x.nickname || x.name || "").toLowerCase())}">${ava(x)}<div class="tx"><b translate="no">@${esc(x.nickname || x.name)}</b><span>${esc(x.district || "Алматы")}</span></div><span class="chev">›</span></button>`).join("")}</div>`
          : '<div class="empty"><b>Друзей пока нет</b>Друзья — те, кто подписан друг на друга. Подпишитесь на соседей в их профиле</div>';
        if ($("pfQ")) $("pfQ").oninput = () => { const q = $("pfQ").value.trim().toLowerCase().replace(/^@/, ""); qa("[data-pf]", $("bsList")).forEach((b) => b.classList.toggle("hidden", !!q && !b.dataset.n.includes(q))); };
        qa("[data-pf]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); res(list.find((x) => x.id === b.dataset.pf)); }));
      } catch (e) { $("bsList").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    });
  }
  async function openDm(userId) {
    if (!requireAuth("Войдите, чтобы писать друзьям")) return;
    try {
      const cid = await api.dmOpen(userId);
      RecSig.jobChat(userId);
      let info = (await api.chatList().catch(() => [])).find((c) => c.id === cid);
      if (!info) { const p = await api.getProfile(userId).catch(() => ({})); info = { id: cid, kind: "dm", title: "Личный чат", other_id: userId, other_nick: p.nickname || p.name, other_avatar: p.avatar_url, other_seen: p.last_seen_at, friend: true }; }
      await openConv(cid, { info });
    }
    catch (e) { toast(e.message); }
  }
  // "Общий чат": чат города (и района, если указан) прямо во вкладке
  function renderGeneral(list) {
    const rooms = list.filter((c) => c.kind === "city" || c.kind === "district");
    if (!genRoom || !rooms.some((c) => c.id === genRoom)) genRoom = (rooms.find((c) => c.kind === "city") || rooms[0] || {}).id;
    const room = rooms.find((c) => c.id === genRoom);
    $("chRooms").classList.toggle("hidden", rooms.length < 2);
    $("chRooms").innerHTML = rooms.map((c) => `<button data-room="${c.id}" class="${c.id === genRoom ? "on" : ""}">${c.kind === "city" ? "Город" : "Мой район"}${c.unread && c.id !== genRoom ? `<span class="ch-cnt">${c.unread}</span>` : ""}</button>`).join("");
    if (!room) { $("chRoom").innerHTML = ""; $("convSlot").innerHTML = '<div class="empty">Общий чат пока недоступен</div>'; return; }
    $("chRoom").innerHTML = `<span class="ch-room-ic k-${room.kind}">${CH_IC[room.kind]}</span><div><b translate="no">${esc(firstLine(room.title))}</b><span>${room.kind === "city" ? "Городское сообщество" : "Соседи вашего района"}</span></div><button class="ch-room-m" id="chRoomMenu" aria-label="Меню чата">⋮</button>`;
    $("chRoomMenu").onclick = () => { convInfo = room; $("convMenu").click(); };
    if (convId === room.id && $("convSlot").contains($("convBody"))) { Conv.catchUp(); return; }
    openConv(room.id, { embed: true, info: room });
  }
  $("chRooms").onclick = (e) => { const b = e.target.closest("[data-room]"); if (!b || b.dataset.room === genRoom) return; genRoom = b.dataset.room; renderChats(); };
  $("chBody").onclick = async (e) => {
    let b;
    if ((b = e.target.closest("[data-accept]"))) { try { await api.acceptFriend(b.dataset.accept); toast("🤝 Теперь вы друзья"); renderChats(); refreshChatBadge(); } catch (er) { toast(er.message); } return; }
    if ((b = e.target.closest("[data-decline]"))) { try { await api.removeFriend(b.dataset.decline); toast("Заявка удалена"); renderChats(); refreshChatBadge(); } catch (er) { toast(er.message); } return; }
    if ((b = e.target.closest("[data-gotab]"))) { chTab = b.dataset.gotab; return renderChats(); }
    if ((b = e.target.closest("[data-conv]"))) return openConv(b.dataset.conv);
    if ((b = e.target.closest("[data-user]"))) return openUser(b.dataset.user);
  };
  async function refreshChatBadge(notify) {
    if (!api || !user) { $("chatBadge").classList.add("hidden"); return; }
    try {
      // на значке "Чаты" — только непрочитанные сообщения (заявки в друзья приходят в уведомления)
      const list = await api.chatList();
      const m = list.reduce((t, c) => t + (c.unread || 0), 0), n = Math.min(m, 99);
      $("chatBadge").textContent = n > 9 ? "9+" : n; $("chatBadge").classList.toggle("hidden", !n);
      if (notify && chatSeen >= 0 && m > chatSeen && cur() !== "sv-conv" && prefOn("n_msg")) Sound.play("message");
      chatSeen = m;
    } catch (e) {}
  }
  // личные сообщения — только друзьям (взаимная подписка)
  function startChat(userId) { if (userId) return openDm(userId); chTab = "dm"; hist = []; go("v-chats", false); }

  /* поиск по никнейму */
  let fT = null;
  $("fq").oninput = () => { clearTimeout(fT); fT = setTimeout(async () => {
    const q = $("fq").value.trim().replace(/^@/, "");
    if (q.length < 2) { $("fRes").innerHTML = '<div class="dim center" style="font-size:12px;padding:20px">Введите минимум 2 символа никнейма</div>'; return; }
    $("fRes").innerHTML = '<div class="spin"></div>';
    try { const list = await api.searchUsers(q); $("fRes").innerHTML = list.length ? list.map((u) => `<button class="u-row" data-user="${u.id}">${ava(u)}<div class="tx"><b translate="no">@${esc(u.nickname || u.name)}</b><span>${u.district ? esc(u.district) : "Алматы"}</span></div></button>`).join("") : '<div class="empty">Никого не нашли</div>'; }
    catch (e) { $("fRes").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }, 300); };
  $("fRes").onclick = (e) => { const b = e.target.closest("[data-user]"); if (b) openUser(b.dataset.user); };

  /* =====================================================
     ОТКРЫТЫЙ ЧАТ: сообщения, ответы, реакции
     ===================================================== */
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }));
  const REACT = ["❤️", "👍", "😂", "😮", "😢", "🙏"];
  const Conv = {
    msgs: new Map(), off: null,
    reset() { this.msgs.clear(); this.unsub(); },
    sub() { this.unsub(); if (!convId || !api.subscribeChat) return; const id = convId; this.off = api.subscribeChat(id, (t) => { if (t === "insert" && convId === id) this.catchUp(); }, (st) => { if (["CHANNEL_ERROR", "TIMED_OUT"].includes(st)) this.poll(); }); },
    unsub() { if (this.off) { try { this.off(); } catch (e) {} this.off = null; } clearTimeout(this.pT); },
    poll() { clearTimeout(this.pT); this.pT = setTimeout(() => { if (convId && !document.hidden) this.catchUp(); this.poll(); }, 15000); },
    async catchUp() { if (!convId) return; const id = convId; const rows = await api.chatPage(id).catch(() => null); if (!rows || convId !== id) return; rows.forEach((m) => this.msgs.set(m.id, m)); render(true); api.chatRead(id).catch(() => {}); },
    statusChanged() {}, onRow() { this.catchUp(); }
  };
  // тело переписки одно: показываем его во вкладке "Общий чат" или на отдельном экране
  function mountConv(embed) { const t = embed ? $("convSlot") : $("sv-conv"); if ($("convBody").parentNode !== t) t.appendChild($("convBody")); }
  async function openConv(cid, { embed = false, info = null } = {}) {
    if (!requireAuth("Войдите, чтобы открыть чат", { t: "chat", a: cid })) return;
    if (!embed) go("sv-conv");
    mountConv(embed); Conv.reset(); convId = cid; replyTo = null; $("cvReply").classList.add("hidden");
    $("convMsgs").innerHTML = '<div class="spin"></div>';
    if (!info) { const list = await api.chatList().catch(() => []); info = list.find((c) => c.id === cid); }
    convInfo = info || { id: cid, title: "Чат", kind: "city" };
    setComposerMode();
    if (!embed) await convHeader();
    try { const rows = await api.chatPage(cid); if (convId !== cid) return; rows.forEach((m) => Conv.msgs.set(m.id, m)); render(true); api.chatRead(cid).catch(() => {}); refreshChatBadge(); }
    catch (e) { $("convMsgs").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    Conv.sub();
  }
  // вложения — только в личном чате; если дружба закончилась, писать нельзя
  function setComposerMode() {
    const dm = convInfo && convInfo.kind === "dm", locked = dm && convInfo.friend === false;
    $("attBtn").classList.toggle("hidden", !dm);
    $("composer").classList.toggle("hidden", !!locked);
    $("dmLocked").classList.toggle("hidden", !locked);
    if (locked) $("dmLocked").innerHTML = `Вы больше не друзья — новые сообщения недоступны. История сохранена<button class="btn btn-ghost mt12" data-user="${convInfo.other_id}">Открыть профиль</button>`;
    $("msgIn").placeholder = dm ? "Сообщение..." : "Сообщение в общий чат...";
  }
  $("dmLocked").onclick = (e) => { const b = e.target.closest("[data-user]"); if (b) openUser(b.dataset.user); };
  // шапка чата встречи: дата, место, заполненность
  async function convHeader() {
    const c = convInfo, meet = c.kind === "meeting";
    if (c.kind === "dm") {
      $("convWho").innerHTML = `<button class="dm-who" data-user="${c.other_id}">${ava({ name: c.other_nick || "?", avatar_url: c.other_avatar })}<div><b translate="no">@${esc(c.other_nick || "")}</b><small>${c.other_seen ? (Date.now() - new Date(c.other_seen) < 5 * 60e3 ? "в сети" : "был(а) " + timeAgo(c.other_seen)) : "друг"}</small></div></button>`;
      $("convWho").querySelector("[data-user]").onclick = () => openUser(c.other_id);
      $("convMeet").classList.add("hidden"); $("convMeet").innerHTML = ""; return;
    }
    const p = meet ? await meetPost(c) : null, e = p && p.event;
    const ic = meet ? (e && MEET_IC[e.meet_cat]) || CH_IC.meeting : CH_IC[c.kind] || CH_IC.city;
    const sub = meet ? (e ? `${meetCount(e)}${e.capacity ? "/" + meetTotal(e) : ""} ${plural(meetTotal(e) || meetCount(e), "участник", "участника", "участников")}` : "Участники события") : c.kind === "city" ? "Городское сообщество" : "Чат района";
    $("convWho").innerHTML = `<span class="ch-room-ic k-${c.kind}">${ic}</span><div><b translate="no">${esc(firstLine(c.title))}</b><small>${sub}</small></div>`;
    const box = $("convMeet");
    if (!meet || !e) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const dn = typeof nearestDistrict === "function" ? nearestDistrict(p) : null, pct = e.capacity ? Math.min(100, Math.round((meetCount(e) / meetTotal(e)) * 100)) : null;
    box.innerHTML = `<div class="cm-row">${CR_IC.cal}<b>${whenTx(e.starts_at)}</b>${meetEnded(p) ? '<span class="cm-end">завершена</span>' : ""}</div>
      <button class="cm-row cm-loc" id="cmLoc">${CR_IC.pin}<span>${dn ? esc(dn) + " район" : "Алматы"} · ${fmtDist(D(p))} от вас</span>${CR_IC.chev}</button>
      ${pct != null ? `<div class="cm-bar"><div><span>Участники события</span><b>${meetCount(e)}/${meetTotal(e)}</b></div><i><s style="width:${pct}%"></s></i></div>` : `<div class="cm-bar"><div><span>Участники события</span><b>${meetCount(e)}</b></div></div>`}`;
    box.classList.remove("hidden");
    $("cmLoc").onclick = () => showOnMap(p.id);
  }
  // разделитель дней: "Сегодня", "Вчера", "28 ноября"
  function dayTx(iso) { const d = new Date(iso), n = new Date(), dd = Math.round((new Date(n.toDateString()) - new Date(d.toDateString())) / 86400e3); return dd === 0 ? "Сегодня" : dd === 1 ? "Вчера" : dfmt(d, { day: "numeric", month: "long" }); }
  function render(scroll) {
    const box = $("convMsgs"), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const list = [...Conv.msgs.values()].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    let day = "";
    box.innerHTML = list.length ? list.map((m) => { const d = dayTx(m.created_at), sep = d !== day ? `<div class="day-sep"><span>${d}</span></div>` : ""; day = d; return sep + bubble(m); }).join("")
      : '<div class="empty-mini">Сообщений пока нет. Начните разговор — вежливо и по делу 🙂</div>';
    if (scroll || atEnd) box.scrollTop = box.scrollHeight;
  }
  // цвет имени — постоянный для каждого участника
  const NICK_C = ["#ff5fa2", "#b07cff", "#4cc38a", "#3da5ff", "#ffb020", "#ff7a59", "#2ec4b6"];
  const nickColor = (id) => { let h = 0; for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return NICK_C[h % NICK_C.length]; };
  function bubble(m) {
    const mine = user && m.sender_id === user.id, R = m.reactions || {}, col = nickColor(m.sender_id);
    const reacts = Object.keys(R).length ? `<div class="rx">${Object.entries(R).map(([e, n]) => `<button class="rx-b${(m.mine_reactions || []).includes(e) ? " on" : ""}" data-react="${m.id}" data-e="${e}" aria-label="${e} ${n}">${e} ${n}</button>`).join("")}</div>` : "";
    const rnick = m.reply_nick && user && m.reply_nick === user.nickname ? "Вы" : m.reply_nick || "";
    return `<div class="gmsg${mine ? " mine" : ""}${m.pending ? " sending" : ""}" data-msg="${m.id}">
      ${mine ? "" : `<button class="g-ava" data-user="${m.sender_id}" aria-label="${esc(m.nickname || "")}">${ava({ name: m.nickname || "?", avatar_url: m.avatar_url }, col)}</button>`}
      <div class="g-b" data-mmenu="${m.id}">${mine ? "" : `<b class="g-nick" data-user="${m.sender_id}" style="color:${col}" translate="no">${esc(m.nickname || "")}</b>`}
        ${m.reply_to ? `<div class="g-reply" translate="no"><b>${esc(rnick)}</b><span>${esc(m.reply_text || "")}</span></div>` : ""}
        ${mediaHtml(m)}
        ${m.text || !m.kind || m.kind === "text" ? `<div class="g-t" translate="no">${esc(m.text || "")}<span class="g-m">` : `<div class="g-t g-t0"><span class="g-m">`}${m.mod_status === "pending" ? "на проверке · " : ""}${m.pending ? "🕓" : new Date(m.created_at).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" })}${mine && !m.pending ? " ✓" : ""}</span></div></div>
      ${reacts}</div>`;
  }
  const fmtSec = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const postCache = new Map();
  function mediaHtml(m) {
    const k = m.kind || "text";
    if (k === "text") return "";
    if (m.pending && m.upload) return `<div class="g-up">⏳ ${esc(m.upload)}</div>`;
    if (k === "image") return m.media_url ? `<button class="g-img" data-img="${esc(m.media_url)}"><img src="${esc(m.media_url)}" alt="Фото" loading="lazy"></button>` : '<div class="g-up">📷 Фото недоступно</div>';
    if (k === "video") return m.media_url ? `<video class="g-vid" src="${esc(m.media_url)}" controls playsinline preload="metadata"></video>` : '<div class="g-up">🎬 Видео недоступно</div>';
    if (k === "voice") return m.media_url ? `<div class="g-voice"><span>🎤</span><audio src="${esc(m.media_url)}" controls preload="metadata"></audio>${m.duration ? `<i>${fmtSec(m.duration)}</i>` : ""}</div>` : '<div class="g-up">🎤 Голосовое недоступно</div>';
    if (k === "location") return `<a class="g-loc" href="https://2gis.kz/almaty/geo/${m.lng}%2C${m.lat}" target="_blank" rel="noopener"><span class="g-loc-map"><i>📍</i></span><span><b>Место</b><small>Открыть в 2ГИС · маршрут</small></span></a>`;
    if (k === "post") {
      const p = postCache.get(m.ref_post);
      if (!p && m.ref_post) api.getPost(m.ref_post).then((x) => { if (x) { postCache.set(m.ref_post, x); render(); } }).catch(() => postCache.set(m.ref_post, null));
      if (!p) return `<button class="g-post" data-opost="${m.ref_post || ""}"><span class="g-post-t">📰 Публикация${p === null ? " недоступна" : "..."}</span></button>`;
      const c = CATS[p.category] || {}, md = (p.media || [])[0], src = md && (md.thumb || md.poster || (md.type === "image" ? md.url : ""));
      return `<button class="g-post" data-opost="${p.id}">${src ? `<span class="g-post-img" style="background-image:url('${esc(src)}')"></span>` : ""}<span class="g-post-t"><em style="color:${c.c || "inherit"}">${c.e || ""} ${esc(c.n || "Публикация")}</em><span translate="no">${esc((p.text || "").slice(0, 110))}</span></span></button>`;
    }
    return "";
  }
  $("convMsgs").onclick = async (e) => {
    let b;
    if ((b = e.target.closest("[data-user]"))) return openUser(b.dataset.user);
    if ((b = e.target.closest("[data-img]"))) return openViewer(b.dataset.img);
    if ((b = e.target.closest("[data-opost]"))) { if (b.dataset.opost) openPost(b.dataset.opost); return; }
    if (e.target.closest("a, video, audio")) return;
    if ((b = e.target.closest("[data-react]"))) return react(b.dataset.react, b.dataset.e);
    if ((b = e.target.closest("[data-mmenu]"))) return msgMenu(b.dataset.mmenu);
  };
  async function react(id, emoji) {
    const m = Conv.msgs.get(id); if (!m) return;
    try { const on = await api.chatReact(id, emoji); m.reactions = m.reactions || {}; m.mine_reactions = m.mine_reactions || [];
      m.reactions[emoji] = Math.max(0, (m.reactions[emoji] || 0) + (on ? 1 : -1)); if (!m.reactions[emoji]) delete m.reactions[emoji];
      m.mine_reactions = on ? [...m.mine_reactions, emoji] : m.mine_reactions.filter((x) => x !== emoji); render(); }
    catch (er) { toast(er.message); }
  }
  function msgMenu(id) {
    const m = Conv.msgs.get(id); if (!m) return;
    const mine = user && m.sender_id === user.id, host = convInfo && convInfo.kind === "meeting" && ["host", "cohost"].includes(convInfo.role);
    openSheet("Сообщение", `<div class="rx-pick">${REACT.map((e) => `<button data-pick="${e}" aria-label="Реакция ${e}">${e}</button>`).join("")}</div>
      <button class="opt-row" id="mmReply">↩️ Ответить</button>${m.text ? '<button class="opt-row" id="mmCopy">📋 Скопировать текст</button>' : ""}
      ${mine ? "" : `<button class="opt-row" id="mmReport">🚩 Пожаловаться</button>`}${host && !mine ? `<button class="opt-row danger" id="mmRestrict">⏸ Ограничить в этом чате на 24 часа</button>` : ""}`);
    qa("[data-pick]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); react(id, b.dataset.pick); }));
    $("mmReply").onclick = () => { closeSheet(); replyTo = m; $("cvReply").querySelector("span").innerHTML = `Ответ <b>@${esc(m.nickname || "")}</b>: ${esc((m.text || MLABEL[m.kind] || "").slice(0, 60))}`; $("cvReply").classList.remove("hidden"); $("msgIn").focus(); };
    if ($("mmCopy")) $("mmCopy").onclick = () => { closeSheet(); navigator.clipboard && navigator.clipboard.writeText(m.text).then(() => toast("Скопировано")); };
    if ($("mmReport")) $("mmReport").onclick = () => { closeSheet(); reportSheet({ type: "chat_message", id, user_id: m.sender_id, label: "сообщение" }); };
    if ($("mmRestrict")) $("mmRestrict").onclick = async () => { closeSheet(); try { await api.chatRestrict(convId, m.sender_id, 24); toast("Участник ограничен в этом чате на 24 часа"); } catch (er) { toast(er.message); } };
  }
  $("cvReplyX").onclick = () => { replyTo = null; $("cvReply").classList.add("hidden"); };
  $("convMenu").onclick = () => {
    if (!convInfo) return;
    if (convInfo.kind === "dm") {
      openSheet("@" + (convInfo.other_nick || ""), `<button class="opt-row" id="cmProf">👤 Профиль</button><button class="opt-row" id="cmRules">📜 Правила общения</button><button class="opt-row danger" id="cmBlock">🚫 Заблокировать</button>`);
      $("cmProf").onclick = () => { closeSheet(); openUser(convInfo.other_id); };
      $("cmRules").onclick = () => { closeSheet(); showRules(); };
      $("cmBlock").onclick = () => { closeSheet(); blockUser(convInfo.other_id, "@" + convInfo.other_nick, () => { hist = []; chTab = "dm"; go("v-chats", false); }); };
      return;
    }
    openSheet(convInfo.title, `${convInfo.kind === "meeting" && convInfo.post_id ? `<button class="opt-row" id="cmMeet">🤝 Открыть событие</button>` : ""}<button class="opt-row" id="cmRules">📜 Правила общения</button>`);
    if ($("cmMeet")) $("cmMeet").onclick = () => { closeSheet(); openPost(convInfo.post_id); };
    $("cmRules").onclick = () => { closeSheet(); showRules(); };
  };
  $("composer").onsubmit = async (e) => {
    e.preventDefault(); const inp = $("msgIn"), text = inp.value.trim(); if (!text || !convId) return;
    const pre = N.clean(text, "chat");
    if (pre.verdict === "block") return toast(pre.reasons.includes("bad_link") ? "Ссылка выглядит небезопасной. Уберите ее" : pre.reasons.includes("scam_request") ? "Нельзя просить данные карт и коды из SMS" : "Сообщение не прошло проверку NEAR Clean");
    const key = uuid(), tmp = { id: "tmp-" + key, sender_id: user.id, nickname: user.nickname, text: pre.text, created_at: new Date().toISOString(), pending: true, reply_to: replyTo && replyTo.id, reply_nick: replyTo && replyTo.nickname, reply_text: replyTo && replyTo.text };
    Conv.msgs.set(tmp.id, tmp); render(true); inp.value = "";
    const rt = replyTo; replyTo = null; $("cvReply").classList.add("hidden");
    try {
      const m = await api.chatSend(convId, text, key, rt && rt.id);
      Conv.msgs.delete(tmp.id); Conv.msgs.set(m.id, { ...tmp, ...m, nickname: user.nickname, pending: false, reactions: {}, mine_reactions: [] }); render(true);
      Obs.track("message_sent");
    } catch (er) { Conv.msgs.delete(tmp.id); render(); inp.value = text; if (!gateError(er)) toast(er.message); }
  };
  function stopRec() {}
  /* ---------- вложения в личном чате: фото, видео, голосовое, место, публикация ---------- */
  const MLABEL = { image: "Фото", video: "Видео", voice: "Голосовое", location: "Место", post: "Публикация" };
  async function sendMedia(opts, label) {
    if (!convId || !convInfo || convInfo.kind !== "dm") return;
    const cid = convId, key = uuid(), rt = replyTo;
    const tmp = { id: "tmp-" + key, sender_id: user.id, nickname: user.nickname, kind: opts.kind, text: opts.text || null, created_at: new Date().toISOString(), pending: true, upload: opts.file ? label : null,
      lat: opts.lat, lng: opts.lng, ref_post: opts.post, reply_to: rt && rt.id, reply_nick: rt && rt.nickname, reply_text: rt && (rt.text || MLABEL[rt.kind]) };
    Conv.msgs.set(tmp.id, tmp); render(true); replyTo = null; $("cvReply").classList.add("hidden");
    try {
      const m = await api.chatSendMedia(cid, { ...opts, key, replyTo: rt && rt.id }, (pct) => { tmp.upload = label + (pct ? " " + Math.round(pct) + "%" : ""); if (convId === cid) render(); });
      if (convId !== cid) return;
      Conv.msgs.delete(tmp.id); Conv.msgs.set(m.id, { ...tmp, ...m, nickname: user.nickname, pending: false, upload: null, reactions: {}, mine_reactions: [] }); render(true);
      Obs.track("message_sent", { kind: opts.kind });
    } catch (er) { Conv.msgs.delete(tmp.id); render(); if (!gateError(er)) toast(er.message); }
  }
  $("attBtn").onclick = () => {
    openSheet("Отправить", `<div class="att-grid"><button data-att="media"><span>🖼</span>Фото или видео</button><button data-att="voice"><span>🎤</span>Голосовое</button><button data-att="loc"><span>📍</span>Мое место</button><button data-att="post"><span>📰</span>Публикация</button></div>`);
    qa("[data-att]", $("bsList")).forEach((b) => (b.onclick = () => { const a = b.dataset.att; closeSheet(); if (a === "media") $("attFile").click(); else if (a === "voice") recordVoice(); else if (a === "loc") sendLocation(); else sendPostPick(); }));
  };
  $("attFile").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    let k; try { k = N.validateChatFile(f); } catch (er) { return toast(er.message); }
    if (k === "audio") return toast("Голосовое записывается кнопкой 🎤");
    let duration = null;
    if (k === "video") { try { const pr = await N.probeVideo(f); duration = pr && pr.duration; if (duration > 180) return toast("Видео длиннее 3 минут"); } catch (er) {} }
    sendMedia({ kind: k, file: f, duration }, k === "image" ? "Загружаем фото" : "Загружаем видео");
  };
  async function sendLocation() {
    let p = pos;
    try { const g = await getGeo(true); p = { lat: g.lat, lng: g.lng, real: true }; } catch (er) { if (!pos.real) return toast("Не удалось определить место. Разрешите доступ к геолокации"); }
    if (!(await confirmSheet("Отправить ваше место?", "Другу придет точка на карте с маршрутом в 2ГИС. Отправляйте место только тем, кому доверяете.", "Отправить"))) return;
    sendMedia({ kind: "location", lat: p.lat, lng: p.lng });
  }
  async function sendPostPick() {
    openSheet("Отправить публикацию", '<div class="spin"></div>');
    try {
      const [mine, saved] = await Promise.all([api.myPosts().catch(() => []), api.savedPosts().catch(() => [])]);
      const seen = new Set(), list = [...saved, ...mine].filter((p) => !seen.has(p.id) && seen.add(p.id)).slice(0, 40);
      $("bsList").innerHTML = list.length ? list.map((p) => { const c = CATS[p.category] || {}; return `<button class="u-row" data-sp="${p.id}"><span class="ava" style="background:${c.c || "#555"}22;color:${c.c || "#fff"}">${c.e || "📰"}</span><div class="tx"><b>${esc(c.n || "Публикация")}</b><span translate="no">${esc((p.text || "").slice(0, 70))}</span></div></button>`; }).join("")
        : '<div class="empty"><b>Нечего отправить</b>Сохраните публикацию 🔖 или нажмите ↗ на публикации в ленте и выберите "Отправить другу"</div>';
      qa("[data-sp]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); sendMedia({ kind: "post", post: b.dataset.sp }); }));
    } catch (er) { $("bsList").innerHTML = `<div class="empty">${esc(er.message)}</div>`; }
  }
  // голосовое: запись до 2 минут
  async function recordVoice() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return toast("Запись голоса не поддерживается в этом браузере");
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (er) { return toast("Нет доступа к микрофону"); }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [], t0 = Date.now();
    let send = false, timer = null;
    const stop = (ok) => { send = ok; clearInterval(timer); if (rec.state !== "inactive") rec.stop(); closeSheet(); };
    rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const dur = (Date.now() - t0) / 1000; if (!send) return; if (dur < 1) return toast("Слишком короткое голосовое");
      const type = (rec.mimeType || mime || "audio/webm").split(";")[0], ext = type.includes("mp4") ? "m4a" : type.includes("aac") ? "aac" : "webm";
      sendMedia({ kind: "voice", file: new File(chunks, "voice." + ext, { type }), duration: dur }, "Отправляем голосовое");
    };
    rec.start(250);
    openSheet("Голосовое", `<div class="vrec"><span class="vrec-dot"></span><b id="vrT">0:00</b><small>Говорите — до 2 минут</small></div><div class="sheet-btns"><button class="btn btn-ghost" id="vrX">Отмена</button><button class="btn btn-main" id="vrOk">Отправить</button></div>`);
    $("vrX").onclick = () => stop(false); $("vrOk").onclick = () => stop(true);
    $("sheetBg").addEventListener("click", () => stop(false), { once: true });
    timer = setInterval(() => { const sec = (Date.now() - t0) / 1000; if ($("vrT")) $("vrT").textContent = fmtSec(sec); if (sec >= 120) stop(true); }, 250);
  }

/* ===== 85-moderation.js ===== */
  /* =====================================================
     ПАНЕЛЬ МОДЕРАТОРА
     ===================================================== */
  let modTab = "reports";
  $("modSeg").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; modTab = b.dataset.t; qa("#modSeg button").forEach((x) => x.classList.toggle("on", x === b)); renderMod(); };
  const TT = { post: "📝 Публикация", comment: "💬 Комментарий", message: "✉️ Сообщение", user: "👤 Пользователь" };
  async function renderMod() {
    const box = $("modList"); box.innerHTML = '<div class="spin"></div>';
    const tAp = document.querySelector('#modSeg [data-t="health"]'); if (tAp) tAp.classList.toggle("hidden", !(user && user.is_admin));
    if (modTab === "posts") return renderModPosts(box);
    if (modTab === "appeals") return renderAppeals(box);
    if (modTab === "health") return renderHealth(box);
    try {
      const list = await api.reportsList();
      const seen = new Set(), uniq = list.filter((r) => { const k = r.target_type + r.target_id; if (seen.has(k)) return false; seen.add(k); return true; });
      $("modSub").textContent = uniq.length ? uniq.length + " на проверке" : "все проверено";
      const admin = user && user.is_admin;
      box.innerHTML = uniq.length ? uniq.map((r) => `<div class="rep" data-rep="${r.id}" data-tt="${r.target_type}" data-tid="${r.target_id}" data-tu="${r.target_user || ""}">
        <div class="rh"><span>${TT[r.target_type]} · жалоб: ${r.count}${r.source === "ai" ? ' <span class="tag-mini">ИИ</span>' : ""}</span><span>${timeAgo(r.created_at)}</span></div>
        <div class="rr">${esc(N.REASON_LABELS[r.reason] || r.reason)}</div>
        <div class="dim" style="font-size:11.5px">Автор: <b class="who-link" data-user="${r.target_user || ""}" translate="no">${esc(r.target.name)}</b>${r.target.banned ? " ⛔" : ""} · пожаловался: <span translate="no">${esc(r.reporter.name)}</span></div>
        ${r.details ? `<div class="dim" style="font-size:11.5px;margin-top:4px" translate="no">"${esc(r.details)}"</div>` : ""}
        <div class="pv" translate="no">${esc(r.preview || "—")}</div>${r.media ? (r.media.kind === "image" ? `<img class="rep-img" src="${esc(r.media.url)}" alt="" data-zoom>` : r.media.kind === "audio" ? `<audio controls src="${esc(r.media.url)}"></audio>` : `<video controls playsinline src="${esc(r.media.url)}"></video>`) : ""}
        <div class="ra">${r.target_type === "post" ? `<button data-act="open" data-post="${r.target_id}">Открыть</button><button class="danger" data-act="hide">Скрыть</button><button class="okb" data-act="restore">Вернуть</button>` : ""}
          ${r.target_type !== "user" ? `<button class="danger" data-act="delete">Удалить</button>` : ""}
          ${admin && r.target_user && !r.target.banned ? `<button class="danger" data-act="ban">🛡 Решение по автору</button>` : ""}
          <button data-act="dismiss">Отклонить жалобу</button><button data-act="history">История</button></div></div>`).join("") : '<div class="empty"><b>Жалоб нет 🎉</b>Новые жалобы появятся здесь</div>';
    } catch (e) { box.innerHTML = `<div class="empty"><b>Нет доступа</b>${esc(e.message)}</div>`; }
  }
  async function renderModPosts(box) {
    try {
      const list = remember(await api.modRecentPosts());
      $("modSub").textContent = "последние " + list.length + " публикаций";
      const ST = { active: "", closed: '<span class="tag-mini">закрыто</span>', hidden: '<span class="tag-mini red">скрыто</span>', draft: '<span class="tag-mini">черновик</span>' };
      const admin = user && user.is_admin;
      box.innerHTML = '<div class="dim" style="font-size:11.5px;margin-bottom:10px">Личные переписки модератор видит только по жалобе: каждое открытие записывается в журнал. Мат в текстах скрывается автоматически.</div>'
        + (list.length ? list.map((p) => { const c = CATS[p.category] || CATS.talk, m = p.media[0], flag = p.media.some((x) => x.mod_status === "flagged");
          return `<div class="rep" data-mp="${p.id}" data-uid="${p.user_id}"><div class="rh"><span>${p.is_sos ? "🆘 SOS" : c.e + " " + c.n} ${ST[p.status] || ""}${flag ? ' <span class="tag-mini red">ИИ: фото</span>' : ""}</span><span>${timeAgo(p.created_at)}</span></div>
            <div class="dim" style="font-size:11.5px">Автор: <b class="who-link" data-user="${p.user_id}" translate="no">${esc(p.author.name)}</b></div>
            <div class="pv" translate="no">${esc(p.text)}</div>${m && m.type === "image" && m.url ? `<img class="rep-img" src="${esc(m.url)}" alt="" data-zoom>` : ""}
            <div class="ra"><button data-mact="open">Открыть</button>${p.status === "hidden" ? '<button class="okb" data-mact="restore">Вернуть</button>' : '<button class="danger" data-mact="hide">Скрыть</button>'}<button class="danger" data-mact="delete">Удалить</button>${admin ? '<button class="danger" data-mact="ban">⛔ Бан автора</button>' : ""}<button data-mact="history">История</button></div></div>`; }).join("")
          : '<div class="empty"><b>Публикаций нет</b></div>');
    } catch (e) { box.innerHTML = `<div class="empty"><b>Нет доступа</b>${esc(e.message)}</div>`; }
  }
  async function renderAppeals(box) {
    try {
      const list = await api.appealsList();
      $("modSub").textContent = list.length ? list.length + " апелляций" : "апелляций нет";
      box.innerHTML = list.length ? list.map((a) => `<div class="rep" data-ap="${a.id}"><div class="rh"><span>${a.target_type === "post" ? "📝 Публикация" : "👤 Бан аккаунта"}</span><span>${timeAgo(a.created_at)}</span></div>
          <div class="dim" style="font-size:11.5px">От: <b class="who-link" data-user="${a.user_id}" translate="no">${esc(a.author.name)}</b></div>
          <div class="pv" translate="no">${esc(a.text)}</div>
          <div class="ra">${a.target_type === "post" ? `<button data-act2="open" data-post="${a.target_id}">Открыть</button>` : ""}<button class="okb" data-act2="accept">Принять</button><button class="danger" data-act2="reject">Отклонить</button><button data-act2="history" data-tt="${a.target_type}" data-tid="${a.target_id}">История</button></div></div>`).join("")
        : '<div class="empty"><b>Апелляций нет</b>Здесь появятся просьбы авторов пересмотреть решение</div>';
    } catch (e) { box.innerHTML = `<div class="empty"><b>Ошибка</b>${esc(e.message)}</div>`; }
  }
  // показатели пилота и очереди (только администратор)
  async function renderHealth(box) {
    try {
      const k = await api.kpi(30);
      if (!k) { box.innerHTML = '<div class="empty"><b>Нет данных</b>Показатели доступны на сервере</div>'; return; }
      $("modSub").textContent = "за 30 дней";
      const row = (t, v, note) => `<div class="kpi"><span>${t}</span><b>${v == null ? "—" : v}</b>${note ? `<small>${note}</small>` : ""}</div>`;
      box.innerHTML = `<div class="kpi-grid">${row("Новые пользователи", k.new_users)}${row("Активация", k.activation != null ? k.activation + "%" : null, "цель ≥60%")}
        ${row("D1 / D7 / D30", [k.d1, k.d7, k.d30].map((x) => (x == null ? "—" : x + "%")).join(" / "), "цель 40/20/10%")}${row("DAU / MAU", (k.dau || 0) + " / " + (k.mau || 0), "цель ≥25%")}
        ${row("Публикации", k.posts)}${row("Ответ в чате (медиана)", k.time_to_first_reply_min != null ? k.time_to_first_reply_min + " мин" : null, "цель ≤30 мин")}
        ${row("Очередь модерации", k.mod_queue)}${row("Решение жалобы (медиана)", k.report_median_hours != null ? k.report_median_hours + " ч" : null)}
        ${row("Push отправлено / ошибок", (k.push_sent || 0) + " / " + (k.push_failed || 0))}${row("Push открыто", k.push_opened)}
        ${row("Ошибки приложения за сутки", k.errors_24h)}${row("Файлы в хранилище", k.storage_mb != null ? k.storage_mb + " МБ" : null)}</div>
        <div class="s-note">Цели — гипотезы пилота, а не отраслевые нормы. События псевдонимизированы: без email, текстов и точных координат.</div>
        <div class="lbl mt12">Сообщения об ошибках</div><div id="fbList"><div class="spin"></div></div>`;
      api.feedbackList().then((fb) => { if ($("fbList")) $("fbList").innerHTML = fb.length ? fb.map((f) => `<div class="hist"><b translate="no">${esc(f.text)}</b><span><span translate="no">${esc(f.name || "гость")}</span> · ${timeAgo(f.created_at)}${f.route ? " · " + esc(f.route) : ""}${f.version ? " · v" + esc(f.version) : ""}</span></div>`).join("") : '<div class="dim">нет новых</div>'; }).catch(() => {});
    } catch (e) { box.innerHTML = `<div class="empty"><b>Нет доступа</b>${esc(e.message)}</div>`; }
  }
  async function historySheet(type, id) {
    openSheet("История решений", '<div class="spin"></div>');
    try {
      const h = await api.modHistory(type, id);
      const st = { open: "открыта", resolved: "решена", dismissed: "отклонена" };
      $("bsList").innerHTML = `<div class="lbl">Жалобы</div>${(h.reports || []).map((r) => `<div class="hist"><b>${esc(N.REASON_LABELS[r.reason] || r.reason)}</b><span>${st[r.status] || r.status}${r.source !== "user" ? " · " + (r.source === "ai" ? "ИИ" : "система") : ""} · ${timeAgo(r.created_at)}${r.resolution ? " · " + esc(r.resolution) : ""}</span></div>`).join("") || '<div class="dim">нет</div>'}
        <div class="lbl mt12">Действия модераторов</div>${(h.actions || []).map((a) => `<div class="hist"><b>${esc(a.action)}</b><span>${esc(a.by || "система")} · ${timeAgo(a.created_at)}${a.note ? " · " + esc(a.note) : ""}</span></div>`).join("") || '<div class="dim">нет</div>'}`;
    } catch (e) { $("bsList").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  }
  $("modList").onclick = async (e) => {
    const u = e.target.closest("[data-user]"); if (u && u.dataset.user) return openUser(u.dataset.user);
    const z = e.target.closest("[data-zoom]"); if (z) return openViewer(z.src);
    const ab = e.target.closest("[data-act2]");
    if (ab) {
      const id = ab.closest("[data-ap]").dataset.ap, act = ab.dataset.act2;
      if (act === "open") return openPost(ab.dataset.post);
      if (act === "history") return historySheet(ab.dataset.tt, ab.dataset.tid);
      if (!(await confirmSheet("Апелляция", act === "accept" ? "Принять апелляцию? Публикация вернется в ленту (или будет снят бан)." : "Отклонить апелляцию? Автор получит уведомление.", "Да", act === "reject"))) return;
      try { await api.modAct("appeal", id, act); toast("✓ Готово"); wide = null; feedDirty = true; renderMod(); } catch (er) { toast(er.message); }
      return;
    }
    const mb = e.target.closest("[data-mact]");
    if (mb) {
      const card3 = mb.closest("[data-mp]"), act = mb.dataset.mact, id = card3.dataset.mp;
      if (act === "open") return openPost(id);
      if (act === "history") return historySheet("post", id);
      if (act === "ban") { await ShieldAdmin.open(); return ShieldAdmin.card(card3.dataset.uid); }
      const L = { hide: "Скрыть публикацию? Автор получит уведомление, файлы станут недоступны по ссылке.", restore: "Вернуть публикацию в ленту?", delete: "Удалить публикацию навсегда? Файлы будут стерты.", ban: "Забанить автора? Он не сможет публиковать и писать." };
      if (!(await confirmSheet("Модерация", L[act], "Да", act !== "restore"))) return;
      try {
        if (act === "ban") await api.modAction("user", card3.dataset.uid, "ban"); else await api.modAction("post", id, act);
        if (act === "hide" || act === "delete") { const p = cache.get(id); if (p) Cache.purge(p.media.flatMap((m) => [m.url, m.thumb, m.poster]).filter(Boolean)); }
        toast("✓ Готово"); wide = null; feedDirty = true; renderMod();
      } catch (er) { toast(er.message); }
      return;
    }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const card2 = b.closest("[data-rep]"), act = b.dataset.act;
    if (act === "open") return openPost(b.dataset.post);
    if (act === "history") return historySheet(card2.dataset.tt, card2.dataset.tid);
    if (act === "ban") { const uid2 = card2.dataset.uid || card2.dataset.tu; if (uid2) { await ShieldAdmin.open(); return ShieldAdmin.card(uid2); } }
    const labels = { hide: "Скрыть публикацию?", restore: "Вернуть публикацию в ленту?", delete: "Удалить навсегда?", ban: "Забанить автора? Он не сможет публиковать и писать.", dismiss: "Отклонить жалобу? Она останется в истории." };
    if (!(await confirmSheet("Модерация", labels[act], "Да", act === "delete" || act === "ban"))) return;
    try {
      await api.resolveReport(card2.dataset.rep, act);
      if ((act === "hide" || act === "delete") && card2.dataset.tt === "post") { const p = cache.get(card2.dataset.tid); if (p) Cache.purge(p.media.flatMap((m) => [m.url, m.thumb, m.poster]).filter(Boolean)); }
      toast("✓ Готово"); wide = null; feedDirty = true; renderMod();
    } catch (er) { toast(er.message); }
  };

/* ===== 86-shield-admin.js ===== */
  /* =====================================================
     NEAR SHIELD ADMIN: решения только с причиной, все действия — в журнале аудита.
     Роли: модератор (временные санкции), старший администратор (бессрочные, пересмотр), аудит (журнал).
     ===================================================== */
  const ShieldAdmin = {
    tab: "users", role: null,
    async open() {
      go("sv-shield"); const box = $("shBody"); box.innerHTML = '<div class="spin"></div>';
      this.role = await api.staffRole().catch(() => null);
      if (!this.role || !(this.role.moderator || this.role.admin || this.role.auditor)) { box.innerHTML = '<div class="empty">Раздел доступен модераторам и администраторам</div>'; return; }
      if (this.role.mfa_required && this.role.aal !== "aal2") return this.mfa(box);
      $("shSub").textContent = this.role.admin ? "старший администратор" : this.role.moderator ? "модератор" : "аудит";
      let ov = {}; try { ov = await api.shieldOverview(); } catch (e) {}
      box.innerHTML = `<div class="adm-tiles"><div><b class="red">${ov.active_bans ?? "—"}</b><span>Активные баны</span></div><div><b class="org">${ov.evasion ?? "—"}</b><span>Подозрения на обход</span></div>
        <div><b class="vio">${ov.appeals ?? "—"}</b><span>Апелляции${ov.overdue_appeals ? ` · <em>${ov.overdue_appeals} просрочено</em>` : ""}</span></div><div><b>${ov.reports ?? "—"}</b><span>Новые жалобы</span></div></div>
        <div class="seg" id="admSeg"><button data-t="users" class="${this.tab === "users" ? "on" : ""}">Пользователи</button><button data-t="queue" class="${this.tab === "queue" ? "on" : ""}">Очередь · ${ov.queue ?? 0}</button>${this.role.auditor || this.role.admin ? `<button data-t="audit" class="${this.tab === "audit" ? "on" : ""}">Журнал</button>` : ""}</div>
        <div id="admBody"></div>`;
      qa("#admSeg [data-t]").forEach((b) => (b.onclick = () => { this.tab = b.dataset.t; qa("#admSeg button").forEach((x) => x.classList.toggle("on", x === b)); this.render(); }));
      this.render();
    },
    render() { if (this.tab === "users") this.users(); else if (this.tab === "queue") this.queue(); else this.audit(); },
    async users(q = "") {
      const box = $("admBody");
      box.innerHTML = `<input class="qin" id="admQ" type="search" placeholder="🔍 Поиск по нику или ID" value="${esc(q)}" autocomplete="off"><div id="admList"><div class="spin"></div></div>`;
      let t = null; $("admQ").oninput = () => { clearTimeout(t); t = setTimeout(() => this.list($("admQ").value), 300); };
      this.list(q);
    },
    async list(q) {
      const L = $("admList"); if (!L) return;
      try {
        const rows = await api.shieldFind(q);
        const ST = { active: "", restricted: "ограничен", banned_until: "активная блокировка", banned_permanent: "бессрочная блокировка" };
        L.innerHTML = rows.length ? rows.map((u) => `<button class="u-row" data-adm="${u.id}">${ava({ name: u.nickname || "?" })}<div class="tx"><b translate="no">@${esc(u.nickname || u.name || "")}</b><span>${ST[u.state] ? `<em class="red-t">${ST[u.state]}</em> · ` : ""}риск ${u.risk}</span></div><span class="chev">›</span></button>`).join("") : '<div class="empty-mini">Никого не нашли</div>';
        L.onclick = (e) => { const b = e.target.closest("[data-adm]"); if (b) this.card(b.dataset.adm); };
      } catch (e) { L.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    },
    async card(id) {
      const box = $("admBody"); box.innerHTML = '<div class="spin"></div>';
      let c; try { c = await api.shieldUserCard(id); } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      const acc = c.account || {}, rep = c.reputation || {}, last = (c.decisions || [])[0];
      const banned = /banned/.test(acc.state), term = acc.state === "banned_permanent" ? "Бессрочно" : acc.expires_at ? durWords(new Date(acc.expires_at) - new Date(acc.starts_at || Date.now())) : "—";
      const RISK = { evasion: "Подозрение на обход бана", mass_reg: "Массовая регистрация", violation: "Подтвержденные нарушения", suspicious: "Подозрительная активность" };
      box.innerHTML = `<button class="lnk" id="admBack">‹ К списку</button>
        <div class="adm-card"><div class="adm-h">${ava({ name: c.user.nickname || "?" })}<div><b translate="no">@${esc(c.user.nickname || "")}</b>${banned ? '<em class="red-t"> Активная блокировка</em>' : acc.state === "restricted" ? '<em class="org-t"> Ограничение</em>' : ""}<small>В NEAR с ${dfmt(c.user.created_at, { day: "numeric", month: "long", year: "numeric" })}</small></div></div>
        <div class="adm-grid">
          <div><small>Репутация</small><b>${rep.score == null ? "нет данных" : rep.score + "/100"}</b></div><div><small>Risk Score</small><b class="${c.risk >= 75 ? "red-t" : c.risk >= 50 ? "org-t" : ""}">${c.risk}/100${c.hold ? " · на проверке" : ""}</b></div>
          <div><small>Всего жалоб</small><b>${c.reports.total}</b></div><div><small>Подтверждено</small><b>${c.reports.confirmed}</b></div>
          <div><small>Отклонено</small><b>${c.reports.rejected}</b></div><div><small>На проверке</small><b>${c.reports.open}</b></div>
          <div><small>Связанные аккаунты — кандидаты</small><b>${(c.links || []).filter((l) => l.status === "pending").length}</b></div><div><small>Срок блокировки</small><b>${banned || acc.state === "restricted" ? term : "—"}</b></div></div>
        ${last ? `<div class="adm-last"><small>Причина последнего решения · ${esc(last.no)}</small><p>${esc(last.reason)}</p></div>` : ""}
        ${(c.risk_events || []).length ? `<div class="adm-risk"><b>NEAR Risk Engine</b>${c.risk_events.map((r) => `<div><span>${RISK[r.type] || r.type}${r.confirmed ? " ✓" : ""}</span><em>+${r.weight}</em></div>`).join("")}<p class="dim">Высокий риск сам по себе не основание для бессрочного бана. Сигналы без подтверждения истекают через 7 дней.</p></div>` : ""}
        </div>
        <div class="adm-acts">
          <button class="btn adm-b vio" id="admLinks">Проверить связанные аккаунты</button>
          ${banned && acc.expires_at ? '<button class="btn adm-b red" id="admExt">Продлить блокировку</button>' : ""}
          ${acc.ban_id ? '<button class="btn btn-ghost" id="admLift">Снять ограничение</button>' : ""}
          <button class="btn btn-main" id="admSanc">Вынести решение</button>
          ${c.hold ? '<button class="btn btn-ghost" id="admRisk">Решение по проверке риска</button>' : ""}
          <button class="btn btn-ghost" id="admHist">История нарушений</button>
        </div>`;
      $("admBack").onclick = () => this.users();
      $("admLinks").onclick = () => this.links(c);
      if ($("admExt")) $("admExt").onclick = () => this.extend(c);
      if ($("admLift")) $("admLift").onclick = () => this.lift(c);
      if ($("admRisk")) $("admRisk").onclick = () => this.riskDecide(c);
      $("admSanc").onclick = () => this.sanction(c);
      $("admHist").onclick = () => this.history(c);
    },
    // матрица пилота: срок предлагается по правилу и повторности, причина обязательна
    sanction(c) {
      const R = c.rules || N.BAN_RULES, prior = (c.decisions || []).filter((d) => d.status === "active" || d.status === "revoked").length;
      openSheet("Решение по @" + (c.user.nickname || ""), `<div class="lbl">Нарушение</div><select id="snRule">${Object.entries(R).map(([k, v]) => `<option value="${k}">${esc(v.title)}</option>`).join("")}</select>
        <div class="lbl mt8">Вид</div><div class="seg" id="snKind"><button data-k="warning">Предупреждение</button><button data-k="restricted">Ограничение</button><button data-k="ban" class="on">Бан</button></div>
        <div class="lbl mt8">Срок</div><select id="snTerm"><option value="24">24 часа</option><option value="168">7 дней</option><option value="720">30 дней</option>${this.role.admin ? '<option value="perm">Бессрочно (старший администратор)</option>' : ""}</select>
        <div class="s-note" id="snHint"></div>
        <textarea id="snReason" maxlength="500" rows="3" placeholder="Причина (обязательно): что нарушено и где"></textarea>
        <textarea id="snEv" maxlength="2000" rows="2" class="mt8" placeholder="Доказательства: ссылки на публикации, номера жалоб"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="snNo">Отмена</button><button class="btn btn-main" id="snYes">Подтвердить решение</button></div>`);
      let kind = "ban";
      const hint = () => { const r = R[$("snRule").value]; const h = prior ? r.repeat : r.first; $("snHint").textContent = `Матрица пилота: ${prior ? "повторное" : "первое"} нарушение — ${h === 0 ? "предупреждение" : h == null ? "бессрочно" : durWords(h * 3600e3)}. Окончательный выбор — по тяжести и доказательствам.`;
        if (h && h <= 720) $("snTerm").value = String(h); };
      $("snRule").onchange = hint; hint();
      qa("#snKind [data-k]").forEach((b) => (b.onclick = () => { kind = b.dataset.k; qa("#snKind button").forEach((x) => x.classList.toggle("on", x === b)); $("snTerm").disabled = kind === "warning"; }));
      $("snNo").onclick = closeSheet;
      $("snYes").onclick = async () => {
        const reason = $("snReason").value.trim(); if (reason.length < 5) return toast("Укажите причину решения");
        const tv = $("snTerm").value, hours = kind === "warning" ? null : tv === "perm" ? null : +tv;
        if (!(await confirmSheet("Подтвердить решение?", `${kind === "ban" ? "Бан" : kind === "restricted" ? "Ограничение" : "Предупреждение"}${hours ? " на " + durWords(hours * 3600e3) : kind === "warning" ? "" : " бессрочно"}. Решение получит номер и попадет в журнал.`, "Подтвердить", kind === "ban"))) return;
        try { const r = await api.shieldSanction(c.user.id, $("snRule").value, kind, hours, reason, $("snEv").value.trim()); closeSheet(); toast("Решение " + (r.decision_no || "") + " вынесено"); this.card(c.user.id); }
        catch (e) { toast(e.message); }
      };
    },
    extend(c) {
      openSheet("Продлить блокировку", `<p class="muted" style="font-size:13px">Только за доказанный обход блокировки, не больше 30 дней от нового решения.</p>
        <select id="exDays"><option value="7">7 дней</option><option value="14">14 дней</option><option value="30">30 дней</option></select>
        <textarea id="exWhy" class="mt8" rows="3" maxlength="500" placeholder="Доказательства обхода (обязательно)"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="exNo">Отмена</button><button class="btn btn-main" id="exYes">Продлить</button></div>`);
      $("exNo").onclick = closeSheet;
      $("exYes").onclick = async () => { try { await api.shieldExtend(c.account.ban_id, +$("exDays").value, $("exWhy").value); closeSheet(); toast("Блокировка продлена"); this.card(c.user.id); } catch (e) { toast(e.message); } };
    },
    lift(c) {
      openSheet("Снять ограничение", `<p class="muted" style="font-size:13px">Права восстановятся, штраф репутации будет сторнирован. Другие действующие решения останутся.</p>
        <textarea id="lfWhy" rows="3" maxlength="500" placeholder="Причина (обязательно)"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="lfNo">Отмена</button><button class="btn btn-main" id="lfYes">Снять</button></div>`);
      $("lfNo").onclick = closeSheet;
      $("lfYes").onclick = async () => { try { await api.shieldRevoke(c.account.ban_id, $("lfWhy").value); closeSheet(); toast("Ограничение снято"); this.card(c.user.id); } catch (e) { toast(e.message); } };
    },
    links(c) {
      const L = c.links || [];
      openSheet("Связанные аккаунты", L.length ? L.map((l) => `<div class="dec-row"><div><b translate="no">@${esc(l.nickname || "")}</b><small>совпадение: ${esc((l.evidence && l.evidence.match) === "installation" ? "установка NEAR" : JSON.stringify(l.evidence))} · ${l.status === "pending" ? "на проверке" : l.status === "confirmed" ? "подтверждено" : "отклонено"}</small></div>
        ${l.status === "pending" ? `<button class="btn btn-ghost sm" data-lk="${l.id}" data-ok="1">Подтвердить</button><button class="btn btn-ghost sm" data-lk="${l.id}" data-ok="0">Отклонить</button>` : ""}</div>`).join("")
        + '<p class="dim" style="font-size:12px;margin-top:8px">Совпадение установки, IP или телефона само по себе не доказывает обход. Подтверждение применяет оставшийся срок исходного бана.</p>'
        : '<div class="empty-mini">Кандидатов нет</div>');
      qa("[data-lk]", $("bsList")).forEach((b) => (b.onclick = async () => {
        const note = await askText(b.dataset.ok === "1" ? "Обоснование подтверждения связи" : "Почему связь отклонена"); if (!note) return;
        try { await api.shieldLinkDecide(b.dataset.lk, b.dataset.ok === "1", note); closeSheet(); toast("Решение по связи сохранено"); this.card(c.user.id); } catch (e) { toast(e.message); }
      }));
    },
    riskDecide(c) {
      openSheet("Проверка риска", `<p class="muted" style="font-size:13px">Рискованные действия ограничены не дольше 24 часов до вашего решения. Автоматически не продлевается.</p>
        <textarea id="rkWhy" rows="2" maxlength="300" placeholder="Комментарий"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="rkKeep">Оставить</button><button class="btn btn-main" id="rkClear">Снять ограничение</button></div>`);
      const go2 = async (clear) => { try { await api.riskDecide(c.user.id, clear, $("rkWhy").value); closeSheet(); toast("Решение сохранено"); this.card(c.user.id); } catch (e) { toast(e.message); } };
      $("rkKeep").onclick = () => go2(false); $("rkClear").onclick = () => go2(true);
    },
    history(c) {
      const K = { warning: "Предупреждение", restricted: "Ограничение", ban: "Бан" };
      openSheet("История нарушений", (c.decisions || []).length ? c.decisions.map((d) => `<div class="dec-row"><div><b>${esc(d.no)} · ${K[d.kind] || d.kind}${d.scope !== "global" ? " (" + (d.scope === "meeting" ? "встреча" : "чат") + ")" : ""}</b>
        <small>${fmtWhen(d.starts_at)}${d.expires_at ? " → " + fmtWhen(d.expires_at) : d.kind === "ban" ? " · бессрочно" : ""} · ${d.status === "revoked" ? "отменено" : "действует"} · автор @${esc(d.moderator || "—")}</small><p>${esc(d.reason)}</p></div></div>`).join("")
        + (c.appeals || []).map((a) => `<div class="dec-row"><div><b>Апелляция · ${({ pending: "ждет", in_review: "на рассмотрении", upheld: "оставлено", overturned: "отменено" })[a.status] || a.status}</b><small>до ${fmtWhen(a.due_at)}</small><p>${esc(a.message)}</p></div>
          ${["pending", "in_review"].includes(a.status) ? `<button class="btn btn-ghost sm" data-ap="${a.id}" data-ov="1">Отменить решение</button><button class="btn btn-ghost sm" data-ap="${a.id}" data-ov="0">Оставить</button>` : ""}</div>`).join("")
        : '<div class="empty-mini">Нарушений нет</div>');
      qa("[data-ap]", $("bsList")).forEach((b) => (b.onclick = async () => {
        const note = await askText("Мотивировка решения по апелляции"); if (!note) return;
        try { await api.appealDecide(b.dataset.ap, b.dataset.ov === "1", note); closeSheet(); toast("Апелляция рассмотрена, пользователь уведомлен"); this.card(c.user.id); } catch (e) { toast(e.message); }
      }));
    },
    async queue() {
      const box = $("admBody"); box.innerHTML = '<div class="spin"></div>';
      try {
        const rows = await api.shieldQueue();
        const RS = { threat: "🚨 Угроза", minors: "⛔ Несовершеннолетние", intimate: "🔞 Интимный контент", insult: "Оскорбление", evasion: "Подозрение на обход", risk_hold: "Высокий риск", appeal: "Апелляция", media_review: "Файл на проверке", disputed: "Спорная посещаемость", ai_unavailable: "ИИ недоступен", minors_meet: "⛔ Встреча с несовершеннолетним", stalking: "🚨 Слежка через карту", doxxing: "Чужой адрес без согласия", fundraise: "Сбор денег", prepay: "Предоплата за событие", sos_check: "🆘 Проверить SOS", sensitive: "Чувствительное фото", nsfw: "Фото нарушает правила", scam: "Мошенничество, ссылки", review: "На проверке" };
        box.innerHTML = rows.length ? rows.map((q) => `<div class="q-row p${q.priority}"><div><b>${RS[q.reason] || esc(q.reason)}</b><small>${esc(q.content_type)} · @${esc(q.nickname || "—")} · ${timeAgo(q.created_at)}</small>${q.preview ? `<p translate="no">${esc(q.preview)}</p>` : ""}</div>
          ${q.content_type === "post_media" ? `<button class="btn btn-ghost sm" data-md="${q.content_id}" data-ok="1">Опубликовать</button><button class="btn btn-ghost sm" data-md="${q.content_id}" data-ok="0">Отклонить</button>` : q.user_id ? `<button class="btn btn-ghost sm" data-qu="${q.user_id}">Карточка</button>` : ""}</div>`).join("")
          : '<div class="empty-mini">Очередь пуста 🎉</div>';
        box.onclick = async (e) => {
          const md = e.target.closest("[data-md]"); if (md) { try { await api.mediaDecide(md.dataset.md, md.dataset.ok === "1"); toast("Решение сохранено"); this.queue(); } catch (er) { toast(er.message); } return; }
          const qu = e.target.closest("[data-qu]"); if (qu) { this.tab = "users"; qa("#admSeg button").forEach((x) => x.classList.toggle("on", x.dataset.t === "users")); this.card(qu.dataset.qu); }
        };
      } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    },
    async audit() {
      const box = $("admBody"); box.innerHTML = '<div class="spin"></div>';
      try {
        const rows = await api.auditList();
        box.innerHTML = rows.length ? rows.map((a) => `<div class="hist-row"><b>${esc(a.action)}</b><small>${fmtWhen(a.created_at)} · ${esc(JSON.stringify(a.details || {})).slice(0, 140)}</small></div>`).join("") : '<div class="empty-mini">Журнал пуст</div>';
      } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    },
    // второй фактор для администраторов (TOTP)
    async mfa(box) {
      const f = api.mfaFactors ? await api.mfaFactors().catch(() => []) : [];
      const verified = f.find((x) => x.status === "verified");
      box.innerHTML = `<div class="empty"><b>Нужен второй фактор</b>Для панели NEAR Shield включите вход с кодом из приложения-аутентификатора (Google Authenticator, 1Password и др.).
        ${verified ? "" : '<div id="mfaQr" class="mfa-qr"></div>'}<input id="mfaCode" class="mt12" inputmode="numeric" maxlength="6" placeholder="Код из приложения"><button class="btn btn-main mt12" id="mfaGo">${verified ? "Подтвердить" : "Подключить"}</button></div>`;
      let factor = verified;
      if (!verified) { try { factor = await api.mfaEnroll(); $("mfaQr").innerHTML = `<img src="${factor.totp.qr_code}" alt="QR-код для приложения-аутентификатора"><small>${esc(factor.totp.secret)}</small>`; } catch (e) { toast(e.message); } }
      $("mfaGo").onclick = async () => { try { await api.mfaVerify(factor.id, $("mfaCode").value); toast("Второй фактор подтвержден"); this.open(); } catch (e) { toast(e.message); } };
    }
  };
  // короткий ввод текста в нижней панели (вместо системного prompt)
  function askText(title, ph = "") {
    return new Promise((res) => {
      openSheet(title, `<textarea id="askTx" rows="3" maxlength="500" placeholder="${esc(ph || "Минимум 5 символов")}"></textarea>
        <div class="sheet-btns"><button class="btn btn-ghost" id="askNo">Отмена</button><button class="btn btn-main" id="askYes">Готово</button></div>`);
      $("askNo").onclick = () => { closeSheet(); res(null); };
      $("askYes").onclick = () => { const v = $("askTx").value.trim(); if (v.length < 5) return toast("Минимум 5 символов"); closeSheet(); res(v); };
    });
  }

/* ===== 90-sos-demo.js ===== */
  /* =====================================================
     DEMO-РАЗДЕЛЫ (SOS, услуги, опросы, помощь, сообщества)
     ===================================================== */
  if ($("urg")) $("urg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; qa("#urg button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); };
  /* SOS-01: явный признак is_sos (не текст), срок 3 часа, подтверждение, кнопка 112, точное место — только по согласию */
  const sosLive = (p) => p.is_sos && p.status === "active" && (!p.expires_at || new Date(p.expires_at) > Date.now());
  let sosActive = null;
  async function renderSOS() {
    const btn = $("sosBtn"), st = $("sosState"), hb = $("sosHist"); if (!btn) return;
    sosActive = null;
    if (!user) { btn.className = "sos-big"; btn.textContent = "SOS"; st.classList.add("hidden"); hb.innerHTML = '<div class="dim" style="font-size:12px">Войдите, чтобы видеть историю</div>'; return; }
    hb.innerHTML = '<div class="spin"></div>';
    try {
      const mine = (await api.myPosts()).filter((p) => p.is_sos); remember(mine);
      sosActive = mine.find(sosLive) || null;
      btn.className = "sos-big" + (sosActive ? " sent" : "");
      btn.innerHTML = sosActive ? "SOS<br><small>активен</small>" : "SOS";
      st.classList.toggle("hidden", !sosActive);
      if (sosActive) {
        const left = sosActive.expires_at ? Math.max(0, Math.round((new Date(sosActive.expires_at) - Date.now()) / 60000)) : null;
        st.innerHTML = `<b>🆘 Ваш SOS виден людям рядом</b><span>Опубликован ${timeAgo(sosActive.created_at)} · ${sosActive.comments} ${plural(sosActive.comments, "отклик", "отклика", "откликов")}${left != null ? ` · сам закроется через ${left >= 60 ? Math.floor(left / 60) + " ч " : ""}${left % 60} мин` : ""}. Доставка не гарантирована, экстренные службы не уведомлены — при опасности звоните 112.</span><div class="row2"><button class="btn btn-ghost" data-post="${sosActive.id}">Открыть</button><button class="btn btn-danger" id="sosCancel">Помощь больше не нужна</button></div>`;
      }
      const label = (p) => (sosLive(p) ? "активен" : p.status === "hidden" ? "скрыт модератором" : p.status === "closed" ? "закрыт" : "срок истек");
      hb.innerHTML = mine.length ? mine.map((p) => `<button class="row-post" data-post="${p.id}"><span class="th" style="background:${sosLive(p) ? "rgba(255,59,92,.2)" : "rgba(155,155,180,.15)"}">${sosLive(p) ? "🆘" : "✓"}</span><div><b translate="no">${esc(p.text)}</b><span>${label(p)} · ${fmtWhen(p.created_at)}</span></div></button>`).join("") : '<div class="dim" style="font-size:12px">Вы еще не отправляли SOS</div>';
    } catch (e) { hb.innerHTML = `<div class="empty"><b>Не удалось загрузить</b>${esc(e.message)}</div>`; }
  }
  if ($("sv-sos")) $("sv-sos").addEventListener("click", async (e) => {
    let b;
    if (e.target.id === "sosCancel") {
      if (!sosActive || !(await confirmSheet("Закрыть SOS?", "Публикация закроется и пропадет с карты, но останется в истории. Все, кто откликнулся, получат уведомление.", "Помощь не нужна", true))) return;
      try { await api.updatePost(sosActive.id, { status: "closed" }); Sound.play("send"); toast("SOS закрыт. Откликнувшиеся получат уведомление"); wide = null; feedDirty = true; if (mapReady) loadMapPosts(true); renderSOS(); } catch (er) { toast(er.message); }
      return;
    }
    if ((b = e.target.closest("[data-post]"))) openPost(b.dataset.post);
  });
  // подтверждение SOS: что увидят люди, что 112 не вызывается, точное место — отдельной галочкой
  function sosConfirm(what) {
    return new Promise((res) => {
      openSheet("Отправить SOS?", `<div class="sos-conf">
        <p><b>"${esc(what)}"</b> увидят люди рядом в ленте, на карте и в push-уведомлениях.</p>
        <div class="warnbox">⚠️ Доставка не гарантирована. Полиция, скорая и спасатели <b>не получат</b> это сообщение.</div>
        <a class="call112" href="tel:112">📞 Позвонить 112</a>
        <label class="rules-check"><input type="checkbox" id="sosExact"> <span>Показать точное место (иначе — примерно, в пределах ~200 м)</span></label>
      </div><div class="sheet-btns"><button class="btn btn-ghost" id="sosNo">Отмена</button><button class="btn btn-danger" id="sosYes">Отправить SOS</button></div>`);
      $("sosNo").onclick = () => { closeSheet(); res(null); };
      $("sosYes").onclick = () => { const exact = $("sosExact").checked; closeSheet(); res({ exact }); };
    });
  }
  let sosBusy = false;
  if ($("sosBtn")) $("sosBtn").onclick = async function () {
    if (sosActive) { $("sosCancel") && $("sosCancel").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (!requireAuth("Войдите, чтобы отправить SOS", { t: "sos" })) return;
    if (sosBusy) return; // повторное нажатие не дублирует сигнал
    const u = document.querySelector("#urg .on").textContent.replace(/^\S+\s/, "");
    const ok = await sosConfirm(u); if (!ok) return;
    sosBusy = true; $("sosBtn").classList.add("busy");
    try {
      const g = pos.src === "gps" ? pos : await getGeo(true).catch(() => null);
      if (!g) { toast("Не удалось определить, где вы. Разрешите геопозицию — без нее соседи не найдут вас. При опасности звоните 112"); return; }
      const p = await api.createPost({ category: "incident", text: "SOS: " + u + ". Нужна помощь рядом!", lat: g.lat, lng: g.lng, files: [], is_sos: true, exact: ok.exact, clientKey: "sos-" + N.rid() });
      cache.set(p.id, p); Sound.play("sos"); Obs.track("sos_sent", { ok: ok.exact ? "exact" : "approx" }); usefulAction("sos");
      wide = null; feedDirty = true; if (mapReady) loadMapPosts(true); toast("🆘 SOS опубликован для людей рядом. 112 не вызван");
      renderSOS();
    } catch (e) { toast(e.message); }
    finally { sosBusy = false; $("sosBtn").classList.remove("busy"); }
  };
  const PRO = { "Сантехник": ["Нурлан", "Сергей", "\"Сервис 24\""], "Электрик": ["Бауыржан", "Олег", "\"Свет+\""], "Автомеханик": ["Арман", "СТО \"Мотор\"", "Денис"], "Ремонт": ["Бригада Кайрата", "\"Ремонт-Про\"", "Максат"], "Репетитор": ["Айгерим (математика)", "Анна (англ.)", "Ержан (физика)"], "Уборка": ["\"Чистый дом\"", "Гульнара", "\"Clean KZ\""], "ПК-мастер": ["Даурен", "\"IT-помощь\"", "Артем"] };
  const PA = ["👨‍🔧", "🧰", "🔧", "🛠️", "👩‍🏫", "🧹", "💻"];
  function renderPro(cat) {
    if (!$("proList") || !PRO[cat]) return; const ix = Object.keys(PRO).indexOf(cat);
    $("proList").innerHTML = '<div class="demo-strip">🧪 Пример раздела: это ненастоящие мастера, рейтингов и отзывов нет. Найти мастера сейчас можно через публикацию в ленте.</div>' + PRO[cat].map((n) => `<div class="pro"><span class="pa">${PA[ix]}</span><div><b>${esc(n)}</b><span>${cat} · пример карточки</span></div></div>`).join("")
      + `<button class="btn btn-main full mt12" data-ask="${esc(cat)}">Спросить соседей: нужен ${esc(cat.toLowerCase())}</button>`;
  }
  qa("#svcCats span").forEach((sp) => { sp.dataset.cat = sp.lastChild.textContent.trim(); sp.onclick = () => { qa("#svcCats span").forEach((x) => x.classList.remove("on")); sp.classList.add("on"); renderPro(sp.dataset.cat); }; });
  if ($("proList")) { $("proList").onclick = (e) => { const b = e.target.closest("[data-ask]"); if (b && requireAuth("Войдите, чтобы публиковать")) { openCreate({ type: "talk" }); $("crText").value = "Ищу: " + b.dataset.ask.toLowerCase() + " рядом. Посоветуйте проверенного мастера 🙏"; } }; renderPro("Сантехник"); }
  qa("[data-poll]").forEach((pl) => (pl.onclick = (e) => { const o = e.target.closest(".opt"); if (!o || pl.classList.contains("voted")) return; o.classList.add("mine"); pl.classList.add("voted"); qa(".opt", pl).forEach((x) => (x.querySelector("i").style.width = x.dataset.p + "%")); toast("🧪 Это пример: голос не сохраняется"); }));
  qa("#sv-help .help button").forEach((b) => (b.onclick = () => { const on = b.classList.toggle("done"); b.textContent = on ? "✓ (пример)" : "Помогу"; if (on) toast("🧪 Это пример. Откликайтесь на реальные просьбы в ленте"); }));
  if ($("helpAdd")) $("helpAdd").onclick = () => { if (requireAuth("Войдите, чтобы попросить о помощи")) { openCreate({ type: "talk" }); $("crText").value = "Нужна помощь: "; } };
  qa("#v-com .jn").forEach((b) => (b.onclick = () => {
    const on = b.classList.toggle("in");
    if (b.textContent === "Войти" || b.dataset.w) { b.dataset.w = 1; b.textContent = on ? "✓ Внутри" : "Войти"; } else b.textContent = on ? "✓" : "+";
    b.style.background = on ? "rgba(43,212,125,.15)" : ""; b.style.color = on ? "var(--ok)" : "";
    toast("🧪 Пример: сообщества появятся позже" + (on ? "" : ""));
  }));

/* ===== 99-boot.js ===== */
/* =====================================================
     BOOT
     ===================================================== */
  function fatal(msg) {
    hideAuth(); $("posts").innerHTML = `<div class="empty"><b>Не удалось запустить NEAR</b>${esc(msg)}<br><button class="btn btn-main mt12" onclick="location.reload()">Перезагрузить</button></div>`;
  }
  /* ---------- обновления в реальном времени; опрос сервера — только если канал оборвался ---------- */
  const Live = {
    state: "idle", off: null, pollT: null, delay: 15000, hidT: null,
    start() {
      this.stop();
      try { this.off = api.subscribe(onLive, (st) => this.onState(st)) || null; } catch (e) { console.warn(e); this.onState("CHANNEL_ERROR"); }
      if (api.mode === "local") this.state = "SUBSCRIBED";
    },
    stop() { if (this.off) { try { this.off(); } catch (e) {} this.off = null; } clearTimeout(this.pollT); this.state = "idle"; },
    onState(st) {
      const was = this.state; this.state = st;
      if (st === "SUBSCRIBED") { clearTimeout(this.pollT); this.delay = 15000; if (was !== "SUBSCRIBED" && was !== "idle") catchUp(); }
      else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(st)) this.poll();
    },
    // запасной режим: опрос с растущим интервалом 15 с → 2 мин
    poll() {
      clearTimeout(this.pollT);
      this.pollT = setTimeout(() => { if (!document.hidden) catchUp(); this.delay = Math.min(this.delay * 2, 120000); if (this.state !== "SUBSCRIBED") this.poll(); }, this.delay);
    }
  };
  function catchUp() { refreshBadge(); refreshChatBadge(); if (cur() === "v-chats") renderChats(); if (convId) Conv.catchUp(); }
  function onLive(type, row) {
    if (type === "post") {
      wide = null; if (mapReady) { clearTimeout(mapT); mapT = setTimeout(loadMapPosts, 800); }
      // своя публикация прошла проверку файлов — появляется в ленте
      if (row && user && row.user_id === user.id) { feedDirty = true; if (cur() === "v-feed") loadFeed(); toast("✓ Публикация прошла проверку и опубликована"); return; }
      if (row && N.dist(pos, row) <= R && (!user || row.user_id !== user.id)) {
        $("refreshBtn").classList.add("fresh"); toast("Новая публикация рядом. Нажмите \"Лента\", чтобы обновить");
        if (["incident", "event", "deal"].includes(row.category) && prefOn(row.category)) Sound.play(row.is_sos ? "sos" : "post");
      }
    }
    if (type === "notif") { refreshBadge(); refreshChatBadge(); const nt = row && row.type; if (!(nt === "likes" && !prefOn("n_like")) && !(/comment|reply/.test(nt || "") && !prefOn("n_comment"))) Sound.play("notif"); }
    // список переписок изменился (новое сообщение, запрос, принятие)
    if (type === "inbox") { refreshChatBadge(true); if (cur() === "v-chats") renderChats(); if (row && convId === row.id) Conv.statusChanged(row); }
    // демо-режим присылает сами сообщения
    if (type === "message" || type === "message_update") {
      if (convId && row && row.conversation_id === convId) { if (!Conv.off) Conv.onRow(type === "message" ? "insert" : "update", row); }
      else if (type === "message") refreshChatBadge(true);
    }
  }
  // вкладка скрыта дольше 30 секунд — отписываемся; вернулись — подписываемся и догружаем пропущенное
  document.addEventListener("visibilitychange", () => {
    if (!api) return;
    clearTimeout(Live.hidT);
    if (document.hidden) { Live.hidT = setTimeout(() => { Live.stop(); Conv.unsub(); }, 30000); return; }
    if (Live.state === "idle" && api.mode !== "local") { Live.start(); catchUp(); }
    if (convId && !Conv.off) Conv.sub();
  });

  // ссылка из письма устарела или неверна (Supabase добавляет error_code в адрес)
  function linkError() {
    const h = new URLSearchParams(location.hash.replace(/^#/, "")), q = new URLSearchParams(location.search);
    const code = h.get("error_code") || q.get("error_code") || h.get("error") || q.get("error");
    if (!code) return null;
    history.replaceState(null, "", location.pathname);
    if (/access_denied|cancel/i.test(code + (h.get("error_description") || ""))) return "Вход через Google отменен. Можно войти по email или попробовать снова.";
    return /expired/i.test(code + (h.get("error_description") || "")) ? "Ссылка из письма устарела. Войдите или запросите новое письмо: \"Забыли пароль?\" или \"Отправить еще раз\"."
      : "Ссылка из письма недействительна. Запросите новое письмо.";
  }
  // гость видит ленту сразу; полоска сверху предлагает войти
  function guestBar() {
    const b = $("guestBar"); if (!b) return;
    b.classList.toggle("hidden", !!user);
  }
  async function geoGranted() {
    try { if (navigator.permissions && navigator.permissions.query) return (await navigator.permissions.query({ name: "geolocation" })).state === "granted"; } catch (e) {}
    return false;
  }
  function hideDemoSections() {
    if (CFG.SHOW_DEMO_SECTIONS || api.mode === "local") return;
    ["sv-services", "sv-polls", "sv-help", "v-com"].forEach((v) => { const t = document.querySelector(`.dt[data-open="${v}"]`); if (t) t.remove(); });
    const pk = $("parkBtn"); if (pk) pk.remove();
    document.body.classList.add("prod");
  }

  async function boot() {
    I18N.start();
    try {
      if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && CFG.ENV !== "demo" && !window.supabase) await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js");
      user = await N.start(); api = N.api; loadHidden(); loadPrefs(); RecSig.refresh(); NLive.refresh();
    } catch (e) { fatal(/^(load|timeout) /.test(e.message) ? "Не удалось подключиться к серверу. Проверьте интернет и попробуйте снова." : N.ruError(e)); return; }
    if (api.mode === "local") $("demoStrip").classList.remove("hidden");
    hideDemoSections();
    api.onAuth((u, ev) => {
      if (ev === "recovery") { showAuth("reset"); return; }
      if (signupBusy || loginBusy) return;
      const was = user && user.id; user = u;
      if (u && !was) {
        loadPrefs();
        Shield.gate().then((g) => { if (g !== "active") return; if (needsCompletion(user)) { showComplete(); return; } hideAuth(); applyPendingInsta(); startSeen(); onUserChange(); runIntent(); }).catch(() => {});
      }
      else if (!u && was) { Cache.wipe(was); loadPrefs(); onUserChange(); }
      else if (u && ev === "USER_UPDATED") renderProfile();
    });
    const isRecovery = /type=recovery/.test(location.hash), lerr = linkError();
    if (isRecovery) showAuth("reset");
    else if (lerr) showAuth("login", lerr);
    else hideAuth(); // AUTH-01: лента доступна без входа и без GPS
    guestBar();
    // NEAR Shield: актуальная сессия этого устройства и состояние аккаунта (бан, ограничение)
    if (user && !isRecovery) Shield.gate().then((g) => { if (g === "active" && needsCompletion(user)) showComplete(); }).catch(() => {});
    if (user) { applyPendingInsta(); startSeen(); }
    if (!document.querySelector(".view.on:not(#v-auth)")) $("v-feed").classList.add("on");
    // GPS спрашиваем только по нажатию "Определить"; если разрешение уже есть — берем место сразу
    geoGranted().then((ok) => { if (!ok) return; useMyLocation(true).then((g) => { if (g) { loadFeed(); drawMe(); fitRadius(false); } }); });
    $("locName").textContent = "Центр Алматы"; geoBanner();
    await Promise.race([loadFeed(), new Promise(r => setTimeout(r, 4500))]);
    if (!document.body.classList.contains("authing")) {
      const first = $("posts").querySelector(".gal-track");
      if (first && first.children[0]) {
        loadSlide(first.children[0]);
        const im = first.children[0].querySelector("img");
        if (im) im.loading = "eager";
        if (im && !im.complete) await Promise.race([new Promise(r => { im.addEventListener("load", r, {once:true}); im.addEventListener("error", r, {once:true}); }), new Promise(r => setTimeout(r, 900))]);
      }
    }
    if (!isRecovery) maybeOnboard();
    refreshBadge(); refreshChatBadge();
    Live.start();
    if (/src=push/.test(location.hash)) Obs.track("push_opened");
    if (/(post|user|conv|notif|live)=?/.test(location.hash) && location.hash.length > 1) { openHash(location.hash); history.replaceState(null, "", location.pathname); }
    Push.sync(true); pushInvite();
    Obs.track("app_open", { lang: I18N.lang, theme: document.documentElement.dataset.theme, source: (window.matchMedia && matchMedia("(display-mode: standalone)").matches) ? "pwa" : "web" });
  }
  const splashStart = performance.now();
  boot().catch(e => fatal(N.ruError(e))).finally(() => {
    clearTimeout(window.nearSplashTimer);
    setTimeout(() => { const s = $("nearSplash"); if (s) { s.classList.add("done"); setTimeout(() => s.remove(), 260); } }, Math.max(0, 600 - (performance.now() - splashStart)));
  });
  if ("serviceWorker" in navigator) {
    if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
      navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.filter(r => r.active && r.active.scriptURL === new URL("sw.js", location.href).href).map(r => r.unregister()))).catch(() => {});
    } else window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
