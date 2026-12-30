// Chat history lives in this browser only. Every call survives blocked or full storage.
const KEY = "offmodel-chats";
const MAX_CHATS = 50;

export function loadChats() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((c) => c && typeof c.id === "string" && Array.isArray(c.msgs)) : [];
  } catch {
    return [];
  }
}
function write(list) {
  while (true) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch {
      if (list.length < 2) return false; // blocked, or one chat is already too big
      list = list.slice(0, Math.ceil(list.length / 2)); // full: let the oldest go
    }
  }
}
/** Reads before writing, so a second tab's chats are kept. */
export function saveChat({ id, title, msgs }) {
  const others = loadChats().filter((c) => c.id !== id);
  return write([{ id, title, at: Date.now(), msgs: msgs.slice(-100) }, ...others].slice(0, MAX_CHATS));
}
export function dropChat(id) {
  write(loadChats().filter((c) => c.id !== id));
}
export function dropAll() {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

/** Private mode: hide the obvious identifiers before anything leaves the browser. */
export function mask(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{5,}/g, "[key]") // JSON web token
    .replace(/\b(?:0x)?[0-9a-fA-F]{64}\b/g, "[key]") // a wallet's private key, or a transaction hash
    .replace(/\b(?:(?:sk|pk|rk|gh[oprsu]|github_pat|glpat|xox[abeprs]|hf|gsk|xai|npm|whsec|pons_live)[-_]|AKIA|ASIA|AIza)[-_A-Za-z0-9]{12,}/g, "[key]")
    .replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g, "[account]")
    .replace(/(?<![\w.])\+?\(?\d(?:[ ().\u00a0\u2009\u202f\u2010-\u2015\u2212-]{0,3}\d){7,18}(?![\w])/g, (m) => {
      const digits = m.replace(/\D/g, "").length;
      if (/^\d+\.\d+$/.test(m) || /^\d{4}[-./]\d{2}[-./]\d{2}$/.test(m)) return m; // a decimal or a date
      if (m[0] === "+" || digits < 13) return m[0] === "+" || m[0] === "0" || m[0] === "(" || digits >= 10 || /\d[ \u00a0\u2009\u202f\u2010-\u2015\u2212-]+\d/.test(m) ? "[phone]" : m;
      return "[card or account number]";
    });
}
