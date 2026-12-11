/**
 * Security Rules Specification & Verification Matrix for PetOo Firestore
 * Covers the Eight Pillars & Dirty Dozen adversarial test cases.
 * Note: Automated execution requires Firebase Emulator Suite (`@firebase/rules-unit-testing`).
 */

export interface RulesTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'owner' | 'otherUser' | 'admin';
  expected: 'allow' | 'deny';
  description: string;
}

export const PETOO_RULES_TEST_MATRIX: RulesTestCase[] = [
  {
    id: 'anon-deny-users-read',
    collection: '/users/{userId}',
    operation: 'get',
    actor: 'anonymous',
    expected: 'deny',
    description: 'Anonymous users cannot read private user profiles.',
  },
  {
    id: 'owner-deny-admin-self-assign',
    collection: '/users/{userId}',
    operation: 'create',
    actor: 'owner',
    expected: 'deny',
    description: 'Authenticated user cannot self-assign role="admin" during registration.',
  },
  {
    id: 'owner-deny-role-escalation-update',
    collection: '/users/{userId}',
    operation: 'update',
    actor: 'owner',
    expected: 'deny',
    description: 'Authenticated user cannot update their own role or accountStatus.',
  },
  {
    id: 'other-deny-user-list',
    collection: '/users',
    operation: 'list',
    actor: 'owner',
    expected: 'deny',
    description: 'Non-admin user cannot list /users PII collection.',
  },
  {
    id: 'admin-allow-user-role-update',
    collection: '/users/{userId}',
    operation: 'update',
    actor: 'admin',
    expected: 'allow',
    description: 'Verified admin can update target user role and accountStatus.',
  },
  {
    id: 'vet-deny-self-verify',
    collection: '/veterinarians/{vetId}',
    operation: 'update',
    actor: 'owner',
    expected: 'deny',
    description: 'Veterinarian cannot change verificationStatus to verified.',
  },
  {
    id: 'biz-deny-create-verified',
    collection: '/businesses/{bizId}',
    operation: 'create',
    actor: 'owner',
    expected: 'deny',
    description: 'Business owner cannot create profile with verificationStatus="verified".',
  },
  {
    id: 'owner-allow-own-pet-create',
    collection: '/pets/{petId}',
    operation: 'create',
    actor: 'owner',
    expected: 'allow',
    description: 'Verified user can create a pet owned by their auth.uid with valid schema.',
  },
  {
    id: 'other-deny-pet-read',
    collection: '/pets/{petId}',
    operation: 'get',
    actor: 'otherUser',
    expected: 'deny',
    description: 'Another user cannot read a pet they do not own.',
  },
  {
    id: 'other-deny-pet-photo-create',
    collection: '/pets/{petId}/photos/{photoId}',
    operation: 'create',
    actor: 'otherUser',
    expected: 'deny',
    description: 'Another user cannot attach photos to someone else’s pet.',
  },
  {
    id: 'owner-deny-cross-tenant-care-task',
    collection: '/careTasks/{taskId}',
    operation: 'create',
    actor: 'owner',
    expected: 'deny',
    description: 'User cannot create a care task pointing to a pet owned by someone else.',
  },
  {
    id: 'anon-allow-contact-inquiry-create',
    collection: '/contactInquiries/{inquiryId}',
    operation: 'create',
    actor: 'anonymous',
    expected: 'allow',
    description: 'Public visitor can submit a strictly validated contact inquiry.',
  },
  {
    id: 'owner-deny-contact-inquiry-list',
    collection: '/contactInquiries',
    operation: 'list',
    actor: 'owner',
    expected: 'deny',
    description: 'Non-admin users cannot read or list submitted contact inquiries.',
  },
];
