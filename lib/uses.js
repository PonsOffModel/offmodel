// Five free answers, then answers bought by burning $OFFMODEL. One Redis script decides, so two questions
// sent at the same moment can never spend the same answer.
import { randomUUID } from "node:crypto";
import { blur, network, remember } from "./session.js";
import { durable, redis, script } from "./store.js";

const whole = (name, fallback) => { const n = Number(process.env[name]); return Number.isInteger(n) && n > 0 ? n : fallback; };
export const FREE = 5;
export const PRICE = whole("BURN_AMOUNT", 50_000); // $OFFMODEL burned at a time
export const PER_BURN = whole("ANSWERS_PER_BURN", 15);
export const OPUS = whole("OPUS_BURN_AMOUNT", 500_000); // $OFFMODEL burned in one go that opens Opus for a wallet
const PER_NETWORK = 60; // free answers a day behind one address, so deleting cookies has an end; phone carriers put many people behind one
export const PER_DAY = whole("FREE_ANSWERS_PER_DAY", 1000); // free answers a day for everyone together, so the Claude bill has an end
export const TOKEN = /^0x[0-9a-fA-F]{40}$/.test(process.env.OFFMODEL_TOKEN || "") ? process.env.OFFMODEL_TOKEN : null;
/** Burning needs the coin and the database. Until both are there, the five come back every day instead of ending. */
export const OPEN = Boolean(TOKEN && durable);
export const DAILY = !OPEN;

const today = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
const LOST = 5; // failed answers a day that come back to a wallet although Claude was paid for them
const span = () => (DAILY ? today() : "once");
const freeKey = (v) => `free:${v.id}:${span()}`;
const paidKey = (w) => `paid:${w || "nobody"}`;
const opusKey = (w) => `opus:${w || "nobody"}`;

// Every question has its own number. KEYS[5] remembers what it took, so giving back twice, or giving back
// something whose receipt got lost on the way, comes out right.
const TAKE = `
if redis.call('GET', KEYS[5]) then return {'counter', 0, 0} end
local free, paid = tonumber(redis.call('GET', KEYS[1]) or '0'), tonumber(redis.call('GET', KEYS[4]) or '0')
local why = 'spent'
if free < tonumber(ARGV[1]) then
  if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[2]) then why = 'network'
  elseif tonumber(redis.call('GET', KEYS[3]) or '0') >= tonumber(ARGV[3]) then why = 'today'
  else
    redis.call('INCR', KEYS[1])
    redis.call('EXPIRE', KEYS[1], ARGV[4])
    for i = 2, 3 do redis.call('INCR', KEYS[i]); redis.call('EXPIRE', KEYS[i], 172800) end
    redis.call('SET', KEYS[5], 'free', 'EX', 900)
    return {'free', free + 1, paid}
  end
end
if paid > 0 then
  redis.call('SET', KEYS[5], 'paid', 'EX', 900)
  return {'paid', free, redis.call('DECR', KEYS[4]), why}
end
return {why, free, paid}`;
// Gives back only what was taken, and never recreates a counter that has expired meanwhile. When Claude was
// paid but gave no answer (ARGV[1] = 1) the visitor gets a free one back while the caps of the day keep it, and
// a bought one comes back a few times a day, or one burn could pay for failing questions without end.
const BACK = `
local kind, given = redis.call('GET', KEYS[5]), 0
redis.call('SET', KEYS[5], 'void', 'EX', 900)
if kind == 'paid' then
  local lost = 0
  if ARGV[1] == '1' then lost = redis.call('INCR', KEYS[6]); redis.call('EXPIRE', KEYS[6], 172800) end
  if lost <= tonumber(ARGV[2]) then redis.call('INCR', KEYS[4]); given = 1 end
elseif kind == 'free' then
  for i = 1, ARGV[1] == '1' and 1 or 3 do if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end end
  given = 1
end
return {given, tonumber(redis.call('GET', KEYS[1]) or '0'), tonumber(redis.call('GET', KEYS[4]) or '0'), tonumber(redis.call('GET', KEYS[2]) or '0'), tonumber(redis.call('GET', KEYS[3]) or '0')}`;

const soft = new Map(); // free answers per visitor, per network and in all on this instance, when the database is missing or silent
const SOFT_DAY = durable ? Math.ceil(PER_DAY / 10) : PER_DAY; // there are many instances, and none knows what the others gave away
// a free answer nobody may have today is not one that is left
const view = (free, paid, why) => ({ free: { left: why === "network" || why === "today" ? 0 : Math.max(0, FREE - free), of: FREE, daily: DAILY }, paid, ...(why ? { why } : {}) });
const closed = (near, total, most) => (near >= PER_NETWORK ? "network" : total >= most ? "today" : "");
const used = (v) => (v.day === span() ? v.used : 0);

/** Takes one answer. `ok` says whether there was one; `back` returns it when no answer came. */
export async function take(req, res, v, w) {
  const day = today(), net = blur(network(req)), keys = [freeKey(v), `net:${net}:${day}`, `all:${day}`, paidKey(w), `hold:${randomUUID()}`];
  if (durable) {
    const undo = (billed) => script(BACK, [...keys, `lost:${w || "nobody"}:${day}`], [billed ? 1 : 0, LOST]);
    try {
      const [kind, free, paid, why] = await script(TAKE, keys, [FREE, PER_NETWORK, PER_DAY, DAILY ? 172_800 : 31_536_000]);
      const ok = kind === "free" || kind === "paid";
      if (ok && w) redis("HINCRBY", `days:${w}`, day, 1).catch(() => {});
      return {
        ok, kind, state: view(free, w ? paid : null, ok ? (why === "spent" ? "" : why) : kind),
        back: async (billed) => {
          const now = await undo(billed).catch(() => undo(billed)).catch((err) => { console.error("Give back failed", err.message); return null; });
          if (!now) return null; // unknown, so nothing is claimed about it
          if (now[0] && w) redis("HINCRBY", `days:${w}`, day, -1).catch(() => {});
          return view(now[1], w ? now[2] : null, now[1] < FREE && closed(now[3], now[4], PER_DAY));
        },
      };
    } catch (err) {
      console.error("Counter failed", err.message); // the cookie count below still holds the line
      await undo(false).catch(() => {}); // it may have taken one before its answer got lost
    }
  }
  // two counts: the cookie survives a restart, this instance's memory survives many questions sent at once
  const hood = `n:${net}:${day}`, all = `all:${day}`, me = `v:${v.id}:${span()}`;
  if (soft.size > 20_000) soft.clear();
  const n = Math.max(used(v), soft.get(me) || 0), near = soft.get(hood) || 0, total = soft.get(all) || 0;
  if (n >= FREE || near >= PER_NETWORK || total >= SOFT_DAY) {
    const why = durable ? "counter" : n >= FREE ? "spent" : closed(near, total, SOFT_DAY); // "counter": bought answers exist but cannot be read right now
    return { ok: false, kind: why, state: view(n, null, why), back: async () => view(n, null) };
  }
  const set = (mine, step) => { soft.set(me, Math.max(0, mine)); for (const k of [hood, all]) soft.set(k, Math.max(0, (soft.get(k) || 0) + step)); remember(req, res, { ...v, day: span(), used: Math.max(0, mine) }); };
  set(n + 1, 1);
  return { ok: true, kind: "free", state: view(n + 1, null), back: async (billed) => { const now = (soft.get(me) || 1) - 1; set(now, billed ? 0 : -1); return view(now, null, now < FREE && closed(soft.get(hood) || 0, soft.get(all) || 0, SOFT_DAY)); } };
}

/** Whether this wallet has burned its way to Opus. Throws when nobody can say. */
export const opened = async (w) => Boolean(w && durable && (await redis("GET", opusKey(w))));

/** What a visitor has left, without taking anything. */
export async function left(req, v, w) {
  const day = today(), net = blur(network(req));
  if (!durable) return { opus: false, ...view(used(v), null, used(v) < FREE && closed(soft.get(`n:${net}:${day}`) || 0, soft.get(`all:${day}`) || 0, SOFT_DAY)) };
  const [opus, ...counts] = await redis("MGET", opusKey(w), freeKey(v), paidKey(w), `net:${net}:${day}`, `all:${day}`), [free, paid, near, total] = counts.map((n) => Number(n || 0));
  return { opus: Boolean(w && opus), ...view(free, w ? paid : null, free < FREE && closed(near, total, PER_DAY)) };
}

// one burn counts once, whoever reports it and however often
const CREDIT = `
if redis.call('SET', KEYS[1], '1', 'NX') == false then return {0, tonumber(redis.call('GET', KEYS[2]) or '0')} end
local now = redis.call('INCRBY', KEYS[2], ARGV[1])
redis.call('LPUSH', KEYS[3], ARGV[3])
redis.call('LTRIM', KEYS[3], 0, 199)
redis.call('INCRBYFLOAT', KEYS[4], ARGV[2])
if ARGV[4] == '1' then redis.call('SET', KEYS[5], ARGV[3]) end
redis.call('LPUSH', KEYS[6], ARGV[3])
redis.call('LTRIM', KEYS[6], 0, 49)
redis.call('HINCRBY', KEYS[7], 'burns', 1)
redis.call('HINCRBY', KEYS[7], 'bought', ARGV[1])
return {1, now}`;
export async function credit(w, { hash, tokens, answers, at = null }) {
  const [isNew, paid] = await script(CREDIT, [`seen:${hash}:${w}`, paidKey(w), `burns:${w}`, "burned:all", opusKey(w), "burns", "ledger"], [answers, tokens, JSON.stringify({ hash, tokens, answers, at }), tokens >= OPUS ? 1 : 0]);
  return { isNew: isNew === 1, paid, opus: tokens >= OPUS };
}
/** A wallet's own record: its burns and its answers per day. */
export async function record(w) {
  const [burns, days, all] = await Promise.all([redis("LRANGE", `burns:${w}`, 0, 49), redis("HGETALL", `days:${w}`), redis("GET", "burned:all")]);
  const by = {};
  for (let i = 0; i < (days?.length || 0); i += 2) by[days[i]] = Number(days[i + 1]);
  return { burns: (burns || []).map((b) => JSON.parse(b)), days: Array.from({ length: 14 }, (_, i) => { const d = today(Date.now() - (13 - i) * 86_400_000); return [d, by[d] || 0]; }), all: Number(all || 0) };
}

// The house's own books: what was answered and what Claude charged for it. No visitor, no wallet, no question.
const WRITE = `
redis.call('HSETNX', KEYS[1], 'since', ARGV[3])
for i = 1, 2 do
  redis.call('HINCRBY', KEYS[i], 'micros', ARGV[1])
  if ARGV[2] ~= '' then redis.call('HINCRBY', KEYS[i], 'answers', 1); redis.call('HINCRBY', KEYS[i], ARGV[2], 1) end
end
redis.call('EXPIRE', KEYS[2], 3456000)
return 1`;
/** Books one call to Claude. `kind` is free, paid, or empty when the visitor got no answer for the money. */
export const book = (micros, kind) => (durable && (micros > 0 || kind) ? script(WRITE, ["ledger", `ledger:${today()}`], [Math.round(micros), kind || "", today()]) : Promise.resolve());

// everything the economy page needs, in one trip
const READ = `
local days = {}
for i = 4, #KEYS do days[#days + 1] = redis.call('HGET', KEYS[i], 'answers') end
return {redis.call('HGETALL', KEYS[1]), redis.call('GET', KEYS[2]), redis.call('GET', 'burned:all'), redis.call('LRANGE', KEYS[3], 0, -1), days}`;
/** The books, for the economy page. A day before they were opened is null, not zero. */
export async function books() {
  const days = Array.from({ length: 14 }, (_, i) => today(Date.now() - (13 - i) * 86_400_000));
  const [all, given, burned, last, each] = await script(READ, ["ledger", `all:${today()}`, "burns", ...days.map((d) => `ledger:${d}`)], []);
  const total = {};
  for (let i = 0; i < (all?.length || 0); i += 2) total[all[i]] = Number(all[i + 1]);
  const since = total.since ? String(total.since) : null;
  return {
    since, answers: total.answers || 0, bought: total.bought || 0, burns: total.burns || 0, micros: total.micros || 0, given: Number(given || 0), burned: Number(burned || 0),
    // by the day they burned, not the day somebody claimed them
    last: (last || []).map((b) => JSON.parse(b)).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 10),
    days: days.map((d, i) => [d, since && d >= since ? Number(each?.[i] || 0) : null]),
  };
}
