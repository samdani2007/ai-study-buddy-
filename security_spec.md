# AI Study Buddy Security Specification

## Data Invariants
1. Every document in `users`, `studySets`, `weakTopics`, and `questionRatings` is strictly owned by an authenticated, email-verified Firebase user (`request.auth.uid`).
2. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters to prevent ID poisoning.
3. `ownerId` (or `uid` on `/users/{userId}`) and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. `weakTopics` and `questionRatings` require an existing parent `studySets/{studySetId}` document owned by the same user upon creation (`exists()` + `get()`).
5. All string fields enforce bounded `.size()` limits and all array fields enforce bounded `.size()` limits (`<= 50` for chunks, `<= 30` for flashcards/quiz/knownFlashcardIds).
6. List queries on `studySets`, `weakTopics`, and `questionRatings` enforce `resource.data.ownerId == request.auth.uid` directly in security rules.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/studySets/{setId}`.
2. Unverified email user (`email_verified == false`) creating a `/studySets/{setId}` document.
3. Identity spoofing: User A creating `/studySets/{setId}` with `ownerId == userB`.
4. Shadow field injection: Creating `/studySets/{setId}` with an extra `isAdmin: true` or `role: "admin"` field.
5. Oversized ID poisoning: Creating `/studySets/{150_char_id}` or non-alphanumeric ID (`../hack`).
6. Oversized payload DoW: Creating `/studySets/{setId}` with `cleanedText.size() > 80000` or `chunks.size() > 50`.
7. Timestamp spoofing: Creating or updating with a client-supplied `createdAt` or `updatedAt` != `request.time`.
8. Immutable field tampering: Updating `ownerId` or `createdAt` on an existing `/studySets/{setId}`.
9. Cross-user query scraping: Running `list` on `/studySets` without scoping `ownerId == request.auth.uid`.
10. Orphaned weak topic: Creating `/weakTopics/{topicId}` pointing to a non-existent or another user's `studySetId`.
11. Unbounded/invalid update action: Updating `cleanedText` or `sourceType` on `/studySets/{setId}` outside allowed update actions.
12. Cross-user profile read/write: User A reading or modifying `/users/{userB}`.
