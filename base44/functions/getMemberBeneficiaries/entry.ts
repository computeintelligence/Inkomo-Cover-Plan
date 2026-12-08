import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * Admin / branch operator: returns the beneficiaries (FamilyMember records) for
 * a given member profile. Runs as service role so staff viewing a member they
 * did not create can still see beneficiaries added by agents/other accounts.
 */
const STAFF_ROLES = ['admin', 'branch_operator'];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!STAFF_ROLES.includes(user.role)) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const memberId = body?.memberId;
    if (!memberId) return Response.json({ error: 'memberId is required' }, { status: 400 });

    // Branch operators may only look up members belonging to their own branch
    if (user.role === 'branch_operator') {
      const profile = await base44.asServiceRole.entities.MemberProfile.get(memberId);
      if (!profile || (user.branch && profile.branch !== user.branch)) {
        return Response.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const beneficiaries = await base44.asServiceRole.entities.FamilyMember.filter({
      member_profile_id: memberId,
    });

    return Response.json({ beneficiaries });
  } catch (error) {
    return Response.json({ error: error?.message || String(error) }, { status: 500 });
  }
}