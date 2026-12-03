import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Database,
  Layers,
  LogIn,
  LogOut,
  Search,
  Star,
  Swords,
  UserPlus,
} from 'lucide-react';
import type { BattleRule, PokemonStat } from './models/PokemonStat';
import { getBattleRuleUIFactory } from './patterns/abstract-factory/BattleRuleUIFactory';
import {
  pokemonFacade,
  type SortType,
} from './patterns/facade/PokemonServiceFacade';
import {
  AbilitiesWidgetCreator,
  ItemsWidgetCreator,
  MovesWidgetCreator,
  NaturesWidgetCreator,
  TeammatesWidgetCreator,
  UsageChartCreator,
  WinRateChartCreator,
  type DetailStatWidgetCreator,
  type StatChartCreator,
} from './patterns/factory-method/StatChartFactory';
import type { AppState } from './patterns/observer/AppStateSubject';

const TYPE_STYLE: Record<string, { label: string; bg: string }> = {
  fire: { label: '불꽃', bg: '#ef4444' },
  water: { label: '물', bg: '#3b82f6' },
  grass: { label: '풀', bg: '#22c55e' },
  electric: { label: '전기', bg: '#eab308' },
  dragon: { label: '드래곤', bg: '#6366f1' },
  flying: { label: '비행', bg: '#38bdf8' },
  ghost: { label: '고스트', bg: '#7c3aed' },
  fairy: { label: '페어리', bg: '#ec4899' },
  dark: { label: '악', bg: '#334155' },
  steel: { label: '강철', bg: '#64748b' },
  normal: { label: '노말', bg: '#94a3b8' },
  fighting: { label: '격투', bg: '#c2410c' },
  psychic: { label: '에스퍼', bg: '#f43f5e' },
  ground: { label: '땅', bg: '#d97706' },
  rock: { label: '바위', bg: '#a16207' },
  ice: { label: '얼음', bg: '#06b6d4' },
  poison: { label: '독', bg: '#9333ea' },
  bug: { label: '벌레', bg: '#84cc16' },
};

const BASE_STAT_META: {
  key: keyof PokemonStat['baseStats'];
  label: string;
}[] = [
  { key: 'hp', label: 'H 체력' },
  { key: 'atk', label: 'A 공격' },
  { key: 'def', label: 'B 방어' },
  { key: 'spa', label: 'C 특공' },
  { key: 'spd', label: 'D 특방' },
  { key: 'spe', label: 'S 스피드' },
];

function getBaseStatColor(value: number): string {
  if (value >= 120) return '#059669';
  if (value >= 95) return '#2563eb';
  if (value >= 70) return '#d97706';
  return '#dc2626';
}

function App() {
  const [rule, setRule] = useState<BattleRule>('single');
  const [sortType, setSortType] = useState<SortType>('usage');
  const [viewMode, setViewMode] = useState<'db' | 'chart'>('db');
  const [chartType, setChartType] = useState<'usage' | 'win'>('usage');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [stats, setStats] = useState<PokemonStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // [Observer + Facade] 로그인 사용자 및 즐겨찾기 상태 구독
  const [appState, setAppState] = useState<AppState>(() =>
    pokemonFacade.getCurrentState()
  );

  useEffect(() => {
    return pokemonFacade.subscribeState((nextState) => {
      setAppState(nextState);
    });
  }, []);

  // [Facade -> Proxy -> Adapter] 배틀 룰 변경 시 Champions Reg M-C 실측 통계 조회
  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await pokemonFacade.fetchPokemonStats(rule, 'usage');
        if (!cancelled) {
          setStats(result);
          setSelectedName(result[0]?.name ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : '포켓몬 데이터를 불러오지 못했습니다.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadStats();
    return () => {
      cancelled = true;
    };
  }, [rule]);

  // [Abstract Factory] 현재 배틀 룰에 맞는 DB 헤더 & 순위 배지 생성
  const ruleUIFactory = useMemo(() => getBattleRuleUIFactory(rule), [rule]);
  const ruleBanner = useMemo(() => ruleUIFactory.createBanner(), [ruleUIFactory]);
  const rankBadge = useMemo(
    () => ruleUIFactory.createRankBadge(),
    [ruleUIFactory]
  );

  // [Factory Method] 전체 차트 생성기 & 상세 DB 위젯 5종 생성기
  const chartCreator: StatChartCreator = useMemo(
    () =>
      chartType === 'usage'
        ? new UsageChartCreator()
        : new WinRateChartCreator(),
    [chartType]
  );

  const detailCreators = useMemo<
    Record<
      'moves' | 'items' | 'abilities' | 'natures' | 'teammates',
      DetailStatWidgetCreator
    >
  >(
    () => ({
      moves: new MovesWidgetCreator(),
      items: new ItemsWidgetCreator(),
      abilities: new AbilitiesWidgetCreator(),
      natures: new NaturesWidgetCreator(),
      teammates: new TeammatesWidgetCreator(),
    }),
    []
  );

  // [Strategy + Facade] 검색/즐겨찾기 필터 후 선택된 정렬 전략 실행
  const displayedStats = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const filtered = stats.filter((p) => {
      const matchesKeyword =
        !keyword ||
        p.koreanName.toLowerCase().includes(keyword) ||
        p.name.toLowerCase().includes(keyword);
      const matchesFav =
        !onlyFavorites || appState.favoriteIds.includes(p.id);
      return matchesKeyword && matchesFav;
    });

    return pokemonFacade.sortPokemonStats(filtered, sortType);
  }, [stats, sortType, searchTerm, onlyFavorites, appState.favoriteIds]);

  // 파트너 한글명 변환 및 클릭 점프용 조회 맵
  const pokemonByLowerName = useMemo(() => {
    const map = new Map<string, PokemonStat>();
    for (const p of stats) {
      map.set(p.name.toLowerCase(), p);
    }
    return map;
  }, [stats]);

  const selectedPokemon = useMemo(() => {
    if (displayedStats.length === 0) return null;
    return (
      displayedStats.find((p) => p.name === selectedName) ?? displayedStats[0]
    );
  }, [displayedStats, selectedName]);

  const maxUsageInList = useMemo(() => {
    if (stats.length === 0) return 100;
    return Math.max(...stats.map((p) => p.usageRate), 1);
  }, [stats]);

  const handleAuthSubmit = async (
    e: FormEvent,
    mode: 'login' | 'register'
  ) => {
    e.preventDefault();
    if (!userId.trim() || !password.trim()) {
      alert('아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }

    setAuthBusy(true);
    try {
      if (mode === 'register') {
        await pokemonFacade.register(userId, password);
        alert(`'${userId.trim()}' 계정 생성 및 로그인이 완료되었습니다.`);
      } else {
        await pokemonFacade.login(userId, password);
      }
      setUserId('');
      setPassword('');
    } catch (err) {
      alert(err instanceof Error ? err.message : '인증에 실패했습니다.');
    } finally {
      setAuthBusy(false);
    }
  };

  const displayUserId = appState.user?.email
    ? appState.user.email.replace('@pochamp.local', '')
    : '';

  const baseStatTotal = selectedPokemon
    ? selectedPokemon.baseStats.hp +
      selectedPokemon.baseStats.atk +
      selectedPokemon.baseStats.def +
      selectedPokemon.baseStats.spa +
      selectedPokemon.baseStats.spd +
      selectedPokemon.baseStats.spe
    : 0;

  return (
    <div className="app-shell">
      {/* 상단 고정 네비게이션 바 */}
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand-group">
            <h1 className="brand-title">
              <Swords size={20} color="#2563eb" />
              <span>PokeDB</span>
              <span className="brand-sub">Champions Reg M-C</span>
            </h1>

            <nav className="rule-switch" aria-label="배틀 룰 선택">
              <button
                className={`rule-tab ${rule === 'single' ? 'rule-tab--single-active' : ''}`}
                onClick={() => setRule('single')}
              >
                싱글 배틀
              </button>
              <button
                className={`rule-tab ${rule === 'double' ? 'rule-tab--double-active' : ''}`}
                onClick={() => setRule('double')}
              >
                더블 배틀
              </button>
            </nav>
          </div>

          <div className="auth-area">
            {appState.user ? (
              <div className="user-logged-in">
                <span className="user-chip">트레이너: {displayUserId}</span>
                <button
                  className="btn btn-sm"
                  onClick={() => pokemonFacade.logout()}
                >
                  <LogOut size={14} /> 로그아웃
                </button>
              </div>
            ) : (
              <form
                className="auth-form"
                onSubmit={(e) => handleAuthSubmit(e, 'login')}
              >
                <input
                  type="text"
                  className="auth-input"
                  placeholder="아이디"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  disabled={authBusy}
                />
                <input
                  type="password"
                  className="auth-input"
                  placeholder="비밀번호(6자+)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={authBusy}
                />
                <button
                  type="submit"
                  className="btn btn-sm btn-primary"
                  disabled={authBusy}
                >
                  <LogIn size={14} /> 로그인
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={authBusy}
                  onClick={(e) => handleAuthSubmit(e, 'register')}
                >
                  <UserPlus size={14} /> 가입
                </button>
              </form>
            )}
          </div>
        </div>
      </header>

      <div className="page-container">
        {/* [Abstract Factory] 룰별 상단 DB 헤더 */}
        {ruleBanner.render(stats[0]?.seasonLabel)}

        {/* 상단 컨트롤 툴바 (뷰 전환 + 정렬 Strategy + 즐겨찾기 + 검색) */}
        <div className="toolbar">
          <div className="btn-group">
            <button
              className={`btn btn-sm ${viewMode === 'db' ? 'btn-active' : ''}`}
              onClick={() => setViewMode('db')}
            >
              <Database size={14} /> 랭킹 · 상세 DB
            </button>
            <button
              className={`btn btn-sm ${viewMode === 'chart' ? 'btn-active' : ''}`}
              onClick={() => setViewMode('chart')}
            >
              <BarChart3 size={14} /> 전체 비교 차트
            </button>
          </div>

          <div className="btn-group">
            <button
              className={`btn btn-sm ${sortType === 'usage' ? 'btn-active' : ''}`}
              onClick={() => setSortType('usage')}
            >
              사용률순
            </button>
            <button
              className={`btn btn-sm ${sortType === 'win' ? 'btn-active' : ''}`}
              onClick={() => setSortType('win')}
            >
              기대승률순
            </button>
            <button
              className={`btn btn-sm ${sortType === 'name' ? 'btn-active' : ''}`}
              onClick={() => setSortType('name')}
            >
              이름순
            </button>
            <button
              className={`btn btn-sm ${onlyFavorites ? 'btn-active' : ''}`}
              onClick={() => setOnlyFavorites((prev) => !prev)}
            >
              <Star
                size={13}
                fill={onlyFavorites ? '#facc15' : 'none'}
                color={onlyFavorites ? '#facc15' : 'currentColor'}
              />
              북마크 ({appState.favoriteIds.length})
            </button>

            <div className="search-box">
              <Search size={14} color="#64748b" />
              <input
                type="text"
                placeholder="포켓몬 검색..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* 메인 콘텐츠 */}
        {loading ? (
          <div className="state-box">
            Pokémon Champions Regulation M-C 실측 데이터와 한글 번역을 불러오는 중입니다...
          </div>
        ) : errorMsg ? (
          <div className="state-box state-box--error">오류 발생: {errorMsg}</div>
        ) : displayedStats.length === 0 ? (
          <div className="state-box">조건에 맞는 포켓몬이 없습니다.</div>
        ) : viewMode === 'chart' ? (
          <div className="chart-view-wrap">
            <div className="chart-subbar">
              <button
                className={`btn btn-sm ${chartType === 'usage' ? 'btn-active' : ''}`}
                onClick={() => setChartType('usage')}
              >
                사용률 차트
              </button>
              <button
                className={`btn btn-sm ${chartType === 'win' ? 'btn-active' : ''}`}
                onClick={() => setChartType('win')}
              >
                기대 승률(GXE) 차트
              </button>
            </div>
            {chartCreator.renderWidget(displayedStats)}
          </div>
        ) : (
          <div className="db-workspace">
            {/* 좌측 패널: 고밀도 랭킹 리스트 */}
            <aside className="db-panel ranking-panel">
              <div className="db-panel-header">
                <h3>사용률 랭킹 TOP {displayedStats.length}</h3>
                <span className="db-panel-sub">클릭하여 상세 보기</span>
              </div>

              <ul className="ranking-list">
                {displayedStats.map((pokemon) => {
                  const isSelected = selectedPokemon?.name === pokemon.name;
                  const isFav = appState.favoriteIds.includes(pokemon.id);
                  const usageBarWidth = Math.max(
                    4,
                    Math.min(100, (pokemon.usageRate / maxUsageInList) * 100)
                  );

                  return (
                    <li
                      key={pokemon.name}
                      className={`ranking-row ${isSelected ? 'ranking-row--selected' : ''}`}
                      onClick={() => setSelectedName(pokemon.name)}
                    >
                      <div className="ranking-row-rank">
                        {rankBadge.render(pokemon.rank)}
                      </div>

                      <img
                        className="ranking-sprite"
                        src={pokemon.spriteUrl}
                        alt={pokemon.koreanName}
                        loading="lazy"
                      />

                      <div className="ranking-info">
                        <div className="ranking-name-line">
                          <span className="ranking-ko-name">{pokemon.koreanName}</span>
                          <span className="ranking-usage-text">
                            {pokemon.usageRate.toFixed(2)}%
                          </span>
                        </div>

                        <div className="ranking-sub-line">
                          <div className="mini-type-list">
                            {pokemon.types.map((t) => {
                              const style = TYPE_STYLE[t] ?? {
                                label: t,
                                bg: '#64748b',
                              };
                              return (
                                <span
                                  key={t}
                                  className="mini-type-badge"
                                  style={{ backgroundColor: style.bg }}
                                >
                                  {style.label}
                                </span>
                              );
                            })}
                          </div>
                          <div className="ranking-mini-bar">
                            <div
                              className="ranking-mini-bar-fill"
                              style={{ width: `${usageBarWidth}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        className="fav-icon-btn"
                        aria-label="즐겨찾기 토글"
                        onClick={(e) => {
                          e.stopPropagation();
                          pokemonFacade.toggleFavorite(pokemon.id);
                        }}
                      >
                        <Star
                          size={16}
                          fill={isFav ? '#facc15' : 'none'}
                          color={isFav ? '#eab308' : '#cbd5e1'}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* 우측 패널: 선택된 포켓몬 상세 DB */}
            {selectedPokemon && (
              <main className="detail-column">
                <section className="db-panel detail-hero">
                  <div className="detail-hero-top">
                    <div className="detail-identity">
                      <div className="detail-artwork-box">
                        <img
                          src={selectedPokemon.spriteUrl}
                          alt={selectedPokemon.koreanName}
                        />
                      </div>

                      <div className="detail-title-block">
                        <div className="detail-badge-row">
                          {rankBadge.render(selectedPokemon.rank)}
                          <span className="detail-dex-no">
                            No.{selectedPokemon.id} · {selectedPokemon.name}
                          </span>
                        </div>
                        <h2 className="detail-ko-title">
                          {selectedPokemon.koreanName}
                        </h2>
                        <div className="type-list">
                          {selectedPokemon.types.map((t) => {
                            const style = TYPE_STYLE[t] ?? {
                              label: t,
                              bg: '#64748b',
                            };
                            return (
                              <span
                                key={t}
                                className="type-badge"
                                style={{ backgroundColor: style.bg }}
                              >
                                {style.label}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <button
                      className="btn btn-sm"
                      onClick={() =>
                        pokemonFacade.toggleFavorite(selectedPokemon.id)
                      }
                    >
                      <Star
                        size={15}
                        fill={
                          appState.favoriteIds.includes(selectedPokemon.id)
                            ? '#facc15'
                            : 'none'
                        }
                        color={
                          appState.favoriteIds.includes(selectedPokemon.id)
                            ? '#eab308'
                            : '#64748b'
                        }
                      />
                      {appState.favoriteIds.includes(selectedPokemon.id)
                        ? '북마크됨'
                        : '북마크'}
                    </button>
                  </div>

                  {/* 핵심 지표 3칸 */}
                  <div className="kpi-strip">
                    <div className="kpi-cell">
                      <span className="kpi-label">사용률</span>
                      <strong className="kpi-value">
                        {selectedPokemon.usageRate.toFixed(2)}%
                      </strong>
                    </div>
                    <div className="kpi-cell">
                      <span className="kpi-label">기대 승률 (GXE)</span>
                      <strong className="kpi-value">
                        {selectedPokemon.winRate.toFixed(1)}%
                      </strong>
                    </div>
                    <div className="kpi-cell">
                      <span className="kpi-label">표본 등장 수</span>
                      <strong className="kpi-value">
                        {selectedPokemon.rawCount.toLocaleString()}회
                      </strong>
                    </div>
                  </div>

                  {/* 6개 종족값 가로 바 */}
                  <div className="base-stats-block">
                    <div className="base-stats-header">
                      <span>종족값 (Base Stats)</span>
                      <strong>합계 {baseStatTotal}</strong>
                    </div>
                    <div className="base-stats-grid">
                      {BASE_STAT_META.map(({ key, label }) => {
                        const val = selectedPokemon.baseStats[key];
                        const pct = Math.min(100, (val / 200) * 100);
                        return (
                          <div key={key} className="base-stat-row">
                            <span className="base-stat-label">{label}</span>
                            <span className="base-stat-num">{val}</span>
                            <div className="base-stat-track">
                              <div
                                className="base-stat-fill"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: getBaseStatColor(val),
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* [Factory Method] 상세 채용률 위젯 5종 그리드 */}
                <div className="detail-widgets-grid">
                  {detailCreators.moves.renderWidget(selectedPokemon.topMoves)}
                  {detailCreators.items.renderWidget(selectedPokemon.topItems)}
                  {detailCreators.abilities.renderWidget(
                    selectedPokemon.topAbilities
                  )}
                  {detailCreators.natures.renderWidget(
                    selectedPokemon.topNatures
                  )}
                  {detailCreators.teammates.renderWidget(
                    selectedPokemon.topTeammates,
                    {
                      resolveLabel: (mateName) => {
                        const found = pokemonByLowerName.get(
                          mateName.toLowerCase()
                        );
                        return found
                          ? `${found.koreanName} (#${found.rank})`
                          : mateName;
                      },
                      isClickable: (mateName) =>
                        pokemonByLowerName.has(mateName.toLowerCase()),
                      onSelectItem: (mateName) => {
                        const found = pokemonByLowerName.get(
                          mateName.toLowerCase()
                        );
                        if (found) setSelectedName(found.name);
                      },
                    }
                  )}
                </div>
              </main>
            )}
          </div>
        )}

        {/* 적용된 디자인 패턴 8종 요약 바 */}
        <footer className="pattern-footer">
          <div className="pattern-footer-title">
            <Layers size={15} color="#2563eb" />
            <span>적용된 소프트웨어 디자인 패턴 8종</span>
          </div>
          <div className="pattern-tags">
            <span className="pattern-tag">Singleton · Firebase Auth</span>
            <span className="pattern-tag">Adapter · Smogon+PokéAPI+한글화</span>
            <span className="pattern-tag">Proxy · 5분 캐싱</span>
            <span className="pattern-tag">Facade · 단일 서비스 창구</span>
            <span className="pattern-tag">Strategy · 정렬 전략</span>
            <span className="pattern-tag">Observer · 인증/북마크 구독</span>
            <span className="pattern-tag">Factory Method · 상세위젯/차트</span>
            <span className="pattern-tag">Abstract Factory · 룰별 UI 세트</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;