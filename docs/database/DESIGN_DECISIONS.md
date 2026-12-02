# Phase 1.5 database architecture revision

## Status and scope

This is a design revision only. `schema.proposed.prisma` is a validated proposal. The original four Phase 1.5 documents are preserved under [`revision-backup/`](./revision-backup/). The active `packages/database/prisma/schema.prisma`, generated client, application code, migrations, and Neon database have not been changed or contacted.

The inspected manifests confirm Prisma 7.10.1, Express 5.1, and React/Vite. They do not currently declare Yjs, Hocuspocus, or Socket.IO. The document persistence design below targets the stated Yjs/Hocuspocus architecture, but no collaboration runtime or package integration was present to validate; no dependencies were added.

## Confirmed product decisions

1. **Predictions are individual.** Every eligible participant can make independent PASS/FAIL predictions for test cases in one submission's round. Predictions and score awards identify the participant/user, not just the round.
2. **Round lifecycle.** A round transitions through `OPEN`, `LOCKED`, `SCORED`, or `VOID`. Predictions cannot be changed after lock. Execution begins only after lock.
3. **No implicit awards.** A user without a finalized prediction submission receives no award. Eligible but non-submitting participants remain represented in the round but have no `ScoreAward`.
4. **Leaderboards are derived.** Global totals aggregate awards by `userId`; room totals aggregate the same awards through `PredictionRound.roomId`. No cached totals or leaderboard tables are proposed initially.
5. **No arbitrary scoring formula.** Awards retain a `scoringRuleVersion` and evaluation counts. Points formula, partial credit, rounding, incomplete execution, ties, and leaderboard time windows remain open.

## Proposed architecture decisions

### Prediction eligibility and lifecycle

- Eligibility is snapshotted when the round opens: every user with an active membership period in the submission's room at that instant gets one `PredictionParticipant`.
- Each participant row references the exact membership period that qualified the user and the round. The cohort is immutable after creation; later room joins do not enter the round. A member who leaves after opening remains eligible for that round. This is auditable but needs product confirmation.
- `submittedAt` is set only when the participant has finalized one prediction for every test case in that round's exact challenge version. Partial drafts can be stored while open but are not finalized or scoreable. If partial predictions should count, that is an explicit product decision still needed.
- `PredictionParticipant` is necessary: it records the frozen eligible cohort and membership provenance, distinguishes non-submitters from submitters, and gives awards an auditable recipient relationship.
- A `Prediction` has a participant, user, round, test case, challenge version, and predicted outcome. The unique key `(predictionRoundId, userId, testCaseId)` prevents duplicate predictions by the same participant while allowing all other participants to predict the same case.

### Lock, execution, and scoring transactions

1. **Open round:** In one PostgreSQL transaction, lock the room row, create the round for the immutable submission, read active membership periods, and insert a participant row per member. Membership mutations must take the same room lock (or use an equivalent serializable protocol), avoiding an eligibility race. Record `openedAt` and participant creation time.
2. **Save/finalize predictions:** In a transaction, lock the round and verify it is `OPEN`; validate each test case belongs to its challenge version; upsert or insert predictions; on finalization, verify complete case coverage and set `submittedAt`. Reject writes once the round is locked.
3. **Lock before execution:** In a transaction, lock the round, transition `OPEN` to `LOCKED`, set `lockedAt`, and freeze all predictions. The execution worker must not start a run until this transition commits.
4. **Score:** In one transaction, lock the round and selected attempt; require `LOCKED`, an eligible terminal attempt, and complete expected test results; compare each finalized participant's predictions with actual test results; insert one award per submitted participant; transition the round to `SCORED`. Participants with no finalized submission get no award. Persist the scoring rule version and counts. The transaction must be retry-safe.

Unique constraints prevent duplicate predictions and duplicate per-user awards. Composite foreign keys prevent scoring a round with an execution attempt for another submission. Prisma/PostgreSQL constraints do **not** by themselves ensure legal state transitions, complete prediction/result coverage, execution terminal status, or the scoring formula; these require the described transactions and may merit future database triggers.

### Challenge version publishing

- `ChallengeVersion.publishedAt IS NULL` identifies a draft. Setting it is a one-way publish operation; published content and test cases are immutable.
- `Challenge.currentPublishedVersionId` identifies the current published version. A composite FK requires the version to belong to that same challenge. A challenge with no published version has a null pointer.
- Publishing a new version creates a new draft version, validates it, then in one transaction sets its `publishedAt` and updates the challenge pointer. The previous version retains its publication timestamp and remains immutable, but is no longer current. Existing submissions keep their original version FK.
- Challenge archival uses `archivedAt`; no redundant `Challenge.status` or per-version `PUBLISHED/RETIRED` status is stored. Current-vs-historical is determined by the pointer; draft-vs-ever-published by `publishedAt`.
- The composite FK guarantees challenge ownership, but Prisma cannot enforce that the pointer targets a version whose `publishedAt` is non-null, or that published content is never edited. Application transactions must enforce these rules. For defense in depth, add a PostgreSQL trigger in the future migration to reject changes to published version/test-case content and reject a current pointer to an unpublished version.

### Referential integrity

- **Test-case ownership is database-enforced.** `TestCase` has a composite unique key `(id, challengeVersionId)`. `ExecutionAttempt` carries the version paired to its submission; `ExecutionTestResult` references both `(executionAttemptId, challengeVersionId)` and `(testCaseId, challengeVersionId)`. Likewise, `PredictionRound` carries the submission's room and challenge version; `Prediction` references both the matching round/version and test-case/version. These PostgreSQL FKs prevent an unrelated version's test case. They are represented in Prisma 7 and were schema-validated.
- **Award/attempt consistency is database-enforced.** `PredictionRound` has a unique `(id, submissionId)` key and `ExecutionAttempt` has `(id, submissionId)`. `ScoreAward` references both composite pairs using a shared `submissionId`; the database cannot pair a round and attempt from different submissions. A separate composite FK ties `userId` to the participant for that round.
- **Invitation target is enforced in the initial migration.** `invitedUserId` and `invitedEmail` are nullable in Prisma; the migration CHECK requires exactly one non-null target. Membership rows reference invitations by `(invitationId, roomId)`, enforcing room consistency. The invitation-acceptance transaction must verify a user-targeted invitation names the joining user or, for email-targeted invitations, that its normalized email matches the joining account.

  ```sql
  ALTER TABLE "RoomInvitation"
    ADD CONSTRAINT "RoomInvitation_exactly_one_target"
    CHECK (("invitedUserId" IS NOT NULL) <> ("invitedEmail" IS NOT NULL));
  ```

- **Membership periods and join source:** the application records a new row for each join period. The initial migration has a partial unique index (not expressible in Prisma's portable schema syntax) allowing no more than one active period, a CHECK requiring consistent status/end timestamps, and a CHECK prohibiting both `invitationId` and `joinCodeId` being set. Composite foreign keys require invitation/join-code room IDs to match the membership room.

  ```sql
  CREATE UNIQUE INDEX "RoomMembership_one_active_period"
    ON "RoomMembership" ("roomId", "userId")
    WHERE "status" = 'ACTIVE' AND "endedAt" IS NULL;
  ```

  The initial migration also adds this SQL CHECK to prevent active periods with an end time and inactive periods without one:

  ```sql
  ALTER TABLE "RoomMembership"
    ADD CONSTRAINT "RoomMembership_status_ended_at_consistent"
    CHECK (("status" = 'ACTIVE') = ("endedAt" IS NULL));
  ```

  Membership start/end timestamps and status transitions are additionally validated in the same transaction.

- **Challenge and document room consistency:** `ChallengeVersion` carries the parent challenge's `roomId`, with a composite FK to `(Challenge.id, Challenge.roomId)`. `CodeSubmission` references `(ChallengeVersion.id, ChallengeVersion.roomId)` and optionally `(RoomDocument.id, RoomDocument.roomId)`. This enforces that a submission's challenge version and source document belong to its declared room.

- **Range checks:** the initial migration constrains positive editor font/tab sizes, challenge version numbers, test-case positions, execution attempt numbers, and document update sequences. It constrains document/snapshot counters, score points, and prediction counts to non-negative values, and ensures correct predictions do not exceed evaluated predictions. Prisma schema validation does not model these PostgreSQL CHECK clauses.

- **Email and username normalization:** API services trim and lowercase email addresses and usernames before account creation and lookup, and normalize usernames on profile updates. The schema's ordinary unique indexes remain Prisma-managed; no duplicate `citext` or expression-index uniqueness mechanism is added. Direct database writers must follow the same canonicalization rule.

- **Foreign-key indexes:** the initial schema adds indexes for invitation senders, join-code creators, document languages, activity targets, challenge/version creators, submission documents/languages, and prediction users. Existing room-message author and other lookup indexes are retained.

### Yjs document persistence and recovery

- `RoomDocumentSnapshot` stores a complete encoded Yjs state, checksum, state vector, snapshot sequence, and the highest update sequence included.
- `RoomDocumentUpdate` stores append-only, checksummed Yjs update chunks between snapshots. A document-row lock serializes sequence allocation; the transaction appends updates and advances `lastUpdateSequence` atomically. Persisted chunks may combine Yjs updates to reduce row volume, but a chunk is considered durable only after its database transaction commits.
- Recovery loads the newest checksum-valid snapshot and applies all valid updates in ascending sequence order where `sequence > snapshot.updateSequence` through `lastUpdateSequence`. If there is no snapshot, replay begins from an empty Yjs document. A sequence gap or checksum/decode error stops recovery; do not silently serve partially recovered state.
- Snapshot creation captures a consistent document state and update high-water mark. Commit the checkpoint before pruning any update it covers. Keep at least the two most recent verified snapshots and all update rows after the older retained snapshot's watermark. If the newest checkpoint is corrupt, recover from the older retained checkpoint plus later updates.
- Prune older snapshots and update rows only after a newer checkpoint has been decoded and verified. Do not retain obsolete binary history indefinitely by default; exact age/size retention and backup policy remain to be decided. If both retained snapshots or required updates are corrupt, restore from an external backup/manual recovery process; this schema does not provide that backup.
- Hocuspocus/Yjs integration must persist at the durability boundary before claiming an update is durably saved. Socket.IO presence, cursors, and transient events remain ephemeral and are not written here.

### Deletion, archival, and privacy

- Rooms and challenges are archived (`archivedAt`), not routinely deleted. Restrictive FKs prevent hard-deleting rooms, challenges, published versions, submissions, attempts, or test cases once referenced by retained history.
- User removal is anonymization: mark `DELETED`, clear public identifiers/profile fields, revoke sessions/reset tokens, and preserve the stable user ID needed by history. Historical activity/message actor links may be set null on hard deletion; submissions, eligibility, and awards restrict hard deletion. Exact erasure and retention policy still needs legal/product approval.
- Cascades are limited to disposable one-to-one auth/preferences records. Historical records use `Restrict`; `SetNull` is reserved for optional actor attribution where retaining the event matters more than retaining the person link.
- Persisted source, output, message, activity details, invitation tokens, reset/session tokens, and Yjs bytes need explicit size/retention controls. Store token digests only and never log raw tokens, passwords, or connection strings.

## Other schema review decisions

- UUID primary keys and UTC `timestamptz(6)` timestamps are used consistently.
- Membership role is authoritative; `Room.createdById` is provenance. Owner transfer must leave at least one active owner, enforced transactionally.
- PostgreSQL CHECKs in the initial migration enforce invitation-target XOR, membership source/status consistency, positive range values, and nonnegative scoring/document metrics; Prisma validation does not prove these SQL-only constraints. Timestamp ordering and cross-row lifecycle rules remain transaction-level requirements.
- Session/reset credential records use hashed tokens. Room access codes and invitation links also store hashes only.
- Execution attempts are separate retry records; test results are immutable per attempt/test case. Output size/resource quotas remain application and execution-provider responsibilities.
- The proposal retains 25 focused models. It adds only `PredictionParticipant` (frozen eligibility/submission state) and `RoomDocumentUpdate` (replay after snapshots); no redundant leaderboard model/counter is added.

## Remaining product and operational questions

| Topic                     | Proposed default                                                                                   | Still needs a decision                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Eligibility               | Active membership at round creation, frozen for the round.                                         | Should a removed/left member remain eligible to submit after leaving?                             |
| Prediction submission     | Finalized only after predicting every case; no award for non-submitters.                           | Are partial predictions scoreable? What happens if a participant leaves before lock?              |
| Scoring                   | Versioned rule, one award per finalized participant.                                               | Formula, partial credit, rounding, void/failed execution handling, ties, and leaderboard windows. |
| Challenge ownership       | Room-scoped; creator is provenance; room membership controls access.                               | Are global templates or creator-level ownership/transfer needed?                                  |
| Publishing                | New immutable version and atomic current-pointer update.                                           | May a challenge be unpublished, and can publishing be scheduled?                                  |
| Room ownership            | Membership roles are authoritative.                                                                | Can there be multiple owners; what happens if the final owner is removed?                         |
| Invitation                | Exactly one user or email target; hashed link token; expiry/revocation.                            | Link audience, expiry duration, and resend/revocation UX.                                         |
| Join codes                | Reusable until expiry/revocation; rotation creates a new code.                                     | Single-use policy, capacity limits, brute-force/rate limits.                                      |
| Yjs durability            | Append-only update chunks, sequenced snapshots, retain two verified checkpoints.                   | Snapshot cadence, update chunk size, retention age/size, backup and recovery RPO/RTO.             |
| Data retention            | Archive product history; anonymize users.                                                          | Jurisdiction-specific deletion, message/source/output retention, and backup expiry.               |
| Database defense in depth | Initial migration contains CHECKs and membership partial index; publishing rules use transactions. | Which cross-row publishing rules also require database triggers?                                  |

No values for unresolved items should be inferred as product policy from this draft.
