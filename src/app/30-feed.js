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