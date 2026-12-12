import type {
  PokeApiRawResponse,
  PokeApiSpeciesResponse,
  PokemonBaseStats,
  PokemonStat,
  SmogonPokemonRawEntry,
  StatEntry,
} from '../../models/PokemonStat';
import { PokemonStatBuilder } from '../builder/PokemonStatBuilder';
import { KoreanTranslator } from './KoreanTranslator';

const NATURE_KO_MAP: Record<string, string> = {
  Hardy: '노력',
  Lonely: '외로움',
  Brave: '용감',
  Adamant: '고집',
  Naughty: '개구쟁이',
  Bold: '대담',
  Docile: '온순',
  Relaxed: '무사태평',
  Impish: '장난꾸러기',
  Lax: '촐랑',
  Timid: '겁쟁이',
  Hasty: '성급',
  Serious: '성실',
  Jolly: '명랑',
  Naive: '천진난만',
  Modest: '조심',
  Mild: '의젓',
  Quiet: '냉정',
  Bashful: '수줍음',
  Rash: '덜렁',
  Calm: '차분',
  Gentle: '얌전',
  Sassy: '건방',
  Careful: '신중',
  Quirky: '변덕',
};

export class PokemonDataAdapter {
  private static sumWeights(record?: Record<string, number>): number {
    if (!record) return 0;
    return Object.values(record).reduce((acc, v) => acc + Math.max(0, v), 0);
  }

  private static toTranslatedTopEntries(
    kind: 'move' | 'item' | 'ability',
    record: Record<string, number> | undefined,
    totalWeight: number,
    limit: number
  ): StatEntry[] {
    if (!record || totalWeight <= 0) return [];
    return Object.entries(record)
      .filter(([, weight]) => weight > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([key, weight]) => ({
        name: KoreanTranslator.translate(kind, key),
        rate: Number(Math.min(100, (weight / totalWeight) * 100).toFixed(1)),
      }));
  }

  private static extractTopNatures(
    spreads: Record<string, number> | undefined,
    totalWeight: number,
    limit: number
  ): StatEntry[] {
    if (!spreads || totalWeight <= 0) return [];

    const natureTotals = new Map<string, number>();
    for (const [spreadKey, weight] of Object.entries(spreads)) {
      if (weight <= 0) continue;
      const natureName = spreadKey.split(':')[0] || 'Other';
      natureTotals.set(natureName, (natureTotals.get(natureName) ?? 0) + weight);
    }

    return Array.from(natureTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([nature, weight]) => ({
        name: NATURE_KO_MAP[nature]
          ? `${NATURE_KO_MAP[nature]} (${nature})`
          : nature,
        rate: Number(Math.min(100, (weight / totalWeight) * 100).toFixed(1)),
      }));
  }

  private static extractTopTeammates(
    teammates: Record<string, number> | undefined,
    totalWeight: number,
    limit: number
  ): StatEntry[] {
    if (!teammates || totalWeight <= 0) return [];

    return Object.entries(teammates)
      .filter(([, weight]) => weight > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([mateName, weight]) => ({
        name: mateName,
        rate: Number(Math.min(100, (weight / totalWeight) * 100).toFixed(1)),
      }));
  }

  private static extractBaseStats(pokeRaw: PokeApiRawResponse): PokemonBaseStats {
    const statMap = new Map<string, number>();
    pokeRaw.stats.forEach((s) => statMap.set(s.stat.name, s.base_stat));

    return {
      hp: statMap.get('hp') ?? 0,
      atk: statMap.get('attack') ?? 0,
      def: statMap.get('defense') ?? 0,
      spa: statMap.get('special-attack') ?? 0,
      spd: statMap.get('special-defense') ?? 0,
      spe: statMap.get('speed') ?? 0,
    };
  }

  // 메가진화·리전폼·폼체인지의 내부 ID(10001+) 대신 원본 전국 도감 번호 추출
  private static extractNationalDexId(
    pokeRaw: PokeApiRawResponse,
    speciesRaw: PokeApiSpeciesResponse | null
  ): number {
    if (speciesRaw?.id) {
      return speciesRaw.id;
    }
    const urlMatch = pokeRaw.species?.url?.match(/\/pokemon-species\/(\d+)\/?$/);
    if (urlMatch) {
      return Number(urlMatch[1]);
    }
    return pokeRaw.id;
  }

  // 메가진화 및 리전폼/로토무 폼 한글 접두·접미사 보정
  private static formatKoreanFormName(
    smogonName: string,
    baseKoName: string
  ): string {
    const lower = smogonName.toLowerCase();
    if (lower.endsWith('-mega-x')) return `메가${baseKoName} X`;
    if (lower.endsWith('-mega-y')) return `메가${baseKoName} Y`;
    if (lower.endsWith('-mega-z')) return `메가${baseKoName} Z`;
    if (lower.endsWith('-mega')) return `메가${baseKoName}`;
    if (lower.endsWith('-alola')) return `알로라 ${baseKoName}`;
    if (lower.endsWith('-galar')) return `가라르 ${baseKoName}`;
    if (lower.endsWith('-hisui')) return `히스이 ${baseKoName}`;
    if (lower.endsWith('-paldea')) return `팔데아 ${baseKoName}`;
    if (lower.endsWith('-wash')) return `워시 ${baseKoName}`;
    if (lower.endsWith('-heat')) return `히트 ${baseKoName}`;
    if (lower.endsWith('-mow')) return `커트 ${baseKoName}`;
    if (lower.endsWith('-frost')) return `프로스트 ${baseKoName}`;
    if (lower.endsWith('-fan')) return `스핀 ${baseKoName}`;
    if (lower.endsWith('-therian')) return `${baseKoName} (영물폼)`;
    return baseKoName;
  }

  public static toPokemonStat(params: {
    smogonName: string;
    rank: number;
    seasonLabel: string;
    battleRaw: SmogonPokemonRawEntry;
    pokeRaw: PokeApiRawResponse;
    speciesRaw: PokeApiSpeciesResponse | null;
  }): PokemonStat {
    const { smogonName, rank, seasonLabel, battleRaw, pokeRaw, speciesRaw } =
      params;

    const totalWeight =
      this.sumWeights(battleRaw.Abilities) ||
      this.sumWeights(battleRaw.Items) ||
      battleRaw['Raw count'] ||
      1;

    const koEntry = speciesRaw?.names.find((n) => n.language.name === 'ko');
    const koreanName = koEntry
      ? this.formatKoreanFormName(smogonName, koEntry.name)
      : smogonName;

    const spriteUrl =
      pokeRaw.sprites.other?.['official-artwork']?.front_default ??
      pokeRaw.sprites.front_default ??
      '';

    const vc = battleRaw['Viability Ceiling'];
    const gxeRate =
      vc && vc.length >= 3 && vc[2] > 0
        ? vc[2]
        : vc && vc.length >= 2 && vc[1] > 0
          ? vc[1]
          : 50.0;

    return new PokemonStatBuilder()
      .setIdentity({
        id: this.extractNationalDexId(pokeRaw, speciesRaw),
        name: smogonName,
        koreanName,
        types: pokeRaw.types.map((t) => t.type.name),
        spriteUrl,
      })
      .setBattleMetrics({
        rank,
        usageRate: Number((battleRaw.usage * 100).toFixed(2)),
        winRate: Number(gxeRate.toFixed(1)),
        rawCount: battleRaw['Raw count'] ?? 0,
        seasonLabel,
      })
      .setBaseStats(this.extractBaseStats(pokeRaw))
      .setDetailEntries({
        topMoves: this.toTranslatedTopEntries(
          'move',
          battleRaw.Moves,
          totalWeight,
          10
        ),
        topItems: this.toTranslatedTopEntries(
          'item',
          battleRaw.Items,
          totalWeight,
          6
        ),
        topAbilities: this.toTranslatedTopEntries(
          'ability',
          battleRaw.Abilities,
          totalWeight,
          4
        ),
        topNatures: this.extractTopNatures(battleRaw.Spreads, totalWeight, 6),
        topTeammates: this.extractTopTeammates(
          battleRaw.Teammates,
          totalWeight,
          6
        ),
      })
      .build();
  }
}