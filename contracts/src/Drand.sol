// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title Checks a number from drand's "evmnet" beacon (chain 04f1e906…66ec8c3), a public source of randomness run by
/// many independent organisations. Every three seconds they sign the number of the round together. Nobody, not even they
/// one by one, knows a signature before its round, there is only one valid signature for each round, and old ones stay
/// available for good.
/// @dev BLS on BN254 with signatures in G1, message = keccak256(round), hashed to the curve as in RFC 9380
/// (expand_message_xmd with keccak-256, Shallue and van de Woestijne map).
library Drand {
    uint256 internal constant GENESIS = 1_727_521_075;
    uint256 internal constant PERIOD = 3;

    uint256 private constant P = 21888242871839275222246405745257275088696311157297823662689037894645226208583;
    // the beacon's public key, a point of G2, imaginary parts first
    uint256 private constant K0 = 0x07e1d1d335df83fa98462005690372c643340060d205306a9aa8106b6bd0b382;
    uint256 private constant K1 = 0x0557ec32c2ad488e4d4f6008f89a346f18492092ccc0d594610de2732c8b808f;
    uint256 private constant K2 = 0x0095685ae3a85ba243747b1b2f426049010f6b73a0cf1d389351d5aaaa1047f6;
    uint256 private constant K3 = 0x297d3a4f9749b33eb2d904c9d9ebf17224150ddd7abd7567a9bec6c74480ee0b;
    // the generator of G2 with its y turned around
    uint256 private constant G0 = 11559732032986387107991004021392285783925812861821192530917403151452391805634;
    uint256 private constant G1 = 10857046999023057135944570762232829481370756359578518086990519993285655852781;
    uint256 private constant G2 = P - 4082367875863433681332203403145435568316851327593401208105741076214120093531;
    uint256 private constant G3 = P - 8495653923123431417604973247489272438418190587263600148770280649306958101930;

    bytes private constant DST = "BLS_SIG_BN254G1_XMD:KECCAK-256_SVDW_RO_NUL_\x2b"; // its own length, 43, at the end
    uint256 private constant C2 = 0x183227397098d014dc2822db40c0ac2ecbc0b548b438e5469e10460b6c3e7ea3; // -1/2
    uint256 private constant C3 = 0x16789af3a83522eb353c98fc6b36d713d5d8d1cc5dffffffa; // sqrt(-12), the even one
    uint256 private constant C4 = 0x10216f7ba065e00de81ac1e7808072c9dd2b2385cd7b438469602eb24829a9bd; // -16/3

    /// @notice The first round that nobody can know yet `wait` seconds after `time`.
    function roundAfter(uint256 time, uint256 wait) internal pure returns (uint256) {
        return (time + wait - GENESIS + PERIOD - 1) / PERIOD + 1;
    }

    function timeOf(uint256 round) internal pure returns (uint256) {
        return GENESIS + (round - 1) * PERIOD;
    }

    /// @notice Whether (x, y) is the beacon's signature of this round.
    function valid(uint64 round, uint256 x, uint256 y) internal view returns (bool) {
        // a point off the curve would make the last step swallow all gas
        if (x >= P || y >= P || mulmod(y, y, P) != addmod(mulmod(mulmod(x, x, P), x, P), 3, P)) return false;
        (uint256 hx, uint256 hy) = hashToPoint(keccak256(abi.encodePacked(round)));
        uint256[12] memory input = [x, y, G0, G1, G2, G3, hx, hy, K0, K1, K2, K3];
        uint256[1] memory out;
        bool ok;
        assembly ("memory-safe") {
            ok := staticcall(gas(), 8, input, 384, out, 32)
            ok := and(ok, eq(returndatasize(), 32))
        }
        return ok && out[0] == 1;
    }

    function hashToPoint(bytes32 message) internal view returns (uint256, uint256) {
        bytes32 b0 = keccak256(abi.encodePacked(new bytes(136), message, uint16(96), uint8(0), DST));
        bytes32 b1 = keccak256(abi.encodePacked(b0, uint8(1), DST));
        bytes32 b2 = keccak256(abi.encodePacked(b0 ^ b1, uint8(2), DST));
        bytes32 b3 = keccak256(abi.encodePacked(b0 ^ b2, uint8(3), DST));
        uint256 u0 = addmod(mulmod(uint256(b1), 1 << 128, P), uint256(b2) >> 128, P);
        uint256 u1 = addmod(mulmod(uint256(b2) & type(uint128).max, addmod(type(uint256).max, 1, P), P), uint256(b3), P);
        (uint256 ax, uint256 ay) = _map(u0);
        (uint256 bx, uint256 by) = _map(u1);
        uint256[4] memory input = [ax, ay, bx, by];
        uint256[2] memory out;
        bool ok;
        assembly ("memory-safe") {
            ok := staticcall(gas(), 6, input, 128, out, 64)
        }
        require(ok, "curve");
        return (out[0], out[1]);
    }

    function _map(uint256 u) private view returns (uint256 x, uint256 y) {
        uint256 t1 = mulmod(mulmod(u, u, P), 4, P);
        uint256 t2 = addmod(1, t1, P);
        t1 = addmod(1, P - t1, P);
        uint256 t3 = _pow(mulmod(t1, t2, P), P - 2);
        uint256 t4 = mulmod(mulmod(mulmod(u, t1, P), t3, P), C3, P);
        bool square;
        x = addmod(C2, P - t4, P);
        (square, y) = _root(x);
        if (!square) {
            x = addmod(C2, t4, P);
            (square, y) = _root(x);
            if (!square) {
                x = mulmod(mulmod(t2, t2, P), t3, P);
                x = addmod(mulmod(mulmod(x, x, P), C4, P), 1, P);
                (square, y) = _root(x);
                require(square, "map");
            }
        }
        if (u & 1 != y & 1) y = P - y;
    }

    /// @dev The square root of x³ + 3, if it has one.
    function _root(uint256 x) private view returns (bool square, uint256 y) {
        uint256 g = addmod(mulmod(mulmod(x, x, P), x, P), 3, P);
        y = _pow(g, (P + 1) / 4);
        square = mulmod(y, y, P) == g;
    }

    function _pow(uint256 base, uint256 exponent) private view returns (uint256) {
        uint256[6] memory input = [32, 32, 32, base, exponent, P];
        uint256[1] memory out;
        bool ok;
        assembly ("memory-safe") {
            ok := staticcall(gas(), 5, input, 192, out, 32)
        }
        require(ok, "modexp");
        return out[0];
    }
}
