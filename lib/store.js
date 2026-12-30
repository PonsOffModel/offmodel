// The counter: a Redis database reached over HTTPS (Upstash's REST protocol). Without one the site
// still counts free answers in a signed cookie, but cannot sell any, because a cookie can be deleted.
const BASE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const KEY = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const durable = Boolean(BASE && KEY);

export async function redis(...command) {
  const res = await fetch(BASE, { method: "POST", headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify(command.map(String)), signal: AbortSignal.timeout(2500) });
  const j = await res.json().catch(() => ({ error: `status ${res.status}` }));
  if (!res.ok || j.error) throw new Error(`store: ${j.error || res.status}`);
  return j.result;
}
export const script = (lua, keys, args) => redis("EVAL", lua, keys.length, ...keys, ...args);
