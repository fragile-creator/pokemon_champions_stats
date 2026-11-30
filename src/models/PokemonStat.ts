// 배틀 룰 타입 (싱글 배틀 / 더블 배틀)
export type BattleRule = 'single' | 'double';

// 우리 웹 애플리케이션 내부에서 사용할 통합 포켓몬 통계 모델
export interface PokemonStat {
  id: number;
  name: string;         // 영문명 (API 조회용)
  koreanName: string;   // 화면 표시용 한글명
  types: string[];      // 포켓몬 타입 (예: ['fire', 'dark'])
  spriteUrl: string;    // 공식 일러스트 이미지 URL
  rank: number;         // 사용률 순위
  usageRate: number;    // 사용률 (%)
  winRate: number;      // 승률 (%)
  topMoves: { name: string; rate: number }[];     // 주요 기술 TOP 3
  topItems: { name: string; rate: number }[];     // 주요 지닌물건 TOP 2
}

// [외부 API 1] PokéAPI에서 받아오는 원본 응답 형태 (일부)
export interface PokeApiRawResponse {
  id: number;
  name: string;
  types: {
    slot: number;
    type: { name: string };
  }[];
  sprites: {
    other: {
      'official-artwork': {
        front_default: string;
      };
    };
  };
}

// [외부 API 2] 배틀 통계 서버에서 받아오는 원본 응답 형태
export interface ChampionsBattleRawResponse {
  dex_id: number;
  ko_name: string;
  rule: BattleRule;
  rank_no: number;
  usage_pct: number;
  win_pct: number;
  moves: [string, number][];
  items: [string, number][];
}