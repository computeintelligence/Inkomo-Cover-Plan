import { useMemberSession } from "@/lib/MemberSessionContext";

/**
 * Returns { user, profile, isPhoneLogin, isLoading } for the signed-in member.
 * The portal signs members in with their phone number, so the profile comes from
 * the member session rather than a platform account.
 */
export function useMemberProfile() {
  const { memberProfile, isRestoring } = useMemberSession();

  return {
    user: null,
    profile: memberProfile || null,
    isPhoneLogin: !!memberProfile,
    isLoading: isRestoring,
  };
}
