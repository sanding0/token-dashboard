// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract MyToken is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 100 ether;
    uint256 public constant FAUCET_COOLDOWN = 24 hours;

    mapping(address => uint256) public lastFaucetMintAt;

    error FaucetCooldownActive(address account, uint256 retryAfter);

    constructor() ERC20("MyToken", "MT") Ownable(msg.sender) {}

    /// @notice Owner mint with no per-address cooldown (dashboard / admin).
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    /// @notice Self-serve faucet: caller pays gas, mints a fixed amount to msg.sender.
    function faucetMint() external {
        address to = msg.sender;
        uint256 last = lastFaucetMintAt[to];
        if (last != 0 && block.timestamp < last + FAUCET_COOLDOWN) {
            revert FaucetCooldownActive(to, last + FAUCET_COOLDOWN - block.timestamp);
        }
        lastFaucetMintAt[to] = block.timestamp;
        _mint(to, FAUCET_AMOUNT);
    }
}
