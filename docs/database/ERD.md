# Proposed database ERD

Design-only artifact. The Prisma file in this folder is not the active database schema. The diagram shows all proposed models and their important ownership and foreign-key relationships. Prisma composite relations deliberately repeat a few key columns so PostgreSQL can enforce that a test case, round, submission, and execution attempt belong to the same challenge version and submission.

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
        datetime archivedAt
    }
    RoomMembership {
        uuid id PK
        uuid roomId FK
        uuid userId FK
        uuid invitationId FK, UK
        uuid joinCodeId FK
        enum status
        datetime joinedAt
        datetime endedAt
    }
    RoomInvitation {
        uuid id PK
        uuid roomId FK
        uuid invitedById FK
        uuid invitedUserId FK
        string invitedEmail
        string tokenHash UK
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
        int lastUpdateSequence
    }
    RoomDocumentSnapshot {
        uuid id PK
        uuid documentId FK
        int snapshotSequence
        int updateSequence
        bytes snapshotData
        string checksum
    }
    RoomDocumentUpdate {
        uuid id PK
        uuid documentId FK
        int sequence
        bytes updateData
        string checksum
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
        uuid currentPublishedVersionId FK
        datetime archivedAt
    }
    ChallengeVersion {
        uuid id PK
        uuid challengeId FK
        int version
        datetime publishedAt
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
        uuid challengeVersionId FK
        int attemptNumber
        enum status
    }
    ExecutionTestResult {
        uuid id PK
        uuid executionAttemptId FK
        uuid testCaseId FK
        uuid challengeVersionId FK
        enum outcome
    }
    PredictionRound {
        uuid id PK
        uuid submissionId FK, UK
        uuid roomId FK
        uuid challengeVersionId FK
        enum status
    }
    PredictionParticipant {
        uuid id PK
        uuid predictionRoundId FK
        uuid userId FK
        uuid roomId FK
        uuid roomMembershipId FK
        datetime submittedAt
    }
    Prediction {
        uuid id PK
        uuid predictionRoundId FK
        uuid participantId FK
        uuid userId FK
        uuid testCaseId FK
        uuid challengeVersionId FK
        enum predictedOutcome
    }
    ScoreAward {
        uuid id PK
        uuid predictionRoundId FK
        uuid participantId FK
        uuid userId FK
        uuid submissionId FK
        uuid executionAttemptId FK
        int points
        string scoringRuleVersion
    }

    User ||--o| PasswordCredential : has
    User ||--o{ UserSession : has
    User ||--o{ PasswordResetToken : requests
    User ||--o| UserPreference : configures
    User ||--o{ Room : creates
    Room ||--o{ RoomMembership : retains_periods
    User ||--o{ RoomMembership : joins
    Room ||--o{ RoomInvitation : issues
    User ||--o{ RoomInvitation : sends
    User o|--o{ RoomInvitation : is_invited
    RoomInvitation o|--o| RoomMembership : may_create
    Room ||--o{ RoomJoinCode : issues
    User ||--o{ RoomJoinCode : creates
    RoomJoinCode o|--o{ RoomMembership : used_to_join
    Room ||--o{ RoomDocument : owns
    ProgrammingLanguage o|--o{ RoomDocument : default_language
    RoomDocument ||--o{ RoomDocumentSnapshot : checkpoints
    RoomDocument ||--o{ RoomDocumentUpdate : persists_updates
    User o|--o{ RoomDocumentSnapshot : creates
    User o|--o{ RoomDocumentUpdate : authors
    Room ||--o{ RoomActivity : records
    User o|--o{ RoomActivity : acts
    User o|--o{ RoomActivity : is_target
    Room ||--o{ RoomMessage : contains
    User o|--o{ RoomMessage : authors
    Room ||--o{ Challenge : owns
    User ||--o{ Challenge : creates
    Challenge ||--o{ ChallengeVersion : versions
    Challenge o|--o| ChallengeVersion : current_published_version
    User ||--o{ ChallengeVersion : authors
    ChallengeVersion ||--o{ TestCase : defines
    Room ||--o{ CodeSubmission : retains
    User ||--o{ CodeSubmission : submits
    ChallengeVersion ||--o{ CodeSubmission : is_tested_against
    RoomDocument o|--o{ CodeSubmission : source_document
    ProgrammingLanguage ||--o{ CodeSubmission : uses
    CodeSubmission ||--o{ ExecutionAttempt : has_attempts
    ExecutionAttempt ||--o{ ExecutionTestResult : produces
    TestCase ||--o{ ExecutionTestResult : is_evaluated
    CodeSubmission ||--o| PredictionRound : opens
    Room ||--o{ PredictionRound : hosts
    PredictionRound ||--o{ PredictionParticipant : freezes_eligible_users
    PredictionRound ||--o{ Prediction : contains
    User ||--o{ PredictionParticipant : is_eligible
    RoomMembership ||--o{ PredictionParticipant : eligibility_evidence
    PredictionParticipant ||--o{ Prediction : makes
    User ||--o{ Prediction : predicts
    TestCase ||--o{ Prediction : predicted_for
    PredictionRound ||--o{ ScoreAward : awards
    PredictionParticipant ||--o| ScoreAward : receives
    User ||--o{ ScoreAward : earns
    ExecutionAttempt ||--o{ ScoreAward : scored_execution
```

## Integrity and ownership notes

- A membership row is one membership period. Rejoining creates a new row; a PostgreSQL partial unique index permits only one active period for a room/user pair.
- Each prediction participant is tied to a specific room-membership period and round. The cohort is frozen when the round opens. Predictions are unique by round, user, and test case.
- Composite foreign keys tie a submission to its challenge version, execution attempt to that submission/version, and both prediction and execution results to test cases from that same version.
- A score award identifies its recipient and participant record. Composite foreign keys require its round and execution attempt to use the same submission. One award per participant per round is enforced by a unique constraint.
- Challenge versions have a nullable `publishedAt`; publishing is one-way. `Challenge.currentPublishedVersionId` identifies the current version, and a composite foreign key requires it to belong to that challenge.
- Room history and execution/prediction records are retained with restrictive deletion behavior. Rooms and challenges are archived rather than deleted.
- Yjs full-state checkpoints and append-only persisted updates belong to a room document. Realtime presence, cursors, and transient transport messages do not.
