// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {XModel, IBurnable} from "../src/XModel.sol";
import {Drand} from "../src/Drand.sol";

contract Coin is ERC20, ERC20Burnable {
    constructor() ERC20("OFFMODEL", "OFFMODEL") { _mint(msg.sender, 1_000_000_000e18); }
}
contract Liar is ERC20 { // says it burned, and did not
    constructor() ERC20("L", "L") { _mint(msg.sender, 1e27); }
    function burnFrom(address, uint256) external {}
    function burn(uint256) external {}
}
contract Plain is ERC20 { constructor() ERC20("P", "P") { _mint(msg.sender, 1e27); } }
contract Refuses { // a seller who does not take money
    function go(XModel x, uint256 id) external { x.sell(id, 1 ether); }
    function fetch(XModel x, address to) external { x.collect(to); }
}
contract Half is ERC20 { constructor() ERC20("H", "H") { _mint(msg.sender, 1e27); } function burn(uint256 a) external { _burn(msg.sender, a); } } // burn, but no burnFrom
contract Burner { function go(XModel x, uint256 id) external { x.sell(id, 1 ether); } receive() external payable { while (true) {} } }
contract Picky { function tryIt(XModel x, Coin c, uint256 p) external { XModel.Proof[] memory none; c.approve(address(x), p); x.pay(1, p, 10, none); x.open(5, none); } }
contract Thief { // buys, and tries to buy again while it is being paid
    XModel x; uint256 id; bool tried; bool public worked;
    constructor(XModel x_) { x = x_; }
    function list(uint256 mine_, uint256 other) external { id = other; x.sell(mine_, 1 ether); }
    receive() external payable { if (!tried) { tried = true; XModel.Proof[] memory none; try x.open(1, none) { worked = true; } catch {} try x.buy{value: 0.5 ether}(id) { worked = true; } catch {} } }
}

contract Again { // a treasury that tries to buy with the money it is being paid
    XModel immutable x;
    constructor(XModel x_) { x = x_; }
    receive() external payable { XModel.Proof[] memory none; x.takeLegendary{value: msg.value}(2, none); }
}

contract XModelTest is Test {
    Coin coin; XModel x; address ann = makeAddr("ann"); address bob = makeAddr("bob"); address house = makeAddr("house"); address boss = makeAddr("boss");
    uint256 constant P = 100_000e18; uint256 constant L = 2 ether; uint256 constant T0 = 1_798_632_000; uint256 constant LUCK = 13; XModel.Proof[] none;

    function setUp() public {
        vm.warp(T0); coin = new Coin(); x = make(P, boss, house, 250); coin.transfer(ann, 400 * P); coin.transfer(bob, 400 * P);
        vm.prank(ann); coin.approve(address(x), type(uint256).max); vm.prank(bob); coin.approve(address(x), type(uint256).max); vm.deal(ann, 100 ether); vm.deal(bob, 100 ether);
    }
    function make(uint256 p, address o, address f, uint256 fee) internal returns (XModel) { return new XModel(IBurnable(address(coin)), p, o, f, fee, L, "https://offmodel.si/x/", bytes32(uint256(7))); }
    function pay(address who, uint256 times) internal returns (uint256) { vm.prank(who); return x.pay(times, P, 10, none); }
    /// what a round says, put where a valid signature would put it; the signatures themselves are tested below and in Drand.t.sol
    function say(XModel y, uint256 round, uint256 salt) internal { bytes32 v = keccak256(abi.encode("round", round, salt)); vm.store(address(y), keccak256(abi.encode(round, LUCK)), v); assertEq(y.luck(round), v); }
    function say(uint256 round) internal { say(x, round, 0); }
    function roundOf(uint256 o) internal view returns (uint256 r) { (, uint64 q,,) = x.orders(o); r = q; }
    function pass(uint256 s) internal { vm.warp(block.timestamp + s); (,,, uint256 h, uint256 n,,,) = x.vault(); for (; h < n; ++h) if (Drand.timeOf(roundOf(h)) <= block.timestamp) say(roundOf(h)); }
    function give(address who) internal returns (uint256[] memory ids) { pay(who, 1); pass(12); x.open(5, none); ids = mine(who); }
    function mine(address who) internal view returns (uint256[] memory ids) { XModel.Row[] memory r = x.rows(1, 1000); uint256 n = x.balanceOf(who); ids = new uint256[](n); uint256 k; for (uint256 i; i < 1000; ++i) if (r[i].holder == who) ids[k++] = i + 1; }

    function test_burns_and_draws() public {
        uint256 supply = coin.totalSupply(); uint256 round = Drand.roundAfter(T0, 9); vm.expectEmit(address(x)); emit XModel.Paid(ann, 0, 5, P, round); pay(ann, 1);
        assertEq(coin.totalSupply(), supply - P); assertEq(coin.balanceOf(address(x)), 0); assertEq(x.balanceOf(ann), 0); assertGe(Drand.timeOf(round), T0 + 9);
        vm.expectRevert(XModel.TooEarly.selector); x.open(5, none); pass(12);
        assertEq(x.open(2, none), 2); assertEq(x.open(9, none), 3); assertEq(x.balanceOf(ann), 5); assertEq(x.minted(), 5); assertEq(x.totalSupply(), 5); assertEq(x.head(), 1);
        vm.expectRevert(XModel.TooEarly.selector); x.open(1, none);
    }
    /// two real rounds, with the signatures drand published for them, from paying to the cards
    function test_a_real_round() public {
        vm.warp(Drand.timeOf(12345678) - 9); pay(ann, 1); assertEq(roundOf(0), 12345678); vm.warp(Drand.timeOf(23703617) - 10); 
        XModel.Proof[] memory p = new XModel.Proof[](1); p[0] = XModel.Proof(12345678, 0x1f82751a21ca166dcc2c804ddd5846cb5f0f8f4ded7e93a8ec9b34cdc885d99a, 0x26353f2dbf384155cc898695316de8ce942f167a0faf3906ca066ebc7200aa86);
        vm.prank(bob); vm.expectRevert(XModel.Stuck.selector); x.pay(1, P, 10, none); // years later nobody has opened them: that has to happen first
        vm.prank(bob); x.pay(1, P, 10, p); assertEq(x.balanceOf(ann), 5); assertEq(roundOf(1), 23703617); vm.expectRevert(XModel.TooEarly.selector); x.open(5, p);
        p[0] = XModel.Proof(23703617, 0x2f8c250ff2387d4fbc13f7efa5f44002dbab36db8f65079eb60cadc63337c571, 0x1d8609435be9c59554f30ec014c76b4a0a4c4e645dddb8da26d9e482caeedda2); vm.expectRevert(abi.encodeWithSelector(XModel.BadProof.selector, 23703617)); x.open(5, p);
        p[0].y -= 1; uint256 g = gasleft(); assertEq(x.open(5, p), 5); emit log_named_uint("open 5 with a signature", g - gasleft()); assertEq(x.balanceOf(bob), 5); assertEq(x.luck(23703617), keccak256(abi.encode(p[0].x, p[0].y)));
    }
    /// every one of the thousand draws, against a plain model of a deck that is written differently
    uint256[][5] deck;
    function test_all_thousand_against_a_plain_deck() public {
        for (uint256 id = 1; id <= 1000; ++id) deck[x.classOf(id)].push(id); assertEq(deck[0].length, 550); assertEq(deck[1].length, 270); assertEq(deck[2].length, 130); assertEq(deck[3].length, 40); assertEq(deck[4].length, 10); assertEq(deck[4][0], 1);
        for (uint256 i; i < 50; ++i) { pay(i % 3 == 0 ? bob : ann, 4); vm.warp(block.timestamp + 4); } assertEq(x.sold(), 1000); vm.prank(ann); vm.expectRevert(XModel.SoldOut.selector); x.pay(1, P, 10, none); pass(60);
        for (uint256 i; i < 50; ++i) { address who = i % 3 == 0 ? bob : ann; bytes32 said = x.luck(roundOf(i)); for (uint256 k; k < 20; ++k) { (uint256 id, uint256 c) = plain(uint256(keccak256(abi.encode(said, address(x), i, k)))); vm.expectEmit(address(x)); emit XModel.Drawn(who, id, i, c); assertEq(x.open(1, none), 1); assertEq(x.ownerOf(id), who); } }
        uint256[5] memory n = x.left(); for (uint256 c; c < 5; ++c) { assertEq(n[c], 0); assertEq(deck[c].length, 0); } vm.expectRevert(XModel.TooEarly.selector); x.open(1, none);
    }
    function plain(uint256 r) internal returns (uint256 id, uint256 c) { uint256 all; for (uint256 i; i < 5; ++i) all += deck[i].length; uint256 y = r % all; while (y >= deck[c].length) y -= deck[c++].length; uint256[] storage d = deck[c]; uint256 at = (r >> 128) % d.length; id = d[at]; d[at] = d[d.length - 1]; d.pop(); }
    function test_last_burns_fit_exactly() public { for (uint256 i; i < 49; ++i) pay(ann, 4); pay(ann, 3); uint256 b = coin.balanceOf(bob); pay(bob, 2); assertEq(b - coin.balanceOf(bob), P); assertEq(x.sold(), 1000); vm.prank(bob); vm.expectRevert(XModel.SoldOut.selector); x.pay(1, P, 10, none); }
    /// the outcome does not depend on who opens, in what portions, or when
    function testFuzz_order_is_fixed(uint8 a, uint8 b) public {
        pay(ann, 2); vm.warp(block.timestamp + 5); pay(bob, 2); pass(20); uint256 snap = vm.snapshotState(); x.open(20, none); bytes32 one = keccak256(abi.encode(mine(ann), mine(bob))); vm.revertToState(snap);
        vm.startPrank(bob); x.open(1 + uint256(a) % 9, none); vm.warp(block.timestamp + uint256(b) * 100 days); while (x.minted() < 20) x.open(1 + uint256(b) % 7, none); vm.stopPrank(); assertEq(one, keccak256(abi.encode(mine(ann), mine(bob))));
    }
    function test_newcomers_open_older_ones() public { pay(ann, 4); pass(12); pay(bob, 1); assertEq(x.balanceOf(ann), 20); assertEq(x.balanceOf(bob), 0); pass(12); x.open(100, none); assertEq(x.balanceOf(bob), 5); }
    function test_nobody_overtakes() public { pay(ann, 1); vm.warp(block.timestamp + 6); pay(bob, 1); vm.warp(block.timestamp + 20); say(roundOf(1)); vm.expectRevert(XModel.TooEarly.selector); x.open(9, none); say(roundOf(0)); assertEq(x.open(9, none), 9); }
    function test_no_sales_while_the_line_stands_still() public { pay(ann, 1); vm.warp(Drand.timeOf(roundOf(0)) + 1 days); pay(bob, 1); vm.warp(block.timestamp + 1); vm.prank(bob); vm.expectRevert(XModel.Stuck.selector); x.pay(1, P, 10, none); say(roundOf(0)); pay(bob, 1); assertEq(x.balanceOf(ann), 5); }
    function test_refuses() public {
        vm.startPrank(ann); vm.expectRevert(XModel.BadAmount.selector); x.pay(0, P, 10, none); vm.expectRevert(XModel.BadAmount.selector); x.pay(5, P, 10, none); vm.expectRevert(XModel.BadAmount.selector); x.pay(1, P - 1, 10, none); vm.stopPrank(); vm.prank(makeAddr("poor")); vm.expectRevert(); x.pay(1, P, 10, none);
        XModel y = new XModel(IBurnable(address(new Liar())), P, boss, house, 0, L, "", 0); vm.expectRevert(XModel.NotPaid.selector); y.pay(1, P, 10, none);
        vm.expectRevert(XModel.BadAmount.selector); make(P, boss, house, 501); vm.expectRevert(XModel.BadAmount.selector); make(100_000, boss, house, 0); vm.expectRevert(XModel.BadAmount.selector); make(P, address(0), house, 0); vm.expectRevert(XModel.BadAmount.selector); make(P, boss, address(0), 0);
        address no = address(new Refuses()); vm.expectRevert(XModel.BadAmount.selector); make(P, boss, no, 1); IBurnable pl = IBurnable(address(new Plain())); vm.expectRevert(); new XModel(pl, P, boss, house, 0, L, "", 0); IBurnable hf = IBurnable(address(new Half())); vm.expectRevert(); new XModel(hf, P, boss, house, 0, L, "", 0); vm.prank(address(coin)); vm.expectRevert(XModel.BadAmount.selector); x.pay(1, P, 10, none); vm.expectRevert(XModel.BadAmount.selector); new XModel(IBurnable(ann), P, boss, house, 0, L, "", 0); vm.expectRevert(XModel.BadAmount.selector); new XModel(IBurnable(address(coin)), P, boss, house, 0, 0.009 ether, "", 0);
    }
    function test_price_only_falls() public {
        vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, 0)); x.lowerPrice(P / 2); vm.startPrank(boss); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(P); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(0); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(P / 10 - 1); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(50_000);
        vm.expectEmit(address(x)); emit XModel.Cheaper(P / 2, T0 + 1 days); x.lowerPrice(P / 2); vm.stopPrank(); (uint256 n, uint256 at) = x.coming(); assertEq(n, P / 2); assertEq(at, T0 + 1 days); assertEq(x.price(), P); vm.prank(boss); vm.expectRevert(XModel.TooEarly.selector); x.lowerPrice(P - 1); // what was announced comes
        uint256 b = coin.balanceOf(ann); give(ann); assertEq(b - coin.balanceOf(ann), P); vm.warp(at - 1); assertEq(x.price(), P); vm.warp(at); assertEq(x.price(), P / 2); (n, at) = x.coming(); assertEq(n + at, 0);
        b = coin.balanceOf(ann); give(ann); assertEq(b - coin.balanceOf(ann), P / 2); vm.startPrank(boss); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(P / 2); x.lowerPrice(P / 10); assertEq(x.price(), P / 2); vm.warp(block.timestamp + 1 days); assertEq(x.price(), P / 10); vm.expectRevert(XModel.OnlyDown.selector); x.lowerPrice(P / 10 - 1); vm.stopPrank(); assertEq(x.burned(), P + P / 2);
    }
    function test_files_can_move_until_locked() public {
        uint256[] memory ids = give(ann); assertEq(x.tokenURI(ids[0]), string.concat("https://offmodel.si/x/", vm.toString(ids[0]))); assertEq(x.contractURI(), "https://offmodel.si/x/0"); assertEq(x.ART(), bytes32(uint256(7))); assertEq(x.owner(), boss);
        vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, 0)); x.moveFiles("ipfs://a/", true); vm.startPrank(boss); x.moveFiles("ipfs://a/", false); assertEq(x.tokenURI(ids[0]), string.concat("ipfs://a/", vm.toString(ids[0]))); vm.expectEmit(address(x)); emit XModel.BatchMetadataUpdate(1, 1000); x.moveFiles("ipfs://b/", true); vm.expectRevert(XModel.Locked.selector); x.moveFiles("ipfs://c/", true); vm.stopPrank(); assertTrue(x.locked()); assertEq(x.contractURI(), "ipfs://b/0");
        assertTrue(x.supportsInterface(0x80ac58cd)); assertTrue(x.supportsInterface(0x5b5e139f)); assertTrue(x.supportsInterface(0x49064906)); assertFalse(x.supportsInterface(0xffffffff)); uint256 no = ids[0] == 1 ? 2 : 1; while (x.rows(no, no)[0].holder != address(0)) ++no; vm.expectRevert(); x.tokenURI(no);
    }
    function test_staking() public {
        uint256[] memory ids = give(ann); uint256[] memory one = new uint256[](1); one[0] = ids[0]; bytes memory staked = abi.encodeWithSelector(XModel.IsStaked.selector, ids[0]);
        vm.prank(bob); vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, ids[0])); x.stake(one);
        vm.startPrank(ann); x.sell(ids[0], 1 ether); vm.expectEmit(address(x)); emit XModel.Asked(ann, ids[0], 0); vm.expectEmit(address(x)); emit XModel.Staked(ann, ids[0]); x.stake(one); assertEq(x.rows(ids[0], ids[0])[0].ask, 0); assertEq(x.rows(ids[0], ids[0])[0].since, block.timestamp);
        vm.expectRevert(staked); x.stake(one); vm.expectRevert(staked); x.sell(ids[0], 1); vm.expectRevert(staked); x.transferFrom(ann, bob, ids[0]); vm.expectRevert(staked); x.safeTransferFrom(ann, bob, ids[0]);
        x.approve(bob, ids[0]); vm.stopPrank(); vm.prank(bob); vm.expectRevert(staked); x.transferFrom(ann, bob, ids[0]); vm.prank(bob); vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, ids[0])); x.unstake(one);
        vm.prank(bob); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, ids[0])); x.buy{value: 1 ether}(ids[0]);
        vm.startPrank(ann); vm.expectEmit(address(x)); emit XModel.Unstaked(ann, ids[0]); x.unstake(one); vm.expectRevert(abi.encodeWithSelector(XModel.NotStaked.selector, ids[0])); x.unstake(one); x.transferFrom(ann, bob, ids[0]); vm.stopPrank(); assertEq(x.ownerOf(ids[0]), bob);
        uint256[] memory twice = new uint256[](2); twice[0] = twice[1] = ids[1]; vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.IsStaked.selector, ids[1])); x.stake(twice);
    }
    function test_market() public {
        uint256[] memory ids = give(ann); uint256 id = ids[0]; vm.prank(ann); vm.expectEmit(address(x)); emit XModel.Asked(ann, id, 2 ether); x.sell(id, 2 ether);
        vm.startPrank(bob); vm.expectRevert(XModel.PriceMoved.selector); x.buy{value: 1 ether}(id); uint256 a = ann.balance; vm.expectEmit(address(x)); emit XModel.Asked(ann, id, 0); vm.expectEmit(address(x)); emit XModel.Sold(ann, bob, id, 2 ether); x.buy{value: 2 ether}(id); vm.stopPrank();
        assertEq(x.ownerOf(id), bob); assertEq(ann.balance - a, 1.95 ether); assertEq(house.balance, 0.05 ether); assertEq(address(x).balance, 0); assertEq(x.rows(id, id)[0].ask, 0);
        vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, id)); x.buy{value: 2 ether}(id); vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, id)); x.sell(id, 1);
        vm.startPrank(bob); x.sell(id, 1 ether); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, id)); x.buy{value: 1 ether}(id); x.transferFrom(bob, ann, id); vm.stopPrank(); assertEq(x.rows(id, id)[0].ask, 0); // an old price never follows a card
        vm.prank(ann); x.approve(bob, ids[1]); vm.prank(ann); x.sell(ids[1], 1 ether); vm.prank(house); vm.deal(house, 1 ether); x.buy{value: 1 ether}(ids[1]); vm.prank(bob); vm.expectRevert(); x.transferFrom(house, bob, ids[1]); // nor an old permission
        (bool ok,) = address(x).call{value: 1}(""); assertFalse(ok);
    }
    function test_seller_tricks() public {
        uint256[] memory ids = give(ann); Refuses r = new Refuses(); Thief t = new Thief(x); vm.deal(address(t), 5 ether); vm.startPrank(ann); x.transferFrom(ann, address(r), ids[0]); x.transferFrom(ann, address(t), ids[1]); x.sell(ids[2], 0.5 ether); vm.stopPrank(); pay(ann, 1); pass(12); // a chest is ripe and a card for sale while the thief is being paid
        r.go(x, ids[0]); vm.prank(bob); x.buy{value: 1 ether}(ids[0]); assertEq(x.ownerOf(ids[0]), bob); assertEq(x.owed(address(r)), 0.975 ether); assertEq(address(x).balance, 0.975 ether); // it cannot stop the sale
        vm.prank(bob); vm.expectRevert(XModel.NotPaid.selector); x.collect(bob); vm.expectRevert(XModel.NotPaid.selector); r.fetch(x, address(r)); assertEq(x.owed(address(r)), 0.975 ether); uint256 had = ann.balance; r.fetch(x, ann); assertEq(ann.balance - had, 0.975 ether); assertEq(address(x).balance, 0); vm.expectRevert(XModel.NotPaid.selector); r.fetch(x, ann);
        t.list(ids[1], ids[2]); vm.prank(bob); x.buy{value: 1 ether}(ids[1]); assertEq(x.ownerOf(ids[1]), bob); assertFalse(t.worked()); assertEq(address(t).balance, 5.975 ether);
    }
    function test_nothing_gets_lost_here() public {
        uint256[] memory ids = give(ann); vm.startPrank(ann); vm.expectRevert(XModel.BadAmount.selector); x.transferFrom(ann, address(x), ids[0]); vm.expectRevert(XModel.BadAmount.selector); x.transferFrom(ann, address(coin), ids[0]); coin.transfer(address(x), 7e18); vm.stopPrank();
        uint256 s = coin.totalSupply(); vm.prank(bob); x.burnStray(); assertEq(s - coin.totalSupply(), 7e18); assertEq(coin.balanceOf(address(x)), 0);
    }
    function test_a_house_that_stops_taking_money_stops_no_sale() public { uint256[] memory ids = give(ann); vm.prank(ann); x.sell(ids[0], 1 ether); vm.etch(house, address(new Refuses()).code); uint256 a = ann.balance; vm.prank(bob); x.buy{value: 1 ether}(ids[0]); assertEq(ann.balance - a, 1 ether); assertEq(x.ownerOf(ids[0]), bob); assertEq(address(x).balance, 0); }
    function test_a_greedy_seller_costs_little() public { uint256[] memory ids = give(ann); Burner g = new Burner(); vm.prank(ann); x.transferFrom(ann, address(g), ids[0]); g.go(x, ids[0]); vm.prank(bob); uint256 before = gasleft(); (bool ok,) = address(x).call{value: 1 ether, gas: 20_000_000}(abi.encodeCall(x.buy, (ids[0]))); assertTrue(ok); assertLt(before - gasleft(), 400_000); assertEq(x.ownerOf(ids[0]), bob); assertEq(x.owed(address(g)), 0.975 ether); }
    /// a contract that pays and wants to see the result first cannot: nothing can be opened in the same transaction
    function test_no_second_look() public { Picky p = new Picky(); coin.transfer(address(p), P); vm.expectRevert(XModel.TooEarly.selector); p.tryIt(x, coin, P); }
    function test_reading() public { give(ann); vm.expectRevert(XModel.BadAmount.selector); x.rows(0, 5); vm.expectRevert(XModel.BadAmount.selector); x.rows(1, 1001); vm.expectRevert(XModel.BadAmount.selector); x.rows(5, 4); vm.expectRevert(XModel.BadAmount.selector); x.classOf(0); vm.expectRevert(XModel.BadAmount.selector); x.classOf(1001); (uint256 pr, uint256 s, uint256 m, uint256 h, uint256 o, uint256 t, uint256 k, uint256 l) = x.vault(); assertEq(k, 0); assertEq(l, L); assertEq(pr, P); assertEq(s, 5); assertEq(m, 5); assertEq(h, 1); assertEq(o, 1); assertEq(t, block.timestamp); }
    /* ---------------- a Legendary, bought directly ---------------- */
    function take(address who, uint256 id) internal { vm.prank(who); x.takeLegendary{value: L}(id, none); }
    function test_buys_a_legendary() public {
        uint256 b = bob.balance; vm.expectEmit(address(x)); emit XModel.Taken(bob, 3, L); take(bob, 3); assertEq(x.ownerOf(3), bob); assertEq(b - bob.balance, L); assertEq(house.balance, L); assertEq(address(x).balance, 0);
        assertEq(x.left()[4], 9); assertEq(x.left()[0], 550); assertEq(x.taken(), 1); assertEq(x.minted(), 0); assertEq(x.sold(), 0); assertEq(x.totalSupply(), 1); assertEq(coin.balanceOf(bob), 400 * P);
        vm.startPrank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, 3)); x.takeLegendary{value: L}(3, none); vm.expectRevert(XModel.PriceMoved.selector); x.takeLegendary{value: L - 1}(4, none); vm.expectRevert(XModel.PriceMoved.selector); x.takeLegendary{value: L + 1}(4, none); vm.expectRevert(XModel.PriceMoved.selector); x.takeLegendary(4, none);
        vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, 11)); x.takeLegendary{value: L}(11, none); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, 1000)); x.takeLegendary{value: L}(1000, none); vm.expectRevert(XModel.BadAmount.selector); x.takeLegendary{value: L}(0, none); vm.expectRevert(XModel.BadAmount.selector); x.takeLegendary{value: L}(1001, none);
        vm.stopPrank();
    }
    function test_the_other_nine_stay_whole() public { uint256[7] memory o = [uint256(10), 1, 5, 9, 2, 8, 3]; for (uint256 i; i < 7; ++i) { take(i % 2 == 0 ? ann : bob, o[i]); assertEq(x.left()[4], 9 - i); } take(ann, 4); take(ann, 6); take(ann, 7); assertEq(x.left()[4], 0); assertEq(x.balanceOf(ann) + x.balanceOf(bob), 10); assertEq(house.balance, 20 ether); vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, 7)); x.takeLegendary{value: L}(7, none); }
    /// whoever has burned keeps the odds that were there: nothing leaves the deck before those chests are open
    function test_paid_chests_come_first() public {
        pay(ann, 1); vm.prank(bob); vm.expectRevert(XModel.ChestsFirst.selector); x.takeLegendary{value: L}(1, none); vm.warp(block.timestamp + 12); vm.prank(bob); vm.expectRevert(XModel.ChestsFirst.selector); x.takeLegendary{value: L}(1, none);
        uint256 snap = vm.snapshotState(); say(roundOf(0)); x.open(5, none); bytes32 a = keccak256(abi.encode(mine(ann))); vm.revertToState(snap); say(roundOf(0)); uint256 id = 1; take(bob, id); assertEq(x.minted(), 5); assertEq(a, keccak256(abi.encode(mine(ann)))); assertEq(x.ownerOf(id), bob); // its own purchase opens them on the way, and they hold what they always held
        for (uint256 i; i < 5; ++i) pay(ann, 1); pass(12); vm.prank(bob); vm.expectRevert(XModel.ChestsFirst.selector); x.takeLegendary{value: L}(2, none); x.open(5, none); take(bob, x.rows(2, 2)[0].holder == address(0) ? 2 : 3);
    }
    /// a card that comes out of a chest in that very transaction belongs to the chest
    function test_cannot_snatch_a_draw() public {
        for (uint256 salt; salt < 400; ++salt) { uint256 snap = vm.snapshotState(); pay(ann, 4); vm.warp(block.timestamp + 12); say(x, roundOf(0), salt); uint256 s2 = vm.snapshotState(); x.open(20, none); uint256 hit; for (uint256 id = 1; id <= 10; ++id) if (x.rows(id, id)[0].holder == ann) hit = id; vm.revertToState(s2);
            if (hit != 0) { vm.prank(bob); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, hit)); x.takeLegendary{value: L}(hit, none); assertEq(house.balance, 0); x.open(20, none); assertEq(x.ownerOf(hit), ann); return; } vm.revertToState(snap); }
        revert("no Legendary in 400 tries");
    }
    /// chests and direct purchases in between, against the plain deck, down to the last card
    function test_all_thousand_with_direct_buys() public {
        for (uint256 id = 1; id <= 1000; ++id) deck[x.classOf(id)].push(id); uint256 bought; uint256 o; uint256 coins = coin.totalSupply();
        while (x.sold() + x.taken() < 1000) {
            pay(ann, 4); pass(12); (,, uint16 c,) = x.orders(o); bytes32 said = x.luck(roundOf(o)); for (uint256 k; k < c; ++k) { (uint256 id, uint256 cl) = plain(uint256(keccak256(abi.encode(said, address(x), o, k)))); vm.expectEmit(address(x)); emit XModel.Drawn(ann, id, o, cl); x.open(1, none); } ++o;
            if (o % 9 == 4 && deck[4].length > 0) { uint256 at = o % deck[4].length; uint256 id = deck[4][at]; deck[4][at] = deck[4][deck[4].length - 1]; deck[4].pop(); take(bob, id); ++bought; }
        }
        assertGt(bought, 2); assertEq(x.taken(), bought); assertEq(x.sold(), 1000 - bought); assertEq(x.minted(), 1000 - bought); assertEq(x.totalSupply(), 1000); assertEq(x.balanceOf(ann), 1000 - bought); assertEq(coins - coin.totalSupply(), (1000 - bought) * P / 5); assertEq(x.burned(), (1000 - bought) * P / 5); assertEq(house.balance, bought * L);
        for (uint256 c; c < 5; ++c) { assertEq(deck[c].length, 0); assertEq(x.left()[c], 0); } vm.prank(ann); vm.expectRevert(XModel.SoldOut.selector); x.pay(1, P, 10, none);
    }
    function test_the_last_chests_cost_their_share() public { take(bob, 1); take(bob, 2); take(bob, 3); for (uint256 i; i < 49; ++i) pay(ann, 4); pay(ann, 3); assertEq(x.sold(), 995); uint256 b = coin.balanceOf(bob); vm.expectEmit(address(x)); emit XModel.Paid(bob, 50, 2, 2 * P / 5, Drand.roundAfter(block.timestamp, 9)); pay(bob, 4); assertEq(b - coin.balanceOf(bob), 2 * P / 5); assertEq(x.sold(), 997); vm.prank(ann); vm.expectRevert(XModel.SoldOut.selector); x.pay(1, P, 10, none); }
    function test_price_of_a_legendary() public {
        vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotYours.selector, 0)); x.priceLegendary(3 ether); vm.startPrank(boss); vm.expectRevert(XModel.BadAmount.selector); x.priceLegendary(L - 1); vm.expectEmit(address(x)); emit XModel.Legendary(5 ether); x.priceLegendary(5 ether); vm.stopPrank(); assertEq(x.legendary(), 5 ether); assertEq(x.LEAST(), L);
        vm.prank(bob); vm.expectRevert(XModel.PriceMoved.selector); x.takeLegendary{value: L}(1, none); vm.prank(bob); x.takeLegendary{value: 5 ether}(1, none); assertEq(house.balance, 5 ether); vm.prank(boss); x.priceLegendary(L); take(bob, 2);
    }
    function test_a_treasury_that_refuses_sells_nothing() public { vm.etch(house, address(new Refuses()).code); vm.prank(bob); vm.expectRevert(XModel.NotPaid.selector); x.takeLegendary{value: L}(1, none); assertEq(x.left()[4], 10); vm.etch(house, address(new Again(x)).code); vm.prank(bob); vm.expectRevert(XModel.NotPaid.selector); x.takeLegendary{value: L}(1, none); }
    function test_a_bought_one_is_like_any_other() public { take(bob, 6); uint256[] memory one = new uint256[](1); one[0] = 6; vm.startPrank(bob); x.stake(one); x.unstake(one); x.sell(6, 1 ether); vm.stopPrank(); vm.prank(ann); x.buy{value: 1 ether}(6); assertEq(x.ownerOf(6), ann); assertEq(x.tokenURI(6), "https://offmodel.si/x/6"); vm.prank(ann); vm.expectRevert(abi.encodeWithSelector(XModel.NotForSale.selector, 6)); x.takeLegendary{value: L}(6, none); }
    /// what lib/xmodel.js allows: 300,000 and 100,000 for each chest it opens on the way
    function test_a_payer_names_the_odds_he_agreed_to() public {
        take(bob, 1); uint256 had = coin.balanceOf(ann); vm.prank(ann); vm.expectRevert(XModel.OddsMoved.selector); x.pay(1, P, 0, none); assertEq(coin.balanceOf(ann), had); assertEq(x.sold(), 0);
        vm.prank(ann); x.pay(1, P, 1, none); assertEq(x.sold(), 5); assertEq(had - coin.balanceOf(ann), P); // the one he knew of is no surprise
    }
    function test_gas_of_a_direct_buy() public { vm.cool(address(x)); uint256 g = gasleft(); take(bob, 10); uint256 u = g - gasleft(); emit log_named_uint("take a Legendary", u); assertLt(u, 250_000); pay(ann, 4); pass(12); vm.cool(address(x)); g = gasleft(); uint256 id = 1; take(bob, id); u = g - gasleft(); emit log_named_uint("take one, with 20 chests", u); assertLt(u, 2_200_000); }
    /// the limits src and lib use: 2,400,000 for paying (20 older chests and 2 signatures on the way), 100,000 a chest for opening
    function test_gas() public { for (uint256 i; i < 4; ++i) { address w = address(uint160(1000 + i)); coin.transfer(w, P); vm.startPrank(w); coin.approve(address(x), P); x.pay(1, P, 10, none); vm.stopPrank(); } pass(12); vm.cool(address(x)); uint256 g = gasleft(); pay(bob, 4); uint256 used = g - gasleft(); emit log_named_uint("pay, with 20 older chests", used); assertLt(used + 2 * 160_000, 2_300_000); pass(12); vm.cool(address(x)); g = gasleft(); x.open(20, none); used = g - gasleft(); emit log_named_uint("open 20", used); assertLt(used, 20 * 95_000); }
}
