// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Drand} from "./Drand.sol";

interface IBurnable {
    function burnFrom(address from, uint256 amount) external;
    function burn(uint256 amount) external;
    function balanceOf(address who) external view returns (uint256);
    function totalSupply() external view returns (uint256);
}

/// @title xMODEL: a thousand cards that come out of chests. Only the ten Legendary ones can also be bought directly.
/// @notice Burn $OFFMODEL, get five chests, and a public random number that did not exist when you paid decides what is
/// inside. The number comes from drand, and this contract checks its signature, so nobody can choose or guess a draw.
/// A Legendary that is still in the chests can be bought for ETH, but never while a chest that is paid for is still shut.
/// A card can be staked (it stays in your wallet but cannot move) and sold for ETH, both in this contract.
/// @dev Nobody can pause, take or change a card or the supply. The owner gets no card in any other way than everybody else,
/// but what a Legendary costs goes to the treasury, so for whoever holds that wallet it is money from one pocket to the
/// other. Every direct purchase leaves a `Taken` event. The owner can do three things:
/// announce a lower price for the chests, a day ahead and never under a tenth of the first one; set the price of a
/// Legendary, never under the first one; and move the files with the pictures to another address until that is locked for good. ART is a fingerprint of all pictures, so a changed one would show.
contract XModel is ERC721, ReentrancyGuard {
    using Strings for uint256;

    uint256 public constant SUPPLY = 1000;
    uint256 public constant CHESTS = 5; // for one burn
    uint256 public constant CLASSES = 5;
    uint256 private constant MOST = 4; // burns in one order
    uint256 private constant SWEEP = MOST * CHESTS; // older chests that a newcomer can open for others on the way
    uint256 private constant WAIT = 9; // seconds from paying to the round that decides, at least
    uint256 private constant STALE = 1 days; // no sales while the line stands still for so long
    uint256 private constant NOTICE = 1 days;
    uint256 private constant GAS = 100_000; // enough for any wallet to be paid, too little to hurt a buyer

    IBurnable public immutable TOKEN;
    address public immutable owner; // see lowerPrice, priceLegendary and moveFiles for all it may do
    bytes32 public immutable ART; // SHA-256 over the thousand pictures and their features, see contracts/README.md
    address public immutable treasury; // gets the ETH for a Legendary that is bought directly, and the fee of a sale
    uint256 public immutable FEE; // of a sale, in hundredths of a percent
    uint256 public immutable FLOOR; // the price can never go under this
    uint256 public immutable LEAST; // nor the price of a Legendary under this, in wei
    uint256 public legendary; // wei for a Legendary straight out of the chests
    uint256 private _price; // $OFFMODEL burned for five chests
    uint256 private _next; // an announced lower price, and when it starts
    uint256 private _nextAt;
    string private _base;
    bool public locked; // the address of the pictures can never change again

    struct Order {
        address who;
        uint64 round; // the drand round that decides
        uint16 count;
        uint16 opened;
    }

    /// @notice A round of drand and its signature, as api.drand.sh gives them.
    struct Proof {
        uint64 round;
        uint256 x;
        uint256 y;
    }

    Order[] public orders;
    mapping(uint256 => bytes32) public luck; // what a round said, once somebody has shown it
    uint256 public head; // the first order that is not fully opened
    uint256 public sold; // chests paid for
    uint256 public minted; // chests opened
    uint256 public taken; // Legendary cards bought directly, so they are in no chest any more
    uint256 public burned; // $OFFMODEL burned for them, all in all
    uint256 private _left = 550 | (270 << 16) | (130 << 32) | (40 << 48) | (10 << 64); // cards left per class
    mapping(uint256 => uint256) private _slot; // a shuffled deck that is only written where it was touched

    struct Card {
        uint128 ask; // price in wei, 0 when not for sale
        uint64 since; // staked since, 0 when not staked
    }

    mapping(uint256 => Card) private _card;
    mapping(address => uint256) public owed; // wei for sellers whose wallet did not take the payment

    event Paid(address indexed who, uint256 indexed order, uint256 chests, uint256 burned, uint256 round);
    event Drawn(address indexed who, uint256 indexed id, uint256 indexed order, uint256 class);
    event Taken(address indexed who, uint256 indexed id, uint256 price);
    event Legendary(uint256 price);
    event Staked(address indexed who, uint256 indexed id);
    event Unstaked(address indexed who, uint256 indexed id);
    event Asked(address indexed who, uint256 indexed id, uint256 price);
    event Sold(address indexed from, address indexed to, uint256 indexed id, uint256 price);
    event Cheaper(uint256 price, uint256 from);
    event BatchMetadataUpdate(uint256 from, uint256 to); // EIP-4906: the files moved, look again

    error SoldOut();
    error BadAmount();
    error TooEarly();
    error BadProof(uint64 round);
    error Stuck();
    error ChestsFirst();
    error Locked();
    error NotYours(uint256 id);
    error IsStaked(uint256 id);
    error NotStaked(uint256 id);
    error NotForSale(uint256 id);
    error PriceMoved();
    error OddsMoved();
    error NotPaid();
    error OnlyDown();

    constructor(
        IBurnable token,
        uint256 price_,
        address owner_,
        address treasury_,
        uint256 fee,
        uint256 legendary_,
        string memory base,
        bytes32 art
    ) ERC721("xMODEL", "xMODEL") {
        if (address(token).code.length == 0 || price_ < 1_000e18 || owner_ == address(0) || fee > 500) revert BadAmount();
        if (legendary_ < 0.01 ether || treasury_ == address(0) || !_send(treasury_, 0)) revert BadAmount();
        token.burn(0); // it has to be a coin that can burn, in both ways
        token.burnFrom(address(this), 0);
        TOKEN = token;
        _price = price_;
        FLOOR = price_ / 10;
        owner = owner_;
        ART = art;
        treasury = treasury_;
        FEE = fee;
        LEAST = legendary = legendary_;
        _base = base;
    }

    /* ---------------- chests ---------------- */

    /// @notice Burns `times` the price and puts five chests per burn in line. They are opened with `open`.
    /// When fewer chests are left than that, it takes those and burns only what they cost.
    /// @param most the highest price per burn the caller agreed to
    /// @param gone how many Legendary cards the caller knows to have been bought directly. If it is more by now, nothing is burned.
    /// @param proofs rounds that older orders are waiting for, or none
    function pay(uint256 times, uint256 most, uint256 gone, Proof[] calldata proofs) external nonReentrant returns (uint256 order) {
        uint256 each = price();
        if (times == 0 || times > MOST || each > most || msg.sender == address(TOKEN)) revert BadAmount();
        if (taken > gone) revert OddsMoved();
        uint256 rest = SUPPLY - sold - taken;
        if (rest == 0) revert SoldOut();
        uint256 count = times * CHESTS;
        if (count > rest) count = rest;
        _learn(proofs);
        _open(SWEEP);
        if (head < orders.length && block.timestamp > Drand.timeOf(orders[head].round) + STALE) revert Stuck();
        sold += count;
        uint256 round = Drand.roundAfter(block.timestamp, WAIT);
        order = orders.length;
        orders.push(Order(msg.sender, uint64(round), uint16(count), 0));
        uint256 cost = (each * count) / CHESTS;
        burned += cost;
        uint256 supply = TOKEN.totalSupply();
        TOKEN.burnFrom(msg.sender, cost);
        if (TOKEN.totalSupply() + cost != supply) revert NotPaid(); // gone for good, or no chest
        emit Paid(msg.sender, order, count, cost, round);
    }

    /// @notice Opens up to `most` chests, always the oldest first, whoever they belong to. Anyone may call this.
    /// The order is fixed and a round never changes, so no moment is better than another and a chest never expires.
    function open(uint256 most, Proof[] calldata proofs) external nonReentrant returns (uint256 done) {
        _learn(proofs);
        done = _open(most);
        if (done == 0) revert TooEarly();
    }

    function _learn(Proof[] calldata proofs) private {
        for (uint256 i; i < proofs.length; ++i) {
            Proof calldata p = proofs[i];
            if (luck[p.round] != 0) continue;
            if (!Drand.valid(p.round, p.x, p.y)) revert BadProof(p.round);
            luck[p.round] = keccak256(abi.encode(p.x, p.y));
        }
    }

    function _open(uint256 most) private returns (uint256 done) {
        uint256 i = head;
        uint256 end = orders.length;
        while (i < end && done < most) {
            Order storage o = orders[i];
            bytes32 said = luck[o.round];
            if (said == 0) break;
            (address who, uint256 k, uint256 count) = (o.who, o.opened, o.count);
            for (; k < count && done < most; ++k) {
                (uint256 id, uint256 class) = _draw(uint256(keccak256(abi.encode(said, address(this), i, k))));
                ++done;
                _mint(who, id); // no callback into the receiver, so nobody can refuse a card
                emit Drawn(who, id, i, class);
            }
            o.opened = uint16(k);
            if (k < count) break;
            ++i;
        }
        head = i;
        minted += done;
    }

    /// @dev One card out of all that are left, each as likely as any other.
    function _draw(uint256 r) private returns (uint256 id, uint256 class) {
        uint256 left = _left;
        uint256 n;
        uint256 all;
        for (uint256 c; c < CLASSES; ++c) all += (left >> (c * 16)) & 0xffff;
        uint256 x = r % all;
        while (x >= (n = (left >> (class * 16)) & 0xffff)) {
            x -= n;
            ++class;
        }
        id = _pull(class, (r >> 128) % n, n);
    }

    /// @dev Takes card `k` of the `n` that are left in a class out of the deck. The last one moves into the gap.
    function _pull(uint256 class, uint256 k, uint256 n) private returns (uint256 id) {
        uint256 first = _firstOf(class);
        uint256 last = first + n - 1;
        id = _at(first + k);
        if (first + k != last) _slot[first + k] = _at(last);
        _left -= 1 << (class * 16);
    }

    function _at(uint256 spot) private view returns (uint256 id) {
        id = _slot[spot];
        if (id == 0) id = spot;
    }

    /// @notice Buys one of the ten Legendary cards while it is still in the chests, for exactly `legendary` wei.
    /// It leaves the chests, so their odds change. That is why it has to wait until every chest that is paid for has been
    /// opened: whoever burned gets the odds that were there at that moment, and nobody can snatch a card from a draw.
    /// @param proofs rounds that older orders are waiting for, or none
    function takeLegendary(uint256 id, Proof[] calldata proofs) external payable nonReentrant {
        if (classOf(id) != 4) revert NotForSale(id);
        if (msg.value != legendary) revert PriceMoved();
        _learn(proofs);
        _open(SWEEP);
        if (head < orders.length) revert ChestsFirst();
        if (_ownerOf(id) != address(0)) revert NotForSale(id);
        uint256 k;
        while (_at(1 + k) != id) ++k; // it is there: a Legendary without a holder is still in the deck
        _pull(4, k, (_left >> 64) & 0xffff);
        ++taken;
        _mint(msg.sender, id);
        emit Taken(msg.sender, id, msg.value);
        if (!_send(treasury, msg.value)) revert NotPaid();
    }

    /// @notice Another price for a Legendary that is still in the chests. Never under the first one.
    function priceLegendary(uint256 to) external {
        if (msg.sender != owner) revert NotYours(0);
        if (to < LEAST) revert BadAmount();
        legendary = to;
        emit Legendary(to);
    }

    function _firstOf(uint256 class) private pure returns (uint256) {
        if (class == 0) return 451;
        if (class == 1) return 181;
        if (class == 2) return 51;
        if (class == 3) return 11;
        return 1;
    }

    /// @notice 0 is the most common class, 4 the rarest. The number of a card says which it is.
    function classOf(uint256 id) public pure returns (uint256) {
        if (id == 0 || id > SUPPLY) revert BadAmount();
        return id > 450 ? 0 : id > 180 ? 1 : id > 50 ? 2 : id > 10 ? 3 : 4;
    }

    /// @notice Cards still in the chests, per class. These are the odds.
    function left() external view returns (uint256[5] memory n) {
        for (uint256 c; c < CLASSES; ++c) n[c] = (_left >> (c * 16)) & 0xffff;
    }

    /// @notice $OFFMODEL burned for five chests, right now.
    function price() public view returns (uint256) {
        return _nextAt != 0 && block.timestamp >= _nextAt ? _next : _price;
    }

    /// @notice An announced lower price and the second it starts, or zeros.
    function coming() external view returns (uint256 price_, uint256 at) {
        if (block.timestamp < _nextAt) return (_next, _nextAt);
    }

    /// @notice A lower price. It only goes one way, not under FLOOR, and everybody sees it a day before.
    /// What has been announced comes: until then nothing else can be announced.
    function lowerPrice(uint256 to) external {
        if (msg.sender != owner) revert NotYours(0);
        if (block.timestamp < _nextAt) revert TooEarly();
        uint256 now_ = price();
        if (to < FLOOR || to >= now_) revert OnlyDown();
        _price = now_;
        _next = to;
        _nextAt = block.timestamp + NOTICE;
        emit Cheaper(to, _nextAt);
    }

    /// @notice Moves the files with names and pictures, for example to IPFS. With `forever` nobody can move them again.
    function moveFiles(string calldata base, bool forever) external {
        if (msg.sender != owner) revert NotYours(0);
        if (locked) revert Locked();
        _base = base;
        locked = forever;
        emit BatchMetadataUpdate(1, SUPPLY);
    }

    /// @notice Coins sent here by mistake buy nothing and cannot be given back. Anyone may burn them.
    function burnStray() external {
        TOKEN.burn(TOKEN.balanceOf(address(this)));
    }

    /* ---------------- staking ---------------- */

    /// @notice A staked card stays in its wallet and cannot be moved or sold until it is unstaked, at any time.
    function stake(uint256[] calldata ids) external {
        for (uint256 i; i < ids.length; ++i) {
            uint256 id = ids[i];
            if (_ownerOf(id) != msg.sender) revert NotYours(id);
            Card storage c = _card[id];
            if (c.since != 0) revert IsStaked(id);
            if (c.ask != 0) emit Asked(msg.sender, id, 0);
            _card[id] = Card(0, uint64(block.timestamp));
            emit Staked(msg.sender, id);
        }
    }

    function unstake(uint256[] calldata ids) external {
        for (uint256 i; i < ids.length; ++i) {
            uint256 id = ids[i];
            if (_ownerOf(id) != msg.sender) revert NotYours(id);
            if (_card[id].since == 0) revert NotStaked(id);
            _card[id].since = 0;
            emit Unstaked(msg.sender, id);
        }
    }

    /* ---------------- market ---------------- */

    /// @notice Offers a card for `ask` wei, or takes the offer back with 0. The card stays with its owner until it is sold.
    function sell(uint256 id, uint128 ask) external {
        if (_ownerOf(id) != msg.sender) revert NotYours(id);
        if (_card[id].since != 0) revert IsStaked(id);
        _card[id].ask = ask;
        emit Asked(msg.sender, id, ask);
    }

    /// @notice Buys a card at its price. The seller is paid in the same transaction. A seller whose wallet refuses the
    /// money cannot stop the sale: it waits here for `collect`. So every price that is asked can really be paid.
    function buy(uint256 id) external payable nonReentrant {
        uint256 ask = _card[id].ask;
        if (ask == 0) revert NotForSale(id);
        if (msg.value != ask) revert PriceMoved();
        address from = _ownerOf(id);
        if (from == msg.sender) revert NotForSale(id); // nobody trades with themselves here
        _transfer(from, msg.sender, id); // clears the price
        emit Sold(from, msg.sender, id, ask);
        uint256 cut = (ask * FEE) / 10_000;
        if (cut > 0 && !_send(treasury, cut)) cut = 0; // a house that cannot be paid stops no sale
        if (!_send(from, ask - cut)) owed[from] += ask - cut;
    }

    /// @notice Sends what is owed to the caller to an address that can take it.
    function collect(address to) external nonReentrant {
        uint256 amount = owed[msg.sender];
        owed[msg.sender] = 0;
        if (amount == 0 || !_send(to, amount)) revert NotPaid();
    }

    function _send(address to, uint256 amount) private returns (bool ok) {
        (ok,) = to.call{value: amount, gas: GAS}("");
    }

    /* ---------------- reading ---------------- */

    struct Row {
        address holder;
        uint128 ask;
        uint64 since;
    }

    /// @notice Cards `from` to `to`, both included. A card nobody has drawn yet has no holder.
    function rows(uint256 from, uint256 to) external view returns (Row[] memory out) {
        if (from == 0 || to > SUPPLY || from > to) revert BadAmount();
        out = new Row[](to - from + 1);
        for (uint256 id = from; id <= to; ++id) {
            Card storage c = _card[id];
            out[id - from] = Row(_ownerOf(id), c.ask, c.since);
        }
    }

    /// @notice Everything a page needs to know about the chests, in one question.
    function vault()
        external
        view
        returns (uint256 price_, uint256 sold_, uint256 minted_, uint256 head_, uint256 orders_, uint256 now_, uint256 taken_, uint256 legendary_)
    {
        return (price(), sold, minted, head, orders.length, block.timestamp, taken, legendary);
    }

    function supportsInterface(bytes4 id) public view override returns (bool) {
        return id == 0x49064906 || super.supportsInterface(id);
    }

    function totalSupply() external view returns (uint256) {
        return minted + taken;
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        return string.concat(_base, id.toString());
    }

    function contractURI() external view returns (string memory) {
        return string.concat(_base, "0");
    }

    /* ---------------- moving ---------------- */

    function _update(address to, uint256 id, address auth) internal override returns (address from) {
        if (to == address(this) || to == address(TOKEN)) revert BadAmount(); // it would be lost there
        Card storage c = _card[id];
        if (c.since != 0) revert IsStaked(id);
        from = super._update(to, id, auth);
        if (c.ask != 0) {
            c.ask = 0;
            emit Asked(from, id, 0);
        }
    }
}
