import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (user?.role !== 'admin') {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Get all members sorted by join_date then created_date (oldest first)
  const members = await base44.asServiceRole.entities.MemberProfile.list('join_date');

  // Sort: by join_date asc, then created_date asc as tiebreaker
  members.sort((a, b) => {
    const dateA = a.join_date || a.created_date?.split('T')[0] || '1970-01-01';
    const dateB = b.join_date || b.created_date?.split('T')[0] || '1970-01-01';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return (a.created_date || '').localeCompare(b.created_date || '');
  });

  let updated = 0;
  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    const dateStr = (m.join_date || m.created_date?.split('T')[0] || '').replace(/-/g, '');
    const seq = String(i + 1).padStart(2, '0');
    const accountNumber = `${dateStr}${seq}`;

    // Only update if missing or different
    if (m.account_number !== accountNumber) {
      await base44.asServiceRole.entities.MemberProfile.update(m.id, { account_number: accountNumber });
      updated++;
    }
  }

  return Response.json({ total: members.length, updated, message: 'Backfill complete' });
});