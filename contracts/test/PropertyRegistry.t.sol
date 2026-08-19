// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {Test} from "forge-std/Test.sol";
import {PropertyRegistry} from "../src/PropertyRegistry.sol";

contract PropertyRegistryTest is Test {
    PropertyRegistry internal registry;

    address internal owner = makeAddr("owner");
    address internal buyer = makeAddr("buyer");
    address internal stranger = makeAddr("stranger");

    string internal constant LOCATION = "Av. Paulista, 1578, Sao Paulo, SP";
    uint256 internal constant PRICE = 7_500_000;

    event PropertyRegistered(uint256 indexed propertyId, address indexed owner, string propertyAddress, uint256 price);

    event OwnershipTransferred(uint256 indexed propertyId, address indexed from, address indexed to);

    function setUp() public {
        registry = new PropertyRegistry();
    }

    function _registerAs(address account, string memory location, uint256 price) internal returns (uint256 id) {
        vm.prank(account);
        id = registry.registerProperty(location, price);
    }

    function test_register_storesAddressOwnerPriceAndId() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        assertEq(id, 1);
        assertEq(registry.propertyCount(), 1);

        (string memory propertyAddress, address recordedOwner, uint256 recordedPrice) = registry.getProperty(id);
        assertEq(propertyAddress, LOCATION);
        assertEq(recordedOwner, owner);
        assertEq(recordedPrice, PRICE);
    }

    function test_register_assignsSequentialIds() public {
        uint256 first = _registerAs(owner, LOCATION, PRICE);
        uint256 second = _registerAs(buyer, "Rua Augusta, Rio de Janeiro, RJ", 1_200_000);

        assertEq(first, 1);
        assertEq(second, 2);
        assertEq(registry.propertyCount(), 2);

        (, address firstOwner,) = registry.getProperty(first);
        (, address secondOwner,) = registry.getProperty(second);
        assertEq(firstOwner, owner);
        assertEq(secondOwner, buyer);
    }

    function test_register_allowsZeroPrice() public {
        uint256 id = _registerAs(owner, LOCATION, 0);

        (,, uint256 recordedPrice) = registry.getProperty(id);
        assertEq(recordedPrice, 0);
    }

    function test_register_emitsPropertyRegistered() public {
        vm.expectEmit(true, true, false, true);
        emit PropertyRegistered(1, owner, LOCATION, PRICE);

        vm.prank(owner);
        registry.registerProperty(LOCATION, PRICE);
    }

    function test_register_revertsOnEmptyPropertyAddress() public {
        vm.prank(owner);
        vm.expectRevert(PropertyRegistry.EmptyPropertyAddress.selector);
        registry.registerProperty("", PRICE);
    }

    function test_getProperty_revertsForIdZero() public {
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.InvalidPropertyId.selector, 0));
        registry.getProperty(0);

        _registerAs(owner, LOCATION, PRICE);

        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.InvalidPropertyId.selector, 0));
        registry.getProperty(0);
    }

    function test_getProperty_revertsWhenUnregistered() public {
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.InvalidPropertyId.selector, 1));
        registry.getProperty(1);
    }

    function test_getProperty_revertsBeyondPropertyCount() public {
        _registerAs(owner, LOCATION, PRICE);

        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.InvalidPropertyId.selector, 2));
        registry.getProperty(2);
    }

    function test_transfer_updatesOwner() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        registry.transferOwnership(id, buyer);

        (, address recordedOwner,) = registry.getProperty(id);
        assertEq(recordedOwner, buyer);
        assertEq(registry.propertyCount(), 1);
    }

    function test_transfer_emitsOwnershipTransferred() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.expectEmit(true, true, true, true);
        emit OwnershipTransferred(id, owner, buyer);

        vm.prank(owner);
        registry.transferOwnership(id, buyer);
    }

    function test_transfer_revertsForNonOwner() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.NotPropertyOwner.selector, stranger, id));
        registry.transferOwnership(id, buyer);
    }

    function test_transfer_oldOwnerCannotTransferAgain() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        registry.transferOwnership(id, buyer);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.NotPropertyOwner.selector, owner, id));
        registry.transferOwnership(id, stranger);
    }

    function test_transfer_newOwnerCanTransfer() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        registry.transferOwnership(id, buyer);

        vm.prank(buyer);
        registry.transferOwnership(id, stranger);

        (, address recordedOwner,) = registry.getProperty(id);
        assertEq(recordedOwner, stranger);
    }

    function test_transfer_revertsOnZeroAddress() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        vm.expectRevert(PropertyRegistry.ZeroAddress.selector);
        registry.transferOwnership(id, address(0));
    }

    function test_transfer_revertsWhenNewOwnerIsCurrentOwner() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        vm.expectRevert(PropertyRegistry.NewOwnerIsCurrentOwner.selector);
        registry.transferOwnership(id, owner);
    }

    function test_transfer_revertsOnUnknownId() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.InvalidPropertyId.selector, 1));
        registry.transferOwnership(1, buyer);
    }

    function test_transfer_doesNotModifyAddressOrPrice() public {
        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(owner);
        registry.transferOwnership(id, buyer);

        (string memory propertyAddress, address recordedOwner, uint256 recordedPrice) = registry.getProperty(id);
        assertEq(propertyAddress, LOCATION);
        assertEq(recordedOwner, buyer);
        assertEq(recordedPrice, PRICE);
    }

    function testFuzz_nonOwnerCannotTransfer(address attacker) public {
        vm.assume(attacker != owner);
        vm.assume(attacker != address(0));

        uint256 id = _registerAs(owner, LOCATION, PRICE);

        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(PropertyRegistry.NotPropertyOwner.selector, attacker, id));
        registry.transferOwnership(id, buyer);
    }
}
