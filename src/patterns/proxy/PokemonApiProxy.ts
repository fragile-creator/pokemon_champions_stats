import type {
  BattleRule,
  ChampionsBattleRawResponse,
  PokeApiRawResponse,
  PokemonStat,
} from '../../models/PokemonStat';
import { PokemonDataAdapter } from '../adapter/PokemonDataAdapter';

// Subject 인터페이스: 실제 서비스와 프록시가 동일한 메서드를 제공하도록 강제
export interface IPokemonDataService {
  getPokemonStats(rule: BattleRule): Promise<PokemonStat[]>;
}

// RealSubject: 실제로 외부 API(PokéAPI + 배틀 통계)를 호출하고 어댑터로 변환하는 클래스
class RealPokemonDataService implements IPokemonDataService {
  // 배틀 통계 원본 데이터 (실시간 PokéAPI와 결합하여 사용)
  private readonly rawBattleDatabase: ChampionsBattleRawResponse[] = [
    // 싱글 배틀 통계
    {
      dex_id: 987, // 날개치는머리
      ko_name: '날개치는머리',
      rule: 'single',
      rank_no: 1,
      usage_pct: 38.4,
      win_pct: 53.2,
      moves: [['문포스', 96.1], ['섀도볼', 91.4], ['매지컬플레임', 64.2]],
      items: [['부스트에너지', 68.5], ['구애안경', 21.0]],
    },
    {
      dex_id: 149, // 망나뇽
      ko_name: '망나뇽',
      rule: 'single',
      rank_no: 2,
      usage_pct: 34.1,
      win_pct: 52.8,
      moves: [['신속', 94.0], ['지진', 82.3], ['용의춤', 71.5]],
      items: [['구애머리띠', 45.2], ['속임수주사위', 33.8]],
    },
    {
      dex_id: 887, // 드래펄트
      ko_name: '드래펄트',
      rule: 'single',
      rank_no: 3,
      usage_pct: 27.9,
      win_pct: 50.9,
      moves: [['드래곤애로', 88.7], ['유턴', 79.4], ['도깨비불', 52.1]],
      items: [['기합의띠', 41.0], ['구애스카프', 35.6]],
    },
    {
      dex_id: 1000, // 타부자고
      ko_name: '타부자고',
      rule: 'single',
      rank_no: 4,
      usage_pct: 24.5,
      win_pct: 51.7,
      moves: [['골드러시', 98.2], ['섀도볼', 95.0], ['나쁜음모', 68.9]],
      items: [['구애스카프', 44.1], ['은밀망토', 29.4]],
    },
    // 더블 배틀 통계
    {
      dex_id: 727, // 어흥염
      ko_name: '어흥염',
      rule: 'double',
      rank_no: 1,
      usage_pct: 54.8,
      win_pct: 54.6,
      moves: [['속이다', 98.9], ['막말내뱉기', 91.2], ['플레어드라이브', 87.5]],
      items: [['돌격조끼', 48.3], ['방진고글', 36.1]],
    },
    {
      dex_id: 987, // 날개치는머리
      ko_name: '날개치는머리',
      rule: 'double',
      rank_no: 2,
      usage_pct: 46.2,
      win_pct: 52.4,
      moves: [['문포스', 97.4], ['매지컬샤인', 89.1], ['방어', 76.8]],
      items: [['부스트에너지', 61.2], ['기합의띠', 28.9]],
    },
    {
      dex_id: 812, // 고릴타
      ko_name: '고릴타',
      rule: 'double',
      rank_no: 3,
      usage_pct: 39.7,
      win_pct: 53.1,
      moves: [['그래스슬라이더', 95.6], ['속이다', 93.4], ['우드해머', 78.2]],
      items: [['돌격조끼', 64.0], ['기적의씨', 24.5]],
    },
    {
      dex_id: 149, // 망나뇽
      ko_name: '망나뇽',
      rule: 'double',
      rank_no: 4,
      usage_pct: 22.3,
      win_pct: 51.2,
      moves: [['신속', 96.5], ['분함의발구르기', 81.0], ['방어', 65.4]],
      items: [['구애머리띠', 52.1], ['클리어참', 34.7]],
    },
  ];

  public async getPokemonStats(rule: BattleRule): Promise<PokemonStat[]> {
    console.log(`[RealService] 외부 API 호출 실행 (룰: ${rule})`);
    const filtered = this.rawBattleDatabase.filter((item) => item.rule === rule);

    // 실제 PokéAPI에서 실시간 도감/이미지 데이터를 병렬로 받아와 Adapter로 결합
    const results = await Promise.all(
      filtered.map(async (battleRaw) => {
        const response = await fetch(
          `https://pokeapi.co/api/v2/pokemon/${battleRaw.dex_id}`
        );
        const pokeRaw: PokeApiRawResponse = await response.json();
        return PokemonDataAdapter.toPokemonStat(pokeRaw, battleRaw);
      })
    );

    return results;
  }
}

// Proxy: 캐싱(Caching)을 담당하여 불필요한 외부 API 중복 호출을 차단하는 대리자 클래스
export class PokemonApiProxy implements IPokemonDataService {
  private realService: RealPokemonDataService;
  private cache: Map<BattleRule, { data: PokemonStat[]; timestamp: number }>;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 캐시 유효시간: 5분

  constructor() {
    this.realService = new RealPokemonDataService();
    this.cache = new Map();
  }

  public async getPokemonStats(rule: BattleRule): Promise<PokemonStat[]> {
    const cached = this.cache.get(rule);
    const now = Date.now();

    // 유효한 캐시가 있으면 외부 API를 호출하지 않고 즉시 반환
    if (cached && now - cached.timestamp < this.CACHE_TTL_MS) {
      console.log(`[Proxy] 캐시 적중(Cache Hit)! API 호출 생략 (룰: ${rule})`);
      return cached.data;
    }

    // 캐시가 없거나 만료된 경우에만 실제 서비스에 위임 후 결과 저장
    console.log(`[Proxy] 캐시 없음(Cache Miss). 실제 서비스에 요청 위임`);
    const freshData = await this.realService.getPokemonStats(rule);
    this.cache.set(rule, { data: freshData, timestamp: now });
    return freshData;
  }
}