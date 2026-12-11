# Heebaws Security Specification & Threat Model

## 1. Data Invariants
1. **Admin Authority**: Only verified users matching the bootstrapped admin email or registered in `/admins/{uid}` may modify products, rank rules, notices, global settings, settlements, or edit/reject purchases.
2. **Member Tree Isolation**: A member may only read/list member records and purchase records belonging to themselves (`ownerUid == request.auth.uid`) or their downline subtree (`request.auth.uid in resource.data.ancestorUids`), unless they are Admin.
3. **Immutable Creation Fields**: `createdAt` and `id` may never be altered on updates.
4. **Monotonic Non-Admin BV Updates**: Non-admin authenticated members may never decrease BV, alter `totalPaidIncome`, or lower `rankLevel`.
5. **Strict Schema Enforcement**: Every write requires `hasAll(...)` and `hasOnly(...)`, bounded string `.size()`, positive/non-negative numeric bounds, and `^[a-zA-Z0-9_\\-]+$` ID patterns.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Member Read**: Anonymous client attempts `list` on `/members`.
2. **Shadow Field Injection on Member**: Authenticated user injects `{ isAdmin: true, role: 'superadmin' }` into `/members/{id}`.
3. **Spoofed Unverified Admin**: Request with `email == 'vmswabeeh552@gmail.com'` and `email_verified == false` attempts to write `/products/{id}`.
4. **Cross-Tree PII Snooping**: Authenticated Member A attempts `get` on Member B outside their downline.
5. **Privilege Escalation on `/admins`**: Non-admin attempts `create` on `/admins/{uid}`.
6. **Non-Admin Product Price/BV Tampering**: Non-admin attempts to update `/products/{id}` BV from `500` to `50000`.
7. **Non-Admin Purchase Rejection/Tampering**: Non-admin attempts to `update` or `delete` `/purchases/{id}`.
8. **Negative BV Injection**: Client submits a purchase with `totalBv: -1000` or `quantity: 0`.
9. **Resource Poisoning (Oversized ID)**: Client sends a 500-character document ID containing invalid characters to `/members/{id}`.
10. **Self-Credited Payout Inflation**: Non-admin attempts to update `totalPaidIncome` on `/members/{id}`.
11. **Notice Board Defacement**: Non-admin attempts to `create` or `delete` `/notices/{id}`.
12. **Settlement Forgery**: Non-admin attempts to `create` a settlement record in `/settlements/{id}`.
