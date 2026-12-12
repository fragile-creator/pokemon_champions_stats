import type { BattleRule } from '../models/PokemonStat';

export type BattleNoteStatus = 'draft' | 'confirmed';

export interface BattleNote {
  id: string;
  ownerId: string;
  ownerName: string;
  pokemonName: string;
  pokemonKoName: string;
  rule: BattleRule;
  title: string;
  content: string;
  status: BattleNoteStatus;
  isPublic: boolean;
  updatedAtMs: number;
}

export interface BattleNoteDraftInput {
  title: string;
  content: string;
  isPublic: boolean;
}

export interface RuleCheckResult {
  valid: boolean;
  message?: string;
}

export function validateBattleNoteInput(
  input: BattleNoteDraftInput,
  existingMyNotes: BattleNote[],
  editingNoteId?: string
): RuleCheckResult {
  const title = input.title.trim();
  const content = input.content.trim();

  if (title.length < 2 || title.length > 40) {
    return {
      valid: false,
      message: '메모 제목은 2자 이상 40자 이하로 입력해 주세요.',
    };
  }

  if (content.length < 5 || content.length > 300) {
    return {
      valid: false,
      message: '메모 내용은 5자 이상 300자 이하로 입력해 주세요.',
    };
  }

  const normalizedTitle = title.toLowerCase();
  const hasDuplicate = existingMyNotes.some(
    (note) =>
      note.id !== editingNoteId &&
      note.title.trim().toLowerCase() === normalizedTitle
  );

  if (hasDuplicate) {
    return {
      valid: false,
      message: '이 포켓몬에 동일한 제목의 메모가 이미 존재합니다.',
    };
  }

  return { valid: true };
}

export function canEditBattleNote(
  note: BattleNote,
  currentUid: string | null
): RuleCheckResult {
  if (!currentUid) {
    return { valid: false, message: '로그인 후 메모를 수정할 수 있습니다.' };
  }
  if (note.ownerId !== currentUid) {
    return {
      valid: false,
      message: '본인이 작성한 메모만 수정할 수 있습니다.',
    };
  }
  if (note.status === 'confirmed') {
    return {
      valid: false,
      message:
        '확정(잠금) 상태의 메모는 수정할 수 없습니다. 먼저 잠금을 해제해 주세요.',
    };
  }
  return { valid: true };
}

export function canDeleteBattleNote(
  note: BattleNote,
  currentUid: string | null
): RuleCheckResult {
  if (!currentUid) {
    return { valid: false, message: '로그인 후 메모를 삭제할 수 있습니다.' };
  }
  if (note.ownerId !== currentUid) {
    return {
      valid: false,
      message: '본인이 작성한 메모만 삭제할 수 있습니다.',
    };
  }
  if (note.status === 'confirmed') {
    return {
      valid: false,
      message:
        '확정(잠금) 상태의 메모는 삭제할 수 없습니다. 먼저 잠금을 해제해 주세요.',
    };
  }
  return { valid: true };
}