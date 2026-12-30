<p align="center"><img src="pictures/head.png" width="112" height="112" alt=""></p>
<h1 align="center">OFFMODEL</h1>
<p align="center">A portable LLM with a face. He lives behind the glass, eats what you type and breaks through the page to answer.</p>
<p align="center"><a href="https://offmodel.si">offmodel.si</a> · <a href="https://offmodel.si/docs">Docs</a> · <a href="https://offmodel.si/developers">Developers</a> · <a href="https://offmodel.si/nft">Model NFT</a> · <a href="https://offmodel.si/market">Market</a></p>

![The front page: a chat box in front of a dim landscape, two yellow eyes behind the glass](pictures/home.jpg)

## What it does

- **Answers.** Live Claude models behind a 3D head drawn in WebGL 2. Type, talk, or attach a file. He answers out loud if you want him to.
- **Reads Pons.** Scroll, and the page comes apart into a live terminal for launches on Pons, on Robinhood Chain. Prices, pools and scores come from the chain and from DexScreener. A separate page examines ten agent coins.
- **Goes anywhere.** It installs like an app, has a small page for watches, and is an MCP server, so the same numbers work inside your own AI app.
- **Launches coins.** The launchpad puts a coin on Pons from your own wallet. The site never holds a key or a coin.
- **Model NFT.** xMODEL is a set of 1,000 cards. Every one is drawn from its number by code, in this repository.

| Chests | Market | One of the ten |
| --- | --- | --- |
| ![A chest with a gold card above it](pictures/chest.jpg) | ![The five tiers in the market](pictures/market.jpg) | ![The Legendary card Global Minimum](pictures/card.jpg) |

## Where it stands

This was written on 30 December 2026.

- The site is live, $OFFMODEL has launched on Pons, and the chests and the market are open. Both contracts are on Robinhood Chain (id 4663):

  | | Address |
  | --- | --- |
  | $OFFMODEL | [`0x4ea2C904E21B06149A81613ecb750074A327BEfB`](https://robinhoodchain.blockscout.com/address/0x4ea2C904E21B06149A81613ecb750074A327BEfB) |
  | xMODEL cards | [`0x21827077ba8ccFf99Fbf6f740FaDB140553EAe63`](https://robinhoodchain.blockscout.com/address/0x21827077ba8ccFf99Fbf6f740FaDB140553EAe63) |

  A coin or a card with our name at any other address is not ours.
- The account on X is [@PonsOffModel](https://x.com/PonsOffModel). It announces every opened chest by itself (`lib/herald.js`).
- No outside firm has audited the contract. Its tests are in [contracts/test](contracts/test).
- A card or a coin may end up worth nothing. Nothing here is investment advice.

## Run it

It runs on Node 26. Older versions from 20.9 on may work, but nobody tried them.

    npm install
    npm run dev      # http://localhost:4173

It starts without any keys. The head then answers from a small offline rule set and says so. The variables below switch on the rest. There is no build step: the pages load the files in `src/` as they are.

## Environment variables

| Name | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on live Claude answers. Without it the page answers from a small offline rule set and says so. |
| `OFFMODEL_TOKEN` | Contract address of $OFFMODEL. Without it the board says there is no contract yet. |
| `SESSION_SECRET` | At least 32 random characters. Signs the cookies that count free answers and remember a signed-in wallet. Without it every restart forgets both. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | The counter: a Redis database with Upstash's REST protocol. Without it free answers are counted in a cookie, and burning, launching, answers for staked cards and the announcements on X stay closed. |
| `XMODEL_ADDRESS` | Contract address of the xMODEL cards. Opens the chests, the market and staking, together with `OFFMODEL_TOKEN`; the answers for staked cards also need the database. Do not swap it for another contract once people hold cards: the site only shows the cards of this one. Without it both pages say that nothing is open yet. |
| `X_CLIENT_ID`, `X_CLIENT_SECRET`, `X_REFRESH_TOKEN` | OAuth 2.0 for the X account that announces opened chests: the two values of the app, and a refresh token of the account with the scopes `tweet.write`, `media` and `offline.access`. The token only starts the chain: X hands out new ones, and the latest is kept in the database, sealed with the client secret. Without all three nothing is posted. |
| `CRON_SECRET` | Optional. When set, only Vercel's clock may call `/api/herald`. |
| `DRAND_URLS` | Optional. Other addresses of the drand beacon, separated by commas. |
| `BURN_AMOUNT`, `ANSWERS_PER_BURN` | Optional. What a burn costs and gives (default 50000 tokens for 15 answers). |
| `OPUS_BURN_AMOUNT` | Optional. The single burn that opens Opus for a wallet (default 500000). |
| `WALLETCONNECT_PROJECT_ID` | Free project id from https://dashboard.reown.com. Turns on the QR code and app link for Robinhood Wallet. Without it the site explains how to open it inside the app. Public by design; restrict it to your domain there. |
| `FREE_ANSWERS_PER_DAY` | Optional. Free answers a day for the whole site (default 1000). |
| `ROBINHOOD_RPC` | Optional. Your own Robinhood Chain node, tried before the public ones. |
| `ROBINHOOD_RPC_STEP` | Optional. Most blocks that node allows per log query (default 1000000). |

On Vercel, set them under Settings, Environment Variables, then redeploy. Never commit them.

## How a chest decides

1. You burn $OFFMODEL. In the same transaction the contract writes down the number of a [drand](https://docs.drand.love/) round that does not exist yet, at least nine seconds ahead.
2. When that round is published, anybody can hand its signature to the contract. The contract checks the signature on the chain (`contracts/src/Drand.sol`) and turns it into the draw.
3. Every card that is still inside is equally likely. Orders open in the order they were paid for, so nobody can wait for a better number, and neither can we.

A Legendary that nobody owns yet can also be bought directly, from 2 ETH. The contract opens every chest that is paid for before it sells one. The card leaves the deck, so the odds of the chests change, and the page shows the new ones.

## xMODEL: chests, cards, market

`contracts/src/XModel.sol` is everything in one contract: 1,000 cards, the chests that cost burned $OFFMODEL, Legendary cards bought directly for ETH, staking and the market. [contracts/README.md](contracts/README.md) says how it works, how to test it and how to deploy it. The site only reads it and prepares transactions; the visitor's wallet signs all of them.

To open chests on a copy of your own: launch a coin, deploy the contract from your own wallet at `/deploy`, then set `OFFMODEL_TOKEN` and `XMODEL_ADDRESS` and redeploy.

- Every card is drawn from its number by `src/card.js`, in the browser and in `api/x.js`. The contract holds a fingerprint of all thousand, so do not change that file once the contract is on the chain: `node contracts/build.mjs --check` tells whether anything moved.
- A staked card gives five answers once every seven days, when they are collected (`STAKE`, `WEEK` in `lib/xmodel.js`). The week is counted per card in the database (`xm:` keys), so passing a card around does not make more answers.
- A burn for chests buys no answers and does not open Opus: `lib/burn.js` takes it out of the sum.

### Announcing on X

Once a minute Vercel calls `/api/herald`. It reads the cards that left a chest since the last time and posts each one once: the shortened wallet, the card, and its picture, which moves for Epic and Legendary. The words get louder with the class (`lib/herald.js`), and so does the stage around the card (`lib/parade.js`). It posts at most six a minute, under X's limit. When X refuses (limit, no credits, wrong keys) it rests and goes on from the same card.

X charges per post: 0.015 dollars, but 0.20 with a link in it (30 December 2026), so the texts contain none. All thousand cards come to about 15 dollars. X wants such an account to carry the "Automated" label and to say in its bio who runs it.

## How answers are paid for

Everyone gets five free answers. Until burning is open they come back every day at midnight UTC; after that they are five in total. A visitor who signs in with a wallet and burns `BURN_AMOUNT` $OFFMODEL gets `ANSWERS_PER_BURN` more. Free ones are used first. A question that gets no answer costs nothing, except that a bought answer comes back at most five times a day when Claude was paid for the failure. Refusals that Anthropic does not charge for do not count towards the five. A question the visitor interrupts still counts.

Sonnet and Haiku are open to everyone. Opus needs a signed-in wallet that has burned `OPUS_BURN_AMOUNT` in one transaction; that opens it for as long as the database lives (`opus:<wallet>`) and brings the usual answers for that amount. When anybody else asks for Opus, or when the database cannot say, the server answers with Sonnet, says so in the reply (`model`, `unsure`), and that uses up one answer.

Every call to Claude that returns is booked with its cost in `ledger` and `ledger:<day>`, without saying whose it was. A call that times out is not booked, because nobody tells us what it cost. `RATES` in `api/chat.js` holds the prices per million tokens; update it when Anthropic changes them. The economy page adds the coin's supply and the fee split of its pool, read from the chain.

Lowering `BURN_AMOUNT` is safe at any time. Raising it is not kind to someone whose burn is on its way: a burn is priced when it is counted, not when it was sent.

Burning opens when both `OFFMODEL_TOKEN` and the Redis database are set. Before setting the token, check on the real address that `burn(uint256)` and `burnFrom(address,uint256)` work there: coins launched through Pons in December 2026 have it, but Pons can change its template. A token without it is sent to the dead address instead.

The site never holds coins and never signs anything. The visitor's wallet burns, and the server reads the receipt from the chain.

## Launching coins

`/launch` puts a coin on Pons from the visitor's own wallet. It needs the Redis database, `SESSION_SECRET` and `ANTHROPIC_API_KEY`; without them the page says it is closed. The server checks the draft (`lib/fits.js` has Claude Haiku look at picture and text once), rehearses the call on the chain, stores the picture once it has passed (`lib/picture.js`) and returns the transaction for Pons' v3 factory. The wallet signs and pays. A coin counts as launched only when the factory says so.

The same draft from the same wallet always has the same address, so it cannot be launched twice. A wallet that cannot pay for the launch gets the cost and nothing else. Tries, looks and new pictures are counted per wallet, per network and for the whole site (`DAY` in `api/launch.js`). Pictures of drafts expire after four days and stay for good once the coin exists: the contract points to `https://offmodel.si/coin/<id>.jpg`, so that address has to keep working as long as the coins should have a face.

## Microphone, install, watch

- The microphone uses the browser's own speech recognition (`SpeechRecognition`), so there is no key and no cost. The words land in the box and are never sent on their own. Most browsers send the sound to their maker; private chats therefore only listen when the browser can do it on the device. Where a browser has none (Firefox), the front page points to the microphone on the keyboard and the watch page shows no button.
- `app.webmanifest` lets a browser install the site. There is no service worker, so nothing goes stale and nothing works offline. There is no APK file.
- `/watch` is the page for a wrist. Screens under 290 by 340 px land there from the front page, unless they ask for `/?full`. It asks Haiku 5.5 for one short answer and saves nothing.

## MCP

`/mcp` is a read-only MCP server (Streamable HTTP, no authentication, no key needed):

    claude mcp add --transport http offmodel https://offmodel.si/mcp

Tools: `pons_board`, `check_token`, `agent_coins`, `stocks`. Prompt: `offmodel`.

## Files

- `index.html`, `agents.html`, `economy.html`, `launch.html`, `dashboard.html`, `docs.html`, `developers.html`: the pages
- `src/app.js`: chat, animation loop, the scroll into the open world
- `src/ears.js`: speech to text; `src/refusal.js`: what he says when no answers are left; `watch.html`, `src/watch.js`, `src/watch.css`: the page for a wrist; `app.webmanifest`, `src/icon-*.png`: installing
- `src/scene.js`: the WebGL 2 scene (sheet, head, cracks)
- `src/world.js`: the Pons terminal; `src/agents.js`: the page of ten agent coins
- `src/boot.js`, `src/store.js`, `src/files.js`, `src/offline.js`: start-up, chat history and private mode, attachments, offline replies
- `src/dashboard.js`, `src/wallet.js`: answers left, burning; `src/connect.js`: the Connect wallet button and drawer on every page; `src/phone.js`: phone wallets over WalletConnect; `src/walletconnect.js`: that library, bundled, licences in `src/walletconnect-license.txt`
- `src/backdrop.js`: the worlds behind the pages; `src/turn.js`: the page turn between them; `src/economy.js`, `src/days.js`: the economy page and the chart of days
- `api/me.js`, `api/wallet.js`: what a visitor has left; signing in and claiming a burn
- `lib/uses.js`: counts answers; `lib/session.js`: cookies and wallet sign-in; `lib/burn.js`: reads burns from the chain; `lib/holdings.js`: Pons coins in a wallet; `lib/store.js`: the database
- `api/economy.js`, `lib/economy.js`: the numbers of the economy page
- `launch.html`, `src/launch.js`: the launchpad; `api/launch.js`, `lib/launch.js`: drafts, transactions and the board; `lib/fits.js`, `lib/picture.js`, `api/coin.js`: looking at, storing and serving coin pictures
- `nft.html`, `src/nft.js`, `src/chest.js`, `src/sfx.js`: the chests; `market.html`, `src/market.js`: the market; `src/xchain.js`: what both know and sign; `src/card.js`, `src/foil.js`: drawing the cards and making them shine; `src/welcome.js`: the two windows that greet a visitor
- `api/xmodel.js`, `lib/xmodel.js`: state, activity, transactions and answers for staked cards; `api/x.js`: a card for wallets and marketplaces; `api/herald.js`, `lib/herald.js`, `lib/parade.js`: announcing opened chests on X; `deploy.html`, `src/deploy.js`: putting the contract on the chain
- `api/chat.js`: asks Claude; `api/pons.js`: the public board and single tokens; `api/agents.js`: the ten agent coins; `api/mcp.js`: the MCP server; `api/logo.js`: token and stock logos
- `lib/pons.js`: reads launches from the chain and prices from DexScreener, and scores them; `lib/agents.js`: finds agent coins and checks that Pons launched them; `lib/lines.js`: tokens as text for models; `lib/logo.js`: finds and redraws logos; `lib/facts.js`: what he knows about Pons
- `contracts/`: the xMODEL contract, its tests and the script that packs it for the deploy page
- `dev.mjs`: local server

## Found something?

Open an issue. If it touches the contract, please say which function and what you expected.

## Licences

The contract in `contracts/src` is MIT, as its files say. The rest of the code has no licence yet, so all rights stay with its authors. The fonts Tektur and Chakra Petch are under the SIL Open Font License ([src/fonts-license.txt](src/fonts-license.txt)), and the bundled WalletConnect library keeps its own licences ([src/walletconnect-license.txt](src/walletconnect-license.txt)). Robinhood, Pons, Claude and the other names belong to their owners. This project is not made or endorsed by them.
