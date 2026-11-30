import type { User } from 'firebase/auth';
import { FirebaseManager } from '../singleton/FirebaseManager';

export interface AppState {
  user: User | null;
  favoriteIds: number[];
}

// ★ Observer 인터페이스: 상태 변경 알림을 받는 구독자 규격
export interface IObserver {
  update(state: AppState): void;
}

// Subject 인터페이스: 구독 등록, 해제, 알림 전파 규격
export interface ISubject {
  subscribe(observer: IObserver): void;
  unsubscribe(observer: IObserver): void;
  notify(): void;
}

const STORAGE_KEY = 'pochamp_favorites';

export class AppStateSubject implements ISubject {
  private observers: Set<IObserver> = new Set();
  private state: AppState;

  constructor() {
    const saved = localStorage.getItem(STORAGE_KEY);
    const initialFavorites: number[] = saved ? JSON.parse(saved) : [];

    this.state = {
      user: null,
      favoriteIds: initialFavorites,
    };

    // Firebase 로그인 상태가 바뀔 때마다 자동으로 모든 옵저버에게 알림
    FirebaseManager.getInstance().onAuthChanged((user) => {
      this.state = { ...this.state, user };
      this.notify();
    });
  }

  public getState(): AppState {
    return this.state;
  }

  public subscribe(observer: IObserver): void {
    this.observers.add(observer);
    observer.update(this.state);
  }

  public unsubscribe(observer: IObserver): void {
    this.observers.delete(observer);
  }

  public notify(): void {
    this.observers.forEach((observer) => observer.update(this.state));
  }

  // 즐겨찾기 추가/해제 후 로컬 저장 및 구독자 전체 알림
  public toggleFavorite(pokemonId: number): void {
    const exists = this.state.favoriteIds.includes(pokemonId);
    const nextFavorites = exists
      ? this.state.favoriteIds.filter((id) => id !== pokemonId)
      : [...this.state.favoriteIds, pokemonId];

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFavorites));
    this.state = { ...this.state, favoriteIds: nextFavorites };
    this.notify();
  }
}