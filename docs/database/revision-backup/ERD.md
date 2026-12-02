# Proposed database ERD

This is a design artifact for Phase 1.5. It is not the active Prisma schema and has not been applied to PostgreSQL. The diagram shows the proposed relational entities and foreign-key cardinalities; transient editor presence, cursor positions, typing indicators, and live collaboration updates are intentionally outside PostgreSQL.

```mermaid
erDiagram
    User {
        uuid id PK
        string email UK
        string username UK
        enum status
    }
    PasswordCredential {
        uuid userId PK, FK
        string passwordHash
    }
    UserSession {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        datetime expiresAt
    }
    PasswordResetToken {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        datetime expiresAt
    }
    UserPreference {
        uuid userId PK, FK
        enum theme
    }
    Room {
        uuid id PK
        uuid createdById FK
        enum visibility
        enum status
    }
    RoomMembership {
        uuid id PK
        uuid roomId FK
        uuid userId FK
        uuid invitationId FK, UK
        uuid joinCodeId FK
        enum role
        enum status
    }
    RoomInvitation {
        uuid id PK
        uuid roomId FK
        uuid invitedById FK
        uuid invitedUserId FK
        string tokenHash UK
        enum status
    }
    RoomJoinCode {
        uuid id PK
        uuid roomId FK
        uuid createdById FK
        string tokenHash UK
    }
    RoomDocument {
        uuid id PK
        uuid roomId FK
        uuid languageId FK
        string documentKey
    }
    RoomDocumentSnapshot {
        uuid id PK
        uuid documentId FK
        uuid createdByUserId FK
        int sequence
        bytes snapshotData
    }
    RoomActivity {
        uuid id PK
        uuid roomId FK
        uuid actorUserId FK
        uuid targetUserId FK
        enum type
        json details
    }
    RoomMessage {
        uuid id PK
        uuid roomId FK
        uuid authorUserId FK
        string body
    }
    ProgrammingLanguage {
        uuid id PK
        string key UK
        string displayName
    }
    Challenge {
        uuid id PK
        uuid roomId FK
        uuid createdById FK
        enum status
    }
    ChallengeVersion {
        uuid id PK
        uuid challengeId FK
        uuid createdById FK
        int version
    }
    TestCase {
        uuid id PK
        uuid challengeVersionId FK
        int position
    }
    CodeSubmission {
        uuid id PK
        uuid roomId FK
        uuid authorUserId FK
        uuid challengeVersionId FK
        uuid documentId FK
        uuid languageId FK
        string sourceHash
    }
    ExecutionAttempt {
        uuid id PK
        uuid submissionId FK
        int attemptNumber
        string providerJobId UK
        enum status
    }
    ExecutionTestResult {
        uuid id PK
        uuid executionAttemptId FK
        uuid testCaseId FK
        enum outcome
    }
    PredictionRound {
        uuid id PK
        uuid submissionId FK, UK
        enum status
    }
    Prediction {
        uuid id PK
        uuid predictionRoundId FK
        uuid testCaseId FK
        enum predictedOutcome
    }
    ScoreAward {
        uuid id PK
        uuid predictionRoundId FK, UK
        uuid executionAttemptId FK, UK
        int points
    }

    User ||--o| PasswordCredential : authenticates_with
    User ||--o{ UserSession : has
    User ||--o{ PasswordResetToken : requests
    User ||--o| UserPreference : configures
    User ||--o{ Room : creates
    Room ||--o{ RoomMembership : contains
    User ||--o{ RoomMembership : joins
    RoomInvitation o|--o| RoomMembership : accepted_as
    RoomJoinCode o|--o{ RoomMembership : used_to_join
    Room ||--o{ RoomInvitation : issues
    User ||--o{ RoomInvitation : sends
    User o|--o{ RoomInvitation : receives
    Room ||--o{ RoomJoinCode : issues
    User ||--o{ RoomJoinCode : creates
    Room ||--o{ RoomDocument : contains
    ProgrammingLanguage o|--o{ RoomDocument : identifies_language
    RoomDocument ||--o{ RoomDocumentSnapshot : checkpoints
    User o|--o{ RoomDocumentSnapshot : captures
    Room ||--o{ RoomActivity : records
    User o|--o{ RoomActivity : acts
    User o|--o{ RoomActivity : is_target
    Room ||--o{ RoomMessage : contains
    User o|--o{ RoomMessage : authors
    Room ||--o{ Challenge : hosts
    User ||--o{ Challenge : creates
    Challenge ||--o{ ChallengeVersion : versions
    User ||--o{ ChallengeVersion : authors
    ChallengeVersion ||--o{ TestCase : defines
    Room ||--o{ CodeSubmission : receives
    User ||--o{ CodeSubmission : submits
    ChallengeVersion o|--o{ CodeSubmission : validates_against
    RoomDocument o|--o{ CodeSubmission : captured_from
    ProgrammingLanguage ||--o{ CodeSubmission : uses
    CodeSubmission ||--o{ ExecutionAttempt : executes
    ExecutionAttempt ||--o{ ExecutionTestResult : produces
    TestCase ||--o{ ExecutionTestResult : is_evaluated
    CodeSubmission ||--o| PredictionRound : opens
    PredictionRound ||--o{ Prediction : contains
    TestCase ||--o{ Prediction : predicted_for
    PredictionRound ||--o| ScoreAward : earns
    ExecutionAttempt ||--o| ScoreAward : scored_by
```

## Relationship and lifecycle notes

- `RoomMembership` is the current membership record for a `(roomId, userId)` pair. Its invitation/join-code references describe the current/latest join path; room activity preserves relevant lifecycle events.
- Challenge versions and their test cases are immutable once published. Submissions reference the exact challenge version tested.
- A submission is immutable source code. Each execution retry creates a new `ExecutionAttempt`; per-test results belong to an attempt.
- Each submission has at most one prediction round. Predictions are unique per `(round, test case)`. A score award is unique per round and per execution attempt to make scoring idempotent.
- Soft-deleted users retain their UUID for historical foreign keys while profile identifiers are removed. Presence, cursors, and transient collaboration updates remain in the realtime layer rather than being persisted as rows.
