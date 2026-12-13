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