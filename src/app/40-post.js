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