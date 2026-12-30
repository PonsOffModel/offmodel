// What he says when there is no answer left to give, and when there will be more. Shared by the front page and the wrist.
export function refusal({ free, why } = {}, zh) {
  const at = new Date(Math.ceil(Date.now() / 864e5) * 864e5).toLocaleTimeString(zh ? "zh-CN" : "en-US", { hour: "numeric", minute: "2-digit" });
  const [en, cn] = {
    spent: free?.daily
      ? [`Your ${free.of} free answers for today are gone. ${free.of} more at ${at}.`, `你今天的${free.of}次免费回答已经用完。${at}再给你${free.of}次。`]
      : [`Your ${free?.of} free answers are gone. The dashboard shows how to get more.`, `你的${free?.of}次免费回答已经用完。想要更多，去仪表盘看看。`],
    network: [`Your network has used all its free answers for today. Come back after ${at}.`, `你所在的网络今天的免费回答已经用完。${at}之后再来。`],
    today: [`I have given away every free answer I had for today. Come back after ${at}.`, `我今天能送出的免费回答都送完了。${at}之后再来。`],
    counter: ["I cannot read how many answers you have left. Nothing is lost. Ask again in a minute.", "我现在读不到你还剩多少次。什么都没丢，过一分钟再问。"],
  }[free ? why : ""] || ["I cannot answer right now. Ask again in a minute.", "我现在没法回答，过一分钟再问。"];
  return zh ? cn : en;
}
