import type { BattleRule, PokemonStat } from '../../models/PokemonStat';
import {
  AppStateSubject,
  type AppState,
  type IObserver,
} from '../observer/AppStateSubject';
import { PokemonApiProxy } from '../proxy/PokemonApiProxy';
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

  // 1. 통계 데이터 조회 (Proxy -> RealService -> Adapter) + 정렬 (Strategy)
  public async fetchPokemonStats(
    rule: BattleRule,
    sortType: SortType
  ): Promise<PokemonStat[]> {
    const stats = await this.apiProxy.getPokemonStats(rule);
    return this.sortPokemonStats(stats, sortType);
  }

  // 2. 이미 불러온 데이터 정렬 기준 교체 (Strategy)
  public sortPokemonStats(
    stats: PokemonStat[],
    sortType: SortType
  ): PokemonStat[] {
    this.sorter.setStrategy(this.strategies[sortType]);
    return this.sorter.executeSort(stats);
  }

  // 3. Firebase 로그인 / 로그아웃 (Singleton)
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

// 앱 전역에서 공유할 Facade 인스턴스
export const pokemonFacade = new PokemonServiceFacade();