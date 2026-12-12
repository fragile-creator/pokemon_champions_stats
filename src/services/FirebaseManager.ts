import { getApps } from 'firebase/app';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import type { BattleRule } from '../models/PokemonStat';
import type {
  BattleNote,
  BattleNoteDraftInput,
  BattleNoteStatus,
} from '../rules/battleNoteRules';

const COLLECTION_NAME = 'battleNotes';

function getDb(): Firestore {
  const apps = getApps();
  if (apps.length === 0) {
    throw new Error('Firebase 설정이 초기화되지 않았습니다.');
  }
  return getFirestore(apps[0]);
}

function toTimestampMs(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  return Date.now();
}

function mapDocToBattleNote(id: string, data: DocumentData): BattleNote {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    ownerName: String(data.ownerName ?? '트레이너'),
    pokemonName: String(data.pokemonName ?? ''),
    pokemonKoName: String(data.pokemonKoName ?? ''),
    rule: data.rule === 'double' ? 'double' : 'single',
    title: String(data.title ?? ''),
    content: String(data.content ?? ''),
    status: data.status === 'confirmed' ? 'confirmed' : 'draft',
    isPublic: Boolean(data.isPublic),
    updatedAtMs: toTimestampMs(data.updatedAt),
  };
}

export function formatFirestoreError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  if (code === 'permission-denied') {
    return '[permission-denied] Firebase Security Rules에 의해 요청이 거절되었습니다.';
  }
  if (code === 'unauthenticated') {
    return '[unauthenticated] 로그인이 필요한 요청입니다.';
  }
  if (err instanceof Error) {
    return err.message;
  }
  return '데이터베이스 요청 처리 중 오류가 발생했습니다.';
}

export class BattleNoteRepository {
  // 공개 메모 + (로그인 시) 본인 메모를 조회해 현재 포켓몬/룰에 맞게 병합
  public static async fetchForPokemon(
    pokemonName: string,
    rule: BattleRule,
    currentUid: string | null
  ): Promise<BattleNote[]> {
    const db = getDb();
    const notesRef = collection(db, COLLECTION_NAME);

    const publicQuery = query(notesRef, where('isPublic', '==', true));
    const queries = [getDocs(publicQuery)];

    if (currentUid) {
      const myQuery = query(notesRef, where('ownerId', '==', currentUid));
      queries.push(getDocs(myQuery));
    }

    const snapshots = await Promise.all(queries);
    const byId = new Map<string, BattleNote>();

    for (const snap of snapshots) {
      snap.forEach((docSnap) => {
        const note = mapDocToBattleNote(docSnap.id, docSnap.data());
        if (note.pokemonName === pokemonName && note.rule === rule) {
          byId.set(note.id, note);
        }
      });
    }

    return Array.from(byId.values()).sort(
      (a, b) => b.updatedAtMs - a.updatedAtMs
    );
  }

  public static async create(params: {
    ownerId: string;
    ownerName: string;
    pokemonName: string;
    pokemonKoName: string;
    rule: BattleRule;
    input: BattleNoteDraftInput;
  }): Promise<void> {
    const db = getDb();
    await addDoc(collection(db, COLLECTION_NAME), {
      ownerId: params.ownerId,
      ownerName: params.ownerName,
      pokemonName: params.pokemonName,
      pokemonKoName: params.pokemonKoName,
      rule: params.rule,
      title: params.input.title.trim(),
      content: params.input.content.trim(),
      status: 'draft' as BattleNoteStatus,
      isPublic: params.input.isPublic,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  public static async update(
    noteId: string,
    input: BattleNoteDraftInput
  ): Promise<void> {
    const db = getDb();
    await updateDoc(doc(db, COLLECTION_NAME, noteId), {
      title: input.title.trim(),
      content: input.content.trim(),
      isPublic: input.isPublic,
      updatedAt: serverTimestamp(),
    });
  }

  public static async updateStatus(
    noteId: string,
    status: BattleNoteStatus
  ): Promise<void> {
    const db = getDb();
    await updateDoc(doc(db, COLLECTION_NAME, noteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  }

  public static async remove(noteId: string): Promise<void> {
    const db = getDb();
    await deleteDoc(doc(db, COLLECTION_NAME, noteId));
  }

  // 보고서·시연용: Security Rules가 타인/비로그인 쓰기를 실제 거절하는지 직접 검증
  public static async testUnauthorizedWrite(targetNoteId?: string): Promise<void> {
    const db = getDb();
    if (targetNoteId) {
      await updateDoc(doc(db, COLLECTION_NAME, targetNoteId), {
        title: '권한 검증 수정 시도',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await addDoc(collection(db, COLLECTION_NAME), {
      ownerId: 'unauthorized-user',
      ownerName: 'guest',
      pokemonName: 'Test',
      pokemonKoName: '테스트',
      rule: 'single',
      title: '비로그인 등록 시도',
      content: '비로그인 상태 쓰기 거절 확인용 요청입니다.',
      status: 'draft',
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}