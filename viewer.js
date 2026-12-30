const tr=value=>globalThis.SC_I18N?.t(value)??value;
const IS_TWITCH_MODE = window.self !== window.top;
  if (IS_TWITCH_MODE) document.body.classList.add("twitch-mode");

  const CONFIG = {
    defaultChannelId: "461390249",
    idleHideMs: 4000,
    panelIdleCloseMs: 8000
  };

  const ITEMS_PER_PAGE = 10;

  let DATA = { games: [], movies: [] };
  let twitchChannelId = null;

  const localizedTabs = () => [
    { id: "games", label: tr("ИГРЫ"), icon: tr("GAME"), section: tr("DATASET // ПРОЙДЕНО"), short: tr("GAME") },
    { id: "movies", label: tr("ФИЛЬМЫ"), icon: tr("FILM"), section: tr("DATASET // ПРОСМОТРЕНО"), short: tr("FILM") }
  ];

  let TABS=localizedTabs();
  let openRecord=null;
  let activeTab = "games";
  let currentPage = 1;
  let searchQuery = "";
  let isPanelOpen = IS_TWITCH_MODE;
  let uiActiveTimer = null;
  let panelIdleTimer = null;
  let lastMoveTs = 0;

  const overlayRoot = document.getElementById("overlayRoot");
  const launcherBtn = document.getElementById("launcherBtn");
  const collapseBtn = document.getElementById("collapseBtn");
  const tabsContainer = document.getElementById("tabsContainer");
  const listAreaWrap = document.getElementById("listAreaWrap");
  const listArea = document.getElementById("listArea");
  const sectionLabel = document.getElementById("sectionLabel");
  const detailModal = document.getElementById("detailModal");
  const searchInput = document.getElementById("searchInput");
  const searchClear = document.getElementById("searchClear");
  const pageInfo = document.getElementById("pageInfo");
  const prevPageBtn = document.getElementById("prevPageBtn");
  const nextPageBtn = document.getElementById("nextPageBtn");
  const pageNumbers = document.getElementById("pageNumbers");

  if (IS_TWITCH_MODE) overlayRoot.classList.add("panel-open", "ui-active");

  function onActivity() {
    if (IS_TWITCH_MODE) return;
    const now = Date.now();
    if (now - lastMoveTs < 50) return;
    lastMoveTs = now;
    overlayRoot.classList.add("ui-active");
    clearTimeout(uiActiveTimer);
    if (isPanelOpen) resetPanelIdle();
    else {
      uiActiveTimer = setTimeout(() => {
        if (!isPanelOpen) overlayRoot.classList.remove("ui-active");
      }, CONFIG.idleHideMs);
    }
  }
  ["mousemove", "pointermove", "touchmove", "touchstart"].forEach(evt => {
    window.addEventListener(evt, onActivity, { passive: true });
  });

  function resetPanelIdle() {
    if (IS_TWITCH_MODE) return;
    clearTimeout(panelIdleTimer);
    if (!isPanelOpen || !CONFIG.panelIdleCloseMs) return;
    panelIdleTimer = setTimeout(() => closePanel(), CONFIG.panelIdleCloseMs);
  }

  function openPanel() {
    isPanelOpen = true;
    overlayRoot.classList.add("panel-open", "ui-active");
    clearTimeout(uiActiveTimer);
    resetPanelIdle();
    setTimeout(() => { if (isPanelOpen) searchInput.focus(); }, 160);
  }

  function closePanel() {
    if (IS_TWITCH_MODE || !isPanelOpen) return;
    isPanelOpen = false;
    closeDetail();
    overlayRoot.classList.remove("panel-open");
    clearTimeout(panelIdleTimer);
    uiActiveTimer = setTimeout(() => {
      overlayRoot.classList.remove("ui-active");
    }, CONFIG.idleHideMs);
  }

  launcherBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (IS_TWITCH_MODE) return;
    if (isPanelOpen) closePanel(); else openPanel();
  });
  collapseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closePanel();
  });

  document.addEventListener("keydown", (e) => {
    if (!IS_TWITCH_MODE && e.key === "Escape") {
      if (detailModal.classList.contains("open")) closeDetail();
      else if (isPanelOpen) closePanel();
    }
  });

  const {normalize,buildSearchEntry,scoreEntry}=SCSearch;
  let SEARCH_INDEX=[], filteredCache=null;
  function rebuildSearchIndex(){
    filteredCache=null;
    SEARCH_INDEX=TABS.flatMap(tab=>(DATA[tab.id]||[]).map(item=>buildSearchEntry(item,tab.id,tab.short)));
  }

  function getItemImageUrl(item) {
    if (!item) return null;
    for (const candidate of [item.cover, item.poster]) {
      try { const url=new URL(candidate); if(url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&["media.rawg.io","image.tmdb.org","cdn.cloudflare.steamstatic.com","images.igdb.com"].includes(url.hostname))return url.href; } catch (_) {}
    }
    if (/^\d+$/.test(String(item.appid || ""))) return `https://cdn.cloudflare.steamstatic.com/steam/apps/${item.appid}/header.jpg`;
    return null;
  }

  function renderCover(container, item, fallback, lazy = false) {
    const url = getItemImageUrl(item);
    const label = document.createElement("span");
    label.className = "cover-fallback";
    label.textContent = fallback;
    container.prepend(label);
    if (!url) return;
    label.hidden = true;
    const image = document.createElement("img");
    image.alt = "";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    if (lazy) image.loading = "lazy";
    image.addEventListener("load", () => { label.hidden = true; }, { once: true });
    image.addEventListener("error", () => {
      image.remove();
      label.hidden = false;
    }, { once: true });
    container.prepend(image);
    image.src = url;
  }

  function getFilteredEntries(){
    const q=normalize(searchQuery);
    if(filteredCache?.tab===activeTab&&filteredCache.query===searchQuery)return filteredCache.value;
    const value=computeFilteredEntries(q);filteredCache={tab:activeTab,query:searchQuery,value};return value;
  }
  function computeFilteredEntries(q) {
    if (!q) {
      const tabMeta = TABS.find(t => t.id === activeTab);
      return {
        entries: (DATA[activeTab] || []).map(item => ({ item, tabId: activeTab, tabShort: tabMeta.short, isSearch: false })),
        sectionText: tabMeta.section
      };
    }
    const scored = SEARCH_INDEX
      .filter(entry => entry.tabId === activeTab)
      .map(entry => ({ entry, score: scoreEntry(entry, q) }))
      .filter(x => x.score > 35)
      .sort((a, b) => b.score - a.score);
    return {
      entries: scored.map(x => ({ ...x.entry, isSearch: true })),
      sectionText: `QUERY // «${searchQuery.trim().toUpperCase()}»`
    };
  }

  function renderTabs() {
    tabsContainer.innerHTML = "";
    TABS.forEach(tab => {
      const btn = document.createElement("button");
      btn.className = "tab-btn" + (tab.id === activeTab ? " active" : "");
      btn.textContent = tab.label;
      btn.onclick = () => {
        activeTab = tab.id;
        currentPage = 1;
        searchQuery = "";
        searchInput.value = "";
        searchClear.classList.remove("visible");
        renderTabs();
        renderList();
        closeDetail();
        listAreaWrap.scrollTop = 0;
      };
      tabsContainer.appendChild(btn);
    });
  }

  // Bound the numbered buttons so the counter never competes with an unlimited row.
  function visiblePageNumbers(current, total, limit) {
    const count=Math.min(limit,total);
    const first=Math.max(1,Math.min(current-Math.floor(count/2),total-count+1));
    return Array.from({length:count},(_,i)=>first+i);
  }

  function renderList() {
    const { entries, sectionText } = getFilteredEntries();
    const total = entries.length;
    const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));
    if (currentPage > totalPages) currentPage = totalPages;
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const pageEntries = entries.slice(startIdx, startIdx + ITEMS_PER_PAGE);

    sectionLabel.innerHTML = `<span>${escapeHtml(sectionText.startsWith("QUERY // ")?tr("QUERY // ")+sectionText.slice("QUERY // ".length):sectionText)}</span><span>${escapeHtml(tr("REC: "))}${String(total).padStart(2, "0")}</span>`;
    listArea.innerHTML = "";

    if (!pageEntries.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = searchQuery.trim() && (DATA[activeTab] || []).length ? tr("Ничего не найдено") : (window.__EMPTY_TEXT || tr("Нет записей"));
      if (syncState === "error" && (!IS_TWITCH_MODE || twitchChannelId)) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "sync-retry";
        retry.textContent = tr("Повторить");
        retry.addEventListener("click", () => loadData(true));
        empty.appendChild(document.createElement("br"));
        empty.appendChild(retry);
      }
      listArea.appendChild(empty);
    } else {
      pageEntries.forEach((entry, idx) => {
        const item = entry.item;
        const row = document.createElement("div");
        row.className = "item-row";
        const tabMeta = TABS.find(t => t.id === entry.tabId);
        const catBadge = `<span class="thumb-cat">${entry.tabShort}</span>`;
        const globalIdx = String(startIdx + idx + 1).padStart(2, "0");

        let subText;
        if (IS_TWITCH_MODE) {
          const parts = [];
          // The active tab already identifies the media type. Avoid "FILM // Film".
          if (item.sub && !["Фильм","Игра","Film","Game"].includes(item.sub)) parts.push(item.sub);
          const year=String(item.meta||"").match(/\b(?:19|20)\d{2}\b/)?.[0];
          if (year) parts.push(year);
          if (item.score && item.score !== "—") parts.push(`${tr("SCR ")}${item.score}`);
          subText = parts.join(" // ");
        } else {
          const parts = [];
          if (item.sub) parts.push(["Фильм","Игра"].includes(item.sub)?tr(item.sub):item.sub);
          if (item.meta) parts.push(item.meta);
          subText = parts.join(" // ");
        }

        row.innerHTML = `
          <span class="item-index">${globalIdx}</span>
          <div class="item-thumb">
            ${catBadge}
          </div>
          <div class="item-main">
            <div class="item-title">${escapeHtml(item.title)}</div>
            <div class="item-sub">${escapeHtml(subText)}</div>
          </div>
          <div class="item-score">${escapeHtml(String(item.score ?? "—"))}</div>
        `;
        renderCover(row.querySelector(".item-thumb"), item, tabMeta.short, true);
        row.onclick = () => openDetail(item, entry.tabId);
        listArea.appendChild(row);
      });
    }

    const from = total === 0 ? 0 : startIdx + 1;
    const to = Math.min(total, startIdx + ITEMS_PER_PAGE);
    pageInfo.textContent = `${String(from).padStart(2, "0")}–${String(to).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
    prevPageBtn.disabled = currentPage <= 1;
    nextPageBtn.disabled = currentPage >= totalPages;

    pageNumbers.innerHTML = "";
    for (const p of visiblePageNumbers(currentPage, totalPages, IS_TWITCH_MODE ? 3 : 5)) {
      const btn = document.createElement("button");
      btn.className = "page-btn" + (p === currentPage ? " active" : "");
      btn.type = "button";
      btn.textContent = String(p).padStart(2, "0");
      btn.title = (globalThis.SC_I18N?.locale==="en"?`Page ${p} of ${totalPages}`:`Страница ${p} из ${totalPages}`);
      btn.setAttribute("aria-label",btn.title);
      if(p===currentPage)btn.setAttribute("aria-current","page");
      btn.onclick = () => {
        currentPage = p;
        listAreaWrap.scrollTop = 0;
        renderList();
      };
      pageNumbers.appendChild(btn);
    }
    listAreaWrap.scrollTop = 0;
  }

  let searchRenderFrame;
  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.slice(0,120);
    currentPage = 1;
    searchClear.classList.toggle("visible", !!searchQuery.trim());
    if(searchRenderFrame)cancelAnimationFrame(searchRenderFrame);
    searchRenderFrame=requestAnimationFrame(()=>{searchRenderFrame=null;renderList()});
  });
  searchClear.onclick = () => {
    searchInput.value = "";
    searchQuery = "";
    currentPage = 1;
    searchClear.classList.remove("visible");
    renderTabs();
    renderList();
    searchInput.focus();
  };
  prevPageBtn.onclick = () => { if (currentPage > 1) { currentPage--; renderList(); } };
  nextPageBtn.onclick = () => {
    const { entries } = getFilteredEntries();
    const totalPages = Math.max(1, Math.ceil(entries.length / ITEMS_PER_PAGE));
    if (currentPage < totalPages) { currentPage++; renderList(); }
  };

  function openDetail(item, tabId) {
    openRecord={item,tabId};
    const hero = document.getElementById("detailHero");
    hero.replaceChildren();
    renderCover(hero, item, tabId === "movies" ? tr("FILM") : tr("GAME"));
    document.getElementById("detailTitle").textContent = item.title;
    document.getElementById("detailMeta").textContent = item.meta || tr("METADATA_UNAVAILABLE");
    document.getElementById("detailDesc").textContent = item.desc || tr("Комментарий не оставлен.");
    document.getElementById("detailRating").textContent = (globalThis.SC_I18N?.locale==="en"?String(item.rating||"").replace(/^(Пройдено|Просмотрено)( · Оценка: )?/,(_,status,rating)=>tr(status)+(rating?" · Rating: ":"")):item.rating) || "";
    detailModal.classList.add("open");
  }
  function closeDetail() { openRecord=null;detailModal.classList.remove("open"); }
  document.getElementById("detailClose").onclick = closeDetail;

  function getApiBase() {
    const override = new URLSearchParams(location.search).get("api_base");
    if (override) {
      try {
        const url = new URL(override);
        const allowedHost = url.hostname === "collection-overlay.vercel.app" ||
          /^collection-overlay(?:-[a-z0-9-]+)?-mrnovgorodov-2382\.vercel\.app$/i.test(url.hostname);
        if (url.protocol === "https:" && allowedHost && !url.username && !url.password &&
            url.pathname === "/" && !url.search && !url.hash) return url.origin;
      } catch (_) {}
    }
    return location.hostname.endsWith(".vercel.app")
      ? location.origin
      : "https://collection-overlay.vercel.app";
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  let loadGeneration = 0, syncState = "idle", activeController = null, activeChannel = null, lastSyncAt = 0;
  async function loadData(force = false) {
    if (IS_TWITCH_MODE && !force && activeChannel === twitchChannelId &&
        (syncState === "loading" || Date.now() - lastSyncAt < 15000)) return;
    if (activeController) activeController.abort();
    const generation = ++loadGeneration;
    let loaded = false;

    if (IS_TWITCH_MODE) {
      const channel = twitchChannelId;
      activeChannel = channel;
      DATA = { games: [], movies: [] };
      syncState = "loading";
      window.__EMPTY_TEXT = channel ? tr("Загрузка коллекции…") : tr("Ожидание Twitch…");
      rebuildSearchIndex(); renderTabs(); renderList();
      if (channel) {
        const controller = new AbortController();
        activeController = controller;
        try {
          const apiBase = getApiBase();
          const fetched = await SCCollectionSync.fetchCollection(
            apiBase + "/api/extension-collection?channel_id=" + encodeURIComponent(channel), {
              signal: controller.signal,
              onRetry: () => {
                if (generation !== loadGeneration) return;
                window.__EMPTY_TEXT = tr("Сервер отвечает медленно. Повторяем запрос…");
                renderList();
              }
            }
          );
          if (generation !== loadGeneration) return;
          DATA = { games: fetched.games, movies: fetched.movies };
          loaded = true;
          syncState = "loaded";
          window.__EMPTY_TEXT = tr("Нет записей");
        } catch (error) {
          if (generation !== loadGeneration) return;
          console.error("Platform collection API:", error);
          syncState = error.status === 403 ? "locked" : "error";
          window.__EMPTY_TEXT = error.status === 403
            ? tr("Доступ к коллекции не открыт")
            : tr("Не удалось загрузить коллекцию. Проверьте соединение и повторите.");
        } finally {
          if (generation === loadGeneration) { activeController = null; lastSyncAt = Date.now(); }
        }
      }
      if (!loaded) DATA = { games: [], movies: [] };
    } else {
      const requested = new URLSearchParams(location.search).get("channel_id");
      const channel = requested && /^\d{1,30}$/.test(requested) ? requested : CONFIG.defaultChannelId;
      syncState = "loading";
      window.__EMPTY_TEXT = tr("Загрузка коллекции…");
      const controller = new AbortController();
      activeController = controller;
      try {
        const fetched = await SCCollectionSync.fetchCollection(
          getApiBase() + "/api/extension-collection?channel_id=" + encodeURIComponent(channel), {
            signal:controller.signal,
            onRetry:()=>{if(generation===loadGeneration){window.__EMPTY_TEXT=tr("Сервер отвечает медленно. Повторяем запрос…");renderList();}}
          }
        );
        if(generation!==loadGeneration)return;
        DATA={games:fetched.games,movies:fetched.movies};syncState="loaded";
        window.__EMPTY_TEXT=tr("Нет записей");
      } catch(error) {
        if(generation!==loadGeneration)return;
        DATA={games:[],movies:[]};syncState=error.status===403?"locked":"error";
        window.__EMPTY_TEXT=error.status===403?tr("Доступ к коллекции не открыт"):tr("Не удалось загрузить коллекцию. Повторите запрос.");
      } finally {if(generation===loadGeneration)activeController=null;}
    }

    if (generation !== loadGeneration) return;
    rebuildSearchIndex();
    renderTabs();
    renderList();
  }

  document.addEventListener("sc:localechange",({detail:{previous,locale}})=>{
    const scroll=listAreaWrap.scrollTop;
    TABS=localizedTabs();rebuildSearchIndex();
    if(window.__EMPTY_TEXT)window.__EMPTY_TEXT=SC_I18N.translateMessage(window.__EMPTY_TEXT,previous,locale);
    renderTabs();renderList();listAreaWrap.scrollTop=scroll;
    if(openRecord&&detailModal.classList.contains("open"))openDetail(openRecord.item,openRecord.tabId);
  });
  loadData();
  if (IS_TWITCH_MODE) setTimeout(() => {
    if (!twitchChannelId) { window.__EMPTY_TEXT = tr("Twitch не передал канал. Открой расширение заново."); renderList(); }
  }, 10000);

  if (IS_TWITCH_MODE && window.Twitch && Twitch.ext && Twitch.ext.onAuthorized) {
    Twitch.ext.onAuthorized(function(auth) {
      const channel = String(auth?.channelId || "").trim();
      if (/^\d{1,30}$/.test(channel)) {
        twitchChannelId = channel;
        loadData();
      }
    });
  }

