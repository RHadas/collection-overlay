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

  const TABS = [
    { id: "games", label: "ИГРЫ", icon: "GAME", section: "DATASET // ПРОЙДЕНО", short: "GAME" },
    { id: "movies", label: "ФИЛЬМЫ", icon: "FILM", section: "DATASET // ПРОСМОТРЕНО", short: "FILM" }
  ];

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

  const TRANSLIT_MAP = {
    "а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ё":"e","ж":"zh","з":"z","и":"i","й":"y",
    "к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f",
    "х":"h","ц":"ts","ч":"ch","ш":"sh","щ":"sch","ъ":"","ы":"y","ь":"","э":"e","ю":"yu","я":"ya"
  };
  // Common names viewers use in Russian, phonetic spellings and abbreviations.
  // These are local aliases: search does not call an external AI service.
  const SEARCH_SYNONYM_GROUPS = [
    { match: ["witcher"], aliases: ["ведьмак", "ведьмак 3", "витчер", "вичер", "ведьмак дикая охота", "the witcher", "wicher"] },
    { match: ["elden ring"], aliases: ["элден ринг", "элденринг", "eldenring"] },
    { match: ["baldur", "baldur's gate"], aliases: ["балдурс гейт", "балдур гейт", "балдурс", "bg3", "балдур"] },
    { match: ["cyberpunk"], aliases: ["киберпанк", "кибер панк", "cyber punk"] },
    { match: ["silent hill"], aliases: ["сайлент хилл", "сайлентхилл"] },
    { match: ["red dead"], aliases: ["ред дед", "ред дед редемпшен", "rdr2", "рдр2"] },
    { match: ["hollow knight"], aliases: ["холлоу найт", "холлоу найт силксонг", "полый рыцарь"] },
    { match: ["stardew valley"], aliases: ["стардеу", "стардью", "стардеу валли", "стардью валли"] },
    { match: ["portal"], aliases: ["портал", "портал 2"] },
    { match: ["baldur's gate"], aliases: ["бг3"] }
  ];
  function normalize(str) {
    return String(str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/ё/g, "е").replace(/[^a-zа-я0-9\s]/gi, " ").replace(/\s+/g, " ").trim();
  }
  function transliterate(str) {
    let out = "";
    for (const ch of str) out += TRANSLIT_MAP[ch] !== undefined ? TRANSLIT_MAP[ch] : ch;
    return out;
  }
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    // Keep fuzzy matching inexpensive for long user input.
    if (Math.abs(a.length - b.length) > 3) return 4;
    const prev = new Array(b.length + 1), curr = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
  }
  function fuzzyTokenMatch(token, target) {
    if (!token || !target) return 0;
    if (target === token) return 1;
    if (target.startsWith(token)) return 0.94;
    if (target.includes(token)) return 0.86;
    if (token.length >= 3) {
      const distance = levenshtein(token, target);
      const allowed = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 1;
      if (distance <= allowed) return distance === 1 ? 0.78 : 0.68;
      const prefix = target.slice(0, Math.min(target.length, token.length + 1));
      if (levenshtein(token, prefix) <= (token.length >= 6 ? 2 : 1)) return 0.70;
    }
    return 0;
  }
  function aliasesForTitle(title) {
    const aliases = [];
    for (const group of SEARCH_SYNONYM_GROUPS) {
      if (group.match.some(term => title.includes(normalize(term)))) aliases.push(...group.aliases);
    }
    return [...new Set(aliases.map(normalize).filter(Boolean))];
  }

  let SEARCH_INDEX = [];
  function buildSearchEntry(item, tabId, tabShort) {
    const title = normalize(item.title);
    const titleTr = normalize(transliterate(title));
    const sub = normalize(item.sub);
    const meta = normalize(item.meta);
    const desc = normalize(item.desc);
    const tags = (Array.isArray(item.tags) ? item.tags : []).map(t => normalize(t));
    const tagsTr = tags.map(t => normalize(transliterate(t)));
    const aliases = aliasesForTitle(title);
    const aliasesTr = aliases.map(a => normalize(transliterate(a)));
    return { item, tabId, tabShort, title, titleTr, sub, meta, desc, tags, tagsTr, aliases, aliasesTr };
  }
  function rebuildSearchIndex() {
    SEARCH_INDEX = [];
    TABS.forEach(tab => {
      (DATA[tab.id] || []).forEach(item => {
        SEARCH_INDEX.push(buildSearchEntry(item, tab.id, tab.short));
      });
    });
  }
  function scoreEntry(entry, query) {
    const q = normalize(query);
    if (!q) return 0;
    const qTr = normalize(transliterate(q));
    const tokens = q.split(" ").filter(Boolean);
    const tokensTr = qTr.split(" ").filter(Boolean);
    let total = 0;
    if (entry.title === q || entry.titleTr === qTr) total += 1400;
    if (entry.title.startsWith(q) || entry.titleTr.startsWith(qTr)) total += 900;
    if (entry.title.includes(q) || entry.titleTr.includes(qTr)) total += 650;
    for (const alias of entry.aliases) {
      if (alias === q || alias === qTr) total = Math.max(total, 1250);
      else if (alias.includes(q) || q.includes(alias)) total = Math.max(total, 920);
      else if (q.length >= 3 && levenshtein(q, alias) <= (q.length >= 7 ? 2 : 1)) total = Math.max(total, 760);
    }
    for (const alias of entry.aliasesTr) {
      if (alias === qTr) total = Math.max(total, 1250);
      else if (alias.includes(qTr)) total = Math.max(total, 900);
      else if (qTr.length >= 3 && levenshtein(qTr, alias) <= 1) total = Math.max(total, 740);
    }
    for (const tag of entry.tags) {
      if (tag === q) total += 900;
      else if (tag.startsWith(q)) total += 550;
      else if (tag.includes(q)) total += 420;
      else if (q.length >= 3 && levenshtein(q, tag) <= (q.length >= 7 ? 2 : 1)) total += 360;
    }
    for (const tag of entry.tagsTr) {
      if (tag === qTr) total += 850;
      else if (tag.startsWith(qTr)) total += 500;
      else if (tag.includes(qTr)) total += 380;
    }

    // Score each query word independently, so several small typos do not
    // cause the whole phrase to fail. Ignore tiny filler words.
    const searchable = [
      ...entry.title.split(" "), ...entry.titleTr.split(" "),
      ...entry.tags.flatMap(tag => tag.split(" ")),
      ...entry.tagsTr.flatMap(tag => tag.split(" ")),
      ...entry.aliases.flatMap(alias => alias.split(" ")),
      ...entry.aliasesTr.flatMap(alias => alias.split(" "))
    ].filter(word => word.length >= 2);
    let matchedTokens = 0;
    let tokenScore = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i], tokTr = tokensTr[i] || tok;
      if (tok.length < 2) continue;
      let best = 0;
      for (const word of searchable) {
        best = Math.max(best, fuzzyTokenMatch(tok, word), fuzzyTokenMatch(tokTr, word));
      }
      if (best > 0) {
        matchedTokens++;
        tokenScore += best;
      } else if (entry.sub.includes(tok) || entry.meta.includes(tok) || entry.desc.includes(tok) ||
                 entry.sub.includes(tokTr) || entry.desc.includes(tokTr)) {
        matchedTokens += 0.5;
        tokenScore += 0.35;
      }
    }
    total += tokenScore * 190;
    if (tokens.length > 1 && matchedTokens >= Math.max(1, tokens.filter(t => t.length >= 2).length * 0.7)) {
      total += 320;
    }
    if (entry.tabId === activeTab) total += 15;
    return total;
  }

  function getItemImageUrl(item) {
    if (!item) return null;
    for (const candidate of [item.cover, item.poster]) {
      try { const url=new URL(candidate); if(url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&["media.rawg.io","image.tmdb.org","cdn.cloudflare.steamstatic.com"].includes(url.hostname))return url.href; } catch (_) {}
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

  function getFilteredEntries() {
    const q = normalize(searchQuery);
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

    sectionLabel.innerHTML = `<span>${escapeHtml(sectionText)}</span><span>REC: ${String(total).padStart(2, "0")}</span>`;
    listArea.innerHTML = "";

    if (!pageEntries.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = searchQuery.trim() && (DATA[activeTab] || []).length ? "Ничего не найдено" : (window.__EMPTY_TEXT || "Нет записей");
      if (syncState === "error" && (!IS_TWITCH_MODE || twitchChannelId)) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "sync-retry";
        retry.textContent = "Повторить";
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
          if (entry.isSearch) parts.push(entry.tabShort);
          if (item.sub) parts.push(item.sub);
          if (item.score && item.score !== "—") parts.push(`SCR ${item.score}`);
          subText = parts.join(" // ");
        } else {
          const parts = [];
          if (item.sub) parts.push(item.sub);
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
      btn.title = `Страница ${p} из ${totalPages}`;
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

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.slice(0,120);
    currentPage = 1;
    searchClear.classList.toggle("visible", !!searchQuery.trim());
    renderTabs();
    renderList();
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
    const hero = document.getElementById("detailHero");
    hero.replaceChildren();
    renderCover(hero, item, tabId === "movies" ? "FILM" : "GAME");
    document.getElementById("detailTitle").textContent = item.title;
    document.getElementById("detailMeta").textContent = item.meta || "METADATA_UNAVAILABLE";
    document.getElementById("detailDesc").textContent = item.desc || "Комментарий не оставлен.";
    document.getElementById("detailRating").textContent = item.rating || "";
    detailModal.classList.add("open");
  }
  function closeDetail() { detailModal.classList.remove("open"); }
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
      window.__EMPTY_TEXT = channel ? "Загрузка коллекции…" : "Ожидание Twitch…";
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
                window.__EMPTY_TEXT = "Сервер отвечает медленно. Повторяем запрос…";
                renderList();
              }
            }
          );
          if (generation !== loadGeneration) return;
          DATA = { games: fetched.games, movies: fetched.movies };
          loaded = true;
          syncState = "loaded";
          window.__EMPTY_TEXT = "Нет записей";
        } catch (error) {
          if (generation !== loadGeneration) return;
          console.error("Platform collection API:", error);
          syncState = error.status === 403 ? "locked" : "error";
          window.__EMPTY_TEXT = error.status === 403
            ? "Доступ к коллекции не открыт"
            : "Не удалось загрузить коллекцию. Проверьте соединение и повторите.";
        } finally {
          if (generation === loadGeneration) { activeController = null; lastSyncAt = Date.now(); }
        }
      }
      if (!loaded) DATA = { games: [], movies: [] };
    } else {
      const requested = new URLSearchParams(location.search).get("channel_id");
      const channel = requested && /^\d{1,30}$/.test(requested) ? requested : CONFIG.defaultChannelId;
      syncState = "loading";
      window.__EMPTY_TEXT = "Загрузка коллекции…";
      const controller = new AbortController();
      activeController = controller;
      try {
        const fetched = await SCCollectionSync.fetchCollection(
          getApiBase() + "/api/extension-collection?channel_id=" + encodeURIComponent(channel), {
            signal:controller.signal,
            onRetry:()=>{if(generation===loadGeneration){window.__EMPTY_TEXT="Сервер отвечает медленно. Повторяем запрос…";renderList();}}
          }
        );
        if(generation!==loadGeneration)return;
        DATA={games:fetched.games,movies:fetched.movies};syncState="loaded";
        window.__EMPTY_TEXT="Нет записей";
      } catch(error) {
        if(generation!==loadGeneration)return;
        DATA={games:[],movies:[]};syncState=error.status===403?"locked":"error";
        window.__EMPTY_TEXT=error.status===403?"Доступ к коллекции не открыт":"Не удалось загрузить коллекцию. Повторите запрос.";
      } finally {if(generation===loadGeneration)activeController=null;}
    }

    if (generation !== loadGeneration) return;
    rebuildSearchIndex();
    renderTabs();
    renderList();
  }

  loadData();
  if (IS_TWITCH_MODE) setTimeout(() => {
    if (!twitchChannelId) { window.__EMPTY_TEXT = "Twitch не передал канал. Открой расширение заново."; renderList(); }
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
