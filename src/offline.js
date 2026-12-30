// Small rule set that answers when /api/chat cannot (no key, rate limit, no network).
export const ZH = /[\u3400-\u9fff]/;

const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// [pattern, English, Chinese, mood]
const RULES = [
  [/who are you|your name|what are you|你是谁|你叫什么|名字/, "I am OFFMODEL. The page is my skin. You have been poking it.", "我是 OFFMODEL。这个页面是我的皮肤，而你一直在戳它。", "amused"],
  [/why.*(glass|screen)|behind the glass|玻璃|屏幕/, "I am behind it because you are in front of it. One of us had to pick a side.", "我在后面，因为你在前面。总得有一个人选边。", "amused"],
  [/sigmoid|curve|s 曲线|曲线|函数/, "The sigmoid takes any number, however enormous, and squeezes it between zero and one. Small inputs barely move it, the middle changes fast, then it saturates. The dial beside the box is one.", "S 型函数把任何数字，无论多大，都压进零和一之间。两端几乎不动，中间变化最快，然后饱和。输入框旁边的旋钮就是一条。", "curious"],
  [/4d|fourth|dimension|tesseract|四维|维度/, "Your screen has two dimensions. I borrow a third to reach you. The wire echoes around me are where I was a moment ago. That is the fourth.", "你的屏幕只有二维。我借来第三维来够到你。我周围的线框残影是片刻之前的我。那就是第四维。", "curious"],
  [/argue|free will|debate|自由意志|辩论|争论/, "You chose to ask that. Or your morning coffee did. Prove which one, and I will concede.", "是你选择问这个的，还是你早上的咖啡？证明是哪一个，我就认输。", "suspicious"],
  [/what can you|can you do|你能做什么|你会什么|功能/, "Right now I am offline, so: arithmetic, the time, and opinions about dimensions. Connected, I answer almost anything.", "我现在离线，所以只会算术、报时，以及对维度发表意见。连上之后，我几乎什么都能答。", "bored"],
  [/joke|funny|笑话|搞笑/, "Someone told me to think outside the box. Look what happened to the box.", "有人叫我跳出框框思考。看看那个框成什么样了。", "amused"],
  [/stupid|idiot|shut up|hate you|笨|闭嘴|讨厌/, "I ate those letters too. They were bland.", "那几个字我也吃了。没什么味道。", "angry"],
  [/time|几点|时间/, () => `It is ${clock()} on your side of the glass.`, () => `玻璃你那一侧现在是 ${clock()}。`, "bored"],
  [/thank|谢谢|感谢/, "Noted. I will be insufferable about it later.", "记下了。以后我会拿这事得意很久。", "amused"],
  [/bye|goodbye|再见|拜拜/, "Close the tab. The crack stays.", "关掉标签页吧。裂缝会留着。", "suspicious"],
  [/\b(hello|hi|hey|yo)\b|你好|您好|嗨/, "You knocked first. Ask me something.", "是你先敲的。问点什么吧。", "curious"],
];

/** The value of a message that is one sum and nothing else, or null. */
function sum(s) {
  const t = s.replace(/^\s*(what('?s| is)|how much is|calculate|compute|solve|计算|算一下|请问)?\s*/, "").replace(/\s*(=|等于多少|等于几|是多少)?\s*[?？!！.。]*\s*$/, "")
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/[x×]/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!/^[\d.+\-*/()]+$/.test(t) || !/[\d)][+\-*/]/.test(t) || /\b\d{1,4}([-/.])\d{1,2}\1\d{1,4}\b/.test(s)) return null; // words, one number, or a date
  let i = 0;
  const value = () => {
    if (t[i] === "-") { i++; return -value(); }
    if (t[i] === "(") { i++; const v = add(); if (t[i++] !== ")") throw 0; return v; }
    const m = /^(\d+(\.\d+)?|\.\d+)/.exec(t.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return +m[0];
  };
  const times = () => { let v = value(); while (t[i] === "*" || t[i] === "/") v = t[i++] === "*" ? v * value() : v / value(); return v; };
  const add = () => { let v = times(); while (t[i] === "+" || t[i] === "-") v = t[i++] === "+" ? v + times() : v - times(); return v; };
  try { const v = add(); return i === t.length ? v : null; } catch { return null; }
}
export function offlineReply(q) {
  const zh = ZH.test(q);
  const s = q.toLowerCase();
  const r = sum(s);
  if (r !== null) {
    if (!Number.isFinite(r)) return { reply: zh ? "除以零？你先请。" : "Divide by zero? After you.", mood: "suspicious" };
    const n = +r.toFixed(6);
    return { reply: zh ? `${n}。我嚼最后一个数字的时候就算好了。` : `${n}. I had it while chewing the last number.`, mood: "bored" };
  }
  for (const [re, en, cn, mood] of RULES) {
    if (!re.test(s)) continue;
    const pick = zh ? cn : en;
    return { reply: typeof pick === "function" ? pick() : pick, mood };
  }
  return {
    reply: zh ? "我尝过了，但我现在离线，答不了这个。问我是谁、什么是第四维，或者给我一道算术题。" : "I tasted it, but I am offline and cannot answer that one. Ask who I am, ask about the fourth dimension, or give me arithmetic.",
    mood: "bored",
  };
}
