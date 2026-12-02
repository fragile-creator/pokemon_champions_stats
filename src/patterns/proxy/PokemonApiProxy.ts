import type {
  BattleRule,
  PokeApiRawResponse,
  PokeApiSpeciesResponse,
  PokemonStat,
  SmogonChaosRawResponse,
} from '../../models/PokemonStat';
import { KoreanTranslator } from '../adapter/KoreanTranslator';
import { PokemonDataAdapter } from '../adapter/PokemonDataAdapter';

export interface IPokemonDataService {
  getPokemonStats(rule: BattleRule): Promise<PokemonStat[]>;
}

const POKEAPI_SLUG_OVERRIDES: Record<string, string> = {
  urshifu: 'urshifu-single-strike',
  'urshifu-rapid-strike': 'urshifu-rapid-strike',
  'ogerpon-wellspring': 'ogerpon-wellspring-mask',
  'ogerpon-hearthflame': 'ogerpon-hearthflame-mask',
  'ogerpon-cornerstone': 'ogerpon-cornerstone-mask',
  indeedee: 'indeedee-male',
  'indeedee-f': 'indeedee-female',
  basculegion: 'basculegion-male',
  'basculegion-f': 'basculegion-female',
  tornadus: 'tornadus-incarnate',
  landorus: 'landorus-incarnate',
  thundurus: 'thundurus-incarnate',
  enamorus: 'enamorus-incarnate',
  palafin: 'palafin-zero',
  maushold: 'maushold-family-of-four',
  tatsugiri: 'tatsugiri-curly',
  mimikyu: 'mimikyu-disguised',
  aegislash: 'aegislash-shield',
  toxtricity: 'toxtricity-amped',
  eiscue: 'eiscue-ice',
  giratina: 'giratina-altered',
  oinkologne: 'oinkologne-male',
  'oinkologne-f': 'oinkologne-female',
  dudunsparce: 'dudunsparce-two-segment',
  squawkabilly: 'squawkabilly-green-plumage',
  lycanroc: 'lycanroc-midday',
  meowstic: 'meowstic-male',
  'meowstic-f': 'meowstic-female',
  shaymin: 'shaymin-land',
  keldeo: 'keldeo-ordinary',
  meloetta: 'meloetta-aria',
  deoxys: 'deoxys-normal',
  zygarde: 'zygarde-50',
  morpeko: 'morpeko-full-belly',
};

const TOP_LIMIT = 20;

class RealPokemonDataService implements IPokemonDataService {
  private toPokeApiSlug(smogonName: string): string {
    const normalized = smogonName
      .toLowerCase()
      .replace(/['’.]/g, '')
      .replace(/\s+/g, '-');

    return POKEAPI_SLUG_OVERRIDES[normalized] ?? normalized;
  }

  private extractRating(filename: string): number {
    const match = filename.match(/-(\d+)\.json$/);
    return match ? Number(match[1]) : 0;
  }

  // 포켓몬 챔피언스 Regulation M-C 파일만 최우선으로 탐색 (구세대/SV 유입 차단)
  private async discoverChampionsRegMCFile(
    rule: BattleRule
  ): Promise<{ url: string; seasonLabel: string }> {
    const rootRes = await fetch('/smogon-stats/');
    if (!rootRes.ok) {
      throw new Error('통계 서버 목록을 불러오지 못했습니다.');
    }
    const rootHtml = await rootRes.text();
    const months = Array.from(rootHtml.matchAll(/href="(\d{4}-\d{2})\/"/g))
      .map((m) => m[1])
      .sort()
      .reverse()
      .slice(0, 6);

    // 1순위: 정확한 Champions Reg M-C / 2순위: 기타 최신 Champions 포맷
    const priorityPatterns =
      rule === 'single'
        ? [
            /^gen\d*champions.*bss.*regmc(?!bo3).*-\d+\.json$/i,
            /^gen\d*champions.*bss.*regmc.*-\d+\.json$/i,
            /^gen\d*champions.*(single|ou).*regmc.*-\d+\.json$/i,
            /^gen\d*champions.*bss.*-\d+\.json$/i,
            /^gen\d*champions.*ou.*-\d+\.json$/i,
          ]
        : [
            /^gen\d*champions.*vgc.*regmc(?!bo3).*-\d+\.json$/i,
            /^gen\d*champions.*vgc.*regmc.*-\d+\.json$/i,
            /^gen\d*champions.*double.*regmc.*-\d+\.json$/i,
            /^gen\d*champions.*(vgc|double).*-\d+\.json$/i,
          ];

    // 월별 Chaos 파일 목록 캐싱
    const monthFiles: { month: string; files: string[] }[] = [];
    for (const month of months) {
      const chaosRes = await fetch(`/smogon-stats/${month}/chaos/`);
      if (!chaosRes.ok) continue;
      const chaosHtml = await chaosRes.text();
      const files = Array.from(chaosHtml.matchAll(/href="([^"]+\.json)"/g)).map(
        (m) => m[1]
      );
      monthFiles.push({ month, files });
    }

    // 우선순위가 높은 패턴(Reg M-C)부터 최근 월 순으로 탐색
    for (const regex of priorityPatterns) {
      for (const { month, files } of monthFiles) {
        const matched = files.filter((file) => regex.test(file));
        if (matched.length === 0) continue;

        // 1500 -> 1630 -> 0 -> 그 외 순으로 표본이 안정적인 레이팅 파일 선택
        const byRating = new Map<number, string>();
        matched.forEach((f) => byRating.set(this.extractRating(f), f));

        const preferred =
          byRating.get(1500) ??
          byRating.get(1630) ??
          byRating.get(0) ??
          matched[0];

        const formatName = preferred.replace(/\.json$/, '');
        return {
          url: `/smogon-stats/${month}/chaos/${preferred}`,
          seasonLabel: `Pokémon Champions · ${month} (${formatName})`,
        };
      }
    }

    throw new Error(
      `Pokémon Champions Regulation M-C (${rule === 'single' ? '싱글' : '더블'}) 통계 파일을 찾지 못했습니다.`
    );
  }

  private async fetchPokeApiWithFallback(
    smogonName: string
  ): Promise<PokeApiRawResponse | null> {
    const slug = this.toPokeApiSlug(smogonName);
    const firstRes = await fetch(`https://pokeapi.co/api/v2/pokemon/${slug}`);
    if (firstRes.ok) {
      return (await firstRes.json()) as PokeApiRawResponse;
    }

    // Champions 신규 메가진화 폼 등이 PokéAPI에 아직 없을 경우 기본 종 슬러그로 폴백
    const baseSlug = slug.split('-')[0];
    if (baseSlug && baseSlug !== slug) {
      const fallbackRes = await fetch(
        `https://pokeapi.co/api/v2/pokemon/${baseSlug}`
      );
      if (fallbackRes.ok) {
        return (await fallbackRes.json()) as PokeApiRawResponse;
      }
    }

    return null;
  }

  public async getPokemonStats(rule: BattleRule): Promise<PokemonStat[]> {
    const { url, seasonLabel } = await this.discoverChampionsRegMCFile(rule);
    console.log(`[RealService] Champions Reg M-C API 호출: ${url}`);

    const chaosRes = await fetch(url);
    if (!chaosRes.ok) {
      throw new Error(`통계 JSON 로드 실패 (${chaosRes.status})`);
    }
    const chaosJson: SmogonChaosRawResponse = await chaosRes.json();

    const topEntries = Object.entries(chaosJson.data)
      .filter(([, entry]) => entry.usage > 0)
      .sort((a, b) => b[1].usage - a[1].usage)
      .slice(0, TOP_LIMIT);

    // 상위 20마리가 사용하는 기술/도구/특성 키를 모아 일괄 한글 번역 준비
    const moveKeys: string[] = [];
    const itemKeys: string[] = [];
    const abilityKeys: string[] = [];

    for (const [, entry] of topEntries) {
      if (entry.Moves) {
        moveKeys.push(
          ...Object.entries(entry.Moves)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([k]) => k)
        );
      }
      if (entry.Items) {
        itemKeys.push(
          ...Object.entries(entry.Items)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([k]) => k)
        );
      }
      if (entry.Abilities) {
        abilityKeys.push(
          ...Object.entries(entry.Abilities)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([k]) => k)
        );
      }
    }

    // PokéAPI 포켓몬 정보 조회와 기술/도구/특성 한글 번역을 동시에 실행
    const [, pokeResults] = await Promise.all([
      KoreanTranslator.preload({
        moves: moveKeys,
        items: itemKeys,
        abilities: abilityKeys,
      }),
      Promise.all(
        topEntries.map(async ([smogonName, battleRaw], index) => {
          try {
            const pokeRaw = await this.fetchPokeApiWithFallback(smogonName);
            if (!pokeRaw) return null;

            let speciesRaw: PokeApiSpeciesResponse | null = null;
            if (pokeRaw.species?.url) {
              const spRes = await fetch(pokeRaw.species.url);
              if (spRes.ok) {
                speciesRaw = await spRes.json();
              }
            }

            return { smogonName, battleRaw, pokeRaw, speciesRaw, index };
          } catch {
            return null;
          }
        })
      ),
    ]);

    return pokeResults
      .filter(
        (item): item is NonNullable<typeof item> => item !== null
      )
      .map(({ smogonName, battleRaw, pokeRaw, speciesRaw, index }) =>
        PokemonDataAdapter.toPokemonStat({
          smogonName,
          rank: index + 1,
          seasonLabel,
          battleRaw,
          pokeRaw,
          speciesRaw,
        })
      );
  }
}

// Proxy: 대용량 통계 JSON 및 다중 PokéAPI 요청 결과를 5분간 캐싱
export class PokemonApiProxy implements IPokemonDataService {
  private readonly realService: RealPokemonDataService;
  private readonly cache: Map<
    BattleRule,
    { data: PokemonStat[]; timestamp: number }
  >;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  constructor() {
    this.realService = new RealPokemonDataService();
    this.cache = new Map();
  }

  public async getPokemonStats(rule: BattleRule): Promise<PokemonStat[]> {
    const cached = this.cache.get(rule);
    const now = Date.now();

    if (cached && now - cached.timestamp < this.CACHE_TTL_MS) {
      console.log(`[Proxy] 캐시 적중(Cache Hit)! API 재호출 생략 (룰: ${rule})`);
      return cached.data;
    }

    console.log(`[Proxy] 캐시 없음(Cache Miss). Champions Reg M-C 요청 위임`);
    const freshData = await this.realService.getPokemonStats(rule);
    this.cache.set(rule, { data: freshData, timestamp: now });
    return freshData;
  }
}