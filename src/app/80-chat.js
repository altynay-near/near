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
