// Best-effort brakes, kept in the memory of one instance. The counts that matter live in uses.js.
export function limiter(most, ms) {
  const hits = new Map();
  const over = (who) => {
    const now = Date.now(), list = (hits.get(who) || []).filter((t) => now - t < ms);
    if (hits.size > 5000) hits.clear();
    if (list.length >= most) return true;
    hits.set(who, [...list, now]);
    return false;
  };
  over.undo = (who) => { hits.get(who)?.pop(); };
  return over;
}
