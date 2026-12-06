import type { BattleRule, PokemonStat } from '../../models/PokemonStat';
import {
  AppStateSubject,
  type AppState,
  type IObserver,
} from '../observer/AppStateSubject';
import {
  PokemonApiProxy,
  type PokemonStatsPageResult,
  type RawSearchHit,
} from '../proxy/PokemonApiProxy';
import { FirebaseManager } from '../singleton/FirebaseManager';
import {
  NameSortStrategy,
  PokemonListSorter,
  UsageRateSortStrategy,
  WinRateSortStrategy,
  type IPokemonSortStrategy,
} from '../strategy/SortFilterStrategy';

export type SortType = 'usage' | 'win' | 'name';

// ★ Facade: 복잡한 하위 패턴 5종을 하나의 간단한 인터페이스로 통합 제공
export class PokemonServiceFacade {
  private readonly apiProxy: PokemonApiProxy;
  private readonly sorter: PokemonListSorter;
  private readonly firebaseManager: FirebaseManager;
  private readonly stateSubject: AppStateSubject;

  private readonly strategies: Record<SortType, IPokemonSortStrategy> = {
    usage: new UsageRateSortStrategy(),
    win: new WinRateSortStrategy(),
    name: new NameSortStrategy(),
  };

  constructor() {
    this.apiProxy = new PokemonApiProxy();
    this.sorter = new PokemonListSorter(this.strategies.usage);
    this.firebaseManager = FirebaseManager.getInstance();
    this.stateSubject = new AppStateSubject();
  }

  // 1-A. 최초 30마리 조회 (Proxy 캐시 + 지연 로딩) + 정렬 (Strategy)
  public async fetchPokemonStatsPage(
    rule: BattleRule,
    sortType: SortType,
    pageSize = 30
  ): Promise<PokemonStatsPageResult> {
    const page = await this.apiProxy.getInitialPage(rule, pageSize);
    return {
      ...page,
      items: this.sortPokemonStats(page.items, sortType),
    };
  }

  // 1-B. 다음 30마리 추가 로드 (지연 로딩)
  public async loadMorePokemonStats(
    rule: BattleRule,
    sortType: SortType,
    pageSize = 30
  ): Promise<PokemonStatsPageResult> {
    const page = await this.apiProxy.loadMore(rule, pageSize);
    return {
      ...page,
      items: this.sortPokemonStats(page.items, sortType),
    };
  }

  // 1-C. 파트너 클릭·검색 시 미로드 포켓몬 1마리 즉시 로드
  public async loadPokemonByName(
    rule: BattleRule,
    smogonName: string,
    sortType: SortType
  ): Promise<PokemonStatsPageResult & { target: PokemonStat | null }> {
    const res = await this.apiProxy.loadSingleByName(rule, smogonName);
    return {
      ...res,
      items: this.sortPokemonStats(res.items, sortType),
    };
  }

  // 1-D. 아직 로드되지 않은 하위권 포켓몬 영문명 검색
  public searchUnloadedPokemon(
    rule: BattleRule,
    keyword: string
  ): RawSearchHit[] {
    return this.apiProxy.searchRawByKeyword(rule, keyword);
  }

  // 2. 이미 불러온 데이터 정렬 기준 교체 (Strategy)
  public sortPokemonStats(
    stats: PokemonStat[],
    sortType: SortType
  ): PokemonStat[] {
    this.sorter.setStrategy(this.strategies[sortType]);
    return this.sorter.executeSort(stats);
  }

  // 3. Firebase 아이디/비밀번호 회원가입 · 로그인 · 로그아웃 (Singleton)
  public isFirebaseConfigured(): boolean {
    return this.firebaseManager.isConfigured();
  }

  public async register(id: string, password: string): Promise<void> {
    await this.firebaseManager.registerWithId(id, password);
  }

  public async login(id: string, password: string): Promise<void> {
    await this.firebaseManager.loginWithId(id, password);
  }

  public async logout(): Promise<void> {
    await this.firebaseManager.logout();
  }

  // 4. 즐겨찾기 토글 및 상태 구독 (Observer)
  public toggleFavorite(pokemonId: number): void {
    this.stateSubject.toggleFavorite(pokemonId);
  }

  public getCurrentState(): AppState {
    return this.stateSubject.getState();
  }

  public subscribeState(onChange: (state: AppState) => void): () => void {
    const observer: IObserver = { update: onChange };
    this.stateSubject.subscribe(observer);
    return () => this.stateSubject.unsubscribe(observer);
  }
}

export const pokemonFacade = new PokemonServiceFacade();