// His ears: speech to text, done by the browser. Most browsers send the sound to their maker for that.
// This site never gets the sound, only the words, and only once they are sent like typed ones.
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canHear = Boolean(Rec);

const WHY = {
  "not-allowed": "The microphone is blocked. Allow it for this site in your browser's settings.",
  "service-not-allowed": "Speech to text is switched off on this device. Turn on dictation, or type.",
  "audio-capture": "No microphone found.",
  "no-speech": "He heard nothing. Tap the microphone and try again.",
  "network": "Your browser's speech service did not answer. Try again, or type.",
  "language-not-supported": "This browser cannot hear that language.",
};

/** The languages to offer: the visitor's own first, then the two he answers in. */
export function tongues() {
  const own = navigator.language || "en-US", list = [/^zh/i.test(own) ? "zh-CN" : own, "en-US", "zh-CN"];
  return list.filter((l, i) => list.findIndex((x) => base(x) === base(l)) === i);
}
const base = (l) => l.split("-")[0];
/** A language's own name for itself, or its name in the language `inside`. */
export function tongueName(l, inside = l) {
  if (base(l) === "zh" && inside === l) return "中文";
  try { return new Intl.DisplayNames([inside], { type: "language" }).of(base(l)); } catch { return l; }
}

/**
 * onWords(text)       everything heard since the start, again and again while it changes
 * onState(on, why)    on: the microphone is wanted; why: one sentence when it closed on a problem
 */
export function createEars({ onWords, onState }) {
  let now = null, watch = 0;
  function end(me, why = "") {
    if (now !== me) return;
    now = null;
    clearTimeout(watch);
    onState(false, why);
  }
  /** `local` asks for a browser that listens on the device and refuses any other. */
  async function start(lang, local) {
    drop();
    const me = (now = { rec: null, heard: false, stopping: false });
    onState(true);
    if (local) {
      const here = await Promise.resolve(Rec.available?.({ langs: [lang], processLocally: true })).catch(() => null);
      if (now !== me) return;
      if (here !== "available") return end(me, "Private chats keep the microphone shut in this browser, because it would send your voice to its maker. Type, or pick another mode.");
    }
    const rec = (me.rec = new Rec());
    let why = "";
    rec.lang = lang;
    rec.interimResults = true;
    if (local) rec.processLocally = true;
    // some phones open the microphone and then never report anything again
    const patient = (ms) => { clearTimeout(watch); watch = setTimeout(() => { if (me.heard) return stop(); try { rec.abort(); } catch { /* it is gone already */ } end(me, WHY["no-speech"]); }, ms); };
    rec.onstart = () => { if (now === me) patient(20_000); };
    rec.onresult = (e) => {
      if (now !== me) return;
      me.heard = true;
      if (!me.stopping) patient(8000);
      onWords([...e.results].map((r) => r[0].transcript).join("").replace(/\s+/g, " ").trim());
    };
    rec.onerror = (e) => { if (e.error !== "aborted" && !(me.heard && e.error === "no-speech")) why = WHY[e.error] || "The microphone stopped. Try again, or type."; };
    rec.onend = () => end(me, why);
    try { rec.start(); } catch { end(me, "The microphone did not open. Try again, or type."); }
  }
  /** Enough said: what was heard so far still arrives. */
  function stop() {
    const me = now;
    if (!me) return;
    if (!me.rec) return drop();
    me.stopping = true;
    try { me.rec.stop(); } catch { /* it had not begun */ }
    clearTimeout(watch);
    watch = setTimeout(() => { try { me.rec.abort(); } catch { /* gone */ } end(me); }, 2500);
  }
  /** Shut at once, and whatever still comes is ignored. */
  function drop() {
    const me = now;
    if (!me) return;
    end(me);
    try { me.rec?.abort(); } catch { /* it had not begun */ }
  }
  return { start, stop, drop, get on() { return now !== null; } };
}
