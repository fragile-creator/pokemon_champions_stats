import type {
  BattleRule,
  PokeApiRawResponse,
  PokeApiSpeciesResponse,
  PokemonStat,
  SmogonChaosRawResponse,
} from '../../models/PokemonStat';
import { PokemonDataAdapter } from '../adapter/PokemonDataAdapter';

export interface IPokemonDataService {
  getPokemonStats(rule: BattleRule): Promise<PokemonStat[]>;
}

// Smogon 폼 이름 -> PokéAPI 슬러그 예외 매핑 테이블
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

    if (POKEAPI_SLUG_OVERRIDES[normalized]) {
      return POKEAPI_SLUG_OVERRIDES[normalized];
    }
    return normalized;
  }

  private extractRating(filename: string): number {
    const match = filename.match(/-(\d+)\.json$/);
    return match ? Number(match[1]) : 0;
  }

  // 최신 월간 폴더와 배틀 룰에 맞는 Chaos JSON 파일 경로를 자동 탐색
  private async discoverLatestChaosFile(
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
      .reverse();

    const patterns =
      rule === 'single'
        ? [
            /champions.*single/i,
            /^gen\d+bss[a-z0-9]*-\d+\.json$/i,
            /^gen\d+ou-\d+\.json$/i,
          ]
        : [
            /champions.*double/i,
            /^gen\d+vgc\d+[a-z0-9]*-\d+\.json$/i,
            /^gen\d+doublesou-\d+\.json$/i,
          ];

    for (const month of months.slice(0, 3)) {
      const chaosRes = await fetch(`/smogon-stats/${month}/chaos/`);
      if (!chaosRes.ok) continue;
      const chaosHtml = await chaosRes.text();
      const jsonFiles = Array.from(chaosHtml.matchAll(/href="([^"]+\.json)"/g)).map(
        (m) => m[1]
      );

      for (const regex of patterns) {
        const matched = jsonFiles.filter((file) => regex.test(file));
        if (matched.length === 0) continue;

        // 표본이 충분하면서 상위권 데이터인 1630/1500 등급 우선 선택
        const sorted = matched.sort(
          (a, b) => this.extractRating(b) - this.extractRating(a)
        );
        const preferred =
          sorted.find((f) => this.extractRating(f) <= 1630) ?? sorted[0];

        const formatName = preferred.replace(/\.json$/, '');
        return {
          url: `/smogon-stats/${month}/chaos/${preferred}`,
          seasonLabel: `${month} · ${formatName}`,
        };
      }
    }

    throw new Error('해당 배틀 룰의 최신 통계 파일을 찾지 못했습니다.');
  }

  public async getPokemonStats(rule: BattleRule): Promise<PokemonStat[]> {
    const { url, seasonLabel } = await this.discoverLatestChaosFile(rule);
    console.log(`[RealService] 최신 실측 통계 API 호출: ${url}`);

    const chaosRes = await fetch(url);
    if (!chaosRes.ok) {
      throw new Error(`통계 JSON 로드 실패 (${chaosRes.status})`);
    }
    const chaosJson: SmogonChaosRawResponse = await chaosRes.json();

    // 사용률 상위 TOP_LIMIT 마리 추출
    const topEntries = Object.entries(chaosJson.data)
      .filter(([, entry]) => entry.usage > 0)
      .sort((a, b) => b[1].usage - a[1].usage)
      .slice(0, TOP_LIMIT);

    // 각 포켓몬의 PokéAPI 상세 정보 + 한글명을 병렬로 조회 (개별 실패 시 안전하게 건너뜀)
    const settled = await Promise.all(
      topEntries.map(async ([smogonName, battleRaw], index) => {
        try {
          const slug = this.toPokeApiSlug(smogonName);
          const pokeRes = await fetch(
            `https://pokeapi.co/api/v2/pokemon/${slug}`
          );
          if (!pokeRes.ok) return null;
          const pokeRaw: PokeApiRawResponse = await pokeRes.json();

          let speciesRaw: PokeApiSpeciesResponse | null = null;
          if (pokeRaw.species?.url) {
            const spRes = await fetch(pokeRaw.species.url);
            if (spRes.ok) {
              speciesRaw = await spRes.json();
            }
          }

          return PokemonDataAdapter.toPokemonStat({
            smogonName,
            rank: index + 1,
            seasonLabel,
            battleRaw,
            pokeRaw,
            speciesRaw,
          });
        } catch {
          return null;
        }
      })
    );

    return settled.filter((item): item is PokemonStat => item !== null);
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

    console.log(`[Proxy] 캐시 없음(Cache Miss). 최신 실측 통계 요청 위임`);
    const freshData = await this.realService.getPokemonStats(rule);
    this.cache.set(rule, { data: freshData, timestamp: now });
    return freshData;
  }
}