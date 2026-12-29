const IS_TWITCH_MODE = window.self !== window.top;
  if (IS_TWITCH_MODE) document.body.classList.add("twitch-mode");

  const CONFIG = {
    defaultDataUrl: "https://rhadas.github.io/collection-overlay/data.json",
    listsBaseUrl: "https://rhadas.github.io/collection-overlay/lists/",
    idleHideMs: 4000,
    panelIdleCloseMs: 8000
  };

  const ITEMS_PER_PAGE = 10;

  const FALLBACK_DATA = {
    games: [
      { id: "g1", appid: 1245620, title: "Elden Ring", sub: "Action RPG", tags: ["элден ринг","elden","соулслайк","soulslike","фэнтези","rpg","фромсофт","fromsoftware","кольца","междуземье"], score: "10", meta: "PS5 / PC · 2022 · 120 ч", desc: "Полное прохождение, включая DLC Shadow of the Erdtree. Стримили всех боссов и билд на кровотечение.", rating: "Оценка: 10 / 10" },
      { id: "g2", appid: 1086940, title: "Baldur's Gate 3", sub: "CRPG", tags: ["балдурс гейт","бг3","bg3","dnd","днд","фэнтези","rpg","партийная","лариан","larian"], score: "10", meta: "PC · 2023 · 95 ч", desc: "Кооп-прохождение на Тактикале. Было очень смешно с бросками кубика и диалогами с Астарионом.", rating: "Оценка: 10 / 10" },
      { id: "g3", appid: 2124490, title: "Silent Hill 2 Remake", sub: "Хоррор", tags: ["сайлент хилл","silent hill","ужасы","хоррор","horror","сурвайвал","туман","пирамидоголовый"], score: "9", meta: "PC · 2024 · 18 ч", desc: "Прошли за две ночи. Атмосфера и звук — 10/10.", rating: "Оценка: 9 / 10" },
      { id: "g4", appid: 1030300, title: "Hollow Knight: Silksong", sub: "Metroidvania", tags: ["халлоу найт","полый рыцарь","силксонг","метроидвания","инди","платформер","насекомые"], score: "—", meta: "PC / Switch · Ожидается", desc: "Ждём релиз и сразу ставим в график трансляций на выходные.", rating: "Статус: ожидание" },
      { id: "g5", appid: 1091500, title: "Cyberpunk 2077", sub: "RPG", tags: ["киберпанк","cyberpunk","найт сити","future","футуризм","cdpr","rpg","шутер"], score: "9", meta: "PC · 2020 · 85 ч", desc: "Прохождение за корпо и отдельно за кочевника. Дополнение Phantom Liberty тоже закрыли.", rating: "Оценка: 9 / 10" },
      { id: "g6", appid: 292030, title: "The Witcher 3: Wild Hunt", sub: "RPG", tags: ["ведьмак","witcher","геральт","фэнтези","rpg","cdpr","дикая охота"], score: "10", meta: "PC · 2015 · 150 ч", desc: "Классика, перепроходили на максимальной сложности со всеми DLC.", rating: "Оценка: 10 / 10" },
      { id: "g7", appid: 2358720, title: "Black Myth: Wukong", sub: "Action", tags: ["вуконг","black myth","китай","мифология","соулслайк","экшен","обезьяна","сунь укун"], score: "9", meta: "PC · 2024 · 45 ч", desc: "Красивый экшен по «Путешествию на Запад». Секретные боссы и истинная концовка.", rating: "Оценка: 9 / 10" },
      { id: "g8", appid: 1174180, title: "Red Dead Redemption 2", sub: "Вестерн", tags: ["рдр2","rdr2","вестерн","ковбои","rockstar","артур морган","open world"], score: "10", meta: "PC / PS4 · 2018 · 110 ч", desc: "Медленное, атмосферное прохождение с полным погружением в мир Дикого Запада.", rating: "Оценка: 10 / 10" },
      { id: "g9", appid: 413150, title: "Stardew Valley", sub: "Симулятор", tags: ["стардью","stardew","ферма","уютная","cozy","пиксель","симулятор","релакс"], score: "10", meta: "PC · 2016 · 90 ч", desc: "Ферма, шахты и рыбалка под спокойную музыку. Идеальный фон для расслабленных стримов.", rating: "Оценка: 10 / 10" },
      { id: "g10", appid: 620, title: "Portal 2", sub: "Головоломка", tags: ["портал","portal","валв","valve","головоломка","puzzle","кооп","физика"], score: "10", meta: "PC · 2011 · 12 ч", desc: "Прошли кооп-кампанию за один вечер. Классика пазлов от первого лица.", rating: "Оценка: 10 / 10" },
      { id: "g11", appid: 1172470, title: "Apex Legends", sub: "Battle Royale", tags: ["апекс","apex","батл рояль","br","шутер","fps","королевская битва"], score: "8", meta: "PC · 2019", desc: "Иногда играем с чатом и катаем рейтинг по вечерам.", rating: "Оценка: 8 / 10" },
      { id: "g12", appid: 730, title: "Counter-Strike 2", sub: "Шутер", tags: ["кс2","кс","cs2","cs","контра","шутер","fps","соревновательная","валв","valve"], score: "9", meta: "PC · 2023", desc: "Катки с подписчиками и разборы раундов.", rating: "Оценка: 9 / 10" }
    ],
    movies: [
      { id: "m1", title: "Дюна: Часть вторая", sub: "Фантастика", tags: ["дюна","dune","фантастика","sci-fi","космос","пустыня","арракис","вильнёв","вильнев"], score: "9", meta: "2024 · 166 мин", desc: "Смотрели на большом экране вместе с чатом. Отличный звук и визуал.", rating: "Оценка: 9 / 10" },
      { id: "m2", title: "Бегущий по лезвию 2049", sub: "Киберпанк", tags: ["бегущий по лезвию","blade runner","2049","киберпанк","cyberpunk","фантастика","sci-fi","вильнёв","вильнев","репликанты"], score: "10", meta: "2017 · 164 мин", desc: "Режиссёрская версия. Идеально подходит под ночные стримы.", rating: "Оценка: 10 / 10" },
      { id: "m3", title: "Годзилла: Минус один", sub: "Кайдзю", tags: ["годзилла","godzilla","кайдзю","монстры","япония","минус один"], score: "—", meta: "2023 · 125 мин", desc: "Планируем посмотреть в пятницу после игрового блока.", rating: "Статус: в планах" },
      { id: "m4", title: "Интерстеллар", sub: "Фантастика", tags: ["интерстеллар","interstellar","космос","фантастика","sci-fi","нолан","nolan","черная дыра","время"], score: "10", meta: "2014 · 169 мин", desc: "Пересматривали в IMAX-качестве. Один из любимых фильмов чата.", rating: "Оценка: 10 / 10" },
      { id: "m5", title: "Тёмный рыцарь", sub: "Супергероика", tags: ["темный рыцарь","dark knight","бэтмен","batman","джокер","нолан","nolan","супергерои","криминал"], score: "10", meta: "2008 · 152 мин", desc: "Легендарная игра Хита Леджера и отличная криминальная драма.", rating: "Оценка: 10 / 10" },
      { id: "m6", title: "Паразиты", sub: "Триллер", tags: ["паразиты","parasite","корея","триллер","драма","пон джун хо","социальное"], score: "9", meta: "2019 · 132 мин", desc: "Напряжённая корейская драма с неожиданными поворотами.", rating: "Оценка: 9 / 10" },
      { id: "m7", title: "Начало", sub: "Триллер", tags: ["начало","inception","нолан","nolan","сон","осознанные сны","фантастика","триллер","ди каприо"], score: "9", meta: "2010 · 148 мин", desc: "Обсуждали концовку с чатом ещё час после титров.", rating: "Оценка: 9 / 10" },
      { id: "m8", title: "Властелин колец: Возвращение короля", sub: "Фэнтези", tags: ["властелин колец","lotr","лорд оф зе рингс","фэнтези","толкин","хоббиты","кольцо","минас тирит"], score: "10", meta: "2003 · 201 мин", desc: "Расширенная версия на 3.5 часа — классика фэнтези.", rating: "Оценка: 10 / 10" },
      { id: "m9", title: "Оно", sub: "Хоррор", tags: ["оно","it","клоун","пеннивайз","ужасы","хоррор","horror","стивен кинг","кин"], score: "8", meta: "2017 · 135 мин", desc: "Смотрели с выключенным светом и комментариями чата.", rating: "Оценка: 8 / 10" },
      { id: "m10", title: "Джон Уик 4", sub: "Боевик", tags: ["джон уик","john wick","киану","боевик","экшен","стрельба","месть"], score: "8", meta: "2023 · 169 мин", desc: "Отличная хореография перестрелок и неоновая атмосфера.", rating: "Оценка: 8 / 10" },
      { id: "m11", title: "Гравитация", sub: "Фантастика", tags: ["гравитация","gravity","космос","sci-fi","фантастика","выживание","орбита"], score: "—", meta: "2013 · 91 мин", desc: "Хотим устроить короткий космический вечер.", rating: "Статус: в планах" }
    ]
  };

  let DATA = IS_TWITCH_MODE ? { games: [], movies: [] } : JSON.parse(JSON.stringify(FALLBACK_DATA));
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
    if (e.key === "Escape") {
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
      if (typeof candidate === "string" && /^https:\/\//i.test(candidate)) return candidate;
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
    if (lazy) image.loading = "lazy";
    image.addEventListener("load", () => { label.hidden = true; }, { once: true });
    image.addEventListener("error", () => {
      image.remove();
      label.hidden = false;
    }, { once: true });
    container.prepend(image);
    image.src = url;
  }
  function getSteamStoreUrl(appid) {
    return appid ? `https://store.steampowered.com/app/${appid}/` : null;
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
      if (IS_TWITCH_MODE && syncState === "error" && twitchChannelId) {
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
    for (let p = 1; p <= totalPages; p++) {
      const btn = document.createElement("button");
      btn.className = "page-btn" + (p === currentPage ? " active" : "");
      btn.textContent = String(p).padStart(2, "0");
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
    searchQuery = searchInput.value;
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
    const storeUrl = getSteamStoreUrl(item.appid);
    const hero = document.getElementById("detailHero");
    hero.replaceChildren();
    renderCover(hero, item, tabId === "movies" ? "FILM" : "GAME");
    document.getElementById("detailTitle").textContent = item.title;
    document.getElementById("detailMeta").textContent = item.meta || "METADATA_UNAVAILABLE";
    document.getElementById("detailDesc").textContent = item.desc || "Описание отсутствует в базе.";
    document.getElementById("detailRating").textContent = item.rating || "";
    const link = document.getElementById("detailSteamLink");
    if (storeUrl) { link.href = storeUrl; link.style.display = "inline-flex"; }
    else { link.style.display = "none"; }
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
      try {
        const res = await fetch(CONFIG.defaultDataUrl + "?t=" + Date.now(), { cache: "no-store" });
        if (res.ok) {
          const fetched = await res.json();
          if (fetched && (fetched.games || fetched.movies)) {
            DATA = fetched;
            loaded = true;
          }
        }
      } catch (e) { console.warn("data.json fallback:", e); }
      if (!loaded) DATA = JSON.parse(JSON.stringify(FALLBACK_DATA));
      window.__EMPTY_TEXT = "NO RECORDS MATCH QUERY";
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
