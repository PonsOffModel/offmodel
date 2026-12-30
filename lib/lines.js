// One token as one line of text, for models to read.
export const usd = (n) => (n >= 1 ? `$${Math.round(n).toLocaleString("en-US")}` : n > 0 ? `$${Number(n.toPrecision(3)).toLocaleString("en-US", { maximumSignificantDigits: 3 })}` : "$0");
export const price = (n) => (n >= 1 ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : usd(n));
const old = (m) => (m == null ? "unknown" : m < 180 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440)} days`);
export const line = (r) => `${r.rank ? `#${r.rank} ` : ""}${r.sym} (${r.a}) price ${price(r.price)}, cap ${usd(r.mc)}, money in pool ${usd(r.cash)}, volume 1h ${usd(r.vol1)} 24h ${usd(r.vol24)}, buys/sells 1h ${r.b1}/${r.s1} 24h ${r.b24}/${r.s24}, change 1h ${r.ch[1]}% 24h ${r.ch[3]}%, age ${old(r.ageMin)}${r.score != null ? `, score ${r.score}/100` : ""}${r.flags?.length ? `, warnings: ${r.flags.join("; ")}` : ""}`;
export const stock = (s) => `${s.sym} ${price(s.price)} ${s.ch[3]}% ${usd(s.cash)}`;
export const ago = (at) => `Read ${Math.round((Date.now() - at) / 1000)} seconds ago.`;
/** The Pons window in two lines, shared by the chat and the MCP server. */
export const summary = (b) => `${ago(b.at)} Last ${b.hours} hours on Pons: ${b.launches} launches, ${b.traded} of them ever traded, ${usd(b.cash)} of real money in their pools.${b.missed ? ` Prices are missing for up to ${b.missed} launches, so the last two numbers are too low.` : ""}`;
export const ours = (o) => (o?.a ? `This site's own token: ${line(o)}` : o?.token ? `This site's own token $OFFMODEL has the contract address ${o.token}. The price feed shows no trades for it right now.` : "This site's own token $OFFMODEL has no contract address yet, so there are no numbers for it. Any token using that name today belongs to someone else.");
