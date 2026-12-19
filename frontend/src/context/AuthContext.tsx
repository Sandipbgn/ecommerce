"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import {
  clearSessionHint,
  hasSessionHint,
  setAccessToken,
  setSessionHint,
} from "@/lib/axios";
import { authService } from "@/services/auth.service";
import { userService } from "@/services/user.service";
import { User } from "@/types/user";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      if (!hasSessionHint()) {
        setAccessToken(null);
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const data = await authService.refresh();
        if (mounted) {
          setAccessToken(data.accessToken);
          setSessionHint();
          setUser(data.user);
        }
      } catch {
        clearSessionHint();
        if (mounted) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    restoreSession();

    const handleForceLogout = () => {
      clearSessionHint();
      setAccessToken(null);
      setUser(null);
    };

    window.addEventListener("auth:logout", handleForceLogout);
    return () => {
      mounted = false;
      window.removeEventListener("auth:logout", handleForceLogout);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await authService.login({ email, password });
    setAccessToken(data.accessToken);
    setSessionHint();
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const data = await authService.register({ name, email, password });
      setAccessToken(data.accessToken);
      setSessionHint();
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local session state even if network call fails
    } finally {
      clearSessionHint();
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await userService.getMe();
    setUser(me);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
