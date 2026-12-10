# MedSupply AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Binding:** Every operator document in `facilityInventories`, `consumptionLogs`, `transferProposals`, `auditLogs`, and `seedSentinels` MUST bind `ownerId == request.auth.uid` on create and keep `ownerId` and `createdAt` immutable on update.
2. **Email Verification Gate:** Standard authenticated writes require `request.auth.token.email_verified == true`.
3. **Strict Schema Enforcement:** Every write validates allowed and required keys (`hasAll` + `hasOnly`), field types, string `.size()` limits, ID regex (`^[a-zA-Z0-9_\-]+$`), and non-negative numeric invariants (`totalUnits >= 0`, `quantity > 0`).
4. **Terminal State Locking:** Once a `transferProposals` document moves out of `Pending` into `Approved` or `Rejected`, non-admin users cannot mutate it further.
5. **Immutable Audit Trail:** `auditLogs` is strictly append-only (`update` and `delete` denied for all clients).
6. **Zero Self-Escalation:** `/admins/{adminUid}` denies all client writes.
7. **Query Enforcement:** All `list` operations check `resource.data.ownerId == request.auth.uid || isAdmin()`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Unauthenticated Write:** Create `/facilityInventories/inv_1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof:** Create `/facilityInventories/inv_1` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing:** Create `/transferProposals/tr_1` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection:** Create `/facilityInventories/inv_1` including extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Negative Stock Quantity:** Create `/facilityInventories/inv_1` with `totalUnits: -50` -> `PERMISSION_DENIED`.
6. **Zero/Negative Transfer Quantity:** Create `/transferProposals/tr_1` with `quantity: 0` -> `PERMISSION_DENIED`.
7. **Path ID Poisoning:** Create `/facilityInventories/invalid..id/slash` or 200-char ID -> `PERMISSION_DENIED`.
8. **String Size Exhaustion:** Update `reviewReason` on `/transferProposals/tr_1` with 2,000-character payload -> `PERMISSION_DENIED`.
9. **Terminal State Bypass:** Update `/transferProposals/tr_approved` from `Approved` back to `Pending` as non-admin -> `PERMISSION_DENIED`.
10. **Audit Log Tampering:** Update or delete `/auditLogs/aud_1` -> `PERMISSION_DENIED`.
11. **Admin Self-Escalation:** Write `/admins/{attackerUid}` with `{ role: "supply_director" }` -> `PERMISSION_DENIED`.
12. **Cross-Tenant List Scraping:** Query `/facilityInventories` without `ownerId == request.auth.uid` as non-admin -> `PERMISSION_DENIED`.
