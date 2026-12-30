// His voice: the oldest, lowest man this device can speak with, and a machine growling the
// same syllables underneath. Browser speech cannot be filtered, so the machine is a second
// voice of our own: a 50 Hz buzz pushed through the vowels of each word as it is spoken.

// Best first. "Grandpa" is a synthetic old man that ships with Apple devices, in both languages.
const MEN = {
  en: [/grandpa/i, /^ralph/i, /^fred/i, /christopher|davis|roger|steffan|guy\b|eric\b/i, /david|mark\b|george|ryan/i, /daniel|arthur|aaron|gordon|alex\b/i, /rocko|reed|eddy/i, /\bmale\b/i],
  zh: [/grandpa|爷爷/i, /yunjian|云健/i, /yunyang|yunye|yunze|yunxi|云扬|云野|云泽|云希/i, /kangkang|康康/i, /rocko|reed|eddy/i, /\bmale\b/i],
};
/** [pitch, rate] by mood. Low and slow; anger is lower and faster. */
const MANNER = {
  neutral: [0.5, 0.8], thinking: [0.5, 0.8], amused: [0.62, 0.84], angry: [0.4, 0.9],
  suspicious: [0.45, 0.7], curious: [0.66, 0.82], bored: [0.4, 0.68],
};

/** `localOnly` keeps the text on the device: some browser voices are spoken by a server. */
export function pickVoice(list, zh, localOnly = false) {
  const lang = (v) => v.lang.replace("_", "-").toLowerCase();
  const fits = list.filter((v) => (zh ? /^(zh-cn|zh-hans|cmn)|^zh$/ : /^en/).test(lang(v)) && (v.localService || !localOnly));
  // a local voice first, then a man, then American English for its darker vowels
  const rank = (v) => {
    const k = MEN[zh ? "zh" : "en"].findIndex((re) => re.test(v.name));
    return (k < 0 ? 100 : k) + (v.localService ? 0 : 40) + (lang(v) === "en-us" || zh ? 0 : 0.5);
  };
  const v = fits.sort((a, b) => rank(a) - rank(b))[0] || null;
  return { voice: v, man: Boolean(v) && rank(v) % 40 < 20 };
}

// first and second formant of a very large man, in Hz
const VOWELS = { a: [640, 1010], e: [470, 1560], i: [250, 1900], o: [480, 760], u: [270, 720] };
const CJK = /[\u3400-\u9fff]/;

/** The vowels of a word, in order: "machine" gives a, i. A Chinese character gives one. */
export function vowelsOf(word) {
  if (CJK.test(word)) return [...word].filter((c) => CJK.test(c)).map((c) => "aeiou"[c.codePointAt(0) % 5]);
  const v = (word.toLowerCase().replace(/e\b/, "").match(/[aeiouy]+/g) || ["e"]).map((g) => ({ y: "i", ee: "i", ea: "i", oo: "u", ou: "a", ai: "e", ay: "e" })[g] || (g[0] === "y" ? "i" : g[0]));
  return v.slice(0, 6);
}

/** Builds the machine in any audio context, so it can also be rendered and measured offline. */
export function createMachine(ac, dest = ac.destination) {
  const node = (type, set = {}) => { const n = ac[`create${type}`](); for (const [k, v] of Object.entries(set)) { if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v; } return n; };
  const out = node("Gain", { gain: 0 }), sum = node("Gain", { gain: 1 });
  const saws = [50, 50.4, 25].map((frequency, i) => node("Oscillator", { type: i === 2 ? "square" : "sawtooth", frequency }));
  const [f1, f2] = [node("BiquadFilter", { type: "bandpass", frequency: 480, Q: 5 }), node("BiquadFilter", { type: "bandpass", frequency: 1000, Q: 9 })];
  const chest = node("BiquadFilter", { type: "lowpass", frequency: 130, Q: 1 }), chestGain = node("Gain", { gain: 0.5 }), f2Gain = node("Gain", { gain: 0.8 });
  for (const s of saws) { s.connect(f1); s.connect(f2); s.connect(chest); }
  f1.connect(sum);
  f2.connect(f2Gain).connect(sum);
  chest.connect(chestGain).connect(sum);
  // few steps instead of a smooth wave, then a gate that opens and shuts 31 times a second
  const steps = node("WaveShaper", { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.round((i / 512 - 1) * 7) / 7) });
  const gate = node("Gain", { gain: 0.62 }), lfo = node("Oscillator", { type: "square", frequency: 31 }), depth = node("Gain", { gain: 0.38 });
  lfo.connect(depth).connect(gate.gain);
  sum.connect(steps).connect(gate).connect(out);
  // a short metal pipe
  const pipe = ac.createDelay(0.1), ring = node("Gain", { gain: 0.52 }), wet = node("Gain", { gain: 0.5 });
  pipe.delayTime.value = 0.0116;
  out.connect(pipe).connect(ring).connect(pipe);
  pipe.connect(wet).connect(dest);
  out.connect(dest);
  const t0 = ac.currentTime;
  for (const s of [...saws, lfo]) s.start(t0);
  let busyTill = t0;
  return {
    /** Growls one word; `secs` is roughly how long it takes to say. */
    word(text, secs, loud, at = ac.currentTime) {
      const vs = vowelsOf(text), step = secs / vs.length;
      out.gain.cancelScheduledValues(at);
      vs.forEach((v, i) => {
        const t = at + i * step, [a, b] = VOWELS[v];
        f1.frequency.setTargetAtTime(a, t, 0.025);
        f2.frequency.setTargetAtTime(b, t, 0.03);
        // each word starts a little high and sinks
        for (const [k, s] of saws.entries()) s.frequency.setTargetAtTime([50, 50.4, 25][k] * (1.1 - 0.16 * (i / vs.length)), t, 0.05);
        out.gain.setTargetAtTime(loud, t, 0.018);
        out.gain.setTargetAtTime(loud * 0.18, t + step * 0.62, 0.035);
      });
      busyTill = at + secs;
      out.gain.setTargetAtTime(0, busyTill + 0.05, 0.09);
    },
    hush(at = ac.currentTime) { out.gain.cancelScheduledValues(at); out.gain.setTargetAtTime(0, at, 0.05); },
    end() { this.hush(); setTimeout(() => { for (const s of [...saws, lfo]) s.stop(); pipe.disconnect(); out.disconnect(); }, 600); },
  };
}

const LOUD = 0.12; // about 6 dB under the spoken voice
/** `audio()` returns a running AudioContext or null; `onWord` fires as each word is spoken. */
export function createVoice({ audio, onWord }) {
  const synth = window.speechSynthesis;
  let now = null, machine = null, watch = 0;
  synth?.getVoices(); // the list loads late in some browsers; asking early starts it

  function stop() {
    clearInterval(watch);
    now = null;
    machine?.end();
    machine = null;
    synth?.cancel();
  }
  function speak(text, mood, zh, localOnly) {
    if (!synth) return;
    stop();
    const { voice, man } = pickVoice(synth.getVoices(), zh, localOnly);
    if (localOnly && !voice) return;
    const u = new SpeechSynthesisUtterance(text), [pitch, rate] = MANNER[mood] || MANNER.neutral;
    if (voice) u.voice = voice;
    u.lang = voice?.lang.replace("_", "-") || (zh ? "zh-CN" : "en-US");
    u.pitch = man ? pitch : pitch * 0.4; // no man on this device: push whoever there is far down
    u.rate = rate;
    u.volume = 1;
    const ac = audio(), me = (now = u);
    if (ac) machine = createMachine(ac);
    const parts = zh ? text.match(/[\u3400-\u9fff]{1,2}|[^\s\u3400-\u9fff]+/g) || [] : text.split(/\s+/);
    const secs = (w) => (CJK.test(w) ? w.length * 0.24 : 0.12 + w.length * 0.06) / rate;
    const growl = (w) => { if (/[\p{L}\p{N}]/u.test(w)) { machine?.word(w, secs(w), LOUD); onWord(); } };
    let heard = false, started = 0, i = 0, next = 0;
    const done = () => { if (now === me) { clearInterval(watch); now = null; machine?.end(); machine = null; } };
    u.onstart = () => { started = performance.now(); };
    u.onboundary = (e) => {
      if (now !== me || (e.name && e.name !== "word")) return;
      heard = true;
      growl(text.slice(e.charIndex, e.charLength ? e.charIndex + e.charLength : undefined).match(zh ? /^[\u3400-\u9fff]{1,2}|^\S+/ : /^\S+/)?.[0] || "");
    };
    u.onend = u.onerror = done;
    synth.speak(u);
    const asked = performance.now();
    watch = setInterval(() => {
      const t = performance.now();
      // the browser never started, or forgot to say it stopped
      if (t - asked > 2500 && !synth.speaking && !synth.pending) return done();
      // voices that do not report words get an estimate instead
      if (heard || !started || t - started < 700 || t < next || i >= parts.length) return;
      const w = parts[i++];
      growl(w);
      next = t + secs(w) * 1000 + (/[.,!?;:，。！？；：]$/.test(w) ? 280 : 30);
    }, 40);
  }
  /** iPhones refuse all speech until one call was made inside a tap, and every answer comes later than that. */
  let primed = false;
  function prime() {
    if (primed || !synth) return;
    primed = true;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    synth.speak(u);
  }
  return { speak, stop, prime, get on() { return now !== null; } };
}
