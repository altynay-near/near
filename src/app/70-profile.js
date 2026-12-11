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