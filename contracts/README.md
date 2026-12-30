# xMODEL

One contract, no proxy, no pause: `src/XModel.sol`. `src/Drand.sol` checks the signatures of the random numbers. Nobody outside this project has audited it.

## What it does

- **Chests.** `pay` burns the price once to four times and puts five chests per burn in line. The order names a round of drand that lies at least nine seconds ahead. `open` takes the signature of that round, checks it on the chain and opens the oldest chests first, whoever calls it. A chest never expires. Each card that is left is equally likely.
- **Odds.** `pay` takes the number of Legendary cards the buyer knows to have been bought directly. If it is higher by the time the payment lands, it reverts with `OddsMoved` and nothing is burned.
- **Legendary, directly.** `takeLegendary` sells one of the ten while nobody owns it, for exactly `legendary` wei, and sends the ETH to `treasury` in the same transaction. If the treasury refuses the money, nothing is sold. The card leaves the deck, so the odds of the chests change; that is why it first opens the chests that are paid for (up to 20) and refuses while any are still shut. No other class can be bought from the contract. Whoever holds the treasury pays only the network fee for a direct purchase; each one leaves a `Taken` event.
- **The last chests.** Direct purchases can leave fewer than five. `pay` then takes what is there and burns only its share of the price.
- **Cards.** 1,000 of them: 550 Common, 270 Uncommon, 130 Rare, 40 Epic, 10 Legendary. The number of a card says its class (1 to 10 Legendary, then Epic, and so on).
- **Staking.** A mark on the card. It stays in the wallet and cannot move until `unstake`. The site gives answers for it; the contract knows nothing about that.
- **Market.** `sell`, `buy`. ETH goes from buyer to seller in the same transaction, less the fee fixed at deployment (at most 5%). When the seller is a contract that refuses the money, the sale happens anyway and the amount waits for `collect`.

## What the owner can do

Three things, and nothing else:

- `lowerPrice`: announce a lower price for the chests. It starts a day later, can only go down, and never under a tenth of the first price. An announcement cannot be changed or taken back before it starts, so read the number twice. Give whole coins times 10^18.
- `priceLegendary`: another price for a Legendary bought directly, at once. Never under the first one, `LEAST`.
- `moveFiles(base, forever)`: point to another address for names and pictures, for example IPFS. With `forever` it can never move again.

The owner cannot be changed, so choose a wallet that will still be yours.

If nobody can show the number of a round for a day (drand is down), `pay` refuses new burns until the line moves again. Paid chests keep waiting.

## Test

[Foundry](https://getfoundry.sh) and the two libraries are not in the repository:

    cd contracts
    git clone --depth 1 -b v5.7.0 https://github.com/OpenZeppelin/openzeppelin-contracts lib/openzeppelin-contracts
    git clone --depth 1 https://github.com/foundry-rs/forge-std lib/forge-std
    forge test

After any change to the contract or to `src/card.js`: `forge build && node contracts/build.mjs`. It writes `src/xmodel-code.json`, which `/deploy` sends to the chain. `--check` only compares.

## Deploy

Open `/deploy` on the site, connect the wallet that will own the contract, check the values, sign once. The page rehearses the deployment first and compares every value in the table afterwards.

| Value | What it is |
| --- | --- |
| token | $OFFMODEL. It must have `burn` and `burnFrom`. Cannot be changed later. |
| price | $OFFMODEL for five chests, 100,000. It can only go down later. |
| owner | See above. |
| treasury | Gets the ETH for a Legendary bought directly, and the market fee. Cannot be changed later. |
| fee | The market fee in hundredths of a percent. Cannot be changed later. |
| legendary | Wei for a Legendary bought directly, 2 ETH. The price can never go under it. |
| base | `https://offmodel.si/x/`. A card's file is at base + number. |
| art | The fingerprint below. |

To let the explorer show the source: compiler 0.8.30, EVM version cancun, optimizer on with 800 runs, metadata hash off (`bytecode_hash = "none"`, `cbor_metadata = false`).

## The fingerprint of the art

`ART` lets anybody prove that a picture was not swapped after the draw. For each card from 1 to 1000: SHA-256 over its 160 by 224 pixels as RGBA bytes, row by row, followed by its features as JSON (`traits(id)` in `src/card.js`). Then SHA-256 over those thousand hashes in order. `node contracts/build.mjs --check` does it.
