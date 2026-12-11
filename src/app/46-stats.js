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
