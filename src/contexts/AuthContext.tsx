import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {auth, googleProvider} from '../lib/firebase';

// In-memory cache only (never stored in localStorage/sessionStorage)
let cachedYouTubeToken: string | null = null;

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  youtubeAccessToken: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<boolean>;
  reconnectYouTube: () => Promise<boolean>;
  clearYouTubeToken: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [youtubeAccessToken, setYoutubeAccessToken] = useState<string | null>(cachedYouTubeToken);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        cachedYouTubeToken = null;
        setYoutubeAccessToken(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const performPopupSignIn = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        cachedYouTubeToken = credential.accessToken;
        setYoutubeAccessToken(credential.accessToken);
      }
      return true;
    } catch (err) {
      const code = (err as {code?: string})?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return false;
      }
      setAuthError('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const clearYouTubeToken = useCallback(() => {
    cachedYouTubeToken = null;
    setYoutubeAccessToken(null);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    cachedYouTubeToken = null;
    setYoutubeAccessToken(null);
    await fbSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authError,
        youtubeAccessToken,
        isSigningIn,
        signInWithGoogle: performPopupSignIn,
        reconnectYouTube: performPopupSignIn,
        clearYouTubeToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
