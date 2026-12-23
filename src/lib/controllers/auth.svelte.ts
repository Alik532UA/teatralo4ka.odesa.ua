import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "../firebase/config";
import { loadUserProfile } from "../services/profileLoader";
import { canViewGraduateContacts } from "../services/userProfile";
import { graduateContactsService } from "../services/graduateContacts.svelte";

const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || "teatralo4ka";

export interface ProjectAccess {
  role: 'admin' | 'moderator' | 'assistant';
  permissions: {
    // Articles (News, etc.)
    canCreateArticles: boolean;
    canEditArticles: boolean;
    canDeleteArticles: boolean;
    // Pages (Static content)
    canCreatePages: boolean;
    canEditPages: boolean;
    canDeletePages: boolean;
    
    canManageUsers: boolean;
    canManageSettings: boolean;
    canViewGraduateContacts?: boolean;
  };
}

export interface UserProfile {
  isSuperAdmin?: boolean;
  role?: 'superadmin' | 'admin' | 'moderator' | 'assistant'; // для сумісності/глобальних ролей
  projects: Record<string, ProjectAccess>;
  email?: string;
}

class AuthService {
  user = $state<User | null>(null);
  profile = $state<UserProfile | null>(null);
  loading = $state(true);

  private _initResolvers: Array<() => void> = [];

  /** Returns a promise that resolves once the initial auth check completes. */
  waitForInit(): Promise<void> {
    if (!this.loading) return Promise.resolve();
    return new Promise((resolve) => {
      this._initResolvers.push(resolve);
    });
  }

  private _resolveInit() {
    for (const resolve of this._initResolvers) resolve();
    this._initResolvers = [];
  }

  constructor() {
    onAuthStateChanged(auth, async (u) => {
      this.loading = true;
      this.user = u;
      if (u) {
        // Читання й перенесення профілю — у `services/profileLoader.ts`, приведення
        // до схеми — в `services/userProfile.ts`: конструктор запускається самим
        // імпортом, тож тут жодне з них не можна було б перевірити.
        const profile = await loadUserProfile(u.uid, u.email);
        this.profile = profile;
        graduateContactsService.applyViewerAuth(
          u.uid,
          u.email ?? null,
          canViewGraduateContacts(profile, PROJECT_ID)
        );
      } else {
        this.profile = null;
        graduateContactsService.applyViewerAuth(null, null, false);
      }
      this.loading = false;
      this._resolveInit();
    });
  }

  /**
   * Скидання у початковий стан (SVELTE-CORE-v9 § 1.4).
   *
   * `loading` НЕ повертається в `true`, хоч початкове значення саме таке, і це
   * свідоме відхилення. `loading: true` означає «ще не знаємо, хто це» — стан,
   * з якого виводить лише перший виклик `onAuthStateChanged`. Він уже стався і
   * вдруге від скидання не станеться, тож повернення прапорця залишило б
   * `waitForInit()` невиконаною назавжди, а адмінку — у вічному завантаженні.
   *
   * Тобто скидання веде у стан «ініціалізація пройшла, користувача немає» —
   * рівно те, що потрібно і для виходу з облікового запису, і для тесту.
   */
  reset() {
    this.user = null;
    this.profile = null;
    this.loading = false;
    graduateContactsService.applyViewerAuth(null, null, false);
  }

  get isAuthenticated() {
    return !!this.user;
  }

  get isAuthorized() {
    return !!this.profile;
  }
}

export const authService = new AuthService();
