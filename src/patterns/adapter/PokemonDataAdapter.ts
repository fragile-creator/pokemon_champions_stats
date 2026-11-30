import type {
  ChampionsBattleRawResponse,
  PokeApiRawResponse,
  PokemonStat,
} from '../../models/PokemonStat';

export class PokemonDataAdapter {
  /**
   * 서로 다른 두 외부 API의 원본 데이터를 통합 모델(PokemonStat)로 변환
   */
  public static toPokemonStat(
    pokeRaw: PokeApiRawResponse,
    battleRaw: ChampionsBattleRawResponse
  ): PokemonStat {
    return {
      id: pokeRaw.id,
      name: pokeRaw.name,
      koreanName: battleRaw.ko_name,
      // 중첩된 types 배열에서 타입 이름 문자열만 깔끔하게 추출
      types: pokeRaw.types.map((t) => t.type.name),
      // 깊숙이 숨어 있는 공식 일러스트 URL 추출
      spriteUrl: pokeRaw.sprites.other['official-artwork'].front_default,
      rank: battleRaw.rank_no,
      usageRate: battleRaw.usage_pct,
      winRate: battleRaw.win_pct,
      // [기술명, 채용률] 튜플 배열을 객체 배열로 변환
      topMoves: battleRaw.moves.map(([name, rate]) => ({ name, rate })),
      topItems: battleRaw.items.map(([name, rate]) => ({ name, rate })),
    };
  }
}