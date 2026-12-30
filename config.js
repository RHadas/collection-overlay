const tr=value=>globalThis.SC_I18N?.t(value)??value;
function copyId() {
    const el = document.getElementById("channelId");
    const pill = document.getElementById("statusPill");
    if (!el || el.textContent === "—") return;
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      pill.textContent = tr("COPY UNAVAILABLE");
      pill.classList.add("err");
      return;
    }
    navigator.clipboard.writeText(el.textContent)
      .then(() => { pill.textContent = tr("ID COPIED"); pill.classList.remove("err"); })
      .catch(() => { pill.textContent = tr("COPY UNAVAILABLE"); pill.classList.add("err"); });
  }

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

  let savedChannel = "", statsLoading = false;
  async function loadStats() {
    if (statsLoading) return;
    statsLoading = true;
    const retry = document.getElementById("retryStatsBtn");
    retry.hidden = true;
    const pill = document.getElementById("statusPill");
    const gEl = document.getElementById("gamesCount");
    const mEl = document.getElementById("moviesCount");
    const idEl = document.getElementById("channelId");

    try {
      pill.textContent = tr("SYNCING...");
      pill.classList.remove("err");
      if (!savedChannel) {
      if (!window.Twitch || !Twitch.ext || !Twitch.ext.onAuthorized) {
        throw new Error("TWITCH_CONTEXT_UNAVAILABLE");
      }

      const auth = await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) { settled = true; reject(new Error("TWITCH_AUTH_TIMEOUT")); }
        }, 8000);
        Twitch.ext.onAuthorized((value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
        });
      });

      const channelId = String(auth && auth.channelId || "").trim();
      if (!/^\d{1,30}$/.test(channelId)) throw new Error("CHANNEL_ID_UNAVAILABLE");
      savedChannel = channelId;
      }
      idEl.textContent = savedChannel;

      const url = getApiBase() + "/api/extension-collection?channel_id=" + encodeURIComponent(savedChannel) + "&summary=1";
      const data = await SCCollectionSync.fetchCollection(url, {
        summary: true, onRetry: () => { pill.textContent = tr("RETRYING..."); }
      });

      gEl.textContent = String(data.counts?.games ?? data.games.length).padStart(2, "0");
      mEl.textContent = String(data.counts?.movies ?? data.movies.length).padStart(2, "0");
      pill.textContent = tr("DATASET SYNCED");
      pill.classList.remove("err");
    } catch (error) {
      gEl.textContent = "—";
      mEl.textContent = "—";
      pill.textContent = error && error.message === "CHANNEL_NOT_APPROVED"
        ? tr("CHANNEL_NOT_APPROVED")
        : tr(error && error.message || "SYNC_FAILED");
      pill.classList.add("err");
      retry.hidden = error.status === 403;
    } finally { statsLoading = false; }
  }

  document.getElementById("creatorConsoleLink").href = getApiBase() + "/creator.html";
  document.getElementById("copyIdBtn").addEventListener("click", copyId);
  document.getElementById("retryStatsBtn").addEventListener("click", loadStats);
  document.addEventListener("sc:localechange",({detail:{previous}})=>SC_I18N.relabel(document.getElementById("statusPill"),previous));
  loadStats();

