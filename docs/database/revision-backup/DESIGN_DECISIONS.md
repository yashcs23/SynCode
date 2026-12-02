# Database design decisions and open questions

## Status and scope

These are proposals for Phase 1.5, not approvals or a production migration. `schema.proposed.prisma` is a design artifact. The active `packages/database/prisma/schema.prisma`, generated Prisma client, Neon database, backend, and frontend are intentionally unchanged.

## Proposed decisions

1. **PostgreSQL with Prisma 7.** The relational model targets the existing PostgreSQL/Neon setup and uses the installed Prisma 7 schema conventions. Production connection and migration configuration stay in the database package; credentials do not belong in this document or proposed schema.
2. **UUID identities and UTC instants.** Entities use UUID primary keys and `timestamptz(6)` timestamps. Service-layer validation is required for cross-row invariants that Prisma schema syntax does not express.
3. **Account removal preserves historical integrity.** An account is anonymized in place (`status = DELETED`, remove email/username/avatar/bio, set `deletedAt`) rather than deleting the user row. Credentials, sessions, and reset tokens should be removed/revoked during the same account-deletion workflow. This lets submissions, room membership and audit history keep stable references. Exact legal/content-retention behavior needs product and legal approval.
4. **Room role is authoritative.** Creator ID is provenance, not continuing ownership. `RoomMembership.role` controls permissions; transfers must atomically change roles while preserving at least one active owner.
5. **Current membership plus event history.** A unique `(roomId, userId)` membership is reactivated on rejoin rather than creating duplicate active memberships. `RoomActivity` records important transitions.
6. **Invitations and join codes are revocable credentials.** Persist only token digests; expire/revoke records instead of overwriting; never log raw tokens. Invitation targets and room authorization are validated by the backend.
7. **Collaborative document persistence is snapshot-based.** Persist document metadata and periodic binary snapshots rather than every keystroke/update. Realtime presence, cursors, typing, and short-lived updates stay in the realtime transport/cache. Snapshot cadence, CRDT encoding, compaction, and restore semantics remain unresolved.
8. **Challenge versions are immutable.** A published challenge version and its test cases cannot be edited in place. New requirements create a new version; each submission retains a foreign key to the version against which it was judged.
9. **Submission and execution are separate.** A `CodeSubmission` is immutable submitted source; each retry creates a numbered `ExecutionAttempt`; results are unique by attempt and test case. Application logic must verify all result/prediction test cases belong to the exact challenge version referenced by the submission.
10. **Predictions are bounded and scoring is idempotent.** One round per submission, one prediction per test case per round, and one award per round/attempt. Store the scoring-rule version and result counts. Compute leaderboard totals from `ScoreAward` initially; add a materialized/cached aggregate only after measured need and a clear rebuild strategy.
11. **Archive rather than cascade-delete product history.** Rooms/challenges are archived in normal operation. Cascade rules in the proposed schema apply to owned child records only when a parent is explicitly hard-deleted; they are not a retention policy.
12. **No speculative capacity or retention columns.** Room capacity, history retention periods, execution quotas, and leaderboard snapshot tables are excluded until product requirements define their behavior.

## Data integrity and application responsibilities

Prisma models and unique indexes express single-row and selected cross-row constraints. Before implementation, backend transaction boundaries should enforce:

- Every active room has at least one active `OWNER`; the owner-transfer operation cannot temporarily expose an ownerless room.
- An invitation has a target user or target email; only its intended/authorized recipient can redeem it.
- Only active, unexpired, non-revoked join codes/invitations can create or reactivate membership, and room visibility/permission policy is enforced.
- Membership invitation and join-code references are mutually exclusive; accepted invitation and membership updates commit atomically.
- `expiresAt`, timestamps, positive sequence/version/attempt/position values, editor preference ranges, and nonnegative execution/scoring metrics are valid.
- Snapshot sequence numbers are monotonic within a document; snapshot checksum matches the bytes.
- A published challenge version is immutable. Every test result and prediction belongs to the challenge version used by that submission.
- An attempt can be scored only after it reaches an eligible terminal status; round state, expected cases, one award, and points update atomically.
- Output, source-code, message, activity-detail, and snapshot sizes are bounded. Execution output and activity details must not become unbounded arbitrary data.
- Session/reset token digests are produced with an appropriate cryptographic construction; password hashes use a vetted adaptive password hashing algorithm. Secrets and raw credentials are never logged.

Some of these invariants may eventually need database check constraints or carefully designed transactions. They should not be treated as enforced by the current Prisma schema alone.

## Risks and open decisions for product/security review

| Topic | Current proposal | Decision needed before production |
|---|---|---|
| Room ownership | Roles in membership; creator is audit provenance. | Can a room have multiple owners? What happens on the final owner's account deletion? |
| Room access codes | Reusable hashed code, optional expiration, revocable by rotation. | Should codes be single-use, reusable, rate-limited, or capacity-limited? |
| Invitations | Target user/email, optional hashed redemption token, expiry. | Are invite links user-targeted, email-bound, or both? How long do they last? |
| Room capacity | Not stored. | Is there a hard membership cap and is it configurable? |
| Collaborative editing | Periodic binary snapshots. | Which collaboration/CRDT format, update protocol, snapshot interval and recovery/compaction policy? |
| Challenge scope and ownership | Challenges are room-scoped and versioned; creator ID records provenance. | Is a challenge owned by its room, its creator, or both? Are global/public templates required, and who may publish or transfer a challenge? |
| Prediction lifecycle | One prediction round per submission. | When does a round open/lock, can participants edit predictions, and how are incomplete rounds handled? |
| Scoring | One immutable award per round/attempt, rule version saved. | Exact points, partial-credit policy, tie handling, invalid-run behavior and leaderboard windows? |
| Execution provider | Store optional provider job ID and bounded result fields. | Supported runtimes, quotas, output retention, resource limits and provider-specific metadata? |
| Deletion/retention | Soft-delete user; archive rooms; retain history. | Legal jurisdiction, erasure obligations, message/source-code retention, and backup expiry? |
| Privacy | Activity details are allow-listed; private content remains room-scoped. | Who can see historical source, test output, chat, snapshots, and activity after leaving a room? |
| Database constraints | Cross-row rules enforced by transactions initially. | Which invariants need SQL constraints/triggers and how will migrations preserve them? |

No values for these open questions should be inferred as product policy from this draft.

## Query and scale notes

- Expected room feeds use `(roomId, createdAt)` indexes on activity and messages; membership lookups use room/user/status indexes.
- User and room leaderboards can initially aggregate `ScoreAward.points` joined through round, submission, and author. Add caching/materialization only with measured query evidence.
- Execution output and snapshots can grow rapidly. Define size limits, retention/cleanup, and observability before enabling large-scale writes.
- Invitations, join codes, sessions and reset tokens require expiry cleanup jobs; expired rows remain invalid even if cleanup has not run.
- Add indexes from observed query plans rather than indexing every field. Migration and backup/restore procedures should be tested before production use.
