import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PokemonStat } from '../../models/PokemonStat';

// Product 인터페이스: 생성될 통계 차트 객체의 공통 규격
export interface IStatChart {
  readonly title: string;
  render(data: PokemonStat[]): ReactNode;
}

// 구체 Product 1: 사용률(%) 막대 차트
class UsageRateChart implements IStatChart {
  public readonly title = '포켓몬 사용률 TOP 통계 (%)';

  public render(data: PokemonStat[]): ReactNode {
    return (
      <div style={{ width: '100%', height: 280 }}>
        <ResponsiveContainer>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="koreanName" />
            <YAxis unit="%" />
            <Tooltip />
            <Bar dataKey="usageRate" name="사용률(%)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
}

// 구체 Product 2: 승률(%) 막대 차트
class WinRateChart implements IStatChart {
  public readonly title = '포켓몬 승률 비교 (%)';

  public render(data: PokemonStat[]): ReactNode {
    return (
      <div style={{ width: '100%', height: 280 }}>
        <ResponsiveContainer>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="koreanName" />
            <YAxis domain={[45, 60]} unit="%" />
            <Tooltip />
            <Bar dataKey="winRate" name="승률(%)" fill="#10b981" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
}

// Creator 추상 클래스: 팩토리 메서드(createChart)를 선언
export abstract class StatChartCreator {
  // ★ Factory Method
  public abstract createChart(): IStatChart;

  // 팩토리 메서드로 생성된 차트를 공통 카드 UI로 감싸 렌더링
  public renderWidget(data: PokemonStat[]): ReactNode {
    const chart = this.createChart();
    return (
      <section
        style={{
          padding: '16px',
          borderRadius: '12px',
          border: '1px solid #e5e7eb',
          backgroundColor: '#ffffff',
        }}
      >
        <h3 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>{chart.title}</h3>
        {chart.render(data)}
      </section>
    );
  }
}

// 구체 Creator 1: 사용률 차트 생성기
export class UsageChartCreator extends StatChartCreator {
  public createChart(): IStatChart {
    return new UsageRateChart();
  }
}

// 구체 Creator 2: 승률 차트 생성기
export class WinRateChartCreator extends StatChartCreator {
  public createChart(): IStatChart {
    return new WinRateChart();
  }
}