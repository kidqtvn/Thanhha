# Security Specification — ChViet Dashboard V2

## 1. Data Invariants
1. Every document across `stores`, `inventory`, `invoices`, `repairs`, `contracts`, `cashbook`, and `customers` must belong to a verified authenticated user (`ownerId == request.auth.uid` and `request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
3. Document IDs must match `^[a-zA-Z0-9_\\-]+$` and have length `1..128` to prevent path poisoning.
4. All string fields enforce explicit `.size()` boundaries; all numeric amounts (`costPrice`, `sellPrice`, `totalAmount`, `paidAmount`, `debtAmount`, `partsCost`, `laborFee`, `totalCost`, `principalAmount`, `interestRate`, `termMonths`, `amount`, `totalSpent`, `debtBalance`) are non-negative (`>= 0`).
5. Bounded arrays (`StoreConfig.branches`) are capped at `size() <= 10` with element type & length validation.
6. Terminal statuses (`invoices.status == 'cancelled'`, `repairs.status == 'returned'`, `contracts.status == 'settled'`) prevent non-admin state modification after completion.
7. All `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid` so unowned data cannot be scraped.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/List**: Anonymous client attempts `getDocs(collection(db, 'invoices'))` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email: 'QUOCTHANH2502@gmail.com'` and `email_verified: false` attempts write -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read**: User B attempts `getDoc(doc(db, 'customers', userACustomerId))` -> `PERMISSION_DENIED`.
4. **Cross-Tenant List**: User B queries `collection(db, 'inventory')` without `where('ownerId', '==', uidB)` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: User A sets `ownerId: userB_uid` when creating an invoice -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: User A adds `{ isAdmin: true }` or `{ discountOverride: 999999 }` on `inventory` create -> `PERMISSION_DENIED` (`hasOnly` rejects).
7. **Immutable Field Tampering**: User A updates `createdAt` or `ownerId` on an existing `repairs` doc -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: User A supplies a backdated `updatedAt` timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
9. **ID Path Poisoning**: User A tries creating `/inventory/bad..id$%` or a 500-char ID -> `PERMISSION_DENIED` (`isValidId` rejects).
10. **Denial-of-Wallet Oversized String**: User A sends a 10,000-character `issueDesc` on `repairs` -> `PERMISSION_DENIED` (`.size() <= 300` rejects).
11. **Terminal State Re-opening**: Non-admin user tries to revert a `'returned'` repair ticket back to `'repairing'` -> `PERMISSION_DENIED`.
12. **Unbounded Array / Type Poisoning**: User A sends `branches: [1, 2, ... 15 items]` on `stores` -> `PERMISSION_DENIED`.
