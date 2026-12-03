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
import type { PokemonStat, StatEntry } from '../../models/PokemonStat';

// =========================================================
// Part 1. 전체 랭킹 비교 차트 Factory Method (Recharts)
// =========================================================

export interface IStatChart {
  readonly title: string;
  render(data: PokemonStat[]): ReactNode;
}

class UsageRateChart implements IStatChart {
  public readonly title = '상위 포켓몬 사용률 분포 (%)';

  public render(data: PokemonStat[]): ReactNode {
    return (
      <div style={{ width: '100%', height: 340 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="koreanName"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={0}
              angle={-30}
              textAnchor="end"
            />
            <YAxis unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip />
            <Bar dataKey="usageRate" name="사용률(%)" fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
}

class WinRateChart implements IStatChart {
  public readonly title = '상위 포켓몬 기대 승률 지표 GXE (%)';

  public render(data: PokemonStat[]): ReactNode {
    return (
      <div style={{ width: '100%', height: 340 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="koreanName"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={0}
              angle={-30}
              textAnchor="end"
            />
            <YAxis domain={[40, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip />
            <Bar dataKey="winRate" name="기대승률(%)" fill="#059669" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
}

export abstract class StatChartCreator {
  public abstract createChart(): IStatChart;

  public renderWidget(data: PokemonStat[]): ReactNode {
    const chart = this.createChart();
    return (
      <section className="db-panel chart-panel">
        <div className="db-panel-header">
          <h3>{chart.title}</h3>
          <span className="db-panel-sub">Factory Method · Recharts</span>
        </div>
        {chart.render(data)}
      </section>
    );
  }
}

export class UsageChartCreator extends StatChartCreator {
  public createChart(): IStatChart {
    return new UsageRateChart();
  }
}

export class WinRateChartCreator extends StatChartCreator {
  public createChart(): IStatChart {
    return new WinRateChart();
  }
}

// =========================================================
// Part 2. pokedb.tokyo 스타일 상세 채용률 가로 바 위젯 Factory Method
// =========================================================

export interface IDetailStatWidget {
  readonly title: string;
  readonly badge: string;
  readonly barColor: string;
  readonly emptyMessage: string;
}

class GaugeWidgetConfig implements IDetailStatWidget {
  public readonly title: string;
  public readonly badge: string;
  public readonly barColor: string;
  public readonly emptyMessage: string;

  constructor(
    title: string,
    badge: string,
    barColor: string,
    emptyMessage = '집계된 데이터가 없습니다.'
  ) {
    this.title = title;
    this.badge = badge;
    this.barColor = barColor;
    this.emptyMessage = emptyMessage;
  }
}

export abstract class DetailStatWidgetCreator {
  public abstract createConfig(): IDetailStatWidget;

  public renderWidget(
    entries: StatEntry[],
    options?: {
      resolveLabel?: (rawName: string) => string;
      onSelectItem?: (rawName: string) => void;
      isClickable?: (rawName: string) => boolean;
    }
  ): ReactNode {
    const config = this.createConfig();
    const maxRate = entries.length > 0 ? Math.max(...entries.map((e) => e.rate), 1) : 100;

    return (
      <section className="db-widget">
        <header className="db-widget-header">
          <h4>{config.title}</h4>
          <span className="db-widget-badge">{config.badge}</span>
        </header>

        {entries.length === 0 ? (
          <p className="db-widget-empty">{config.emptyMessage}</p>
        ) : (
          <ul className="gauge-list">
            {entries.map((entry, idx) => {
              const displayLabel = options?.resolveLabel
                ? options.resolveLabel(entry.name)
                : entry.name;
              const clickable =
                Boolean(options?.onSelectItem) &&
                (!options?.isClickable || options.isClickable(entry.name));
              const barWidth = Math.max(4, Math.min(100, (entry.rate / maxRate) * 100));

              return (
                <li
                  key={`${entry.name}-${idx}`}
                  className={`gauge-row ${clickable ? 'gauge-row--clickable' : ''}`}
                  onClick={
                    clickable ? () => options?.onSelectItem?.(entry.name) : undefined
                  }
                >
                  <div className="gauge-row-top">
                    <span className="gauge-rank">{idx + 1}</span>
                    <span className="gauge-name">{displayLabel}</span>
                    <span className="gauge-rate">{entry.rate.toFixed(1)}%</span>
                  </div>
                  <div className="gauge-track">
                    <div
                      className="gauge-fill"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: config.barColor,
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }
}

export class MovesWidgetCreator extends DetailStatWidgetCreator {
  public createConfig(): IDetailStatWidget {
    return new GaugeWidgetConfig('기술 (Moves)', 'TOP 10', '#2563eb');
  }
}

export class ItemsWidgetCreator extends DetailStatWidgetCreator {
  public createConfig(): IDetailStatWidget {
    return new GaugeWidgetConfig('지닌물건 (Items)', 'TOP 6', '#7c3aed');
  }
}

export class AbilitiesWidgetCreator extends DetailStatWidgetCreator {
  public createConfig(): IDetailStatWidget {
    return new GaugeWidgetConfig('특성 (Abilities)', 'TOP 4', '#059669');
  }
}

export class NaturesWidgetCreator extends DetailStatWidgetCreator {
  public createConfig(): IDetailStatWidget {
    return new GaugeWidgetConfig('성격 (Natures)', 'TOP 6', '#d97706');
  }
}

export class TeammatesWidgetCreator extends DetailStatWidgetCreator {
  public createConfig(): IDetailStatWidget {
    return new GaugeWidgetConfig('함께 쓰이는 포켓몬 (Teammates)', 'TOP 6', '#db2777');
  }
}