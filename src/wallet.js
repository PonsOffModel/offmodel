// Wallets. Every wallet here speaks the same small language (EIP-1193), whether it lives in the browser
// or inside a wallet app. This file asks for three things only: an address, a signature to sign in, and one
// transaction at a time: a burn, a launch, a claim of fees, or something with an xMODEL card. It never sees a key, and nothing is sent without the wallet asking its owner first.
export const CHAIN = {
  chainId: "0x1237", // 4663
  chainName: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://rpc.mainnet.chain.robinhood.com", "https://robinhood-rpc.publicnode.com"],
  blockExplorerUrls: ["https://robinhoodchain.blockscout.com"],
};
export const EXPLORER = CHAIN.blockExplorerUrls[0];

export const ROBINHOOD = "com.robinhood.wallet"; // the name it gives itself, from WalletConnect's public list
/** Calls `onChange` with the wallets in this browser, now and whenever another one speaks up. */
export function discover(onChange) {
  const found = new Map();
  addEventListener("eip6963:announceProvider", ({ detail }) => {
    if (!detail?.info?.uuid || typeof detail.provider?.request !== "function") return;
    const { uuid, name, icon, rdns } = detail.info;
    found.delete("window"); // the same wallet, now with a proper name
    found.set(rdns || uuid, { name: String(name || "Wallet").slice(0, 40), rdns: String(rdns || ""), icon: /^data:image\//.test(icon || "") ? icon : "", provider: detail.provider });
    onChange([...found.values()]);
  });
  dispatchEvent(new Event("eip6963:requestProvider"));
  // Some wallets only put themselves on the window. Robinhood's own browser marks itself there.
  const look = () => {
    const eth = window.ethereum, robin = [eth, ...(Array.isArray(eth?.providers) ? eth.providers : [])].find((p) => p?.isRobinhoodMobileWallet);
    const one = robin || (found.size ? null : eth);
    if (typeof one?.request === "function" && !found.has(ROBINHOOD)) found.set(robin ? ROBINHOOD : "window", { name: robin ? "Robinhood Wallet" : one.isMetaMask ? "MetaMask" : "Browser wallet", rdns: robin ? ROBINHOOD : "", icon: "", provider: one });
    onChange([...found.values()]);
  };
  setTimeout(look, 350);
  addEventListener("ethereum#initialized", look, { once: true });
}

export async function post(body, to = "/api/wallet") {
  const res = await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => { throw Object.assign(new Error("The site did not answer. Check your connection and try again."), { plain: true }); });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j.error || "The site did not answer. Try again."), { status: res.status, plain: true, field: j.field, coin: j.coin });
  return j;
}
const hex = (text) => `0x${[...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;

/** The errors that say for certain that nothing was sent, in words. Empty for all others. */
function certain(err) {
  const code = err?.code ?? err?.data?.originalError?.code, text = String(err?.message || "");
  if (err?.plain) return text;
  if (code === 4001 || code === 5000 || /reject|denied|cancel/i.test(text)) return "You said no in the wallet. Nothing happened.";
  if (code === -32002) return "Your wallet is already showing a request. Open it and answer that one first.";
  if (/insufficient funds/i.test(text)) return "There is not enough ETH in this wallet to pay for this.";
  if (/exceeds balance|ERC20InsufficientBalance/i.test(text)) return "This wallet does not hold enough $OFFMODEL.";
  return "";
}
/** What went wrong, in words a person can act on. */
export const explain = (err) => certain(err) || "The wallet did not finish that. Open it, check that it is unlocked, and try again.";

/** Asks for the address, then for a signature that proves it is yours. */
export async function signIn(provider) {
  const [address] = await provider.request({ method: "eth_requestAccounts" });
  if (!address) throw Object.assign(new Error("The wallet shared no address."), { plain: true });
  const { at, message } = await post({ do: "hello", address });
  const signature = await provider.request({ method: "personal_sign", params: [hex(message), address] });
  return (await post({ do: "enter", address, at, signature })).wallet;
}

/** Some phone networks block the official node, and a wallet set up with it would then fail. */
async function chainHere() {
  try {
    const r = await fetch(CHAIN.rpcUrls[0], { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}', signal: AbortSignal.timeout(3500) });
    if ((await r.json()).result === CHAIN.chainId) return CHAIN;
  } catch { /* use the other one first */ }
  return { ...CHAIN, rpcUrls: [...CHAIN.rpcUrls].reverse() };
}
/** Moves the wallet to Robinhood Chain, adding it first when the wallet has never heard of it. */
async function ready(provider) {
  const on = async () => Number(await provider.request({ method: "eth_chainId" })) === Number(CHAIN.chainId);
  if (await on()) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN.chainId }] });
  } catch (err) {
    if (err?.code === 4001) throw err;
    await provider.request({ method: "wallet_addEthereumChain", params: [await chainHere()] });
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN.chainId }] }).catch(() => {});
  }
  if (!(await on())) throw Object.assign(new Error("Your wallet is on another network. Switch it to Robinhood Chain and try again."), { plain: true });
}

const word = (n) => BigInt(n).toString(16).padStart(64, "0");
/** Has the wallet send one transaction. `asking` is called at the last moment: from then on the wallet may send it, whatever becomes of this page. */
export async function send(provider, wallet, { to, data, value = "0x0", gas }, asking = () => {}, unsure = "The wallet gave no clear answer. Look there whether it went through before you try again.") {
  const [address] = await provider.request({ method: "eth_requestAccounts" });
  if (address?.toLowerCase() !== wallet) throw Object.assign(new Error("The wallet is showing another account. Switch to the one you signed in with."), { plain: true });
  await ready(provider);
  asking();
  try {
    return await provider.request({ method: "eth_sendTransaction", params: [{ from: address, to, data, value, chainId: CHAIN.chainId, ...(gas ? { gas } : {}) }] });
  } catch (err) {
    if (certain(err)) throw err;
    console.warn(err);
    throw Object.assign(new Error(unsure), { plain: true, unsure: true });
  }
}
/** Has the wallet send one burn. Coins without a burn function go to the dead address, which nobody can open. */
export function burn(provider, { wallet, token, amount, burnable, dead }, asking) {
  const raw = BigInt(amount) * 10n ** 18n;
  return send(provider, wallet, { to: token, data: burnable ? `0x42966c68${word(raw)}` : `0xa9059cbb${word(dead)}${word(raw)}` }, asking, "The wallet gave no clear answer. Look there whether the burn went through before you try again.");
}
