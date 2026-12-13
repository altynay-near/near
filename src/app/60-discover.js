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
