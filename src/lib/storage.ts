import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AccuracyRatingValue,
  QuestionRatingRecord,
  StudySet,
  WeakTopicRecord,
} from '../types/study';

const LOCAL_SETS_KEY = 'ai_study_buddy_sets_v1';
const LOCAL_WEAK_KEY = 'ai_study_buddy_weak_v1';
const LOCAL_RATINGS_KEY = 'ai_study_buddy_ratings_v1';
const LOCAL_EMB_PREFIX = 'ai_study_buddy_emb_v1_';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function ensureUserProfile(user: User): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  try {
    await setDoc(
      ref,
      {
        uid: user.uid,
        displayName: (user.displayName || 'Scholar').slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Profile may already exist; update displayName cleanly
    try {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Scholar').slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  }
}

export function loadLocalStudySets(): StudySet[] {
  try {
    const raw = localStorage.getItem(LOCAL_SETS_KEY);
    return raw ? (JSON.parse(raw) as StudySet[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalStudySets(sets: StudySet[]): void {
  try {
    localStorage.setItem(LOCAL_SETS_KEY, JSON.stringify(sets.slice(0, 25)));
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadLocalWeakTopics(): WeakTopicRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_WEAK_KEY);
    return raw ? (JSON.parse(raw) as WeakTopicRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalWeakTopics(items: WeakTopicRecord[]): void {
  try {
    localStorage.setItem(LOCAL_WEAK_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadLocalRatings(): QuestionRatingRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_RATINGS_KEY);
    return raw ? (JSON.parse(raw) as QuestionRatingRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRatings(items: QuestionRatingRecord[]): void {
  try {
    localStorage.setItem(LOCAL_RATINGS_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Ignore storage quota warnings
  }
}

export function loadCachedEmbeddings(setId: string): number[][] | undefined {
  try {
    const raw = localStorage.getItem(`${LOCAL_EMB_PREFIX}${setId}`);
    return raw ? (JSON.parse(raw) as number[][]) : undefined;
  } catch {
    return undefined;
  }
}

export function saveCachedEmbeddings(setId: string, vectors: number[][]): void {
  try {
    localStorage.setItem(`${LOCAL_EMB_PREFIX}${setId}`, JSON.stringify(vectors));
  } catch {
    // Embeddings can exceed localStorage on very large sets; skip quietly
  }
}

export async function fetchUserStudySets(uid: string): Promise<StudySet[]> {
  const path = 'studySets';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StudySet);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function persistStudySet(
  studySet: StudySet,
  uid?: string
): Promise<StudySet> {
  if (!uid) {
    const current = loadLocalStudySets().filter((s) => s.id !== studySet.id);
    const updated: StudySet = {
      ...studySet,
      localUpdatedAt: new Date().toISOString(),
      localCreatedAt: studySet.localCreatedAt || new Date().toISOString(),
    };
    saveLocalStudySets([updated, ...current]);
    return updated;
  }

  const safeSet: StudySet = {
    id: studySet.id,
    ownerId: uid,
    title: studySet.title.slice(0, 160),
    sourceType: studySet.sourceType,
    difficulty: studySet.difficulty,
    cleanedText: studySet.cleanedText.slice(0, 80000),
    chunkCount: Math.min(studySet.chunks.length, 50),
    chunks: studySet.chunks.slice(0, 50),
    summary: studySet.summary,
    flashcards: studySet.flashcards.slice(0, 30),
    quizQuestions: studySet.quizQuestions.slice(0, 30),
    knownFlashcardIds: studySet.knownFlashcardIds.slice(0, 30),
  };

  const path = `studySets/${safeSet.id}`;
  try {
    await setDoc(doc(db, 'studySets', safeSet.id), {
      ...safeSet,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safeSet;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStudySetFields(
  setId: string,
  fields: Partial<
    Pick<
      StudySet,
      | 'knownFlashcardIds'
      | 'difficulty'
      | 'flashcards'
      | 'quizQuestions'
      | 'summary'
      | 'title'
    >
  >,
  uid?: string
): Promise<void> {
  if (!uid) {
    const current = loadLocalStudySets();
    const next = current.map((s) =>
      s.id === setId
        ? { ...s, ...fields, localUpdatedAt: new Date().toISOString() }
        : s
    );
    saveLocalStudySets(next);
    return;
  }

  const path = `studySets/${setId}`;
  try {
    await updateDoc(doc(db, 'studySets', setId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeStudySet(setId: string, uid?: string): Promise<void> {
  if (!uid) {
    saveLocalStudySets(loadLocalStudySets().filter((s) => s.id !== setId));
    return;
  }
  const path = `studySets/${setId}`;
  try {
    await deleteDoc(doc(db, 'studySets', setId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserWeakTopics(
  uid: string
): Promise<WeakTopicRecord[]> {
  const path = 'weakTopics';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WeakTopicRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertWeakTopic(
  record: WeakTopicRecord,
  existingRecord: WeakTopicRecord | undefined,
  uid?: string
): Promise<WeakTopicRecord> {
  if (!uid) {
    const current = loadLocalWeakTopics();
    const updated: WeakTopicRecord = existingRecord
      ? {
          ...existingRecord,
          missCount: existingRecord.missCount + 1,
          userAnswer: record.userAnswer,
          resolved: false,
          localUpdatedAt: new Date().toISOString(),
        }
      : {
          ...record,
          localUpdatedAt: new Date().toISOString(),
        };
    const filtered = current.filter((w) => w.id !== updated.id);
    saveLocalWeakTopics([updated, ...filtered]);
    return updated;
  }

  if (existingRecord) {
    const path = `weakTopics/${existingRecord.id}`;
    try {
      await updateDoc(doc(db, 'weakTopics', existingRecord.id), {
        missCount: Math.min(existingRecord.missCount + 1, 999),
        userAnswer: record.userAnswer.slice(0, 500),
        resolved: false,
        updatedAt: serverTimestamp(),
      });
      return {
        ...existingRecord,
        missCount: existingRecord.missCount + 1,
        userAnswer: record.userAnswer,
        resolved: false,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const safe: WeakTopicRecord = {
    id: record.id,
    ownerId: uid,
    studySetId: record.studySetId,
    studySetTitle: record.studySetTitle.slice(0, 160),
    topic: record.topic.slice(0, 160),
    question: record.question.slice(0, 1000),
    correctAnswer: record.correctAnswer.slice(0, 500),
    userAnswer: record.userAnswer.slice(0, 500),
    explanation: record.explanation.slice(0, 1500),
    missCount: 1,
    resolved: false,
  };
  const path = `weakTopics/${safe.id}`;
  try {
    await setDoc(doc(db, 'weakTopics', safe.id), {
      ...safe,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return safe;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleWeakTopicResolved(
  topicId: string,
  resolved: boolean,
  uid?: string
): Promise<void> {
  if (!uid) {
    const next = loadLocalWeakTopics().map((w) =>
      w.id === topicId
        ? { ...w, resolved, localUpdatedAt: new Date().toISOString() }
        : w
    );
    saveLocalWeakTopics(next);
    return;
  }
  const path = `weakTopics/${topicId}`;
  try {
    await updateDoc(doc(db, 'weakTopics', topicId), {
      resolved,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserRatings(
  uid: string
): Promise<QuestionRatingRecord[]> {
  const path = 'questionRatings';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as QuestionRatingRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveQuestionRating(
  input: {
    studySetId: string;
    questionId: string;
    questionText: string;
    rating: AccuracyRatingValue;
    note: string;
  },
  existing: QuestionRatingRecord | undefined,
  uid?: string
): Promise<QuestionRatingRecord> {
  if (!uid) {
    const current = loadLocalRatings();
    const record: QuestionRatingRecord = existing
      ? {
          ...existing,
          rating: input.rating,
          note: input.note.slice(0, 500),
          localUpdatedAt: new Date().toISOString(),
        }
      : {
          id: makeSafeId('rate'),
          ownerId: 'local',
          studySetId: input.studySetId,
          questionId: input.questionId.slice(0, 128),
          questionText: input.questionText.slice(0, 1000),
          rating: input.rating,
          note: input.note.slice(0, 500),
          localUpdatedAt: new Date().toISOString(),
        };
    const next = [record, ...current.filter((r) => r.id !== record.id)];
    saveLocalRatings(next);
    return record;
  }

  if (existing) {
    const path = `questionRatings/${existing.id}`;
    try {
      await updateDoc(doc(db, 'questionRatings', existing.id), {
        rating: input.rating,
        note: input.note.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      return { ...existing, rating: input.rating, note: input.note };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const record: QuestionRatingRecord = {
    id: makeSafeId('rate'),
    ownerId: uid,
    studySetId: input.studySetId,
    questionId: input.questionId.slice(0, 128),
    questionText: input.questionText.slice(0, 1000),
    rating: input.rating,
    note: input.note.slice(0, 500),
  };
  const path = `questionRatings/${record.id}`;
  try {
    await setDoc(doc(db, 'questionRatings', record.id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
