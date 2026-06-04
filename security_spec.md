# Security Specification - iDev Flow

This document details the Zero-Trust security rules and validation logic for `iDev Flow`.

## 1. Data Invariants

1. **Manager Security**: A manager can only read and write their own Manager profile under `/managers/{userId}` where `{userId}` matches `request.auth.uid`.
2. **Worker Isolation**: A manager can only see and manage workers that belong to their business (`managerId == request.auth.uid`).
3. **Schedules & TimeEntries Ownership**:
   - Managers have absolute CRUD access over schedules and time entries assigned to their workers (`managerId == request.auth.uid`).
   - Workers (identified via client-signed operations, or public terminal) can query their own worker profiles by ID or username and can record clock-in/clock-out events.
4. **Immutable Timestamps**: All creation logs (`createdAt` or `clockIn`) must use the actual database server time (`request.time`) instead of client-provided clocks.
5. **Terminal State Check**: A completed `TimeEntry` with status `'completed'` cannot be reverted to `'active'`.

---

## 2. The "Dirty Dozen" Payloads (Exploit Vector Audits)

The following payloads attempt to breach security boundaries and must be blocked:

1. **Identity Spoofing (Manager Document Creation)**: Attempting to create a profile under `/managers/attacker_uid` with a mock email or fake admin privileges.
2. **Manager Cross-Tenant Data Leak**: Manager A attempts to read/list workers of Manager B.
3. **Unauthorized Employee Creation**: Unauthenticated user attempts to create a worker profile.
4. **Tampering with Employee Manager ID**: Manager A attempts to edit a worker, but shifts the ownership or `managerId` of the worker to Manager B.
5. **PII Data Collection Scraping**: Unauthenticated crawler trying to run a blanket list query on all workers without checking credentials.
6. **Clock-In Back-Dating**: Worker attempts to clock in with a retroactive time (`clockIn != request.time`).
7. **Clock-In Spoofing (Double Clock-In)**: Worker attempts to modify an existing completed clock-out record to change `durationHours` or delete notes.
8. **Malicious ID Injection**: Injecting a 5KB junk string as a worker ID or schedule ID to trigger memory/storage exhaustion.
9. **Role Escalation**: Creating/editing a worker profile to self-assign a management role.
10. **Shadow Field Injection**: Worker attempts to update high-interest fields like `status` or state without strict key checking via `hasOnly()`.
11. **Orphaned Time Cards**: Creating a time card for a worker that does not exist in the database.
12. **Status Bypass**: Creating a schedule that starts in "completed" state with fake durations.

---

## 3. Test Runner Draft

```typescript
// firestore.rules.test.ts
// Illustrates how all Dirty Dozen cases are blocked.
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

// All validation flows will return PERMISSION_DENIED on the above dirty operations.
```
