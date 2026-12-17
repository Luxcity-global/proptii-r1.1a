import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const backendRoot = resolve(__dirname, '../..');
const repoRoot = resolve(backendRoot, '..');

function readBackend(relPath: string): string {
  return readFileSync(resolve(backendRoot, relPath), 'utf8');
}

function readRepo(relPath: string): string {
  return readFileSync(resolve(repoRoot, relPath), 'utf8');
}

describe('Backend & Repository Security Invariants', () => {
  it('forbids wildcard *.onrender.com CORS patterns in v2-backend and proptii-search', () => {
    const mainTs = readBackend('src/main.ts');
    const searchAppTs = readRepo('proptii-search/src/app.ts');

    expect(mainTs).not.toMatch(/\\\.onrender\\\.com/);
    expect(mainTs).not.toMatch(/\*\.onrender\.com/);
    expect(searchAppTs).not.toMatch(/\\\.onrender\\\.com/);
    expect(searchAppTs).not.toMatch(/\*\.onrender\.com/);
  });

  it('rejects JWT extraction from URL query strings in FirebaseAuthGuard', () => {
    const guardTs = readBackend('src/guards/firebase-auth.guard.ts');
    expect(guardTs).not.toContain('request.query?.token');
    expect(guardTs).not.toContain('request.query?.authorization');
    expect(guardTs).toContain('ALLOW_DEV_MOCK_AUTH');
  });

  it('does not contain hardcoded campaign secrets or hardcoded complimentary emails/domains', () => {
    const leadsTs = readBackend('src/leads/leads.service.ts');
    const compAccessBackend = readBackend('src/utils/complimentary-access.ts');
    const compAccessFrontend = readRepo('src/utils/complimentaryAccess.ts');

    expect(leadsTs).not.toContain('proptii-campaign-insecure-dev-secret');
    expect(compAccessBackend).not.toContain('boluoyin.work@gmail.com');
    expect(compAccessBackend).not.toContain('theluxcity.co.uk');
    expect(compAccessFrontend).not.toContain('boluoyin.work@gmail.com');
    expect(compAccessFrontend).not.toContain('theluxcity.co.uk');
  });

  it('protects Firestore users collection against client privilege tampering and has no catch-all rule', () => {
    const rules = readRepo('firestore.rules');
    expect(rules).not.toContain('match /{document=**}');
    expect(rules).toContain('hasNoPrivilegedUserFields');
    expect(rules).toMatch(/match \/users\/\{userId\}[\s\S]*allow delete: if isAdmin\(\);/);
  });

  it('locks down Firestore properties reads and agent invitations for client SDK', () => {
    const rules = readRepo('firestore.rules');
    const propertiesBlock = rules.match(/match \/properties\/\{propertyId\}\s*\{[^}]*\}/);
    expect(propertiesBlock).not.toBeNull();
    expect(propertiesBlock![0]).not.toMatch(/allow read:\s*if\s*true;/);
    expect(propertiesBlock![0]).toContain('isPublicProperty()');
    expect(propertiesBlock![0]).toContain('isPropertyManager()');
    expect(rules).toMatch(/match \/agent_landlord_invitations\/\{invitationId\}[\s\S]*allow read, write: if false;/);
  });

  it('enforces security response headers on proptii-search Express app and Firebase Hosting', () => {
    const searchAppTs = readRepo('proptii-search/src/app.ts');
    expect(searchAppTs).toContain("app.disable('x-powered-by')");
    expect(searchAppTs).toContain('Strict-Transport-Security');
    expect(searchAppTs).toContain('X-Content-Type-Options');
    expect(searchAppTs).toContain('X-Frame-Options');
    expect(searchAppTs).toContain('Content-Security-Policy');

    const firebaseJson = JSON.parse(readRepo('firebase.json'));
    const headerKeys = (firebaseJson.hosting?.headers?.[0]?.headers ?? []).map(
      (h: { key: string }) => h.key,
    );
    expect(headerKeys).toContain('Strict-Transport-Security');
    expect(headerKeys).toContain('X-Frame-Options');
    expect(headerKeys).toContain('X-Content-Type-Options');
    expect(headerKeys).toContain('Content-Security-Policy');
  });

  it('disallows dev mock tokens and localStorage auth_token writes on the frontend', () => {
    const msalTs = readRepo('src/services/msalAccessToken.ts');
    const securityMwTs = readRepo('src/middleware/SecurityMiddleware.ts');
    expect(msalTs).not.toContain("localStorage.setItem('auth_token'");
    expect(msalTs).not.toContain('localStorage.setItem("auth_token"');
    expect(securityMwTs).toContain('import.meta.env.DEV');
  });
});
