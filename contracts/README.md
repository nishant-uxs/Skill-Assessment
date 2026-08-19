# PropertyRegistry

Foundry project for the Block Sherpa smart-contract assessment. Sequential on-chain IDs, no OpenZeppelin, no admin role.

**Live (Polygon Amoy):** [`0x1D03952E67Af75D4E0a57aaf3f3808f5544DAbe7`](https://amoy.polygonscan.com/address/0x1D03952E67Af75D4E0a57aaf3f3808f5544DAbe7)

```mermaid
flowchart LR
    R["registerProperty(location, price)"] --> S["propertyCount += 1<br/>id = propertyCount"]
    S --> T["properties[id] stored<br/>owner = msg.sender"]
    T --> E["emit PropertyRegistered"]
    X["transferOwnership(id, newOwner)"] --> Y["owner must be msg.sender"]
    Y --> Z["owner updated<br/>emit OwnershipTransferred"]
```


```bash
forge test
forge test --gas-report
```

## Why sequential IDs (not Mongo ObjectIds)

`registerProperty(string,uint256)` cannot accept an off-chain listing id. Mongo `_id` is a 24-character hex ObjectId, not a `uint256`. This contract assigns `1, 2, 3, …`. Mapping Mongo `_id` → `propertyId` belongs in the client (localStorage for this assessment). There is **no canonical on-chain Mongo-to-chain index**.

## Why registration is permissionless

The assessment does not define a registrar. Anyone may call `registerProperty`; `msg.sender` becomes owner. Spam and duplicate street strings are accepted limitations of that ABI.

## Why `registerProperty` returns `propertyId`

The written brief omits a return type. Returning the new id is for same-transaction callers and tests. Indexers and the frontend should still treat `PropertyRegistered` as the source of truth (return data is not in the transaction receipt).

## Why the physical address is a `string`

The spec stores a property address (street / city), not an Ethereum `address`. `bytes32` would truncate real listings. The parameter remains `string memory` to match the assessment snippet.

## Why `exists`

Unwritten mapping slots decode as empty string, `address(0)`, price `0`. IDs start at 1 and records are never deleted, so `id > 0 && id <= propertyCount` would also work. `exists` is packed with `owner` (no extra storage slot) and lets `_getExisting` reject id `0` and gaps without an extra `propertyCount` read on the happy path.

## Out of scope

No uniqueness key, no delete, no Ownable, no proxies, no token decimals. Price is the same integer the app already stores.
