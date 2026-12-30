// What he knows about Pons, condensed from docs.ponsfamily.com (read 30 December 2026).
export const PONS_FACTS = `Pons (ponsfamily.com) is a permissionless token launchpad on Robinhood Chain, an L2 with chain id 4663 and ETH as gas. Non-custodial: every step is a transaction the user's own wallet signs.
Launching (v3, current): one transaction creates the token and its own Uniswap v4 pool, puts the whole supply of 1,000,000,000 into it, and trading starts in the same block. No bonding curve and no graduation for new tokens; older v2 tokens started on a curve and graduate when it sells out. The position is locked permanently.
Opening price: set by the protocol; on 30 December 2026 the v3 factory opened ETH-paired launches at about 4.87 ETH for the whole supply. The launch position cannot buy back below it, so it acts as a floor for that position; the value can still fall all the way back to it. The "liquidity" shown at launch is virtual: until someone buys there is no real money in the pool.
Fees: 1% on every buy and sell. Pons keeps 30% of it, the creator 70%. A creator may add a creator tax, fixed at launch; fee plus tax cannot exceed 20%. Optional buyback and vest uses half the creator's share. Creators can instead share their fees with holders, paid straight to wallets.
Snipe tax: buys in the first 3 seconds pay an extra tax that starts at 99% and falls to zero. The creator's opening buy is exempt.
Pairs: ETH by default, or an approved asset such as USDG or tokenized stocks. Prices and fees are then in that asset.
PONS token: ${"0x39dBED3a2bd333467115dE45665cC57F813C4571"}. For v1 and v2 fees, 80% of protocol revenue buys PONS and sends it to the burn address, 20% goes to the treasury.
Launch fee: 0.0005 ETH on 30 December 2026, plus gas. On this site, the Launch page lets visitors launch a coin on Pons from their own wallet and shows the exact cost first.
Launch API: launchapi.ponsfamily.com lets apps launch tokens with gas sponsored by Pons. Its key is for launching only; it serves no prices, volumes or holders.
Risks the docs state: tokens can lose all value; anyone can copy a name or ticker, so only the contract address identifies a token; no audit report has been published; the owner can redirect creator fees and the v3 factory is upgradeable with an 8 hour delay.
Community takeovers of abandoned tokens: cto.ponsfamily.com.`;
