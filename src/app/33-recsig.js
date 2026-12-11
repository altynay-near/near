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
