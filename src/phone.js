// Phone wallets. Robinhood Wallet has no browser extension, so its app is reached the way it supports:
// WalletConnect carries each request from this page to the phone, encrypted end to end, and the answer back.
// The library is large, so it is only loaded once somebody asks for a phone wallet.
import { CHAIN } from "./wallet.js";

const HERE = `eip155:${Number(CHAIN.chainId)}`, CHOICE = "WALLETCONNECT_DEEPLINK_CHOICE";
export const onPhone = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const APP = "robinhood-wallet://";
const plain = (text) => Object.assign(new Error(text), { plain: true });
const soon = (p, ms, text) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, plain(text)))]);

let kit = null, client = null;
async function ready(project) {
  if (client) return client;
  kit ||= await import("./walletconnect.js").catch(() => null);
  if (!kit) throw plain("The part that talks to phones did not load. Check your connection and try again.");
  client = await soon(kit.SignClient.init({
    projectId: project, telemetryEnabled: false, customStoragePrefix: "offmodel",
    metadata: { name: "OFFMODEL", description: "The thing behind the glass", url: location.origin, icons: [`${location.origin}/src/icon.png`] },
  }), 15_000, "The phone line did not open. Try again in a minute.");
  return client;
}

/** A session with a phone, dressed as an ordinary wallet, so the rest of the site need not know. */
function wrap(session) {
  const all = session.namespaces.eip155?.accounts || [], chains = [...new Set(all.map((a) => a.split(":").slice(0, 2).join(":")))];
  const ours = all.filter((a) => a.startsWith(`${HERE}:`)), accounts = [...new Set((ours.length ? ours : all).map((a) => a.split(":")[2]))];
  const chain = ours.length ? HERE : chains[0], alive = () => client.session.keys.includes(session.topic), name = String(session.peer?.metadata?.name || "Your wallet app").slice(0, 40);
  return {
    phone: true, name, alive,
    robinhood: /robinhood/i.test(name),
    async request({ method, params }) {
      if (!alive()) throw plain("Your phone ended this connection. Sign out, then connect again.");
      if (method === "eth_requestAccounts" || method === "eth_accounts") return accounts;
      if (method === "eth_chainId") return `0x${Number(chain.split(":")[1]).toString(16)}`;
      if (method === "wallet_switchEthereumChain" || method === "wallet_addEthereumChain") {
        if (ours.length) return null;
        throw plain("Your wallet app did not offer Robinhood Chain to this site. Update the app, sign out here and connect again.");
      }
      return client.request({ topic: session.topic, chainId: chain, request: { method, params } });
    },
    close: () => client.disconnect({ topic: session.topic, reason: { code: 6000, message: "Signed out" } }).catch(() => {}),
  };
}

/** Starts a pairing. `uri` goes into the QR code or the link; `done` resolves to a wallet once the phone accepts. */
export async function pair(project) {
  const c = await ready(project);
  const { uri, approval } = await soon(c.connect({
    // Ethereum is on the list so that an app which has never heard of Robinhood Chain can still sign in
    optionalNamespaces: { eip155: { chains: [HERE, "eip155:1"], methods: ["personal_sign", "eth_sendTransaction"], events: ["accountsChanged", "chainChanged"] } },
  }), 15_000, "The phone line did not open. Try again in a minute.");
  if (!uri) throw plain("The phone line did not open. Try again in a minute.");
  return { uri, link: `${APP}wc?uri=${encodeURIComponent(uri)}`, done: approval().then(wrap, (err) => { throw /expired/i.test(err?.message) ? plain("This code has run out. Make a new one.") : err; }) };
}
/** On the phone itself the library may bring the app to the front when something needs signing. */
export function follow(robinhood) {
  try { if (onPhone && robinhood) localStorage.setItem(CHOICE, JSON.stringify({ href: APP, name: "Robinhood Wallet" })); else localStorage.removeItem(CHOICE); } catch { /* storage blocked */ }
}
/** The phone that was connected before, if it still is. */
export async function again(project, wallet) {
  const c = await ready(project), live = c.session.getAll().filter((s) => s.expiry * 1000 > Date.now()).sort((a, b) => b.expiry - a.expiry);
  const s = live.find((x) => (x.namespaces.eip155?.accounts || []).some((a) => a.split(":")[2].toLowerCase() === wallet));
  return s ? wrap(s) : null;
}
export const code = (uri) => kit.renderSVG(uri, { border: 2, whiteColor: "#f7f1de", blackColor: "#060f29" });
