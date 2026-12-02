import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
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
  type StatChartCreator,
  UsageChartCreator,
  WinRateChartCreator,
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
  dark: { label: '악', bg: '#374151' },
  steel: { label: '강철', bg: '#64748b' },
  normal: { label: '노말', bg: '#9ca3af' },
  fighting: { label: '격투', bg: '#c2410c' },
  psychic: { label: '에스퍼', bg: '#f43f5e' },
  ground: { label: '땅', bg: '#d97706' },
  rock: { label: '바위', bg: '#a16207' },
  ice: { label: '얼음', bg: '#06b6d4' },
  poison: { label: '독', bg: '#9333ea' },
  bug: { label: '벌레', bg: '#84cc16' },
};

function App() {
  const [rule, setRule] = useState<BattleRule>('single');
  const [sortType, setSortType] = useState<SortType>('usage');
  const [chartType, setChartType] = useState<'usage' | 'win'>('usage');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // 자체 아이디/비밀번호 입력 상태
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
    const unsubscribe = pokemonFacade.subscribeState((nextState) => {
      setAppState(nextState);
    });
    return unsubscribe;
  }, []);

  // [Facade -> Proxy -> Adapter] 배틀 룰 변경 시 포켓몬 통계 조회
  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await pokemonFacade.fetchPokemonStats(rule, 'usage');
        if (!cancelled) {
          setStats(result);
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

  // [Abstract Factory] 현재 배틀 룰에 맞는 UI 제품군 생성
  const ruleUIFactory = useMemo(() => getBattleRuleUIFactory(rule), [rule]);
  const ruleBanner = useMemo(() => ruleUIFactory.createBanner(), [ruleUIFactory]);
  const rankBadge = useMemo(
    () => ruleUIFactory.createRankBadge(),
    [ruleUIFactory]
  );

  // [Factory Method] 선택된 지표에 맞는 차트 생성기 교체
  const chartCreator: StatChartCreator = useMemo(
    () =>
      chartType === 'usage'
        ? new UsageChartCreator()
        : new WinRateChartCreator(),
    [chartType]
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

  // 내부 가상 도메인(@pochamp.local)을 제거한 깔끔한 아이디 표시
  const displayUserId = appState.user?.email
    ? appState.user.email.replace('@pochamp.local', '')
    : '';

  return (
    <div className="dashboard-container">
      {/* 상단 헤더 & 자체 아이디/비밀번호 로그인 영역 */}
      <header className="top-header">
        <h1 className="brand-title">
          <Swords size={24} color="#4f46e5" />
          포켓몬 챔피언스 랭크 통계
        </h1>

        <div className="auth-area">
          {appState.user ? (
            <>
              <div className="user-chip">
                <span>트레이너: {displayUserId}</span>
              </div>
              <button
                className="btn"
                onClick={() => pokemonFacade.logout()}
              >
                <LogOut size={16} /> 로그아웃
              </button>
            </>
          ) : (
            <form
              className="auth-form"
              onSubmit={(e) => handleAuthSubmit(e, 'login')}
            >
              <input
                type="text"
                className="auth-input"
                placeholder="아이디 입력"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={authBusy}
              />
              <input
                type="password"
                className="auth-input"
                placeholder="비밀번호 (6자 이상)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={authBusy}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={authBusy}
              >
                <LogIn size={16} /> 로그인
              </button>
              <button
                type="button"
                className="btn"
                disabled={authBusy}
                onClick={(e) => handleAuthSubmit(e, 'register')}
              >
                <UserPlus size={16} /> 회원가입
              </button>
            </form>
          )}
        </div>
      </header>

      {/* 배틀 룰 전환 버튼 */}
      <div className="control-bar">
        <div className="btn-group">
          <button
            className={`btn ${rule === 'single' ? 'btn-active-single' : ''}`}
            onClick={() => setRule('single')}
          >
            싱글 배틀
          </button>
          <button
            className={`btn ${rule === 'double' ? 'btn-active-double' : ''}`}
            onClick={() => setRule('double')}
          >
            더블 배틀
          </button>
        </div>

        {/* 정렬 전략 선택 버튼 & 검색창 */}
        <div className="btn-group">
          <button
            className={`btn ${sortType === 'usage' ? 'btn-active-tab' : ''}`}
            onClick={() => setSortType('usage')}
          >
            사용률순
          </button>
          <button
            className={`btn ${sortType === 'win' ? 'btn-active-tab' : ''}`}
            onClick={() => setSortType('win')}
          >
            승률순
          </button>
          <button
            className={`btn ${sortType === 'name' ? 'btn-active-tab' : ''}`}
            onClick={() => setSortType('name')}
          >
            이름순
          </button>
          <button
            className={`btn ${onlyFavorites ? 'btn-active-tab' : ''}`}
            onClick={() => setOnlyFavorites((prev) => !prev)}
          >
            <Star
              size={15}
              fill={onlyFavorites ? '#facc15' : 'none'}
              color={onlyFavorites ? '#facc15' : 'currentColor'}
            />
            즐겨찾기 ({appState.favoriteIds.length})
          </button>

          <div className="search-box">
            <Search size={16} color="#6b7280" />
            <input
              type="text"
              placeholder="포켓몬 이름 검색..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* [Abstract Factory] 룰별 상단 배너 렌더링 */}
      {ruleBanner.render()}
      {stats[0]?.seasonLabel && (
        <div
          style={{
            marginBottom: '14px',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: '#4b5563',
          }}
        >
          현재 적용 데이터: {stats[0].seasonLabel}
        </div>
      )}

      {/* [Factory Method] 차트 위젯 영역 */}
      <div className="chart-section">
        <div className="chart-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
            <BarChart3 size={18} color="#4f46e5" />
            통계 차트 (Factory Method)
          </div>
          <div className="btn-group">
            <button
              className={`btn ${chartType === 'usage' ? 'btn-active-tab' : ''}`}
              onClick={() => setChartType('usage')}
            >
              사용률 차트
            </button>
            <button
              className={`btn ${chartType === 'win' ? 'btn-active-tab' : ''}`}
              onClick={() => setChartType('win')}
            >
              승률 차트
            </button>
          </div>
        </div>

        {!loading && displayedStats.length > 0 && chartCreator.renderWidget(displayedStats)}
      </div>

      {/* 포켓몬 카드 목록 */}
      {loading ? (
        <p style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280' }}>
          실시간 PokéAPI에서 포켓몬 데이터를 불러오는 중입니다...
        </p>
      ) : errorMsg ? (
        <p style={{ textAlign: 'center', padding: '40px 0', color: '#dc2626' }}>
          오류 발생: {errorMsg}
        </p>
      ) : displayedStats.length === 0 ? (
        <p style={{ textAlign: 'center', padding: '40px 0', color: '#6b7280' }}>
          조건에 맞는 포켓몬이 없습니다.
        </p>
      ) : (
        <main className="pokemon-grid">
          {displayedStats.map((pokemon) => {
            const isFav = appState.favoriteIds.includes(pokemon.id);
            return (
              <article key={pokemon.id} className="pokemon-card">
                <div className="card-top">
                  {rankBadge.render(pokemon.rank)}

                  <button
                    className="fav-btn"
                    onClick={() => pokemonFacade.toggleFavorite(pokemon.id)}
                    aria-label="즐겨찾기 토글"
                  >
                    <Star
                      size={20}
                      fill={isFav ? '#facc15' : 'none'}
                      color={isFav ? '#eab308' : '#9ca3af'}
                    />
                  </button>
                </div>

                <div className="sprite-wrap">
                  <img src={pokemon.spriteUrl} alt={pokemon.koreanName} />
                </div>

                <div>
                  <h3 className="poke-name">{pokemon.koreanName}</h3>
                  <span className="poke-subname">
                    No.{pokemon.id} · {pokemon.name}
                  </span>
                  <div className="type-list">
                    {pokemon.types.map((t) => {
                      const style = TYPE_STYLE[t] ?? { label: t, bg: '#6b7280' };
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

                <div className="stat-row">
                  <div className="stat-box">
                    <span className="stat-label">사용률</span>
                    <span className="stat-value">{pokemon.usageRate}%</span>
                  </div>
                  <div className="stat-box">
                    <span className="stat-label">승률</span>
                    <span className="stat-value">{pokemon.winRate}%</span>
                  </div>
                </div>

                <div className="detail-list">
                  <strong>주요 기술 TOP 3</strong>
                  {pokemon.topMoves.map((move) => (
                    <div key={move.name} className="detail-item">
                      <span>{move.name}</span>
                      <span>{move.rate}%</span>
                    </div>
                  ))}
                </div>

                <div className="detail-list">
                  <strong>주요 지닌물건</strong>
                  {pokemon.topItems.map((item) => (
                    <div key={item.name} className="detail-item">
                      <span>{item.name}</span>
                      <span>{item.rate}%</span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </main>
      )}

      {/* 적용된 디자인 패턴 8종 요약 배지 */}
      <footer className="pattern-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#111827' }}>
          <Layers size={16} color="#4f46e5" />
          적용된 소프트웨어 디자인 패턴 8종 (F12 콘솔에서 Proxy 캐싱 로그 확인 가능)
        </div>
        <div className="pattern-tags">
          <span className="pattern-tag">1. Singleton (Firebase Auth)</span>
          <span className="pattern-tag">2. Adapter (PokéAPI 통합)</span>
          <span className="pattern-tag">3. Proxy (API 캐싱)</span>
          <span className="pattern-tag">4. Facade (통합 서비스)</span>
          <span className="pattern-tag">5. Strategy (정렬 교체)</span>
          <span className="pattern-tag">6. Observer (인증/즐겨찾기)</span>
          <span className="pattern-tag">7. Factory Method (차트 생성)</span>
          <span className="pattern-tag">8. Abstract Factory (룰별 UI 세트)</span>
        </div>
      </footer>
    </div>
  );
}

export default App;