// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {Script, console2} from "forge-std/Script.sol";
import {PropertyRegistry} from "../src/PropertyRegistry.sol";

/// @notice Deploys PropertyRegistry. No constructor arguments.
/// @dev PRIVATE_KEY is read from the environment (contracts/.env). Never log the key.
contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        console2.log("chainId", block.chainid);
        console2.log("deployer", deployer);

        vm.startBroadcast(deployerKey);
        PropertyRegistry registry = new PropertyRegistry();
        vm.stopBroadcast();

        console2.log("PropertyRegistry", address(registry));
    }
}
