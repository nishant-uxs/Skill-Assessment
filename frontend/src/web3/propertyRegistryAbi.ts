/**
 * Immutable ABI copied from Foundry:
 * `forge inspect PropertyRegistry abi --json`
 * Do not hand-edit.
 */
export const propertyRegistryAbi = [
  {
    type: 'function',
    name: 'getProperty',
    inputs: [{ name: '_propertyId', type: 'uint256', internalType: 'uint256' }],
    outputs: [
      { name: 'propertyAddress', type: 'string', internalType: 'string' },
      { name: 'owner', type: 'address', internalType: 'address' },
      { name: 'price', type: 'uint256', internalType: 'uint256' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'propertyCount',
    inputs: [],
    outputs: [{ name: '', type: 'uint256', internalType: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'registerProperty',
    inputs: [
      { name: '_address', type: 'string', internalType: 'string' },
      { name: '_price', type: 'uint256', internalType: 'uint256' },
    ],
    outputs: [{ name: 'propertyId', type: 'uint256', internalType: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'transferOwnership',
    inputs: [
      { name: '_propertyId', type: 'uint256', internalType: 'uint256' },
      { name: '_newOwner', type: 'address', internalType: 'address' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'event',
    name: 'OwnershipTransferred',
    inputs: [
      { name: 'propertyId', type: 'uint256', indexed: true, internalType: 'uint256' },
      { name: 'from', type: 'address', indexed: true, internalType: 'address' },
      { name: 'to', type: 'address', indexed: true, internalType: 'address' },
    ],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'PropertyRegistered',
    inputs: [
      { name: 'propertyId', type: 'uint256', indexed: true, internalType: 'uint256' },
      { name: 'owner', type: 'address', indexed: true, internalType: 'address' },
      { name: 'propertyAddress', type: 'string', indexed: false, internalType: 'string' },
      { name: 'price', type: 'uint256', indexed: false, internalType: 'uint256' },
    ],
    anonymous: false,
  },
  { type: 'error', name: 'EmptyPropertyAddress', inputs: [] },
  {
    type: 'error',
    name: 'InvalidPropertyId',
    inputs: [{ name: 'id', type: 'uint256', internalType: 'uint256' }],
  },
  { type: 'error', name: 'NewOwnerIsCurrentOwner', inputs: [] },
  {
    type: 'error',
    name: 'NotPropertyOwner',
    inputs: [
      { name: 'caller', type: 'address', internalType: 'address' },
      { name: 'id', type: 'uint256', internalType: 'uint256' },
    ],
  },
  { type: 'error', name: 'ZeroAddress', inputs: [] },
] as const;
