// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Drand} from "../src/Drand.sol";

/// Real signatures, read from api.drand.sh on 30 December 2026.
contract DrandTest is Test {
    function check(uint64 r, uint256 x, uint256 y) public view returns (bool) { return Drand.valid(r, x, y); }
    function test_real_rounds() public {
        assertTrue(check(1, 0x11f812d738a36b2210dc88c2d635ad8039588205f42445d6de09e6530165c346, 0x2a23aca348c84badcf8df5321ac24577b7963d5b0d780bc4626baedb45cde373));
        assertTrue(check(1000, 0x06fd5996329504d3a56b482d9222bf7205857d0a9559ddd216ca31a286f6a8cc, 0x0a120f021aac2f13553fb164f62bc3a5ca32c76dea88a777b39bcf3cac5fdbd6));
        uint256 g = gasleft(); assertTrue(check(12345678, 0x1f82751a21ca166dcc2c804ddd5846cb5f0f8f4ded7e93a8ec9b34cdc885d99a, 0x26353f2dbf384155cc898695316de8ce942f167a0faf3906ca066ebc7200aa86)); emit log_named_uint("gas", g - gasleft());
        assertTrue(check(23703617, 0x2f8c250ff2387d4fbc13f7efa5f44002dbab36db8f65079eb60cadc63337c571, 0x1d8609435be9c59554f30ec014c76b4a0a4c4e645dddb8da26d9e482caeedda1));
    }
    uint256 constant P = 21888242871839275222246405745257275088696311157297823662689037894645226208583;
    function testFuzz_only_the_real_one(uint64 r, uint256 x, uint256 y) public view {
        uint256 sx = 0x06fd5996329504d3a56b482d9222bf7205857d0a9559ddd216ca31a286f6a8cc; uint256 sy = 0x0a120f021aac2f13553fb164f62bc3a5ca32c76dea88a777b39bcf3cac5fdbd6;
        assertEq(check(r, sx, sy), r == 1000); if (x != sx || y != sy) assertFalse(check(1000, x, y));
    }
    function test_look_alikes() public view {
        uint256 sx = 0x06fd5996329504d3a56b482d9222bf7205857d0a9559ddd216ca31a286f6a8cc; uint256 sy = 0x0a120f021aac2f13553fb164f62bc3a5ca32c76dea88a777b39bcf3cac5fdbd6;
        assertFalse(check(1000, sx, P - sy)); assertFalse(check(1000, sx + P, sy)); assertFalse(check(1000, sx, sy + P)); assertFalse(check(1000, 0, 0)); assertFalse(check(1001, sx, sy)); assertFalse(check(1000, 1, 2));
    }
    function testFuzz_round_is_always_in_the_future(uint32 t) public pure { uint256 now_ = Drand.GENESIS + t; uint256 at = Drand.timeOf(Drand.roundAfter(now_, 9)); assertGe(at, now_ + 9); assertLt(at, now_ + 12); }
}
