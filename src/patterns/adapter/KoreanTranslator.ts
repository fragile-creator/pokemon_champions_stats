type ResourceKind = 'move' | 'item' | 'ability';

interface NamedApiListResponse {
  results: { name: string; url: string }[];
}

interface LocalizedNameResponse {
  names: {
    language: { name: string };
    name: string;
  }[];
}

const CACHE_KEY = 'pochamp_ko_dict_v1';

// PokéAPI에 없거나 특수 처리해야 하는 기본 사전
const BUILTIN_KO_DICT: Record<string, string> = {
  'item:nothing': '없음',
  'move:nothing': '없음',
  'ability:nothing': '없음',
  'item:other': '기타',
  'move:other': '기타',
  'ability:other': '기타',
};

export class KoreanTranslator {
  private static cache: Record<string, string> = KoreanTranslator.loadCache();
  private static slugIndexMap: Partial<Record<ResourceKind, Map<string, string>>> = {};
  private static slugIndexPromises: Partial<Record<ResourceKind, Promise>>> = {};

  private static loadCache(): Record<string, string> {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? { ...BUILTIN_KO_DICT, ...JSON.parse(raw) } : { ...BUILTIN_KO_DICT };
    } catch {
      return { ...BUILTIN_KO_DICT };
    }
  }

  private static saveCache(): void {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.cache));
    } catch {
      // 저장 공간 초과 등 무시
    }
  }

  public static normalizeKey(raw: string): string {
    return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private static cacheKey(kind: ResourceKind, raw: string): string {
    return `${kind}:${this.normalizeKey(raw)}`;
  }

  private static formatFallback(raw: string): string {
    if (!raw || raw.toLowerCase() === 'nothing') return '없음';
    return raw
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  // PokéAPI의 전체 슬러그 목록을 최초 1회만 받아 압축 키(fakeout) -> 공식 슬러그(fake-out) 매핑
  private static async getSlugIndex(kind: ResourceKind): Promise> {
    const existing = this.slugIndexMap[kind];
    if (existing) return existing;

    if (!this.slugIndexPromises[kind]) {
      const limit = kind === 'item' ? 2500 : kind === 'move' ? 1500 : 500;
      this.slugIndexPromises[kind] = fetch(
        `https://pokeapi.co/api/v2/${kind}?limit=${limit}`
      )
        .then((res) => {
          if (!res.ok) throw new Error(`PokéAPI ${kind} 목록 조회 실패`);
          return res.json() as Promise<NamedApiListResponse>;
        })
        .then((json) => {
          const map = new Map<string, string>();
          for (const entry of json.results) {
            map.set(this.normalizeKey(entry.name), entry.name);
          }
          this.slugIndexMap[kind] = map;
          return map;
        })
        .catch(() => new Map<string, string>());
    }

    return this.slugIndexPromises[kind]!;
  }

  // 미번역 키들을 중복 없이 일괄 조회 (동시 요청 수 12개로 제한해 안정성 확보)
  public static async preload(keys: {
    moves: string[];
    items: string[];
    abilities: string[];
  }): Promise<void> {
    const tasks: { kind: ResourceKind; raw: string; key: string }[] = [];
    const seen = new Set<string>();

    const enqueue = (kind: ResourceKind, list: string[]) => {
      for (const raw of list) {
        const ck = this.cacheKey(kind, raw);
        if (this.cache[ck] || seen.has(ck)) continue;
        seen.add(ck);
        tasks.push({ kind, raw, key: ck });
      }
    };

    enqueue('move', keys.moves);
    enqueue('item', keys.items);
    enqueue('ability', keys.abilities);

    if (tasks.length === 0) return;

    const neededKinds = new Set(tasks.map((t) => t.kind));
    await Promise.all(
      Array.from(neededKinds).map((kind) => this.getSlugIndex(kind))
    );

    const CONCURRENCY = 12;
    let cursor = 0;

    const worker = async () => {
      while (cursor < tasks.length) {
        const task = tasks[cursor++];
        const index = this.slugIndexMap[task.kind];
        const normalized = this.normalizeKey(task.raw);
        const slug = index?.get(normalized);

        if (!slug) {
          this.cache[task.key] = this.formatFallback(task.raw);
          continue;
        }

        try {
          const res = await fetch(
            `https://pokeapi.co/api/v2/${task.kind}/${slug}`
          );
          if (!res.ok) {
            this.cache[task.key] = this.formatFallback(task.raw);
            continue;
          }
          const json: LocalizedNameResponse = await res.json();
          const ko = json.names.find((n) => n.language.name === 'ko')?.name;
          this.cache[task.key] = ko ?? this.formatFallback(task.raw);
        } catch {
          this.cache[task.key] = this.formatFallback(task.raw);
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => worker())
    );
    this.saveCache();
  }

  public static translate(kind: ResourceKind, raw: string): string {
    const ck = this.cacheKey(kind, raw);
    return this.cache[ck] ?? this.formatFallback(raw);
  }
}