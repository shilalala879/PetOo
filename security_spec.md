# PetOo Firestore Security Specification

## Overview
PetOo stores multi-role companion animal care records, user account profiles, partner verification queues, and Smart Care Planner workflows in Cloud Firestore (`ai-studio-petoo-8ec47095-14de-40d3-82ef-9bbbde8f32c6`). Binary photo/PDF payloads remain stored outside Firestore via signed storage endpoints; Firestore stores only bounded metadata and signed URLs.

## Authentication & Authorization Model
- **Zero-Trust Identity**: `request.auth != null` is required on all authenticated collections. Ownership checks always compare against `request.auth.uid`.
- **Verified Email Enforcement**:
  - Admin elevation (`isAdmin()`) requires either a document in `/admins/{uid}` or `request.auth.token.email == 'nidhikumari8781@gmail.com' && request.auth.token.email_verified == true`.
  - Pet, Care Planner, Custom Species, and Custom Template data collections require `isEmailVerified()` (`request.auth.token.email_verified == true`), matching `ProtectedRoute.tsx`.
  - User account creation (`/users/{uid}`) and partner onboarding profile creation (`/veterinarians/{uid}`, `/businesses/{uid}`) allow signed-in users (`request.auth.uid == uid`) so email-signup verification flows work smoothly while locking `role` against self-escalation to `'admin'` and locking `verificationStatus` to `'pending'`.
- **Public Contact Inquiries (`/contactInquiries/{inquiryId}`)**:
  - Intentional public `create` access with strict schema, enum, string length, and timestamp validation so unauthenticated landing page visitors can submit inquiries.
  - `read`, `update`, and `delete` are strictly restricted to `isAdmin()` so visitor PII is never exposed.

## Data Invariants & Collection Rules

1. **`/users/{userId}`**:
   - PII isolated: `get` allowed for `isOwner(userId) || isAdmin()`, `list` allowed only for `isAdmin()`.
   - Self-create locked to `role in ['pet_owner', 'veterinarian', 'business_owner']` (unless `isAdmin()`) and `accountStatus == 'active'`, `firebaseUid == userId`, `createdAt == request.time`, `updatedAt == request.time`.
   - Self-update cannot change `firebaseUid`, `createdAt`, `role`, or `accountStatus` (only `isAdmin()` may modify `role` or `accountStatus`).

2. **`/admins/{userId}`**:
   - Read/create/delete restricted to `isAdmin()` only. Never writable by regular users.

3. **`/veterinarians/{vetId}` and `/businesses/{bizId}`**:
   - Document ID equals the owner's Firebase UID.
   - `get` allowed for owner or `isAdmin()`; `list` allowed only for `isAdmin()`.
   - Owner create sets `verificationStatus == 'pending'`, `verifiedAt == null`.
   - Owner update uses `affectedKeys().hasOnly(...)` and cannot modify `verificationStatus`, `verifiedAt`, `userId`/`ownerId`, or `createdAt`.
   - Admin update allows changing `verificationStatus` (`pending | verified | rejected`), `verifiedAt`, and `updatedAt`.

4. **`/species/{speciesSlug}`**:
   - Public `read` for active species directory; `create`/`update`/`delete` strictly `isAdmin()`.

5. **`/petSpecies/{speciesId}`**:
   - Scoped to `createdByFirebaseUid == request.auth.uid` with `isEmailVerified()`.
   - `defaultBreeds` bounded to `<= 20` items.

6. **`/pets/{petId}` + Subcollections (`/photos/{photoId}`, `/documents/{docId}`)**:
   - Owner-only `get`, `list`, `create`, `update`, `delete` verifying `ownerFirebaseUid == request.auth.uid` and `isEmailVerified()`.
   - Subcollections use Master Gate helper (`isPetOwner(petId)`) via `get(/databases/$(database)/documents/pets/$(petId)).data.ownerFirebaseUid == request.auth.uid` plus immutable `petId` and `ownerFirebaseUid`.

7. **Smart Care Planner (`/careSchedules`, `/careTasks`, `/careTaskCompletions`, `/careReminders`, `/careTemplates`)**:
   - Strictly scoped to `ownerFirebaseUid == request.auth.uid` with `isEmailVerified()`.
   - Create rules validate parent ownership with `exists()` + `get()`:
     - `careSchedules` and `careTasks` verify parent `/pets/{petId}` belongs to `request.auth.uid`.
     - `careTaskCompletions` and `careReminders` verify parent `/careTasks/{taskId}` belongs to `request.auth.uid`.
   - Update rules use `affectedKeys().hasOnly(...)` and preserve immutable `ownerFirebaseUid`, parent IDs, and `createdAt`.

8. **`/notifications/{notificationId}`**:
   - Scoped to `userId == request.auth.uid`. Users can mark their own notifications as read (`affectedKeys().hasOnly(['isRead', 'updatedAt'])`).

## "Dirty Dozen" Attack Payloads Tested in Review
1. **Unauthenticated read/write**: Rejected across all private collections; only `/species` (read), `/test/connection` (get), and `/contactInquiries` (validated create) permit unauthenticated access.
2. **Privilege escalation on `/users/{uid}`**: Self-assigning `role: 'admin'` on create or changing `role`/`accountStatus` on update is denied unless `isAdmin()`.
3. **Self-verification on `/veterinarians/{uid}` or `/businesses/{uid}`**: Creating with `verificationStatus: 'verified'` or updating `verificationStatus` as owner is denied.
4. **Cross-user access / IDOR**: Attempting to read, list, update, or delete another user's pets, photos, documents, tasks, schedules, reminders, completions, or notifications is denied.
5. **Orphan / cross-tenant relational link**: Creating a care task or schedule referencing another user's `petId`, or completion/reminder referencing another user's `taskId`, fails parent `get()` ownership verification.
6. **Mass assignment / schema pollution**: Unexpected keys (e.g., `isAdmin: true`, `extraField: 1`) fail `keys().hasOnly(...)`.
7. **Timestamp forgery**: Setting `createdAt` or `updatedAt` to past/future timestamps fails `== request.time`; mutating `createdAt` on update fails `== resource.data.createdAt`.
8. **Oversized strings / DoS**: Strings exceeding blueprint `maxLength` or lists exceeding `maxItems` are rejected by `.size()` checks.
9. **Path traversal / malformed document IDs**: IDs not matching `^[a-zA-Z0-9_-]+$` or exceeding 128 chars fail `isValidId()`.
10. **PII enumeration via `list` queries**: Listing `/users`, `/veterinarians`, `/businesses`, or `/contactInquiries` as non-admin is denied; listing `/pets` or `/careTasks` without matching `resource.data.ownerFirebaseUid == request.auth.uid` is denied.
