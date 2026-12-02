import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';

export class FirebaseManager {
  // ★ Singleton: 전역에서 단 하나만 유지되는 인스턴스
  private static instance: FirebaseManager | null = null;

  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;

  private constructor() {
    const firebaseConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
    };

    if (firebaseConfig.apiKey) {
      this.app = initializeApp(firebaseConfig);
      this.auth = getAuth(this.app);
    }
  }

  public static getInstance(): FirebaseManager {
    if (!FirebaseManager.instance) {
      FirebaseManager.instance = new FirebaseManager();
    }
    return FirebaseManager.instance;
  }

  public isConfigured(): boolean {
    return this.auth !== null;
  }

  public getApp(): FirebaseApp | null {
    return this.app;
  }

  // 일반 아이디 입력 시 Firebase 규격에 맞게 내부 가상 도메인 부착
  private toAuthEmail(rawId: string): string {
    const trimmed = rawId.trim();
    return trimmed.includes('@') ? trimmed : `${trimmed}@pochamp.local`;
  }

  private formatAuthError(error: unknown): string {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';

    switch (code) {
      case 'auth/email-already-in-use':
        return '이미 사용 중인 아이디입니다.';
      case 'auth/weak-password':
        return '비밀번호는 최소 6자 이상이어야 합니다.';
      case 'auth/invalid-email':
        return '아이디는 영문, 숫자, 밑줄(_) 조합으로 입력해 주세요.';
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return '아이디 또는 비밀번호가 일치하지 않습니다.';
      default:
        return '인증 처리 중 오류가 발생했습니다. 입력 내용을 확인해 주세요.';
    }
  }

  public async registerWithId(id: string, password: string): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase 환경변수(.env)가 아직 설정되지 않았습니다.');
    }
    try {
      const credential = await createUserWithEmailAndPassword(
        this.auth,
        this.toAuthEmail(id),
        password
      );
      return credential.user;
    } catch (error) {
      throw new Error(this.formatAuthError(error));
    }
  }

  public async loginWithId(id: string, password: string): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase 환경변수(.env)가 아직 설정되지 않았습니다.');
    }
    try {
      const credential = await signInWithEmailAndPassword(
        this.auth,
        this.toAuthEmail(id),
        password
      );
      return credential.user;
    } catch (error) {
      throw new Error(this.formatAuthError(error));
    }
  }

  public async logout(): Promise<void> {
    if (!this.auth) return;
    await signOut(this.auth);
  }

  public onAuthChanged(callback: (user: User | null) => void): Unsubscribe {
    if (!this.auth) {
      callback(null);
      return () => {};
    }
    return onAuthStateChanged(this.auth, callback);
  }
}