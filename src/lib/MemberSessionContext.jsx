import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { db, loginMemberByPhone } from "@/api/supabaseClient";

const SESSION_KEY = "inkomo_member_session";

const MemberSessionContext = createContext(null);

export function MemberSessionProvider({ children }) {
  const [memberProfile, setMemberProfile] = useState(() => {
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [isRestoring, setIsRestoring] = useState(false);

  // Re-bind the Supabase session to the stored member on a fresh page load. The
  // anonymous auth session survives reloads, but if it was cleared we sign in
  // again with the stored phone number.
  useEffect(() => {
    if (!memberProfile?.phone) return;
    let cancelled = false;
    setIsRestoring(true);
    loginMemberByPhone(memberProfile.phone)
      .then((profile) => {
        if (cancelled) return;
        if (!profile) {
          localStorage.removeItem(SESSION_KEY);
          setMemberProfile(null);
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setIsRestoring(false); });
    return () => { cancelled = true; };
  }, [memberProfile?.id]);

  const login = useCallback((profile) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(profile));
    setMemberProfile(profile);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setMemberProfile(null);
    db.member.logout().catch(() => {});
    window.location.href = "/member-login";
  }, []);

  const updateProfile = useCallback((updated) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
    setMemberProfile(updated);
  }, []);

  return (
    <MemberSessionContext.Provider value={{ memberProfile, login, logout, updateProfile, isRestoring }}>
      {children}
    </MemberSessionContext.Provider>
  );
}

export function useMemberSession() {
  return useContext(MemberSessionContext);
}
