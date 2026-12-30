/* Shared Twitch collection transport. No credentials; bounded retries for transient errors. */
(function (root) {
  async function fetchCollection(url, {
    fetchImpl = globalThis.fetch, signal, timeouts = [20000, 25000],
    delay = ms => new Promise(resolve => setTimeout(resolve, ms)), onRetry = () => {}, summary = false
  } = {}) {
    let lastError;
    for (let attempt = 0; attempt < timeouts.length; attempt++) {
      if (signal?.aborted) throw signal.reason || new Error("CANCELLED");
      const controller = new AbortController();
      const abort = () => controller.abort(signal.reason);
      signal?.addEventListener("abort", abort, { once: true });
      const timer = setTimeout(() => controller.abort(new Error("COLLECTION_TIMEOUT")), timeouts[attempt]);
      let retryable = true;
      try {
        const response = await fetchImpl(url, {
          cache: "no-store", mode: "cors", credentials: "omit", signal: controller.signal
        });
        if (!response.ok) {
          retryable = [408, 500, 502, 503, 504].includes(response.status);
          const error = new Error(response.status === 403 ? "CHANNEL_NOT_APPROVED" : "COLLECTION_API_" + response.status);
          error.status = response.status;
          throw error;
        }
        const data = await response.json();
        if(summary && data?.counts && ["games","movies"].every(k=>Number.isSafeInteger(data.counts[k])&&data.counts[k]>=0))return data;
        if (!data || !Array.isArray(data.games) || !Array.isArray(data.movies)) {
          retryable = false;
          throw new Error("INVALID_COLLECTION_RESPONSE");
        }
        return data;
      } catch (error) {
        if (signal?.aborted) throw signal.reason || new Error("CANCELLED");
        lastError = controller.signal.aborted ? controller.signal.reason : error;
        if (!retryable || attempt + 1 >= timeouts.length) throw lastError;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
      onRetry();
      await delay(1200);
    }
    throw lastError || new Error("SYNC_FAILED");
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { fetchCollection };
  else root.SCCollectionSync = { fetchCollection };
})(typeof window !== "undefined" ? window : globalThis);

