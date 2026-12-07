import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch, clearAuthToken, setAuthToken } from '../lib/api';
import {
  BadgeItem,
  Course,
  MatchingSuggestion,
  NotificationItem,
  University,
  User,
} from '../types';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'info' | 'success' | 'error';
}

type WsListener = (event: string, payload: any) => void;

interface AppContextValue {
  user: User | null;
  university: University | null;
  courses: Course[];
  badges: BadgeItem[];
  unreadNotifications: number;
  loadingAuth: boolean;
  theme: 'light' | 'dark';
  activeSuggestion: MatchingSuggestion | null;
  celebratedBadge: BadgeItem | null;
  toasts: ToastItem[];
  wsConnected: boolean;
  refreshMe: () => Promise<User | null>;
  enterAsDefaultUser: () => Promise<User | null>;
  setUserDirect: (user: User | null) => void;
  logout: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  dismissSuggestion: (id: string) => Promise<void>;
  showSuggestion: (suggestion: MatchingSuggestion) => void;
  dismissBadgeCelebration: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  decrementUnread: (count?: number) => void;
  resetUnread: () => void;
  joinWsRoom: (roomType: 'course' | 'box', id: string) => void;
  leaveWsRoom: (roomType: 'course' | 'box', id: string) => void;
  sendWs: (event: string, payload: any) => void;
  subscribeWs: (listener: WsListener) => () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [university, setUniversity] = useState<University | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [sessionToken, setSessionToken] = useState<string>('');
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeSuggestion, setActiveSuggestion] = useState<MatchingSuggestion | null>(null);
  const [celebratedBadge, setCelebratedBadge] = useState<BadgeItem | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<WsListener>>(new Set());
  const joinedRoomsRef = useRef<Set<string>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);

  const applyTheme = useCallback((nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme);
    const root = document.documentElement;
    if (nextTheme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('saathi_theme', nextTheme);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('saathi_theme');
      if (saved === 'dark' || saved === 'light') applyTheme(saved);
    } catch {
      // ignore
    }
  }, [applyTheme]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshMe = useCallback(async (): Promise<User | null> => {
    try {
      const data = await apiFetch<{
        user: User;
        university: University | null;
        courses: Course[];
        badges: BadgeItem[];
        unreadNotifications: number;
        sessionToken: string;
      }>('/api/auth/me');
      setUser(data.user);
      setUniversity(data.university);
      setCourses(data.courses || []);
      setBadges(data.badges || []);
      setUnreadNotifications(data.unreadNotifications || 0);
      if (data.sessionToken) {
        setAuthToken(data.sessionToken);
        setSessionToken(data.sessionToken);
      }
      if (data.user.theme === 'dark' || data.user.theme === 'light') {
        applyTheme(data.user.theme);
      }
      return data.user;
    } catch {
      clearAuthToken();
      setUser(null);
      setUniversity(null);
      setCourses([]);
      setBadges([]);
      setUnreadNotifications(0);
      setSessionToken('');
      return null;
    } finally {
      setLoadingAuth(false);
    }
  }, [applyTheme]);

  const enterAsDefaultUser = useCallback(async (): Promise<User | null> => {
    const res = await apiFetch<{ user: User; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ studentId: 'aksh', passcode: '' }),
    });
    if (res.token) {
      setAuthToken(res.token);
      setSessionToken(res.token);
    }
    return await refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const sendWs = useCallback((event: string, payload: any) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
    }
  }, []);

  const joinWsRoom = useCallback(
    (roomType: 'course' | 'box', id: string) => {
      const key = `${roomType}:${id}`;
      joinedRoomsRef.current.add(key);
      sendWs('room:join', { roomType, id });
    },
    [sendWs]
  );

  const leaveWsRoom = useCallback(
    (roomType: 'course' | 'box', id: string) => {
      const key = `${roomType}:${id}`;
      joinedRoomsRef.current.delete(key);
      sendWs('room:leave', { roomType, id });
    },
    [sendWs]
  );

  const subscribeWs = useCallback((listener: WsListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  // Connect real-time WebSocket whenever authenticated
  useEffect(() => {
    if (!user || !sessionToken) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
      return;
    }

    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(sessionToken)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsConnected(true);
        // Re-join any active rooms cleanly on reconnect
        for (const key of joinedRoomsRef.current) {
          const [roomType, id] = key.split(':');
          ws.send(JSON.stringify({ event: 'room:join', payload: { roomType, id } }));
        }
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          const { event, payload } = parsed || {};
          if (!event) return;

          if (event === 'notification:new') {
            const notif = payload as NotificationItem;
            setUnreadNotifications((c) => c + 1);
            pushToast({ title: notif.title, description: notif.body, tone: 'info' });
          } else if (event === 'suggestion:new') {
            setActiveSuggestion(payload as MatchingSuggestion);
            setUnreadNotifications((c) => c + 1);
          } else if (event === 'badge:awarded') {
            const b = payload as BadgeItem;
            setCelebratedBadge(b);
            setBadges((prev) => (prev.some((x) => x.id === b.id) ? prev : [b, ...prev]));
            setUnreadNotifications((c) => c + 1);
          }

          for (const listener of listenersRef.current) {
            listener(event, payload);
          }
        } catch {
          // ignore non-JSON
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!cancelled) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user, sessionToken, pushToast]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearAuthToken();
    setUser(null);
    setCourses([]);
    setBadges([]);
    setUnreadNotifications(0);
    setSessionToken('');
    setActiveSuggestion(null);
    setCelebratedBadge(null);
  }, []);

  const toggleTheme = useCallback(async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    if (user) {
      try {
        await apiFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ theme: next }),
        });
      } catch {
        // local toggle already applied
      }
    }
  }, [theme, applyTheme, user]);

  const dismissSuggestion = useCallback(async (id: string) => {
    setActiveSuggestion(null);
    try {
      await apiFetch(`/api/suggestions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'dismissed' }),
      });
    } catch {
      // ignore
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        university,
        courses,
        badges,
        unreadNotifications,
        loadingAuth,
        theme,
        activeSuggestion,
        celebratedBadge,
        toasts,
        wsConnected,
        refreshMe,
        enterAsDefaultUser,
        setUserDirect: setUser,
        logout,
        toggleTheme,
        dismissSuggestion,
        showSuggestion: (s) => setActiveSuggestion(s),
        dismissBadgeCelebration: () => setCelebratedBadge(null),
        pushToast,
        dismissToast,
        decrementUnread: (n = 1) => setUnreadNotifications((c) => Math.max(0, c - n)),
        resetUnread: () => setUnreadNotifications(0),
        joinWsRoom,
        leaveWsRoom,
        sendWs,
        subscribeWs,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
