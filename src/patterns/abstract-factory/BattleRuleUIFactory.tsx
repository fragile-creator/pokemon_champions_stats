import type { ReactNode } from 'react';
import type { BattleRule } from '../../models/PokemonStat';

export interface IRuleBanner {
  render(seasonLabel?: string): ReactNode;
}

export interface IRankBadge {
  render(rank: number): ReactNode;
}

export interface IBattleRuleUIFactory {
  createBanner(): IRuleBanner;
  createRankBadge(): IRankBadge;
}

function getRankTierClass(rank: number): string {
  if (rank === 1) return 'rank-badge--gold';
  if (rank === 2) return 'rank-badge--silver';
  if (rank === 3) return 'rank-badge--bronze';
  return '';
}

class SingleRuleBanner implements IRuleBanner {
  public render(seasonLabel?: string): ReactNode {
    return (
      <div className="rule-banner rule-banner--single">
        <div className="rule-banner-main">
          <span className="rule-pill rule-pill--single">SINGLE · 3vs3</span>
          <h2>포켓몬 챔피언스 싱글 배틀 랭킹 (BSS)</h2>
        </div>
        <div className="rule-banner-meta">
          {seasonLabel ?? 'Pokémon Champions · 2026년 9월 9일(수)~2026년 12월 2일(수)'}
        </div>
      </div>
    );
  }
}

class SingleRankBadge implements IRankBadge {
  public render(rank: number): ReactNode {
    return (
      <span className={`rank-badge rank-badge--single ${getRankTierClass(rank)}`}>
        #{rank}
      </span>
    );
  }
}

export class SingleBattleUIFactory implements IBattleRuleUIFactory {
  public createBanner(): IRuleBanner {
    return new SingleRuleBanner();
  }
  public createRankBadge(): IRankBadge {
    return new SingleRankBadge();
  }
}

class DoubleRuleBanner implements IRuleBanner {
  public render(seasonLabel?: string): ReactNode {
    return (
      <div className="rule-banner rule-banner--double">
        <div className="rule-banner-main">
          <span className="rule-pill rule-pill--double">DOUBLE · 4vs4</span>
          <h2>포켓몬 챔피언스 더블 배틀 랭킹 (VGC)</h2>
        </div>
       <div className="rule-banner-meta">
          {seasonLabel ?? 'Pokémon Champions · 2026년 9월 9일(수)~2026년 12월 2일(수)'}
        </div>
      </div>
    );
  }
}

class DoubleRankBadge implements IRankBadge {
  public render(rank: number): ReactNode {
    return (
      <span className={`rank-badge rank-badge--double ${getRankTierClass(rank)}`}>
        #{rank}
      </span>
    );
  }
}

export class DoubleBattleUIFactory implements IBattleRuleUIFactory {
  public createBanner(): IRuleBanner {
    return new DoubleRuleBanner();
  }
  public createRankBadge(): IRankBadge {
    return new DoubleRankBadge();
  }
}

export function getBattleRuleUIFactory(rule: BattleRule): IBattleRuleUIFactory {
  return rule === 'single'
    ? new SingleBattleUIFactory()
    : new DoubleBattleUIFactory();
}