import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../..');

describe('Firebase Security Rules invariants', () => {
  const firestoreRules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8');

  it('firestore.rules never uses resource == null inside allow write / allow read, write', () => {
    expect(firestoreRules).not.toMatch(/allow\s+(?:read,\s*)?write\s*:[^;]*resource\s*==\s*null/s);
  });

  it('firestore.rules /users/{userId} restricts privileged role & subscription keys', () => {
    expect(firestoreRules).toContain('hasNoPrivilegedUserFields');
    expect(firestoreRules).toContain("'subscriptionTier'");
    expect(firestoreRules).toContain("'roles'");
  });

  it('storage.rules /contracts/{contractId} does not grant wildcard write by role alone', () => {
    const contractsBlockMatch = storageRules.match(/match \/contracts\/\{contractId\}\/\{\allPaths=\*\*\}\s*\{[\s\S]*?\n\s*\}/);
    expect(contractsBlockMatch).not.toBeNull();
    const block = contractsBlockMatch![0];
    expect(block).not.toContain("request.auth.token.role == 'landlord'");
    expect(block).not.toContain("request.auth.token.role == 'agent'");
  });
});
