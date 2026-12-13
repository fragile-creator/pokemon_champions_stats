import { describe, expect, it } from 'vitest';
import type {
  PokeApiRawResponse,
  PokeApiSpeciesResponse,
  SmogonPokemonRawEntry,
} from '../models/PokemonStat';
import { PokemonDataAdapter } from '../patterns/adapter/PokemonDataAdapter';
import { PokemonStatBuilder } from '../patterns/builder/PokemonStatBuilder';
import {
  canDeleteBattleNote,
  canEditBattleNote,
  validateBattleNoteInput,
  type BattleNote,
} from '../rules/battleNoteRules';

const sampleNote: BattleNote = {
  id: 'note-1',
  ownerId: 'uid-alice',
  ownerName: 'alice',
  pokemonName: 'Rotom-Wash',
  pokemonKoName: '워시 로토무',
  rule: 'single',
  title: 'H252 B252 물리막이',
  content: '도깨비불과 볼트체인지로 대면 조작하는 기본 샘플입니다.',
  status: 'draft',
  isPublic: true,
  updatedAtMs: 1700000000000,
};

describe('배틀 메모 서비스 규칙 (battleNoteRules)', () => {
  it('제목이 2자 미만이거나 내용이 5자 미만이면 거절한다', () => {
    const shortTitle = validateBattleNoteInput(
      { title: '짧', content: '충분히 긴 메모 내용입니다.', isPublic: true },
      []
    );
    expect(shortTitle.valid).toBe(false);

    const shortContent = validateBattleNoteInput(
      { title: '정상 제목', content: '짧음', isPublic: true },
      []
    );
    expect(shortContent.valid).toBe(false);
  });

  it('같은 포켓몬에 동일한 제목(대소문자·공백 무시)은 중복 등록할 수 없다', () => {
    const dup = validateBattleNoteInput(
      {
        title: '  h252 b252 물리막이 ',
        content: '중복 제목 검증 테스트 내용입니다.',
        isPublic: false,
      },
      [sampleNote]
    );
    expect(dup.valid).toBe(false);

    // 본인 메모를 수정할 때는 자기 자신의 제목을 허용해야 함
    const selfEdit = validateBattleNoteInput(
      {
        title: 'H252 B252 물리막이',
        content: '내용만 수정한 경우 정상 통과해야 합니다.',
        isPublic: true,
      },
      [sampleNote],
      'note-1'
    );
    expect(selfEdit.valid).toBe(true);
  });

  it('비로그인 사용자나 다른 계정은 수정·삭제가 거절된다', () => {
    expect(canEditBattleNote(sampleNote, null).valid).toBe(false);
    expect(canDeleteBattleNote(sampleNote, null).valid).toBe(false);
    expect(canEditBattleNote(sampleNote, 'uid-bob').valid).toBe(false);
    expect(canDeleteBattleNote(sampleNote, 'uid-bob').valid).toBe(false);
  });

  it('확정(confirmed) 상태에서는 본인이라도 수정·삭제가 제한된다', () => {
    const lockedNote: BattleNote = { ...sampleNote, status: 'confirmed' };

    expect(canEditBattleNote(sampleNote, 'uid-alice').valid).toBe(true);
    expect(canDeleteBattleNote(sampleNote, 'uid-alice').valid).toBe(true);

    expect(canEditBattleNote(lockedNote, 'uid-alice').valid).toBe(false);
    expect(canDeleteBattleNote(lockedNote, 'uid-alice').valid).toBe(false);
  });
});

describe('PokemonStatBuilder 및 PokemonDataAdapter 핵심 계산 규칙', () => {
  it('Builder는 필수 정보(identity 또는 battleMetrics)가 빠지면 예외를 발생시킨다', () => {
    expect(() => new PokemonStatBuilder().build()).toThrow();
  });

  it('폼체인지 포켓몬(워시 로토무)의 내부 ID(10009)를 원본 전국 도감 번호(479)와 한글명으로 변환한다', () => {
    const battleRaw: SmogonPokemonRawEntry = {
      usage: 0.067,
      'Raw count': 7314,
      'Viability Ceiling': [1, 70, 72.0],
      Moves: { hydropump: 98, voltswitch: 85 },
      Items: { sitrusberry: 37 },
      Abilities: { levitate: 100 },
      Spreads: { 'Bold:252/0/252/0/4/0': 60, 'Modest:252/0/0/252/4/0': 40 },
      Teammates: { 'Charizard-Mega-Y': 25 },
    };

    const pokeRaw: PokeApiRawResponse = {
      id: 10009,
      name: 'rotom-wash',
      types: [
        { slot: 1, type: { name: 'electric' } },
        { slot: 2, type: { name: 'water' } },
      ],
      stats: [
        { base_stat: 50, stat: { name: 'hp' } },
        { base_stat: 65, stat: { name: 'attack' } },
        { base_stat: 107, stat: { name: 'defense' } },
        { base_stat: 105, stat: { name: 'special-attack' } },
        { base_stat: 107, stat: { name: 'special-defense' } },
        { base_stat: 86, stat: { name: 'speed' } },
      ],
      sprites: {
        front_default: 'https://example.com/rotom-wash.png',
      },
      species: {
        url: 'https://pokeapi.co/api/v2/pokemon-species/479/',
      },
    };

    const speciesRaw: PokeApiSpeciesResponse = {
      id: 479,
      names: [{ language: { name: 'ko' }, name: '로토무' }],
    };

    const result = PokemonDataAdapter.toPokemonStat({
      smogonName: 'Rotom-Wash',
      rank: 24,
      seasonLabel: 'Pokémon Champions · 2026년 9월 9일(수)~2026년 12월 2일(수)',
      battleRaw,
      pokeRaw,
      speciesRaw,
    });

    expect(result.id).toBe(479);
    expect(result.koreanName).toBe('워시 로토무');
    expect(result.usageRate).toBe(6.7);
    expect(result.winRate).toBe(72.0);
    expect(result.baseStats.hp).toBe(50);
  });
});