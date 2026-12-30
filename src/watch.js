// The page for the wrist. One question, one short answer; it forgets everything when it closes.
import { canHear, createEars, tongueName, tongues } from "./ears.js";
import { refusal } from "./refusal.js";
import { createVoice } from "./voice.js";

const $ = (s) => document.querySelector(s);
const face = $("#face"), said = $("#said"), more = $("#more"), q = $("#q"), mic = $("#mic"), go = $("#go"), glass = $("#glass"), pick = $("#tongues");
const ZH = /[\u3400-\u9fff]/;
// the same two choices as on the front page, and nothing else is kept
const remember = (k) => { try { return localStorage.getItem(`offmodel-${k}`); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(`offmodel-${k}`, v); } catch { /* storage blocked */ } };
const known = tongues();
let tongue = known.includes(remember("tongue")) ? remember("tongue") : known[0], soundOn = remember("sound") !== "off";
let talk = [], busy = false, nod = 0, last = { reply: "", more: "" };

const voice = createVoice({ audio: () => null, onWord: () => { face.classList.add("say"); clearTimeout(nod); nod = setTimeout(() => face.classList.remove("say"), 130); } });
const tell = (text) => { said.lang = ZH.test(text) ? "zh-CN" : "en"; said.textContent = text; more.hidden = true; };
/** The last answer stays readable until there is a new one. */
function show() {
  tell(last.reply || "Ask away.");
  more.hidden = !last.more;
}
function left(uses) {
  if (!uses) return;
  const n = uses.free.left + (uses.paid || 0);
  $("#left").textContent = uses.why === "counter" ? "" : `${n.toLocaleString("en-US")} ${n === 1 ? "answer" : "answers"} left`;
}
const top = () => { glass.scrollTo?.({ top: 0 }); scrollTo({ top: 0 }); };

const ears = createEars({
  onWords: (text) => { q.value = text.slice(0, 500); tell(text); },
  onState: (on, why) => {
    mic.classList.toggle("on", on);
    mic.setAttribute("aria-pressed", on);
    mic.setAttribute("aria-label", on ? "Stop listening" : "Talk");
    pick.hidden = !on;
    if (on) {
      tell(`Listening for ${tongueName(tongue, "en")}.`);
      pick.replaceChildren(...known.filter((l) => l !== tongue).map((l) => {
        const b = Object.assign(document.createElement("button"), { type: "button", className: "plain", lang: l, textContent: tongueName(l) });
        b.addEventListener("click", () => { keep("tongue", l); tongue = l; listen(); });
        return b;
      }));
    } else if (why) tell(why);
    else if (q.value.trim()) { tell(`“${q.value.trim()}”`); go.scrollIntoView({ block: "center" }); }
    else show();
  },
});
function listen() {
  voice.stop();
  q.value = "";
  top();
  ears.start(tongue, false);
}
mic.hidden = !canHear;
mic.addEventListener("click", () => (ears.on ? ears.stop() : listen()));

const NO = {
  429: ["Too many questions. Give me a few minutes.", "问题太多了，等几分钟再来。"],
  0: ["I cannot reach my mind right now. Try again.", "我现在连不上，再试一次。"],
};
async function ask(text) {
  if (busy || !text) return;
  busy = go.disabled = mic.disabled = true;
  ears.drop();
  voice.stop();
  if (soundOn) voice.prime();
  q.value = "";
  q.blur();
  top();
  tell(ZH.test(text) ? "我在咀嚼。" : "Chewing.");
  face.classList.add("chew");
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 55_000), sent = [...talk, { role: "user", content: text }].slice(-7);
  let status = 0, j = {};
  try {
    const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: sent, level: "cold", model: "haiku" }), signal: ctl.signal });
    status = res.status;
    j = await res.json();
  } catch { /* no connection, or no answer in time */ }
  clearTimeout(timer);
  face.classList.remove("chew");
  busy = go.disabled = mic.disabled = false;
  left(j.uses);
  const reply = status === 200 && typeof j.reply === "string" ? j.reply.trim() : "", zh = ZH.test(reply || text);
  if (!reply) {
    q.value ||= text;
    return tell(status === 402 ? refusal(j.uses, zh) : (NO[status] || NO[0])[zh ? 1 : 0]);
  }
  last = { reply, more: typeof j.more === "string" ? j.more.trim() : "" };
  talk = [...sent, { role: "assistant", content: [last.reply, last.more].filter(Boolean).join("\n\n") }];
  show();
  q.placeholder = "Ask another";
  if (soundOn && !document.hidden) voice.speak(reply, j.mood, zh, false);
}
$("form").addEventListener("submit", (e) => { e.preventDefault(); ask(q.value.trim()); });
more.addEventListener("click", () => {
  voice.stop();
  const p = Object.assign(document.createElement("span"), { className: "rest", textContent: last.more });
  said.append(p);
  more.hidden = true;
});
function showSound() { $("#sound").textContent = soundOn ? "Sound on" : "Sound off"; $("#sound").setAttribute("aria-pressed", soundOn); }
$("#sound").addEventListener("click", () => { soundOn = !soundOn; keep("sound", soundOn ? "on" : "off"); if (!soundOn) voice.stop(); showSound(); });
showSound();
document.addEventListener("visibilitychange", () => { if (document.hidden) { ears.drop(); voice.stop(); } }); // the wrist went down
fetch("/api/chat").then((r) => r.json()).then((j) => left(j.uses)).catch(() => {});
