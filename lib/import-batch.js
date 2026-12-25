async function applyResolvedItems(entries, mode, operations) {
  const counts = { added: 0, updated: 0, skipped: 0, failed: 0 };
  const results = new Array(entries.length);

  // Persist in input order. Catalog resolution may run concurrently, but database
  // writes must be serialized so duplicate lines in one batch cannot race each other.
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    if (entry.error) {
      counts.failed++;
      results[index] = { title: entry.job.name, status: "FAILED", reason: entry.error };
      continue;
    }

    const item = entry.item;
    try {
      const { data: existing, error: lookupError } = await operations.findExisting(item);
      if (lookupError) throw lookupError;

      if (existing && mode === "skip") {
        counts.skipped++;
        results[index] = { title: item.title, status: "SKIPPED" };
        continue;
      }
      if (existing) {
        await operations.update(existing.id, item);
        counts.updated++;
        results[index] = { title: item.title, status: "UPDATED" };
        continue;
      }

      const { error: insertError } = await operations.insert(item);
      if (!insertError) {
        counts.added++;
        results[index] = { title: item.title, status: "ADDED" };
        continue;
      }

      // Another request may insert the same item between lookup and insert.
      // Re-read after any insert error; only recover when the matching row exists.
      const { data: raced, error: raceLookupError } = await operations.findExisting(item);
      if (raceLookupError) throw raceLookupError;
      if (raced && mode === "skip") {
        counts.skipped++;
        results[index] = { title: item.title, status: "SKIPPED" };
        continue;
      }
      if (raced && mode === "update") {
        await operations.update(raced.id, item);
        counts.updated++;
        results[index] = { title: item.title, status: "UPDATED" };
        continue;
      }
      throw insertError;
    } catch (error) {
      counts.failed++;
      results[index] = {
        title: entry.job.name,
        status: "FAILED",
        reason: error.code || error.message || "IMPORT_ERROR"
      };
    }
  }

  return { ...counts, results };
}

module.exports = { applyResolvedItems };
