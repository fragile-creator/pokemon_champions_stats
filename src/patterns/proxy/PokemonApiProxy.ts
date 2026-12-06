import type {
  BattleRule,
  PokeApiRawResponse,
  PokeApiSpeciesResponse,
  PokemonStat,
  SmogonChaosRawResponse,
  SmogonPokemonRawEntry,
} from '../../models/PokemonStat';
import { KoreanTranslator } from '../adapter/KoreanTranslator';
import { PokemonDataAdapter } from '../adapter/PokemonDataAdapter';

export interface PokemonStatsPageResult {
  items: PokemonStat[];
  totalCount: number;
  hasMore: boolean;
  seasonLabel: string;
}

export interface RawSearchHit {
  smogonName: string;
  rank: number;
  usageRate: number;
}

export interface IPokemonDataService {
  getInitialPage(rule: BattleRule, pageSize?: number): Promise<PokemonStatsPageResult>;
  loadMore(rule: BattleRule, pageSize?: number): Promise<PokemonStatsPageResult>;
  loadSingleByName(
    rule: BattleRule,
    smogonName: string
  ): Promise<PokemonStatsPageResult & { target: PokemonStat | null }>;
  searchRawByKeyword(rule: BattleRule, keyword: string): RawSearchHit[];
}

interface RankedRawEntry {
  smogonName: string;
  battleRaw: SmogonPokemonRawEntry;
  rank: number;
}

interface FetchedPokemonBundle {
  smogonName: string;
  battleRaw: SmogonPokemonRawEntry;
  pokeRaw: PokeApiRawResponse;
  speciesRaw: PokeApiSpeciesResponse | null;
  rank: number;
}

interface RuleCacheState {
  timestamp: number;
  seasonLabel: string;
  rankedRaw: RankedRawEntry[];
  nextCursor: number;
  loadedByLowerName: Record<string, PokemonStat>;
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

const DEFAULT_PAGE_SIZE = 30;
const POKEAPI_CONCURRENCY = 8;

class RealPokemonDataService {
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

    for (const regex of priorityPatterns) {
      for (const { month, files } of monthFiles) {
        const matched = files.filter((file) => regex.test(file));
        if (matched.length === 0) continue;

        const byRating: Record<number, string> = {};
        matched.forEach((f) => {
          byRating[this.extractRating(f)] = f;
        });

        const preferred =
          byRating[1500] ?? byRating[1630] ?? byRating[0] ?? matched[0];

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

  // 전체 원본 통계 JSON을 1회만 수신해 순위순 배열로 반환
  public async fetchFullDataset(
    rule: BattleRule
  ): Promise<{ rankedRaw: RankedRawEntry[]; seasonLabel: string }> {
    const { url, seasonLabel } = await this.discoverChampionsRegMCFile(rule);
    console.log(`[RealService] Champions Reg M-C 전체 JSON 수신: ${url}`);

    const chaosRes = await fetch(url);
    if (!chaosRes.ok) {
      throw new Error(`통계 JSON 로드 실패 (${chaosRes.status})`);
    }
    const chaosJson: SmogonChaosRawResponse = await chaosRes.json();

    const rankedRaw: RankedRawEntry[] = Object.entries(chaosJson.data)
      .filter(([, entry]) => entry.usage > 0)
      .sort((a, b) => b[1].usage - a[1].usage)
      .map(([smogonName, battleRaw], idx) => ({
        smogonName,
        battleRaw,
        rank: idx + 1,
      }));

    return { rankedRaw, seasonLabel };
  }

  // 요청된 일부 슬라이스만 PokéAPI + 한글 번역으로 변환 (동시성 제한 적용)
  public async hydrateEntries(
    entries: RankedRawEntry[],
    seasonLabel: string
  ): Promise<PokemonStat[]> {
    if (entries.length === 0) return [];

    const moveKeys: string[] = [];
    const itemKeys: string[] = [];
    const abilityKeys: string[] = [];

    for (const { battleRaw } of entries) {
      if (battleRaw.Moves) {
        moveKeys.push(
          ...Object.entries(battleRaw.Moves)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([k]) => k)
        );
      }
      if (battleRaw.Items) {
        itemKeys.push(
          ...Object.entries(battleRaw.Items)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([k]) => k)
        );
      }
      if (battleRaw.Abilities) {
        abilityKeys.push(
          ...Object.entries(battleRaw.Abilities)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([k]) => k)
        );
      }
    }

    const bundles: (FetchedPokemonBundle | null)[] = new Array(
      entries.length
    ).fill(null);
    let cursor = 0;

    const worker = async () => {
      while (cursor < entries.length) {
        const idx = cursor++;
        const { smogonName, battleRaw, rank } = entries[idx];
        try {
          const pokeRaw = await this.fetchPokeApiWithFallback(smogonName);
          if (!pokeRaw) continue;

          let speciesRaw: PokeApiSpeciesResponse | null = null;
          if (pokeRaw.species?.url) {
            const spRes = await fetch(pokeRaw.species.url);
            if (spRes.ok) {
              speciesRaw = (await spRes.json()) as PokeApiSpeciesResponse;
            }
          }

          bundles[idx] = { smogonName, battleRaw, pokeRaw, speciesRaw, rank };
        } catch {
          bundles[idx] = null;
        }
      }
    };

    await Promise.all([
      KoreanTranslator.preload({
        moves: moveKeys,
        items: itemKeys,
        abilities: abilityKeys,
      }),
      Promise.all(
        Array.from(
          { length: Math.min(POKEAPI_CONCURRENCY, entries.length) },
          () => worker()
        )
      ),
    ]);

    return bundles
      .filter((item): item is FetchedPokemonBundle => item !== null)
      .map(({ smogonName, battleRaw, pokeRaw, speciesRaw, rank }) =>
        PokemonDataAdapter.toPokemonStat({
          smogonName,
          rank,
          seasonLabel,
          battleRaw,
          pokeRaw,
          speciesRaw,
        })
      );
  }
}

// ★ Caching + Virtual Proxy (지연 로딩): 전체 JSON은 캐싱하고 30마리씩 점진적 변환
export class PokemonApiProxy implements IPokemonDataService {
  private readonly realService: RealPokemonDataService;
  private readonly ruleCache: Partial<Record<BattleRule, RuleCacheState>> = {};
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  constructor() {
    this.realService = new RealPokemonDataService();
  }

  private buildPageResult(state: RuleCacheState): PokemonStatsPageResult {
    const items = Object.values(state.loadedByLowerName).sort(
      (a, b) => a.rank - b.rank
    );
    return {
      items,
      totalCount: state.rankedRaw.length,
      hasMore: state.nextCursor < state.rankedRaw.length,
      seasonLabel: state.seasonLabel,
    };
  }

  private async ensureRuleCache(rule: BattleRule): Promise<RuleCacheState> {
    const existing = this.ruleCache[rule];
    const now = Date.now();

    if (existing && now - existing.timestamp < this.CACHE_TTL_MS) {
      return existing;
    }

    const { rankedRaw, seasonLabel } =
      await this.realService.fetchFullDataset(rule);
    const created: RuleCacheState = {
      timestamp: now,
      seasonLabel,
      rankedRaw,
      nextCursor: 0,
      loadedByLowerName: {},
    };
    this.ruleCache[rule] = created;
    return created;
  }

  public async getInitialPage(
    rule: BattleRule,
    pageSize = DEFAULT_PAGE_SIZE
  ): Promise<PokemonStatsPageResult> {
    const existing = this.ruleCache[rule];
    const now = Date.now();

    if (
      existing &&
      now - existing.timestamp < this.CACHE_TTL_MS &&
      existing.nextCursor > 0
    ) {
      console.log(
        `[Proxy] 캐시 적중(Cache Hit)! 기존 로드 ${Object.keys(existing.loadedByLowerName).length}마리 즉시 반환 (룰: ${rule})`
      );
      return this.buildPageResult(existing);
    }

    console.log(
      `[Proxy] 캐시 없음(Cache Miss). 전체 JSON 로드 후 상위 ${pageSize}마리 지연 변환 (룰: ${rule})`
    );
    const state = await this.ensureRuleCache(rule);
    return this.loadNextSlice(state, pageSize);
  }

  public async loadMore(
    rule: BattleRule,
    pageSize = DEFAULT_PAGE_SIZE
  ): Promise<PokemonStatsPageResult> {
    const state = await this.ensureRuleCache(rule);
    if (state.nextCursor >= state.rankedRaw.length) {
      return this.buildPageResult(state);
    }

    const startRank = state.nextCursor + 1;
    const endRank = Math.min(state.nextCursor + pageSize, state.rankedRaw.length);
    console.log(
      `[Proxy] 지연 로딩(Lazy Load): ${startRank}~${endRank}위 추가 변환 (전체 ${state.rankedRaw.length}마리)`
    );
    return this.loadNextSlice(state, pageSize);
  }

  private async loadNextSlice(
    state: RuleCacheState,
    pageSize: number
  ): Promise<PokemonStatsPageResult> {
    const slice = state.rankedRaw.slice(
      state.nextCursor,
      state.nextCursor + pageSize
    );
    state.nextCursor += slice.length;

    const unloaded = slice.filter(
      (entry) => !state.loadedByLowerName[entry.smogonName.toLowerCase()]
    );
    const hydrated = await this.realService.hydrateEntries(
      unloaded,
      state.seasonLabel
    );

    for (const stat of hydrated) {
      state.loadedByLowerName[stat.name.toLowerCase()] = stat;
    }

    return this.buildPageResult(state);
  }

  // 파트너 클릭 또는 전체 검색 시 미로드 포켓몬 1마리만 즉시 온디맨드 로드
  public async loadSingleByName(
    rule: BattleRule,
    smogonName: string
  ): Promise<PokemonStatsPageResult & { target: PokemonStat | null }> {
    const state = await this.ensureRuleCache(rule);
    const lower = smogonName.toLowerCase();
    const cachedTarget = state.loadedByLowerName[lower];

    if (cachedTarget) {
      return { ...this.buildPageResult(state), target: cachedTarget };
    }

    const rawEntry = state.rankedRaw.find(
      (entry) => entry.smogonName.toLowerCase() === lower
    );
    if (!rawEntry) {
      return { ...this.buildPageResult(state), target: null };
    }

    console.log(
      `[Proxy] 온디맨드 단건 로딩: #${rawEntry.rank} ${rawEntry.smogonName}`
    );
    const [hydrated] = await this.realService.hydrateEntries(
      [rawEntry],
      state.seasonLabel
    );
    if (hydrated) {
      state.loadedByLowerName[hydrated.name.toLowerCase()] = hydrated;
    }

    return {
      ...this.buildPageResult(state),
      target: hydrated ?? null,
    };
  }

  // 아직 화면에 로드되지 않은 전체 순위 중 영문명 일치 후보 탐색
  public searchRawByKeyword(rule: BattleRule, keyword: string): RawSearchHit[] {
    const state = this.ruleCache[rule];
    const trimmed = keyword.trim().toLowerCase();
    if (!state || trimmed.length < 2) return [];

    return state.rankedRaw
      .filter(
        (entry) =>
          !state.loadedByLowerName[entry.smogonName.toLowerCase()] &&
          entry.smogonName.toLowerCase().includes(trimmed)
      )
      .slice(0, 8)
      .map((entry) => ({
        smogonName: entry.smogonName,
        rank: entry.rank,
        usageRate: Number((entry.battleRaw.usage * 100).toFixed(2)),
      }));
  }
}