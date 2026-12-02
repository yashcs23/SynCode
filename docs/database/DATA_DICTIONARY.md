# Proposed data dictionary

This dictionary describes `schema.proposed.prisma` only; it is not the active database schema. Unless noted, IDs are UUIDs, timestamps use PostgreSQL `timestamptz(6)` UTC instants, and fields are non-null. `PK` = primary key, `FK` = foreign key, `UK` = unique. Prisma `Json` maps to PostgreSQL `jsonb`; `Bytes` maps to `bytea`. `createdAt` defaults to `now()`, and `updatedAt` uses Prisma's `@updatedAt`.

## Identity and preferences

### `User`

| Field                    | Type / constraints             | Purpose                                                   |
| ------------------------ | ------------------------------ | --------------------------------------------------------- |
| `id`                     | UUID, PK                       | Stable user identity.                                     |
| `email`                  | varchar(320), nullable, UK     | Normalized login/contact email; cleared on anonymization. |
| `username`               | varchar(32), nullable, UK      | Public handle; cleared on anonymization.                  |
| `displayName`            | varchar(80)                    | Display label.                                            |
| `avatarUrl`              | varchar(2048), nullable        | Profile image URL.                                        |
| `bio`                    | varchar(500), nullable         | Short profile description.                                |
| `status`                 | `UserStatus`, default `ACTIVE` | Account lifecycle state.                                  |
| `deletedAt`              | timestamptz, nullable          | Soft-deletion/anonymization instant.                      |
| `createdAt`, `updatedAt` | timestamptz                    | Account lifecycle timestamps.                             |

### `PasswordCredential`

`userId` UUID PK/FK to `User`; `passwordHash` varchar(255); `passwordUpdatedAt`, `createdAt`, `updatedAt` timestamps. One optional credential per user. Passwords must be stored as vetted adaptive hashes, never plaintext. User deletion cascades to credentials.

### `UserSession`

`id` UUID PK; `userId` UUID FK; `tokenHash` char(64) UK; `expiresAt` required; `revokedAt`, `lastSeenAt` nullable; `createdAt` required. Index `(userId, expiresAt)`. Store only a cryptographic digest of an opaque token. User deletion cascades to sessions.

### `PasswordResetToken`

`id` UUID PK; `userId` UUID FK; `tokenHash` char(64) UK; `expiresAt` required; `consumedAt` nullable; `createdAt` required. Index `(userId, expiresAt)`. Store only a digest of a single-use token. User deletion cascades to reset tokens.

### `UserPreference`

`userId` UUID PK/FK; `theme` `ThemePreference`, default `SYSTEM`; `editorFontSize` integer default 14; `editorTabSize` integer default 2; `editorLineNumbers` Boolean default true; `notifyRoomInvitations` and `notifyChallengeUpdates` Boolean default true; `notifyProductUpdates` Boolean default false; `createdAt`, `updatedAt` timestamps. One preference row per user; user deletion cascades. The initial migration checks both font and tab size are positive; API validation also bounds accepted values.

## Rooms and collaboration

### `Room`

`id` UUID PK; `name` varchar(80); optional `description` varchar(500); `visibility` `RoomVisibility`, default `PRIVATE`; `createdById` UUID FK; `createdAt`, `updatedAt`; optional `archivedAt`. Indexes `(archivedAt, createdAt)`, `(createdById, createdAt)`, `(visibility, archivedAt)`. No separate room status duplicates archival state: null `archivedAt` means active. Room deletion is restricted by retained children.

### `RoomMembership`

`id` UUID PK; `roomId`, `userId` UUID FKs; `role` `MembershipRole`, default `MEMBER`; `status` `MembershipStatus`, default `ACTIVE`; optional `invitationId`; optional `joinCodeId`; `joinedAt` default now; optional `endedAt`. Composite FKs require invitation/join-code room IDs to match. Unique `(invitationId, roomId)` allows an invitation to create at most one membership. The invitation-acceptance transaction must verify that the invited user or normalized email matches the joining account. The initial migration CHECK prevents both join sources from being populated. Unique `(id, userId, roomId)` supports composite references from prediction eligibility; indexes `(roomId, status, joinedAt)`, `(userId, status, joinedAt)`, and `(joinCodeId, roomId)`. Each row represents one period; rejoining creates another row. The initial migration adds a partial unique index for one active period per room/user and a CHECK enforcing active status exactly when `endedAt` is null. User and room deletion are restricted.

### `RoomInvitation`

`id` UUID PK; `roomId`, `invitedById` UUID FKs; optional `invitedUserId` UUID FK; optional `invitedEmail` varchar(320); optional unique `tokenHash` char(64); `status` `InvitationStatus`, default `PENDING`; `expiresAt` required; optional `acceptedAt`, `revokedAt`; `createdAt`. Composite unique keys support membership source/room/recipient FKs. Indexes `(roomId, status, expiresAt)`, `(invitedUserId, status)`, `(invitedEmail, status)`, and `(invitedById)`. The initial migration CHECK enforces exactly one target. The raw invitation token is never stored. Deletion of its room, inviter, or user target is restricted.

### `RoomJoinCode`

`id` UUID PK; `roomId`, `createdById` UUID FKs; `tokenHash` char(64) UK; optional `expiresAt`, `revokedAt`; `createdAt`. Composite unique `(id, roomId)` supports membership room consistency. Indexes `(roomId, revokedAt, expiresAt)` and `(createdById)`. Store only a hash; rotation inserts a replacement and revokes the old record. Room and creator deletion are restricted.

### `RoomDocument`

`id` UUID PK; `roomId` UUID FK; `documentKey` varchar(80); `title` varchar(120); optional `languageId` UUID FK; `lastUpdateSequence` integer default 0; `createdAt`, `updatedAt`. Unique `(roomId, documentKey)` and `(id, roomId)`; indexes `(roomId, updatedAt)` and `(languageId)`. A migration CHECK keeps the sequence non-negative. Owns snapshots and persisted Yjs updates. Room and referenced language deletion are restricted.

### `RoomDocumentSnapshot`

`id` UUID PK; `documentId` UUID FK; `snapshotSequence`, `updateSequence` integers; `kind` `DocumentSnapshotKind`, default `CHECKPOINT`; `snapshotData` bytea; optional `stateVector` bytea; `checksum` char(64); optional `createdByUserId` UUID FK; `createdAt`. Unique `(documentId, snapshotSequence)`; index `(documentId, updateSequence)`. A migration CHECK keeps both sequence values non-negative. `updateSequence` is the highest persisted update incorporated in this complete Yjs state. Document deletion is restricted; deleting a user sets the optional actor FK to null.

### `RoomDocumentUpdate`

`id` UUID PK; `documentId` UUID FK; `sequence` integer; `updateData` bytea; `checksum` char(64); optional `createdByUserId` UUID FK; `createdAt`. Unique `(documentId, sequence)`; index `(documentId, createdAt)`. The migration CHECK requires a positive sequence. Append-only persisted Yjs update chunk between checkpoints. Document deletion is restricted; deleting a user sets the optional actor FK to null. Sequence allocation is serialized per document in a transaction.

### `RoomActivity`

`id` UUID PK; `roomId` UUID FK; optional `actorUserId`, `targetUserId` UUID FKs; `type` `RoomActivityType`; optional `details` jsonb; `createdAt`. Indexes `(roomId, createdAt)`, `(actorUserId, createdAt)`, and `(targetUserId, createdAt)`. `details` must be allow-listed and must not contain credentials. Room deletion is restricted; deleting actor/target users sets those optional FKs to null.

### `RoomMessage`

`id` UUID PK; `roomId` UUID FK; optional `authorUserId` UUID FK; optional `body` text; optional `editedAt`, `deletedAt`; `createdAt`, `updatedAt`. Indexes `(roomId, createdAt)` and `(authorUserId, createdAt)`. Nullable author/body allow tombstoning without retaining deleted profile/message data. Room deletion is restricted; deleting an author sets the optional FK to null.

### `ProgrammingLanguage`

`id` UUID PK; `key` varchar(40) UK; `displayName` varchar(80); optional `runtimeIdentifier` varchar(100); `isEnabled` Boolean default true; `createdAt`, `updatedAt`. Reference data for documents and submissions. Deletion is restricted while referenced.

## Challenges and execution

### `Challenge`

`id` UUID PK; `roomId`, `createdById` UUID FKs; optional `currentPublishedVersionId` UUID; `title` varchar(160); optional `archivedAt`; `createdAt`, `updatedAt`. Composite FK `(id, currentPublishedVersionId)` references `(challengeId, id)` on `ChallengeVersion`, ensuring the selected version belongs to this challenge. Unique `(id, currentPublishedVersionId)` supports that relation; indexes `(roomId, archivedAt, createdAt)` and `(createdById)`. Composite unique `(id, roomId)` is referenced by `ChallengeVersion` to preserve room ownership. Challenge/room deletion is restricted. No duplicate challenge publication status is stored.

### `ChallengeVersion`

`id` UUID PK; `challengeId`, `roomId` composite FK to the owning challenge; `version` integer; `statement` text; optional `starterCode` text; `createdById` UUID FK; optional `publishedAt`; `createdAt`. Unique `(challengeId, version)`, `(challengeId, id)`, and `(id, roomId)`; indexes `(challengeId, createdAt)` and `(createdById)`. A migration CHECK requires a positive version. Null `publishedAt` means draft; once set it is immutable. The challenge pointer identifies the current published version; previously published versions remain historical. Challenge, creator, and version deletion are restricted.

### `TestCase`

`id` UUID PK; `challengeVersionId` UUID FK; `position` integer; `input`, `expectedOutput` text; `isHidden` Boolean default false; `createdAt`. Unique `(challengeVersionId, position)` and `(id, challengeVersionId)`. A migration CHECK requires positive position. Composite key supports version-scoped FKs from predictions and execution results. Deletion is restricted while referenced.

### `CodeSubmission`

`id` UUID PK; `roomId`, `authorUserId`, `challengeVersionId`, `languageId` UUID FKs; optional `documentId` UUID FK; `sourceCode` text; `sourceHash` char(64); `createdAt`. Composite FKs require the challenge version and optional document to belong to the same room as the submission. Unique `(id, challengeVersionId)` and `(id, roomId, challengeVersionId)` support composite foreign keys; indexes `(roomId, createdAt)`, `(authorUserId, createdAt)`, `(challengeVersionId, createdAt)`, `(documentId)`, and `(languageId)`. The submission is an immutable source snapshot against one exact challenge version. All referenced parent deletions are restricted.

### `ExecutionAttempt`

`id` UUID PK; `submissionId`, `challengeVersionId` UUID; `attemptNumber` integer; optional unique `providerJobId` varchar(128); `status` `ExecutionStatus`, default `QUEUED`; optional `stdout`, `stderr`, `compileOutput` text; optional `exitCode`, `runTimeMs`, `memoryKb`; `createdAt`; optional `startedAt`, `finishedAt`. Composite FK `(submissionId, challengeVersionId)` references the same pair on `CodeSubmission`. Migration CHECKs require positive attempt number and non-negative optional runtime/memory metrics. Unique `(submissionId, attemptNumber)`, `(id, submissionId)`, `(id, challengeVersionId)`; index `(status, createdAt)`. Each retry is a distinct attempt; submission deletion is restricted.

### `ExecutionTestResult`

`id` UUID PK; `executionAttemptId`, `testCaseId`, `challengeVersionId` UUID FKs; `outcome` `TestOutcome`; optional `actualOutput`, `errorMessage` text; `createdAt`. Composite FKs require `(executionAttemptId, challengeVersionId)` to match an attempt and `(testCaseId, challengeVersionId)` to match a test case. Unique `(executionAttemptId, testCaseId)`; index `(testCaseId)`. Attempt and test-case deletion are restricted.

## Predictions, eligibility, and scoring

### `PredictionRound`

`id` UUID PK; `submissionId` UUID UK; `roomId`, `challengeVersionId` UUID FKs; `status` `PredictionRoundStatus`, default `OPEN`; `openedAt` default now; optional `lockedAt`, `scoredAt`, `voidedAt`. Composite FK `(submissionId, roomId, challengeVersionId)` references the same submission triple. Unique `(id, submissionId)`, `(id, roomId)`, `(id, challengeVersionId)`, `(submissionId, roomId, challengeVersionId)`; index `(roomId, status, openedAt)`. One round belongs to one submission; one submission has at most one round. The round status lifecycle is transactional.

### `PredictionParticipant`

`id` UUID PK; `predictionRoundId`, `userId`, `roomId`, `roomMembershipId` UUID FKs; optional `submittedAt`; `createdAt`. Unique `(predictionRoundId, userId)` freezes at most one eligibility record per user per round; unique `(id, predictionRoundId, userId)` supports prediction and award integrity; index `(userId, createdAt)`. Composite FKs require the membership period to have the same room and user as the participant and the round to have that room. The application creates rows for all users with active membership when the round opens. An absent `submittedAt` means no finalized prediction submission and is not scoreable.

### `Prediction`

`id` UUID PK; `predictionRoundId`, `participantId`, `userId`, `testCaseId`, `challengeVersionId` UUID FKs; `predictedOutcome` `PredictionOutcome`; `createdAt`. Composite FKs tie the user to their participant row, the test case to the round's challenge version, and the participant to the same round. Unique `(predictionRoundId, userId, testCaseId)` enforces one prediction per user/case/round; indexes `(participantId)`, `(testCaseId)`, and `(userId)`. Mutations are allowed only while the round is open; finalized submissions must cover all cases.

### `ScoreAward`

`id` UUID PK; `predictionRoundId`, `participantId`, `userId`, `submissionId`, `executionAttemptId` UUID FKs; `points`, `correctPredictionCount`, `evaluatedPredictionCount` integers; `scoringRuleVersion` varchar(40); `createdAt`. Composite FKs tie the award to its participant, its round/submission, and an attempt of the same submission. The initial migration checks that points/counts are non-negative and correct count does not exceed evaluated count. Unique `(predictionRoundId, userId)` prevents duplicate awards per participant/round; indexes `(userId, createdAt)` and `(predictionRoundId, userId)`. Only finalized participants receive an award. Point formula and partial-credit parameters are intentionally unspecified.

## Enums

| Enum                    | Values                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `UserStatus`            | `ACTIVE`, `SUSPENDED`, `DELETED`                                                                                                                                                                                                                       |
| `ThemePreference`       | `LIGHT`, `DARK`, `SYSTEM`                                                                                                                                                                                                                              |
| `MembershipRole`        | `OWNER`, `EDITOR`, `MEMBER`, `VIEWER`                                                                                                                                                                                                                  |
| `MembershipStatus`      | `ACTIVE`, `LEFT`, `REMOVED`                                                                                                                                                                                                                            |
| `RoomVisibility`        | `PRIVATE`, `LINK`                                                                                                                                                                                                                                      |
| `InvitationStatus`      | `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`                                                                                                                                                                                                            |
| `DocumentSnapshotKind`  | `CHECKPOINT`, `RESTORE`                                                                                                                                                                                                                                |
| `RoomActivityType`      | `ROOM_CREATED`, `ROOM_ARCHIVED`, `MEMBER_JOINED`, `MEMBER_LEFT`, `MEMBER_REMOVED`, `MEMBER_ROLE_CHANGED`, `INVITATION_CREATED`, `JOIN_CODE_ROTATED`, `DOCUMENT_SNAPSHOT_CREATED`, `CHALLENGE_CREATED`, `SUBMISSION_CREATED`, `PREDICTION_ROUND_SCORED` |
| `ExecutionStatus`       | `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`, `TIMED_OUT`, `CANCELLED`                                                                                                                                                                                   |
| `TestOutcome`           | `PASS`, `FAIL`, `ERROR`, `SKIPPED`                                                                                                                                                                                                                     |
| `PredictionRoundStatus` | `OPEN`, `LOCKED`, `SCORED`, `VOID`                                                                                                                                                                                                                     |
| `PredictionOutcome`     | `PASS`, `FAIL`                                                                                                                                                                                                                                         |

## Prisma relation fields and delete behavior

The scalar/FK sections above describe the stored keys. This table also names every Prisma relation field (including inverse navigation fields) so the documentation covers the complete Prisma model surface. `[]` is a collection; `?` is optional. Delete behavior is configured on the FK-owning relation; inverse fields have no separate FK action.

| Model                   | Relation field             | Prisma type → target      | Cardinality / FK delete behavior                                                     |
| ----------------------- | -------------------------- | ------------------------- | ------------------------------------------------------------------------------------ |
| `User`                  | `credential`               | `PasswordCredential?`     | Optional one-to-one; credential FK cascades on user deletion.                        |
| `User`                  | `sessions`                 | `UserSession[]`           | One-to-many; session FK cascades.                                                    |
| `User`                  | `passwordResetTokens`      | `PasswordResetToken[]`    | One-to-many; reset-token FK cascades.                                                |
| `User`                  | `preferences`              | `UserPreference?`         | Optional one-to-one; preference FK cascades.                                         |
| `User`                  | `createdRooms`             | `Room[]`                  | One-to-many; room creator FK restricts.                                              |
| `User`                  | `memberships`              | `RoomMembership[]`        | One-to-many; membership user FK restricts.                                           |
| `User`                  | `sentInvitations`          | `RoomInvitation[]`        | One-to-many; inviter FK restricts.                                                   |
| `User`                  | `receivedInvitations`      | `RoomInvitation[]`        | One-to-many; invited-user FK restricts.                                              |
| `User`                  | `createdJoinCodes`         | `RoomJoinCode[]`          | One-to-many; creator FK restricts.                                                   |
| `User`                  | `documentSnapshots`        | `RoomDocumentSnapshot[]`  | One-to-many; optional snapshot actor FK sets null.                                   |
| `User`                  | `documentUpdates`          | `RoomDocumentUpdate[]`    | One-to-many; optional update actor FK sets null.                                     |
| `User`                  | `roomActivities`           | `RoomActivity[]`          | One-to-many; optional activity actor FK sets null.                                   |
| `User`                  | `targetedRoomActivities`   | `RoomActivity[]`          | One-to-many; optional target-user FK sets null.                                      |
| `User`                  | `roomMessages`             | `RoomMessage[]`           | One-to-many; optional message author FK sets null.                                   |
| `User`                  | `createdChallenges`        | `Challenge[]`             | One-to-many; creator FK restricts.                                                   |
| `User`                  | `createdChallengeVersions` | `ChallengeVersion[]`      | One-to-many; creator FK restricts.                                                   |
| `User`                  | `submissions`              | `CodeSubmission[]`        | One-to-many; author FK restricts.                                                    |
| `User`                  | `eligiblePredictions`      | `PredictionParticipant[]` | One-to-many; participant user FK restricts.                                          |
| `User`                  | `predictions`              | `Prediction[]`            | One-to-many; prediction user FK restricts.                                           |
| `User`                  | `scoreAwards`              | `ScoreAward[]`            | One-to-many; recipient FK restricts.                                                 |
| `PasswordCredential`    | `user`                     | `User`                    | Required one-to-one; cascade from user.                                              |
| `UserSession`           | `user`                     | `User`                    | Required many-to-one; cascade from user.                                             |
| `PasswordResetToken`    | `user`                     | `User`                    | Required many-to-one; cascade from user.                                             |
| `UserPreference`        | `user`                     | `User`                    | Required one-to-one; cascade from user.                                              |
| `Room`                  | `createdBy`                | `User`                    | Required many-to-one; restrict.                                                      |
| `Room`                  | `memberships`              | `RoomMembership[]`        | One-to-many; room FK restricts.                                                      |
| `Room`                  | `invitations`              | `RoomInvitation[]`        | One-to-many; room FK restricts.                                                      |
| `Room`                  | `joinCodes`                | `RoomJoinCode[]`          | One-to-many; room FK restricts.                                                      |
| `Room`                  | `documents`                | `RoomDocument[]`          | One-to-many; room FK restricts.                                                      |
| `Room`                  | `activities`               | `RoomActivity[]`          | One-to-many; room FK restricts.                                                      |
| `Room`                  | `messages`                 | `RoomMessage[]`           | One-to-many; room FK restricts.                                                      |
| `Room`                  | `challenges`               | `Challenge[]`             | One-to-many; room FK restricts.                                                      |
| `Room`                  | `submissions`              | `CodeSubmission[]`        | One-to-many; room FK restricts.                                                      |
| `Room`                  | `predictionRounds`         | `PredictionRound[]`       | One-to-many; room FK restricts.                                                      |
| `RoomMembership`        | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomMembership`        | `user`                     | `User`                    | Required many-to-one; restrict.                                                      |
| `RoomMembership`        | `invitation`               | `RoomInvitation?`         | Optional one-to-one; restrict.                                                       |
| `RoomMembership`        | `joinCode`                 | `RoomJoinCode?`           | Optional many-to-one; restrict.                                                      |
| `RoomMembership`        | `predictionParticipants`   | `PredictionParticipant[]` | One-to-many; composite membership FK restricts.                                      |
| `RoomInvitation`        | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomInvitation`        | `invitedBy`                | `User`                    | Required many-to-one; restrict.                                                      |
| `RoomInvitation`        | `invitedUser`              | `User?`                   | Optional many-to-one; restrict.                                                      |
| `RoomInvitation`        | `membership`               | `RoomMembership?`         | Optional one-to-one inverse of `RoomMembership.invitation`; membership FK restricts. |
| `RoomJoinCode`          | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomJoinCode`          | `createdBy`                | `User`                    | Required many-to-one; restrict.                                                      |
| `RoomJoinCode`          | `memberships`              | `RoomMembership[]`        | One-to-many; membership FK restricts.                                                |
| `RoomDocument`          | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomDocument`          | `language`                 | `ProgrammingLanguage?`    | Optional many-to-one; restrict.                                                      |
| `RoomDocument`          | `snapshots`                | `RoomDocumentSnapshot[]`  | One-to-many; document FK restricts.                                                  |
| `RoomDocument`          | `updates`                  | `RoomDocumentUpdate[]`    | One-to-many; document FK restricts.                                                  |
| `RoomDocument`          | `submissions`              | `CodeSubmission[]`        | One-to-many; optional submission document FK restricts.                              |
| `RoomDocumentSnapshot`  | `document`                 | `RoomDocument`            | Required many-to-one; restrict.                                                      |
| `RoomDocumentSnapshot`  | `createdBy`                | `User?`                   | Optional many-to-one; set null.                                                      |
| `RoomDocumentUpdate`    | `document`                 | `RoomDocument`            | Required many-to-one; restrict.                                                      |
| `RoomDocumentUpdate`    | `createdBy`                | `User?`                   | Optional many-to-one; set null.                                                      |
| `RoomActivity`          | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomActivity`          | `actor`                    | `User?`                   | Optional many-to-one; set null.                                                      |
| `RoomActivity`          | `targetUser`               | `User?`                   | Optional many-to-one; set null.                                                      |
| `RoomMessage`           | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `RoomMessage`           | `author`                   | `User?`                   | Optional many-to-one; set null.                                                      |
| `ProgrammingLanguage`   | `documents`                | `RoomDocument[]`          | One-to-many inverse; optional document language FK restricts.                        |
| `ProgrammingLanguage`   | `submissions`              | `CodeSubmission[]`        | One-to-many inverse; submission language FK restricts.                               |
| `Challenge`             | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `Challenge`             | `createdBy`                | `User`                    | Required many-to-one; restrict.                                                      |
| `Challenge`             | `versions`                 | `ChallengeVersion[]`      | One-to-many; version challenge FK restricts.                                         |
| `Challenge`             | `currentPublishedVersion`  | `ChallengeVersion?`       | Optional one-to-one composite FK; restrict.                                          |
| `ChallengeVersion`      | `challenge`                | `Challenge`               | Required many-to-one; restrict.                                                      |
| `ChallengeVersion`      | `currentFor`               | `Challenge?`              | Optional one-to-one inverse of current published-version pointer.                    |
| `ChallengeVersion`      | `createdBy`                | `User`                    | Required many-to-one; restrict.                                                      |
| `ChallengeVersion`      | `testCases`                | `TestCase[]`              | One-to-many; test-case version FK restricts.                                         |
| `ChallengeVersion`      | `submissions`              | `CodeSubmission[]`        | One-to-many; submission version FK restricts.                                        |
| `TestCase`              | `challengeVersion`         | `ChallengeVersion`        | Required many-to-one; restrict.                                                      |
| `TestCase`              | `executionResults`         | `ExecutionTestResult[]`   | One-to-many; composite result FK restricts.                                          |
| `TestCase`              | `predictions`              | `Prediction[]`            | One-to-many; composite prediction FK restricts.                                      |
| `CodeSubmission`        | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `CodeSubmission`        | `author`                   | `User`                    | Required many-to-one; restrict.                                                      |
| `CodeSubmission`        | `challengeVersion`         | `ChallengeVersion`        | Required many-to-one; restrict.                                                      |
| `CodeSubmission`        | `document`                 | `RoomDocument?`           | Optional many-to-one; restrict.                                                      |
| `CodeSubmission`        | `language`                 | `ProgrammingLanguage`     | Required many-to-one; restrict.                                                      |
| `CodeSubmission`        | `executionAttempts`        | `ExecutionAttempt[]`      | One-to-many; attempt submission/version FK restricts.                                |
| `CodeSubmission`        | `predictionRound`          | `PredictionRound?`        | Optional one-to-one; composite submission FK restricts.                              |
| `ExecutionAttempt`      | `submission`               | `CodeSubmission`          | Required many-to-one composite submission/version FK; restrict.                      |
| `ExecutionAttempt`      | `testResults`              | `ExecutionTestResult[]`   | One-to-many; composite result FK restricts.                                          |
| `ExecutionAttempt`      | `scoreAwards`              | `ScoreAward[]`            | One-to-many; composite award FK restricts.                                           |
| `ExecutionTestResult`   | `executionAttempt`         | `ExecutionAttempt`        | Required many-to-one composite version FK; restrict.                                 |
| `ExecutionTestResult`   | `testCase`                 | `TestCase`                | Required many-to-one composite version FK; restrict.                                 |
| `PredictionRound`       | `submission`               | `CodeSubmission`          | Required one-to-one composite room/version FK; restrict.                             |
| `PredictionRound`       | `room`                     | `Room`                    | Required many-to-one; restrict.                                                      |
| `PredictionRound`       | `participants`             | `PredictionParticipant[]` | One-to-many; participant FK restricts.                                               |
| `PredictionRound`       | `predictions`              | `Prediction[]`            | One-to-many composite version FK; restrict.                                          |
| `PredictionRound`       | `scoreAwards`              | `ScoreAward[]`            | One-to-many composite submission FK; restrict.                                       |
| `PredictionParticipant` | `predictionRound`          | `PredictionRound`         | Required many-to-one composite room FK; restrict.                                    |
| `PredictionParticipant` | `user`                     | `User`                    | Required many-to-one; restrict.                                                      |
| `PredictionParticipant` | `roomMembership`           | `RoomMembership`          | Required many-to-one composite user/room FK; restrict.                               |
| `PredictionParticipant` | `predictions`              | `Prediction[]`            | One-to-many composite round/user FK; restrict.                                       |
| `PredictionParticipant` | `scoreAwards`              | `ScoreAward[]`            | One-to-many composite round/user FK; restrict.                                       |
| `Prediction`            | `predictionRound`          | `PredictionRound`         | Required many-to-one composite version FK; restrict.                                 |
| `Prediction`            | `participant`              | `PredictionParticipant`   | Required many-to-one composite round/user FK; restrict.                              |
| `Prediction`            | `user`                     | `User`                    | Required many-to-one; restrict.                                                      |
| `Prediction`            | `testCase`                 | `TestCase`                | Required many-to-one composite version FK; restrict.                                 |
| `ScoreAward`            | `predictionRound`          | `PredictionRound`         | Required many-to-one composite submission FK; restrict.                              |
| `ScoreAward`            | `participant`              | `PredictionParticipant`   | Required many-to-one composite round/user FK; restrict.                              |
| `ScoreAward`            | `user`                     | `User`                    | Required many-to-one; restrict.                                                      |
| `ScoreAward`            | `executionAttempt`         | `ExecutionAttempt`        | Required many-to-one composite submission FK; restrict.                              |
