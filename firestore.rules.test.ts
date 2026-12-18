/**
 * Security Rules Verification Spec for ChViet Dashboard V2
 * Validates the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface SecurityTestPayload {
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestPayload[] = [
  { name: 'Unauthenticated list on invoices', collection: 'invoices', operation: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email admin spoof', collection: 'stores', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-tenant PII read on customers', collection: 'customers', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped list query on inventory', collection: 'inventory', operation: 'list', expected: 'PERMISSION_DENIED' },
  {
    name: 'Identity spoofing ownerId on invoice create',
    collection: 'invoices',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'victim_uid', code: 'HD-999' },
  },
  {
    name: 'Shadow ghost field on inventory create',
    collection: 'inventory',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { isAdmin: true, imei: '356991000000001' },
  },
  {
    name: 'Immutable createdAt tampering on repair update',
    collection: 'repairs',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    name: 'Client-forged updatedAt timestamp',
    collection: 'cashbook',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { updatedAt: '2025-01-01T00:00:00Z' },
  },
  { name: 'Invalid document ID path poisoning', collection: 'inventory', operation: 'create', expected: 'PERMISSION_DENIED' },
  {
    name: 'Oversized issueDesc string (>300 chars)',
    collection: 'repairs',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { issueDesc: 'x'.repeat(301) },
  },
  {
    name: 'Terminal state reopening on returned repair',
    collection: 'repairs',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'repairing' },
  },
  {
    name: 'Unbounded branches array (>10 items)',
    collection: 'stores',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { branches: Array.from({ length: 12 }, (_, i) => `Branch ${i}`) },
  },
];
