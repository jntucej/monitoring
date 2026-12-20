"use client";
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { User, Role } from "@/lib/types";
import { clearBotPrefs } from "@/components/bot/store";

function toUser(raw: any): User {
  return {
    id: raw.id,
    name: raw.name,
    role: raw.role,
    email: raw.email,
    phone: raw.phone ?? undefined,
    uniqueId: raw.uniqueId ?? raw.unique_id ?? undefined,
    departmentId: raw.departmentId ?? raw.department_id ?? undefined,
    photoUrl: raw.photoUrl ?? raw.photo_url ?? undefined,
    status: raw.status ?? "ACTIVE",
    studentDetails: raw.studentDetails ?? raw.student_details ?? undefined,
    employeeDetails: raw.employeeDetails ?? raw.employee_details ?? undefined,
    gateId: raw.gateId ?? raw.location_id ?? undefined,
    supervisedGates: raw.supervisedGates ?? raw.supervised_locations ?? undefined,
  } as User;
}

export const tokenStorage = {
  get: () => {
    if (typeof window === "undefined") return { token: null, refreshToken: null };
    // Read sessionStorage first (current-tab login), fall back to
    // localStorage (persisted by the zustand persist middleware across
    // browser restarts). Keeping the two stores in sync below means a
    // "Remember me"-style login survives hard reloads instead of
    // re-looping /admin -> /login on every reload.
    const token =
      sessionStorage.getItem("auth.token") ?? localStorage.getItem("auth.token");
    const refreshToken =
      sessionStorage.getItem("auth.refresh") ??
      localStorage.getItem("auth.refresh");
    return {
      token: token ?? null,
      refreshToken: refreshToken ?? null,
    };
  },
  set: (t: { token: string | null; refreshToken: string | null }) => {
    if (typeof window === "undefined") return;
    for (const store of [sessionStorage, localStorage]) {
      if (t.token) store.setItem("auth.token", t.token);
      else store.removeItem("auth.token");
      if (t.refreshToken) store.setItem("auth.refresh", t.refreshToken);
      else store.removeItem("auth.refresh");
    }
  },
  clear: () => {
    if (typeof window === "undefined") return;
    for (const store of [sessionStorage, localStorage]) {
      store.removeItem("auth.token");
      store.removeItem("auth.refresh");
    }
  },
};

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  role: Role | null;
  authenticated: boolean;
  loading: boolean;
  _hasHydrated: boolean;
  /** Set when the server says the logged-in user must rotate a credential
   *  (password_must_change flag set by an admin reset / seed / bootstrap).
   *  NOT persisted — re-evaluated on every login/session check. */
  mustChangePassword: boolean;
}

interface LoginResult {
  success: boolean;
  error?: string;
  code?: string;
  role?: Role;
  mustChangePassword?: boolean;
}

interface AuthActions {
  login: (login: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  checkSession: () => Promise<boolean>;
  setRole: (role: Role) => void;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  setHasHydrated: (hydrated: boolean) => void;
  setMustChangePassword: (v: boolean) => void;
}

export const useAuthStore = create<AuthState & AuthActions>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      refreshToken: null,
      role: null,
      authenticated: false,
      loading: false,
      _hasHydrated: false,
      mustChangePassword: false,
      login: async (loginIdentifier, password) => {
        set({ loading: true });
        try {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ login: loginIdentifier.toUpperCase(), password }),
          });
          const body = await res.json();
          if (!body.success) {
            set({ loading: false });
            return { success: false, error: body.error?.message, code: body.error?.code };
          }
          const d = body.data ?? {};
          const token = d.token ?? d.accessToken;
          const refreshToken = d.refreshToken ?? d.refresh_token;
          if (!token) {
            set({ loading: false });
            return { success: false, code: "NO_TOKEN", error: "Login succeeded but no token was returned." };
          }
          tokenStorage.set({ token, refreshToken: refreshToken ?? null });
          set({
            token,
            refreshToken,
            user: toUser(d.user),
            role: d.user?.role,
            authenticated: true,
            mustChangePassword: Boolean(d.mustChangePassword),
            loading: false,
          });
          return { success: true, role: d.user?.role, mustChangePassword: Boolean(d.mustChangePassword) };
        } catch (err) {
          set({ loading: false });
          return { success: false, error: err instanceof Error ? err.message : "Network error" };
        }
      },
      logout: async () => {
        const token = get().token;
        clearBotPrefs(); // per-browser bot prefs (lang/voiceReplies) must
        // not bleed onto the next user of a shared workstation; server-side
        // per-user bot_lang / bot_voice_replies columns are untouched.
        tokenStorage.clear();
        set({
          token: null,
          refreshToken: null,
          user: null,
          role: null,
          authenticated: false,
        });
        if (token) {
          try {
            // credentials: "include" is REQUIRED: the session JWT also lives
            // in the HttpOnly access_token / refresh_token cookies (set by the
            // login route); /api/auth/logout revokes the session DB rows but
            // CANNOT clear those cookies — HttpOnly cookies are invisible to
            // JS, so the server can't Set-Cookie:clear them on a POST it can't
            // reach from the client store. Clear them here, the only place the
            // client can. Without this, the post-logout checkSession() "no
            // token" branch fetches /api/auth/session, the server reads the
            // surviving refresh_token cookie, mints a NEW access token, and the
            // user is silently re-authenticated — "Sign Out" appears to do
            // nothing.
            if (typeof document !== "undefined") {
              const now = new Date(0).toUTCString();
              for (const name of ["access_token", "refresh_token", "refresh-token"]) {
                document.cookie = `${name}=; expires=${now}; path=/`;
                document.cookie = `${name}=; expires=${now}; path=/; Secure`;
              }
            }
            await fetch("/api/auth/logout", {
              method: "POST",
              credentials: "include",
            headers: { Authorization: `Bearer ${token}` },
            });
          } catch {
            /* server-side logout is best-effort */
          }
        }
      },
      checkSession: async () => {
        const token = get().token || tokenStorage.get().token;
        if (!token) {
          // No in-memory / session-storage token. On a full page reload the
          // JWT lives only in the HttpOnly access_token cookie (invisible to
          // JS), so verify the session via that cookie instead of clearing
          // state — clearing here is what looped users back to /login on
          // every reload (audit blocker).
          try {
            const res = await fetch("/api/auth/session", {
              credentials: "include",
              cache: "no-store",
            });
            const body = await res.json();
            const sessionUser = body.user ?? body.data?.user;
            if (body.success && sessionUser) {
              set({
                user: toUser(sessionUser),
                role: sessionUser.role,
                authenticated: true,
              });
              return true;
            }
            set({ authenticated: false, user: null, role: null });
            return false;
          } catch {
            set({ authenticated: false, user: null, role: null });
            return false;
          }
        }
        try {
          const res = await fetch("/api/auth/session", {
            headers: { Authorization: `Bearer ${token}` },
          });
          const body = await res.json();
          if (!body.success || !(body.data?.user ?? body.user)) {
            tokenStorage.clear();
            set({ authenticated: false, user: null, role: null, token: null, refreshToken: null });
            return false;
          }
          // Shape: the session endpoint returns { success, user } (user at top
          // level). Accept data.user as a defensive fallback.
          const sessionUser = body.user ?? body.data?.user;
          if (!sessionUser) {
            tokenStorage.clear();
            set({ authenticated: false, user: null, role: null, token: null, refreshToken: null });
            return false;
          }
          set({
            token,
            refreshToken: get().refreshToken ?? tokenStorage.get().refreshToken,
            user: toUser(sessionUser),
            role: sessionUser.role,
            authenticated: true,
          });
          return true;
        } catch {
          return false;
        }
      },
      setRole: (role) => set({ role }),
      setUser: (user) => set({ user }),
      setLoading: (loading) => set({ loading }),
      setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),
      setMustChangePassword: (v) => set({ mustChangePassword: v }),
    }),
    {
      name: "mycampus-auth",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        user: s.user,
        role: s.role,
        authenticated: s.authenticated,
        token: s.token,
        refreshToken: s.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const t = tokenStorage.get();
          state.token = t.token;
          state.refreshToken = t.refreshToken;
          state.authenticated = Boolean(t.token && state.authenticated);
          state.mustChangePassword = false; // not persisted; re-evaluated on next login/session
          // Flip the hydrated flag via the store action so Zustand subscribers
          // (useHasHydrated) are notified immediately. A direct field write
          // would not trigger subscribers and could leave a guarded route on
          // the AppLoadingScreen for its first paint.
          state.setHasHydrated(true);
        }
      },
    }
  )
);

export function useHasHydrated() {
  return useSyncExternalStore(
    (cb) => useAuthStore.subscribe(cb),
    () => useAuthStore.getState()._hasHydrated,
    () => false
  );
}
