import { createContext, useContext, useEffect, useState } from 'react';
import agents from '../data/agents.json';
import { apiLogin, apiVerifyMpin } from '../lib/api';
import { clearSession, loadApiUrl, loadSession, saveApiUrl, saveSession } from '../lib/storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [apiUrl, setApiUrlState] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([loadSession(), loadApiUrl()])
      .then(([s, url]) => {
        setSession(s);
        setApiUrlState(url);
        setUnlocked(false);
      })
      .catch((err) => {
        console.warn('Auth startup error:', err?.message || err);
      })
      .finally(() => setReady(true));
  }, []);

  const updateApiUrl = async (url) => {
    const saved = await saveApiUrl(url);
    setApiUrlState(saved);
    return saved;
  };

  const login = async (agentId, password) => {
    setError('');
    const cleanId = String(agentId).trim();
    if (!cleanId || !password) {
      setError('Enter both Agent ID and Password.');
      return false;
    }

    if (apiUrl) {
      try {
        const res = await apiLogin(apiUrl, cleanId, password);
        const s = await saveSession(res, res.token, res.expiresAt);
        setSession(s);
        setUnlocked(true);
        return true;
      } catch (e) {
        if (String(e.message).includes('Invalid')) {
          setError('Invalid agent ID or password. Ask the branch to re-issue login.');
          return false;
        }
        // If backend is unreachable, fall back gracefully to local demo credentials.
      }
    }

    const agent = agents.find((a) => a.id.toLowerCase() === cleanId.toLowerCase());
    if (!agent || agent.password !== password) {
      setError('Invalid agent ID or password. Ask the branch to re-issue login.');
      return false;
    }
    const s = await saveSession(agent);
    setSession(s);
    setUnlocked(true);
    return true;
  };

  const unlock = async (mpin) => {
    setError('');
    if (!mpin || mpin.length !== 4) {
      setError('Enter your 4-digit MPIN.');
      return false;
    }

    if (apiUrl && session?.agentId) {
      try {
        await apiVerifyMpin(apiUrl, session.agentId, mpin);
        setUnlocked(true);
        return true;
      } catch (e) {
        if (String(e.message).includes('Incorrect')) {
          setError('Incorrect MPIN.');
          return false;
        }
      }
    }

    const agent = agents.find((a) => a.id === session?.agentId);
    if (!agent || agent.mpin !== mpin) {
      setError('Incorrect MPIN.');
      return false;
    }
    setUnlocked(true);
    return true;
  };

  const logout = async () => {
    await clearSession();
    setSession(null);
    setUnlocked(false);
    setError('');
  };

  return (
    <AuthContext.Provider
      value={{
        ready,
        session,
        unlocked,
        apiUrl,
        updateApiUrl,
        error,
        login,
        unlock,
        logout,
        setError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
