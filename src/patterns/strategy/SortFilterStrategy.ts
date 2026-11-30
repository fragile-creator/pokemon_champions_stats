import type { PokemonStat } from '../../models/PokemonStat';

// Strategy 인터페이스: 모든 정렬 전략이 구현해야 하는 공통 규격
export interface IPokemonSortStrategy {
  readonly label: string;
  sort(list: PokemonStat[]): PokemonStat[];
}

// 구체 전략 1: 사용률 높은 순
export class UsageRateSortStrategy implements IPokemonSortStrategy {
  public readonly label = '사용률순';

  public sort(list: PokemonStat[]): PokemonStat[] {
    return [...list].sort((a, b) => b.usageRate - a.usageRate);
  }
}

// 구체 전략 2: 승률 높은 순
export class WinRateSortStrategy implements IPokemonSortStrategy {
  public readonly label = '승률순';

  public sort(list: PokemonStat[]): PokemonStat[] {
    return [...list].sort((a, b) => b.winRate - a.winRate);
  }
}

// 구체 전략 3: 한글 이름 가나다순
export class NameSortStrategy implements IPokemonSortStrategy {
  public readonly label = '이름순';

  public sort(list: PokemonStat[]): PokemonStat[] {
    return [...list].sort((a, b) =>
      a.koreanName.localeCompare(b.koreanName, 'ko')
    );
  }
}

// Context 클래스: 현재 선택된 전략을 보관하고 실행
export class PokemonListSorter {
  private strategy: IPokemonSortStrategy;

  constructor(initialStrategy: IPokemonSortStrategy) {
    this.strategy = initialStrategy;
  }

  public setStrategy(strategy: IPokemonSortStrategy): void {
    this.strategy = strategy;
  }

  public getCurrentLabel(): string {
    return this.strategy.label;
  }

  public executeSort(list: PokemonStat[]): PokemonStat[] {
    return this.strategy.sort(list);
  }
}