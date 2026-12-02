# Proposed data dictionary

All IDs are UUIDs unless stated otherwise. Timestamps use PostgreSQL `timestamptz(6)` and are UTC instants. `createdAt` defaults to the current time; `updatedAt` is maintained by Prisma where present. `UK` means unique; `FK` means foreign key. Nullable foreign keys are optional relationships. This is a proposed design only; it is not the active schema.

## Identity and preferences

### `User`

| Field | Type / constraints | Meaning |
|---|---|---|
| `id` | UUID, PK | Stable identity retained for historical records. |
| `email` | varchar(320), nullable, UK | Login/contact email; normalized by the service. Null on anonymization. |
| `username` | varchar(32), nullable, UK | Public handle; null on anonymization. |
| `displayName` | varchar(80) | Display label. |
| `avatarUrl` | varchar(2048), nullable | Profile image URL. |
| `bio` | varchar(500), nullable | Short profile description. |
| `status` | `UserStatus`, default `ACTIVE` | Account state: `ACTIVE`, `SUSPENDED`, or `DELETED`. |
| `deletedAt` | timestamptz, nullable | Soft-deletion/anonymization time. |
| `createdAt`, `updatedAt` | timestamptz | Account lifecycle timestamps. |

### `PasswordCredential`

| Field | Type / constraints | Meaning |
|---|---|---|
| `userId` | UUID, PK and FK to `User` | One credential per user. |
| `passwordHash` | varchar(255) | Adaptive password hash only; never store a plaintext password. |
| `passwordUpdatedAt` | timestamptz | Last password change. |
| `createdAt`, `updatedAt` | timestamptz | Credential lifecycle timestamps. |

### `UserSession`

`id` UUID PK; `userId` UUID FK; `tokenHash` char(64) UK; `expiresAt` required; `revokedAt` and `lastSeenAt` nullable; `createdAt` required. Store only a cryptographic digest of an opaque session token. Index `(userId, expiresAt)`.

### `PasswordResetToken`

`id` UUID PK; `userId` UUID FK; `tokenHash` char(64) UK; `expiresAt` required; `consumedAt` nullable; `createdAt` required. Store only the digest of a single-use token. Index `(userId, expiresAt)`.

### `UserPreference`

`userId` UUID PK/FK; `theme` enum (`LIGHT`, `DARK`, `SYSTEM`), default `SYSTEM`; `editorFontSize` integer default 14; `editorTabSize` integer default 2; `editorLineNumbers` Boolean default true; `notifyRoomInvitations` and `notifyChallengeUpdates` Boolean default true; `notifyProductUpdates` Boolean default false; `createdAt`, `updatedAt` timestamps. Numeric range validation belongs in the application until database check constraints are intentionally introduced.

## Rooms and collaboration

### `Room`

`id` UUID PK; `name` varchar(80); optional `description` varchar(500); `visibility` enum (`PRIVATE`, `LINK`) default `PRIVATE`; `status` enum (`ACTIVE`, `ARCHIVED`) default `ACTIVE`; `createdById` UUID FK to the creator; `createdAt`, `updatedAt`; optional `archivedAt`. Indexes: `(status, createdAt)`, `(createdById, createdAt)`, `(visibility, status)`. Room ownership/access authority is represented by membership role, not inferred from the creator field.

### `RoomMembership`

`id` UUID PK; `roomId` and `userId` UUID FKs; `role` enum (`OWNER`, `EDITOR`, `MEMBER`, `VIEWER`) default `MEMBER`; `status` enum (`ACTIVE`, `LEFT`, `REMOVED`) default `ACTIVE`; optional unique `invitationId` FK; optional `joinCodeId` FK; `joinedAt` default now; optional `leftAt`. Unique `(roomId, userId)` means one current/lifecycle row per person per room. Indexes `(roomId, status, joinedAt)` and `(userId, status)`. A rejoin updates this row; historical transitions go to `RoomActivity`.

### `RoomInvitation`

`id` UUID PK; `roomId` and `invitedById` UUID FKs; optional `invitedUserId` UUID FK and/or `invitedEmail` varchar(320); optional unique `tokenHash` char(64); `status` enum (`PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`) default `PENDING`; required `expiresAt`; optional `acceptedAt`, `revokedAt`; `createdAt`. The application must require a target (`invitedUserId` or `invitedEmail`) and enforce target authorization. Indexes `(roomId, status, expiresAt)`, `(invitedUserId, status)`, and `(invitedEmail, status)`.

### `RoomJoinCode`

`id` UUID PK; `roomId` and `createdById` UUID FKs; `tokenHash` char(64) UK; optional `expiresAt`, `revokedAt`; `createdAt`. The raw join code is returned only at creation and is not stored. Index `(roomId, revokedAt, expiresAt)`. Rotation creates a new row and revokes the previous code instead of overwriting its audit history.

### `RoomDocument`

`id` UUID PK; `roomId` UUID FK; `documentKey` varchar(80); `title` varchar(120); optional `languageId` UUID FK; `createdAt`, `updatedAt`. Unique `(roomId, documentKey)`; index `(roomId, updatedAt)`. Holds document identity/metadata, not a row per keystroke. A submission may optionally reference the document from which its code was captured.

### `RoomDocumentSnapshot`

`id` UUID PK; `documentId` UUID FK; `sequence` integer; `kind` enum (`CHECKPOINT`, `RESTORE`) default `CHECKPOINT`; `snapshotData` required PostgreSQL `bytea`; optional `stateVector` `bytea`; `checksum` char(64); optional `createdByUserId` UUID FK; `createdAt`. Unique `(documentId, sequence)`; index `(documentId, createdAt)`. Snapshots are periodic recovery points; a selected CRDT strategy and compaction policy remain open.

### `RoomActivity`

`id` UUID PK; `roomId` UUID FK; optional `actorUserId` and `targetUserId` UUID FKs; `type` enum for room/member/invitation/join-code/document/challenge/submission/scoring events; optional PostgreSQL `jsonb` `details`; `createdAt`. Indexes `(roomId, createdAt)` and `(actorUserId, createdAt)`. `details` is an allow-listed, non-secret event payload, not a general request dump.

### `RoomMessage`

`id` UUID PK; `roomId` UUID FK; optional `authorUserId` UUID FK; nullable `body` text; optional `editedAt`, `deletedAt`; `createdAt`, `updatedAt`. Indexes `(roomId, createdAt)` and `(authorUserId, createdAt)`. Nullable author/body allow retaining a tombstone without retaining deleted profile data or message contents.

### `ProgrammingLanguage`

`id` UUID PK; `key` varchar(40) UK; `displayName` varchar(80); optional `runtimeIdentifier` varchar(100) for the execution provider; `isEnabled` Boolean default true; `createdAt`, `updatedAt`. Stable reference data for documents and submissions; provider identifiers must be validated by trusted server-side configuration.

## Challenges and execution

### `Challenge`

`id` UUID PK; `roomId` and `createdById` UUID FKs; `title` varchar(160); `status` enum (`DRAFT`, `PUBLISHED`, `ARCHIVED`) default `DRAFT`; optional `publishedAt`, `archivedAt`; `createdAt`, `updatedAt`. Index `(roomId, status, createdAt)`. Challenge visibility and edit rights are room-scoped.

### `ChallengeVersion`

`id` UUID PK; `challengeId` UUID FK; `version` integer; `statement` text; optional `starterCode` text; `createdById` UUID FK; `createdAt`. Unique `(challengeId, version)` and index `(challengeId, createdAt)`. Published versions are immutable so past submissions/predictions retain their exact rules.

### `TestCase`

`id` UUID PK; `challengeVersionId` UUID FK; `position` integer; `input`, `expectedOutput` text; `isHidden` Boolean default false; `createdAt`. Unique `(challengeVersionId, position)`. Test cases should not be edited after a version has been published.

### `CodeSubmission`

`id` UUID PK; `roomId`, `authorUserId`, `languageId` UUID FKs; optional `challengeVersionId`, `documentId` UUID FKs; `sourceCode` text; `sourceHash` char(64); `createdAt`. Indexes `(roomId, createdAt)`, `(authorUserId, createdAt)`, `(challengeVersionId, createdAt)`. Immutable submitted-code snapshot. A submission lifecycle status is not stored here; execution lifecycle is on `ExecutionAttempt`.

### `ExecutionAttempt`

`id` UUID PK; `submissionId` UUID FK; `attemptNumber` integer; optional unique `providerJobId` varchar(128); `status` enum (`QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`, `TIMED_OUT`, `CANCELLED`) default `QUEUED`; optional `stdout`, `stderr`, `compileOutput` text, `exitCode`, `runTimeMs`, `memoryKb`, `startedAt`, `finishedAt`; `createdAt`. Unique `(submissionId, attemptNumber)`; index `(status, createdAt)`. Each retry is a separate attempt.

### `ExecutionTestResult`

`id` UUID PK; `executionAttemptId` and `testCaseId` UUID FKs; `outcome` enum (`PASS`, `FAIL`, `ERROR`, `SKIPPED`); optional `actualOutput`, `errorMessage` text; `createdAt`. Unique `(executionAttemptId, testCaseId)`; index `(testCaseId)`. Application logic must ensure the test case belongs to the submitted challenge version.

## Predictions and scoring

### `PredictionRound`

`id` UUID PK; `submissionId` UUID FK/UK (at most one round per submission); `status` enum (`OPEN`, `LOCKED`, `SCORED`, `VOID`) default `OPEN`; `openedAt` default now; optional `lockedAt`, `scoredAt`, `voidedAt`. Index `(status, openedAt)`. Application logic controls prediction close/scoring transitions.

### `Prediction`

`id` UUID PK; `predictionRoundId` and `testCaseId` UUID FKs; `predictedOutcome` enum (`PASS`, `FAIL`); `createdAt`. Unique `(predictionRoundId, testCaseId)`; index `(testCaseId)`. Application logic ensures the referenced case belongs to the round submission's challenge version.

### `ScoreAward`

`id` UUID PK; unique `predictionRoundId` and `executionAttemptId` UUID FKs; `points`, `correctPredictionCount`, and `evaluatedPredictionCount` integers; `scoringRuleVersion` varchar(40); `createdAt`. The two unique keys provide one award per round and prevent one attempt from being scored twice. Application logic must validate nonnegative counts, the round/submission/attempt relationship, and the scoring formula. Leaderboard totals are derived by summing awards rather than maintaining a second mutable total.

## Enum definitions

| Enum | Values |
|---|---|
| `UserStatus` | `ACTIVE`, `SUSPENDED`, `DELETED` |
| `ThemePreference` | `LIGHT`, `DARK`, `SYSTEM` |
| `MembershipRole` | `OWNER`, `EDITOR`, `MEMBER`, `VIEWER` |
| `MembershipStatus` | `ACTIVE`, `LEFT`, `REMOVED` |
| `RoomVisibility` | `PRIVATE`, `LINK` |
| `RoomStatus` | `ACTIVE`, `ARCHIVED` |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED` |
| `DocumentSnapshotKind` | `CHECKPOINT`, `RESTORE` |
| `RoomActivityType` | `ROOM_CREATED`, `ROOM_ARCHIVED`, `MEMBER_JOINED`, `MEMBER_LEFT`, `MEMBER_REMOVED`, `MEMBER_ROLE_CHANGED`, `INVITATION_CREATED`, `JOIN_CODE_ROTATED`, `DOCUMENT_SNAPSHOT_CREATED`, `CHALLENGE_CREATED`, `SUBMISSION_CREATED`, `PREDICTION_ROUND_SCORED` |
| `ChallengeStatus` | `DRAFT`, `PUBLISHED`, `ARCHIVED` |
| `ExecutionStatus` | `QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`, `TIMED_OUT`, `CANCELLED` |
| `TestOutcome` | `PASS`, `FAIL`, `ERROR`, `SKIPPED` |
| `PredictionRoundStatus` | `OPEN`, `LOCKED`, `SCORED`, `VOID` |
| `PredictionOutcome` | `PASS`, `FAIL` |
