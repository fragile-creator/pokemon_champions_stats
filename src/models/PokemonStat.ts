export type BattleRule = 'single' | 'double';

export interface StatEntry {
  name: string;
  rate: number;
}

export interface PokemonBaseStats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

// 우리 웹 애플리케이션 내부에서 사용할 통합 포켓몬 통계 모델 (pokedb 확장형)
export interface PokemonStat {
  id: number;
  name: string;               // 영문명 / 폼명
  koreanName: string;         // PokéAPI에서 받아온 실시간 한글명
  types: string[];
  spriteUrl: string;
  rank: number;
  usageRate: number;          // 실제 사용률 (%)
  winRate: number;            // 상위권 기대 승률 지표 (GXE %)
  rawCount: number;           // 표본 등장 횟수
  seasonLabel: string;        // 데이터 출처 시즌/룰 라벨
  baseStats: PokemonBaseStats;
  topMoves: StatEntry[];      // 주요 기술 TOP 10
  topItems: StatEntry[];      // 주요 지닌물건 TOP 6
  topAbilities: StatEntry[];  // 주요 특성 TOP 4
  topNatures: StatEntry[];    // 주요 성격 TOP 6
  topTeammates: StatEntry[];  // 함께 쓰이는 포켓몬 TOP 6
}

// [외부 API 1-A] PokéAPI /pokemon/{slug} 원본 응답
export interface PokeApiRawResponse {
  id: number;
  name: string;
  types: {
    slot: number;
    type: { name: string };
  }[];
  stats: {
    base_stat: number;
    stat: { name: string };
  }[];
  sprites: {
    front_default: string | null;
    other?: {
      'official-artwork'?: {
        front_default: string | null;
      };
    };
  };
  species: {
    url: string;
  };
}

// [외부 API 1-B] PokéAPI /pokemon-species/{id} 한글명 조회 응답
export interface PokeApiSpeciesResponse {
  id: number;
  names: {
    language: { name: string };
    name: string;
  }[];
}

// [외부 API 2] Smogon Chaos 배틀 통계 원본 응답
export interface SmogonPokemonRawEntry {
  usage: number;
  'Raw count': number;
  Abilities?: Record<string, number>;
  Items?: Record<string, number>;
  Moves?: Record<string, number>;
  Spreads?: Record<string, number>;
  Teammates?: Record<string, number>;
  'Viability Ceiling'?: number[];
}

export interface SmogonChaosRawResponse {
  info: {
    metagame: string;
    cutoff: number;
    'number of battles': number;
  };
  data: Record<string, SmogonPokemonRawEntry>;
}