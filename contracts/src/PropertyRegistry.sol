// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @title PropertyRegistry
/// @notice On-chain registry for real-estate listings in the REChain assessment app.
/// @dev Sequential property IDs start at 1. Off-chain Mongo `_id` values are not used as
///      on-chain IDs; the frontend maps listing `_id` → `propertyId` after registration.
contract PropertyRegistry {
    struct Property {
        string propertyAddress;
        address owner;
        uint256 price;
        bool exists;
    }

    mapping(uint256 => Property) private _properties;

    /// @notice Number of registered properties. The next ID is `propertyCount + 1`.
    uint256 public propertyCount;

    event PropertyRegistered(uint256 indexed propertyId, address indexed owner, string propertyAddress, uint256 price);

    event OwnershipTransferred(uint256 indexed propertyId, address indexed from, address indexed to);

    error EmptyPropertyAddress();
    error InvalidPropertyId(uint256 id);
    error NotPropertyOwner(address caller, uint256 id);
    error ZeroAddress();
    error NewOwnerIsCurrentOwner();

    /// @notice Register a property. Caller becomes the on-chain owner.
    /// @param _address Physical property address (street / city), not an Ethereum address.
    /// @param _price Listing price as a whole-number integer (same units as the off-chain record).
    /// @return propertyId Sequential ID assigned to this record, starting at 1.
    function registerProperty(string memory _address, uint256 _price) external returns (uint256 propertyId) {
        if (bytes(_address).length == 0) revert EmptyPropertyAddress();

        propertyId = ++propertyCount;

        _properties[propertyId] = Property({propertyAddress: _address, owner: msg.sender, price: _price, exists: true});

        emit PropertyRegistered(propertyId, msg.sender, _address, _price);
    }

    /// @notice Transfer on-chain ownership of a registered property.
    /// @dev Only the current owner may call. Zero address and same-owner transfers revert.
    /// @param _propertyId Sequential ID of the property to transfer.
    /// @param _newOwner Address that will become the owner. Must be non-zero and different from the current owner.
    function transferOwnership(uint256 _propertyId, address _newOwner) external {
        Property storage property = _getExisting(_propertyId);

        if (msg.sender != property.owner) {
            revert NotPropertyOwner(msg.sender, _propertyId);
        }
        if (_newOwner == address(0)) revert ZeroAddress();
        if (_newOwner == property.owner) revert NewOwnerIsCurrentOwner();

        address previousOwner = property.owner;
        property.owner = _newOwner;

        emit OwnershipTransferred(_propertyId, previousOwner, _newOwner);
    }

    /// @notice View a registered property. Reverts if the ID has not been assigned.
    /// @param _propertyId Sequential ID to look up.
    /// @return propertyAddress Physical listing address stored at registration.
    /// @return owner Current on-chain owner.
    /// @return price Listing price stored at registration.
    function getProperty(uint256 _propertyId)
        external
        view
        returns (string memory propertyAddress, address owner, uint256 price)
    {
        Property storage property = _getExisting(_propertyId);
        return (property.propertyAddress, property.owner, property.price);
    }

    function _getExisting(uint256 _propertyId) private view returns (Property storage property) {
        property = _properties[_propertyId];
        if (!property.exists) revert InvalidPropertyId(_propertyId);
    }
}
