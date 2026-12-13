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
