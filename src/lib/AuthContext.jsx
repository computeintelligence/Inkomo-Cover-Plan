import React, { createContext, useState, useContext, useEffect, useCallback } from "react";
import { db, supabaseStaff } from "@/api/supabaseClient";

const AuthContext = createContext();

/**
 * Staff session context. The member portal has its own phone-number session
 * (see MemberSessionContext); this one only tracks the admin / branch-operator
 * sign-in that the portal password gate performs.
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState(null);

  const checkUserAuth = useCallback(async () => {
    setIsLoadingAuth(true);
    try {
      const current = await db.auth.me();
      setUser(current);
      setAuthError(null);
    } catch (error) {
      setUser(null);
      setAuthError({ type: "unknown", message: error?.message || "Failed to load session" });
    } finally {
      setAuthChecked(true);
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
    const { data: listener } = supabaseStaff.auth.onAuthStateChange(() => {
      checkUserAuth();
    });
    return () => listener.subscription.unsubscribe();
  }, [checkUserAuth]);

  const logout = async (shouldRedirect = true) => {
    setUser(null);
    await db.auth.logout(shouldRedirect ? "/" : undefined);
  };

  const navigateToLogin = () => {
    window.location.href = "/member-login";
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authChecked,
        isLoadingAuth,
        isLoadingPublicSettings: false,
        authError,
        appPublicSettings: null,
        logout,
        navigateToLogin,
        checkUserAuth,
        signIn: db.auth.signIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
