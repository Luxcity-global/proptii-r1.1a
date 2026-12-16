# Agents domain (`src/agents`)

Agency-side endpoints for the `agent` role: agency onboarding persistence, live
dashboard summary, managing/importing landlords, inviting them to Proptii, and
creating or importing properties on their behalf.

## Layout

| File | Responsibility |
| --- | --- |
| `agents.controller.ts` | HTTP surface only — route/guard wiring, DTO binding, size-cap errors. No business logic. |
| `agents-landlords.service.ts` | Managed landlord records (`users` docs): list (with claimed-stub deduplication), agency-ownership check, link-or-invite, update/delete, bulk import with in-batch email dedupe. |
| `agent-invitations.service.ts` | Invitation lifecycle: token issue (SHA-256 stored, raw returned once), rate limiting (30/agent/hour), public validation, authenticated claim. |
| `agents-properties.service.ts` | Property writes/reads for client landlords: ownership + agency attribution stamping, row-level import validation, portfolio listing. |
| `dto/` | Request DTOs (`AddManagedLandlordDto`, `UpdateManagedLandlordDto`, `AgentInviteActionDto`, `AgentInvitationClaimDto`). |

## Endpoints (global `/api` prefix)

| Method & path | Guard | DTO / Query | Purpose |
| --- | --- | --- | --- |
| `GET /agents/dashboard-summary` | agent | — | Live counts: properties (rent/sale split), monthly rent book, vacant/occupied, clients, pending/upcoming viewings, unread alerts, safety attention, contracts awaiting action |
| `GET /agents/onboarding` | agent | — | Read server-persisted agency onboarding state |
| `PUT /agents/onboarding` | agent | `AgentOnboardingDto` | Save agency onboarding profile & mark `onboardingCompleted` |
| `GET /agents/landlords` | agent | — | List managed landlord records (`agencyId` / `managedByAgentId`) |
| `POST /agents/landlords` | agent | `AddManagedLandlordDto` | Link an existing account (refused when a rival agency manages it) or create an invited stub; owner classification fields accepted; invite email only when `sendInvite` is true |
| `PUT /agents/landlords/:landlordId` | agent | `UpdateManagedLandlordDto` | Update a managed landlord record |
| `DELETE /agents/landlords/:landlordId` | agent | — | Remove unclaimed stubs; unlink records backing real accounts (agency fields cleared, user doc preserved) |
| `POST /agents/landlords/import` | agent | `{ landlords: [...], sendEmails? }` | Bulk import (≤200 rows), per-row results; invite emails only when `sendEmails` is true |
| `POST /agents/landlords/:landlordId/invite` | agent | `AgentInviteActionDto` | Issue/reissue an invitation token |
| `GET /agents/properties` | agent | — | Agent's full managed portfolio |
| `GET /agents/landlords/:landlordId/properties` | agent | — | One managed landlord's portfolio |
| `POST /agents/landlords/:landlordId/properties` | agent | `CreatePropertyDto` | Add one property for that landlord |
| `POST /agents/landlords/:landlordId/properties/import` | agent | `{ properties: [...] }` | Bulk import properties (≤500 rows) |
| `GET /agents/invitations/validate` | public | `?token=...` | Token validation (SHA-256 hash lookup) |
| `POST /agents/invitations/claim` | bearer | `AgentInvitationClaimDto` | Landlord claims an invite |

## Shared Endpoints Extended for Agent Portal

These existing endpoints outside `src/agents` were also updated to support the
agent portal flow:

- `PUT /api/user/company-profile` (`CompanyProfileDto`, agent/landlord/homeowner roles) — validates agency
  fields (`operatingTrack`, `redressScheme`/`redressNumber`, `cmpProvider`/`cmpNumber`, `amlNumber`,
  `companyNumber`, `branchCity`, fee percentages) and sets `onboardingCompleted: true`.
- `GET /api/auth/me` & `GET /api/users/me` — expose `onboardingCompleted`,
  `companyName`, and `operatingTrack` from `users/{uid}`.
- `GET /api/landlords/check` — returns the minimal public projection
  `{ exists, id, role }` used for role-aware viewing notification links; never the full user document.
- `POST /api/clients/landlords` & `GET /api/clients/landlords/:id` — agent
  creation delegates email records to `AgentsLandlordsService.addManagedLandlord`
  and `GET /:id` enforces agency ownership for `agent` callers.
- `POST /api/native-properties` & `GET /api/native-properties/:id/ready-to-publish`
  — supports optional managed `landlordId` for `agent` callers and authorizes
  managing agents on readiness checks.
- `POST /api/viewing-requests` & `GET/PUT /api/viewing-requests` — resolves and
  stamps `agentId`/`agencyId`/`createdByAgentId` from `properties/{propertyId}` so
  viewings on managed landlord stock appear in the agent queue.

## Data model

- **Agency onboarding profile** — stored on `users/{agentUid}` via
  `companyProfile`, top-level `companyName`, `logo`, `operatingTrack`
  (`rent` | `sale` | `both`), `onboardingCompleted`, and `onboardingCompletedAt`.
- **Landlord stub** — `users/{landlord_<ts>_<rand>}` with `role: landlord`,
  `status: invited`, `agencyId`/`managedByAgentId` = agent uid. Existing accounts
  with the same email are linked instead (`status: linked`). Claimed stubs
  (`status: claimed` with `authUid`) are deduplicated against the linked auth
  user doc in `listManagedLandlords()`.
- **Invitation** — `agent_landlord_invitations/{agent_inv_*}` with `tokenHash`
  (never the raw token), landlord/agent metadata, 7-day expiry and status.
- **Property** — created through `NativePropertiesService`, stamped with
  `userId`/`landlordId` = landlord record id, `ownerEmail`/`landlordEmail` =
  landlord email, and `agentId`/`agencyId`/`createdByAgentId`/`createdByAgentEmail`
  = agent identity.

## Authorization flow

1. Agent identity comes from `FirebaseAuthGuard`; `RolesGuard` restricts every
   agent route to role `agent`.
2. Every landlord-scoped route resolves the record through
   `AgentsLandlordsService.getManagedLandlord`, which enforces
   `agencyId`/`managedByAgentId` ownership before anything else runs.
3. Property documents authorize later writes through the shared
   `isPropertyAuthorized` helper and `isPropertyOwner`: the landlord matches by
   email/id after claiming the invite; the agent matches via the agency
   attribution fields.
4. Claims reject tenant-role users (same profile-switch rule as `/auth/role`)
   and accounts whose email differs from the invited one.
