import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { canonicalPhone } from '../../shared/phoneNormalize.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { phone } = await req.json();

    if (!phone) {
      return Response.json({ error: 'Phone number required' }, { status: 400 });
    }

    const inputCanon = canonicalPhone(phone);

    // Build a few exact-match variants to try via filter (fast path)
    const variants = new Set<string>();
    variants.add(inputCanon);
    if (inputCanon.startsWith('0')) {
      variants.add('27' + inputCanon.slice(1));
      variants.add('+27' + inputCanon.slice(1));
    } else if (inputCanon.startsWith('27')) {
      variants.add('0' + inputCanon.slice(2));
      variants.add('+' + inputCanon);
    } else if (inputCanon.startsWith('+27')) {
      variants.add(inputCanon.slice(1));
      variants.add('0' + inputCanon.slice(3));
    }

    let profile = null;
    for (const v of variants) {
      const results = await base44.asServiceRole.entities.MemberProfile.filter({ phone: v });
      if (results && results.length > 0) {
        profile = results[0];
        break;
      }
    }

    // Fallback: scan members and compare canonical forms — catches stored
    // numbers saved with spaces/dashes/+27/27 formatting that no exact variant matched.
    let member = null;
    try {
      if (!profile) {
        const all = await base44.asServiceRole.entities.MemberProfile.list('-created_date', 2000);
        member = all.find((m) => m.phone && canonicalPhone(m.phone) === inputCanon) || null;
      }
    } catch (e) {
      // list may return null/undefined in edge cases — ignore fallback errors
    }

    const result = profile || member;
    if (!result) {
      return Response.json({ found: false });
    }

    return Response.json({ found: true, profile: result });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});