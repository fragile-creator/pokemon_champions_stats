import type {
  PokemonBaseStats,
  PokemonStat,
  StatEntry,
} from '../../models/PokemonStat';

export interface PokemonIdentityInput {
  id: number;
  name: string;
  koreanName: string;
  types: string[];
  spriteUrl: string;
}

export interface PokemonMetricsInput {
  rank: number;
  usageRate: number;
  winRate: number;
  rawCount: number;
  seasonLabel: string;
}

export interface PokemonDetailEntriesInput {
  topMoves: StatEntry[];
  topItems: StatEntry[];
  topAbilities: StatEntry[];
  topNatures: StatEntry[];
  topTeammates: StatEntry[];
}

export interface IPokemonStatBuilder {
  setIdentity(identity: PokemonIdentityInput): this;
  setBattleMetrics(metrics: PokemonMetricsInput): this;
  setBaseStats(baseStats: PokemonBaseStats): this;
  setDetailEntries(details: PokemonDetailEntriesInput): this;
  build(): PokemonStat;
}

const DEFAULT_BASE_STATS: PokemonBaseStats = {
  hp: 0,
  atk: 0,
  def: 0,
  spa: 0,
  spd: 0,
  spe: 0,
};

// ★ Builder: 16개 필드로 구성된 PokemonStat 객체를 역할별 단계로 조립
export class PokemonStatBuilder implements IPokemonStatBuilder {
  private identity: PokemonIdentityInput | null = null;
  private metrics: PokemonMetricsInput | null = null;
  private baseStats: PokemonBaseStats = { ...DEFAULT_BASE_STATS };
  private details: PokemonDetailEntriesInput = {
    topMoves: [],
    topItems: [],
    topAbilities: [],
    topNatures: [],
    topTeammates: [],
  };

  public setIdentity(identity: PokemonIdentityInput): this {
    this.identity = {
      ...identity,
      types: [...identity.types],
    };
    return this;
  }

  public setBattleMetrics(metrics: PokemonMetricsInput): this {
    this.metrics = { ...metrics };
    return this;
  }

  public setBaseStats(baseStats: PokemonBaseStats): this {
    this.baseStats = { ...baseStats };
    return this;
  }

  public setDetailEntries(details: PokemonDetailEntriesInput): this {
    this.details = {
      topMoves: [...details.topMoves],
      topItems: [...details.topItems],
      topAbilities: [...details.topAbilities],
      topNatures: [...details.topNatures],
      topTeammates: [...details.topTeammates],
    };
    return this;
  }

  public build(): PokemonStat {
    if (!this.identity) {
      throw new Error('PokemonStatBuilder: identity 정보가 설정되지 않았습니다.');
    }
    if (!this.metrics) {
      throw new Error('PokemonStatBuilder: battleMetrics 정보가 설정되지 않았습니다.');
    }

    return {
      ...this.identity,
      ...this.metrics,
      baseStats: { ...this.baseStats },
      ...this.details,
    };
  }
}