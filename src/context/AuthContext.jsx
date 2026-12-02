import React, { useState, useEffect, useCallback } from 'react';
import { AuthContext } from './authContextValue';
import { supabase, formatAuthUser, clearLegacyAuthStorage } from '../services/supabase/client';
import { apiLogin, apiSignUp, apiLogout } from '../services/supabase/authService';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function initSession() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;

        if (session?.user) {
          setUser(formatAuthUser(session.user));
        } else {
          clearLegacyAuthStorage();
          setUser(null);
        }
      } catch (err) {
        console.warn('Erro ao restaurar sessão:', err);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    initSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        setUser(formatAuthUser(session.user));
      } else {
        clearLegacyAuthStorage();
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = useCallback(async (usuario, password) => {
    const res = await apiLogin(usuario, password);
    setUser(res.user);
    return res;
  }, []);

  const signUp = useCallback(async (usuario, password) => {
    const res = await apiSignUp(usuario, password);
    if (res.isNew) {
      setUser(res.user);
    }
    return res;
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, signUp, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
