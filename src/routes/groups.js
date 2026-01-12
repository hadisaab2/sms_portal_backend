const { getAllEntries, updateConfWithList } = require("../orcasoftClient");

// In-process mutex lock to prevent overwrite collisions
let updating = false;
async function withLock(fn) {
  while (updating) {
    await new Promise((r) => setTimeout(r, 50));
  }
  updating = true;
  try {
    return await fn();
  } finally {
    updating = false;
  }
}

function buildListStringFromEntries(entries) {
  // "sender;code;supplier, sender;code;supplier, ..."
  return entries.map((e) => `${e.sender};${e.countryCode};${e.supplier}`).join(", ");
}

async function getMyEntriesHandler(req, res) {
  console.log("[GROUPS] /me handler START");

  try {
    const supplier = req.user?.supplier;
    console.log("[GROUPS] supplier:", supplier);

    const all = await getAllEntries();
    const mine = all
      .filter((x) => String(x.supplier).toUpperCase() === String(supplier).toUpperCase())
      .map((x) => ({ sender: x.sender, countryCode: x.countryCode }));

    return res.json(mine);
  } catch (e) {
    console.error("[GROUPS] /me error:", e);
    return res.status(500).json({ message: e.message || "Failed to load entries" });
  }
}

async function addEntryHandler(req, res) {
  console.log("[GROUPS] /add handler START");

  const supplier = req.user?.supplier;
  const sender = String(req.body.sender || "").trim();
  const countryCode = String(req.body.countryCode || "").trim();

  if (!sender) return res.status(400).json({ message: "Sender is required" });
  if (!countryCode) return res.status(400).json({ message: "Country code is required" });

  try {
    await withLock(async () => {
      const all = await getAllEntries();

      const exists = all.some(
        (x) =>
          x.sender === sender &&
          String(x.countryCode) === String(countryCode) &&
          String(x.supplier).toUpperCase() === String(supplier).toUpperCase()
      );

      if (!exists) {
        all.push({ sender, countryCode, supplier });
        const listStr = buildListStringFromEntries(all);
        await updateConfWithList(listStr);
      }
    });

    return res.json({ ok: true });
  } catch (e) {
    console.error("[GROUPS] /add error:", e);
    return res.status(500).json({ message: e.message || "Failed to add entry" });
  }
}

// ✅ NEW: remove feature
async function removeEntryHandler(req, res) {
  console.log("[GROUPS] /remove handler START");

  const supplier = req.user?.supplier;
  const sender = String(req.body.sender || "").trim();
  const countryCode = String(req.body.countryCode || "").trim();

  if (!sender) return res.status(400).json({ message: "Sender is required" });
  if (!countryCode) return res.status(400).json({ message: "Country code is required" });

  try {
    await withLock(async () => {
      const all = await getAllEntries();

      // Remove ALL duplicates matching exact sender + code + supplier
      const before = all.length;
      const filtered = all.filter((x) => {
        const sameSupplier =
          String(x.supplier).toUpperCase() === String(supplier).toUpperCase();
        const sameSender = x.sender === sender; // exact match, case-sensitive
        const sameCode = String(x.countryCode) === String(countryCode);

        // keep if NOT the one to remove
        return !(sameSupplier && sameSender && sameCode);
      });

      const removedCount = before - filtered.length;
      console.log("[GROUPS] removed:", removedCount);

      if (removedCount > 0) {
        const listStr = buildListStringFromEntries(filtered);
        await updateConfWithList(listStr);
      }
    });

    return res.json({ ok: true });
  } catch (e) {
    console.error("[GROUPS] /remove error:", e);
    return res.status(500).json({ message: e.message || "Failed to remove entry" });
  }
}

module.exports = {
  getMyEntriesHandler,
  addEntryHandler,
  removeEntryHandler, // ✅ export
};
