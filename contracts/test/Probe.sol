// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
import {Drand} from "../src/Drand.sol";
/// Never deployed: a node runs this constructor in a call, to show that the chain's own precompiles accept a real round.
contract Probe { constructor(uint64 r, uint256 x, uint256 y) { uint256 g = gasleft(); uint256 ok = Drand.valid(r, x, y) ? 1 : 0; g -= gasleft(); assembly { mstore(0, ok) mstore(32, g) mstore(64, timestamp()) return(0, 96) } } }
