import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";

export type Role = "admin" | "cashier";

export interface AuthUser {
  id: string;
  name: string;
  role: Role;
}

interface AuthContextType {
  user: AuthUser | null;
  setupNeeded: boolean;
  loading: boolean;
  login: (name: string, pin: string) => Promise<void>;
  logout: () => void;
  createUser: (name: string, pin: string, role: Role) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    invoke<boolean>("has_users").then((hasUsers) => {
      setSetupNeeded(!hasUsers);
      setLoading(false);
    });
  }, []);

  async function login(name: string, pin: string) {
    const authUser = await invoke<AuthUser>("login", { name, pin });
    setUser(authUser);
  }

  function logout() {
    setUser(null);
  }

  async function createUser(name: string, pin: string, role: Role) {
    await invoke("create_user", { name, pin, role });
    if (setupNeeded) {
      setSetupNeeded(false);
    }
  }

  return (
    <AuthContext.Provider value={{ user, setupNeeded, loading, login, logout, createUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
