function copyId() {
    const el = document.getElementById("channelId");
    const pill = document.getElementById("statusPill");
    if (!el || el.textContent === "—") return;
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      pill.textContent = "COPY UNAVAILABLE";
      pill.classList.add("err");
      return;
    }
    navigator.clipboard.writeText(el.textContent)
      .then(() => { pill.textContent = "ID COPIED"; pill.classList.remove("err"); })
      .catch(() => { pill.textContent = "COPY UNAVAILABLE"; pill.classList.add("err"); });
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

  async function loadStats() {
    const pill = document.getElementById("statusPill");
    const gEl = document.getElementById("gamesCount");
    const mEl = document.getElementById("moviesCount");
    const idEl = document.getElementById("channelId");

    try {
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
      idEl.textContent = channelId;

      const url = getApiBase() + "/api/extension-collection?channel_id=" + encodeURIComponent(channelId);
      const response = await fetch(url, { cache: "no-store", mode: "cors", signal: AbortSignal.timeout(10000) });
      if (response.status === 403) throw new Error("CHANNEL_NOT_APPROVED");
      if (!response.ok) throw new Error("COLLECTION_API_" + response.status);

      const data = await response.json();
      if (!data || !Array.isArray(data.games) || !Array.isArray(data.movies)) {
        throw new Error("INVALID_COLLECTION_RESPONSE");
      }

      gEl.textContent = String(data.games.length).padStart(2, "0");
      mEl.textContent = String(data.movies.length).padStart(2, "0");
      pill.textContent = "DATASET SYNCED";
      pill.classList.remove("err");
    } catch (error) {
      gEl.textContent = "—";
      mEl.textContent = "—";
      pill.textContent = error && error.message === "CHANNEL_NOT_APPROVED"
        ? "CHANNEL_NOT_APPROVED"
        : (error && error.message || "SYNC_FAILED");
      pill.classList.add("err");
    }
  }

  document.getElementById("creatorConsoleLink").href = getApiBase() + "/creator.html";
  document.getElementById("copyIdBtn").addEventListener("click", copyId);
  loadStats();
