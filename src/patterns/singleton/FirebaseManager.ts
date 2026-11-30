import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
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
  private readonly provider: GoogleAuthProvider;

  // 외부에서 new FirebaseManager() 호출을 막기 위해 private 지정
  private constructor() {
    this.provider = new GoogleAuthProvider();

    const firebaseConfig = {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
    };

    // .env에 Firebase 키가 설정된 경우에만 초기화 실행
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

  public async loginWithGoogle(): Promise<User | null> {
    if (!this.auth) {
      alert('Firebase 환경변수(.env)가 아직 설정되지 않았습니다.');
      return null;
    }
    const result = await signInWithPopup(this.auth, this.provider);
    return result.user;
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