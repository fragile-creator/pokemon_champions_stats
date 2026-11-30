import type { ReactNode } from 'react';
import type { BattleRule } from '../../models/PokemonStat';

// Abstract Product A: 배틀 룰 상단 배너
export interface IRuleBanner {
  render(): ReactNode;
}

// Abstract Product B: 포켓몬 순위 배지
export interface IRankBadge {
  render(rank: number): ReactNode;
}

// ★ Abstract Factory 인터페이스: 관련된 UI 제품군(배너 + 배지)을 일괄 생성
export interface IBattleRuleUIFactory {
  createBanner(): IRuleBanner;
  createRankBadge(): IRankBadge;
}

// --- [싱글 배틀 제품군] ---
class SingleRuleBanner implements IRuleBanner {
  public render(): ReactNode {
    return (
      <div
        style={{
          padding: '16px 20px',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, #4338ca, #6366f1)',
          color: '#ffffff',
          marginBottom: '16px',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>싱글 배틀 (Single Battle 3vs3)</h2>
        <p style={{ margin: '6px 0 0', opacity: 0.9, fontSize: '0.9rem' }}>
          1대1 대면 돌파력과 스위퍼 중심의 포켓몬 챔피언스 랭크 통계
        </p>
      </div>
    );
  }
}

class SingleRankBadge implements IRankBadge {
  public render(rank: number): ReactNode {
    return (
      <span
        style={{
          padding: '4px 10px',
          borderRadius: '999px',
          backgroundColor: '#e0e7ff',
          color: '#3730a3',
          fontWeight: 700,
          fontSize: '0.85rem',
        }}
      >
        SINGLE #{rank}
      </span>
    );
  }
}

// 구체 팩토리 1: 싱글 배틀 전용 UI 팩토리
export class SingleBattleUIFactory implements IBattleRuleUIFactory {
  public createBanner(): IRuleBanner {
    return new SingleRuleBanner();
  }
  public createRankBadge(): IRankBadge {
    return new SingleRankBadge();
  }
}

// --- [더블 배틀 제품군] ---
class DoubleRuleBanner implements IRuleBanner {
  public render(): ReactNode {
    return (
      <div
        style={{
          padding: '16px 20px',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, #047857, #10b981)',
          color: '#ffffff',
          marginBottom: '16px',
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>더블 배틀 (Double Battle 4vs4)</h2>
        <p style={{ margin: '6px 0 0', opacity: 0.9, fontSize: '0.9rem' }}>
          속이다·방어 등 팀 시너지 중심의 공식 대회(VGC) 규격 랭크 통계
        </p>
      </div>
    );
  }
}

class DoubleRankBadge implements IRankBadge {
  public render(rank: number): ReactNode {
    return (
      <span
        style={{
          padding: '4px 10px',
          borderRadius: '999px',
          backgroundColor: '#d1fae5',
          color: '#065f46',
          fontWeight: 700,
          fontSize: '0.85rem',
        }}
      >
        DOUBLE #{rank}
      </span>
    );
  }
}

// 구체 팩토리 2: 더블 배틀 전용 UI 팩토리
export class DoubleBattleUIFactory implements IBattleRuleUIFactory {
  public createBanner(): IRuleBanner {
    return new DoubleRuleBanner();
  }
  public createRankBadge(): IRankBadge {
    return new DoubleRankBadge();
  }
}

// 룰 문자열에 따라 알맞은 팩토리 인스턴스를 반환하는 헬퍼 함수
export function getBattleRuleUIFactory(rule: BattleRule): IBattleRuleUIFactory {
  return rule === 'single'
    ? new SingleBattleUIFactory()
    : new DoubleBattleUIFactory();
}