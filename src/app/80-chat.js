/* =====================================================
     ОБЩИЕ ЧАТЫ (город, район, встреча) и друзья. Личных сообщений нет (v14.8).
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
    if (!user) { box.innerHTML = `<div class="empty"><b>Общий чат и чаты встреч</b>Общайтесь с соседями и участниками встреч после входа<br><button class="btn btn-main mt12" id="chLogin">Войти</button></div>`; $("chLogin").onclick = () => showAuth("login"); return; }
    try {
      const list = await api.chatList();
      const meets = list.filter((c) => c.kind === "meeting"), mu = meets.reduce((t, c) => t + (c.unread || 0), 0);
      $("meetBadge").textContent = mu > 99 ? "99+" : mu; $("meetBadge").classList.toggle("hidden", !mu);
      if (chTab === "general") return renderGeneral(list);
      if (chTab === "meet") {
        if (!box.querySelector(".mt-row")) box.innerHTML = '<div class="spin"></div>';
        const posts = await Promise.all(meets.map(meetPost));
        const rows = meets.map((c, i) => ({ c, p: posts[i] })), act = rows.filter((r) => !meetEnded(r.p)), old = rows.filter((r) => meetEnded(r.p));
        if (chTab !== "meet") return;
        box.innerHTML = (act.length ? `<div class="mt-h"><b>Активные встречи</b><span>${act.length}</span></div>` + act.map((r) => meetRow(r.c, r.p)).join("")
          : `<div class="empty mt-empty"><b>Активных встреч нет</b>Вступите во встречу или создайте свою — чат участников появится здесь<div class="row2 mt12"><button class="btn btn-ghost" id="mtFind">Найти встречу</button><button class="btn btn-main" id="mtNew">Создать</button></div></div>`)
          + (old.length ? `<button class="mt-old" id="mtOld"><span class="mt-ic sm">${CH_IC.meeting}</span><span><b>Завершенные встречи</b><em>${old.length} ${plural(old.length, "чат", "чата", "чатов")}</em></span><i class="${meetOld ? "open" : ""}">›</i></button>${meetOld ? old.map((r) => meetRow(r.c, r.p)).join("") : ""}` : "");
        if ($("mtOld")) $("mtOld").onclick = () => { meetOld = !meetOld; renderChats(); };
        if ($("mtFind")) $("mtFind").onclick = () => { feedCat = "meetup"; $("cats").innerHTML = chipsHtml("meetup"); hist = []; go("v-feed", false); loadFeed(); };
        if ($("mtNew")) $("mtNew").onclick = () => openCreate({ type: "meetup" });
        return;
      }
    } catch (e) { box.classList.remove("hidden"); $("chGeneral").classList.add("hidden"); box.innerHTML = `<div class="empty"><b>Ошибка</b>${esc(e.message)}<br><button class="btn btn-main mt12" id="chRetry">Повторить</button></div>`; $("chRetry").onclick = renderChats; }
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
  // личных сообщений нет: из профиля можно добавить в друзья или встретиться в общем чате
  function startChat() { toast("Личных сообщений в NEAR нет. Общайтесь в общих чатах и чатах встреч"); hist = []; go("v-chats", false); }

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
    if (!embed) await convHeader();
    try { const rows = await api.chatPage(cid); if (convId !== cid) return; rows.forEach((m) => Conv.msgs.set(m.id, m)); render(true); api.chatRead(cid).catch(() => {}); refreshChatBadge(); }
    catch (e) { $("convMsgs").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    Conv.sub();
  }
  // шапка чата встречи: дата, место, заполненность
  async function convHeader() {
    const c = convInfo, meet = c.kind === "meeting";
    const p = meet ? await meetPost(c) : null, e = p && p.event;
    const ic = meet ? (e && MEET_IC[e.meet_cat]) || CH_IC.meeting : CH_IC[c.kind] || CH_IC.city;
    const sub = meet ? (e ? `${meetCount(e)}${e.capacity ? "/" + meetTotal(e) : ""} ${plural(meetTotal(e) || meetCount(e), "участник", "участника", "участников")}` : "Участники встречи") : c.kind === "city" ? "Городское сообщество" : "Чат района";
    $("convWho").innerHTML = `<span class="ch-room-ic k-${c.kind}">${ic}</span><div><b translate="no">${esc(firstLine(c.title))}</b><small>${sub}</small></div>`;
    const box = $("convMeet");
    if (!meet || !e) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const dn = typeof nearestDistrict === "function" ? nearestDistrict(p) : null, pct = e.capacity ? Math.min(100, Math.round((meetCount(e) / meetTotal(e)) * 100)) : null;
    box.innerHTML = `<div class="cm-row">${CR_IC.cal}<b>${whenTx(e.starts_at)}</b>${meetEnded(p) ? '<span class="cm-end">завершена</span>' : ""}</div>
      <button class="cm-row cm-loc" id="cmLoc">${CR_IC.pin}<span>${dn ? esc(dn) + " район" : "Алматы"} · ${fmtDist(D(p))} от вас</span>${CR_IC.chev}</button>
      ${pct != null ? `<div class="cm-bar"><div><span>Участники встречи</span><b>${meetCount(e)}/${meetTotal(e)}</b></div><i><s style="width:${pct}%"></s></i></div>` : `<div class="cm-bar"><div><span>Участники встречи</span><b>${meetCount(e)}</b></div></div>`}`;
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
        <div class="g-t" translate="no">${esc(m.text)}<span class="g-m">${m.mod_status === "pending" ? "на проверке · " : ""}${m.pending ? "🕓" : new Date(m.created_at).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" })}${mine && !m.pending ? " ✓" : ""}</span></div></div>
      ${reacts}</div>`;
  }
  $("convMsgs").onclick = async (e) => {
    let b;
    if ((b = e.target.closest("[data-user]"))) return openUser(b.dataset.user);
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
      <button class="opt-row" id="mmReply">↩️ Ответить</button><button class="opt-row" id="mmCopy">📋 Скопировать текст</button>
      ${mine ? "" : `<button class="opt-row" id="mmReport">🚩 Пожаловаться</button>`}${host && !mine ? `<button class="opt-row danger" id="mmRestrict">⏸ Ограничить в этом чате на 24 часа</button>` : ""}`);
    qa("[data-pick]", $("bsList")).forEach((b) => (b.onclick = () => { closeSheet(); react(id, b.dataset.pick); }));
    $("mmReply").onclick = () => { closeSheet(); replyTo = m; $("cvReply").querySelector("span").innerHTML = `Ответ <b>@${esc(m.nickname || "")}</b>: ${esc(m.text.slice(0, 60))}`; $("cvReply").classList.remove("hidden"); $("msgIn").focus(); };
    $("mmCopy").onclick = () => { closeSheet(); navigator.clipboard && navigator.clipboard.writeText(m.text).then(() => toast("Скопировано")); };
    if ($("mmReport")) $("mmReport").onclick = () => { closeSheet(); reportSheet({ type: "chat_message", id, user_id: m.sender_id, label: "сообщение" }); };
    if ($("mmRestrict")) $("mmRestrict").onclick = async () => { closeSheet(); try { await api.chatRestrict(convId, m.sender_id, 24); toast("Участник ограничен в этом чате на 24 часа"); } catch (er) { toast(er.message); } };
  }
  $("cvReplyX").onclick = () => { replyTo = null; $("cvReply").classList.add("hidden"); };
  $("convMenu").onclick = () => {
    if (!convInfo) return;
    openSheet(convInfo.title, `${convInfo.kind === "meeting" && convInfo.post_id ? `<button class="opt-row" id="cmMeet">🤝 Открыть встречу</button>` : ""}<button class="opt-row" id="cmRules">📜 Правила общения</button>`);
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