import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const all = await base44.asServiceRole.entities.MemberProfile.list('-created_date', 2000);

    // Sort by join_date asc then created_date asc for deterministic priority
    const members = [...all].sort((a, b) => {
      const da = a.join_date || a.created_date?.split('T')[0] || '1970-01-01';
      const db = b.join_date || b.created_date?.split('T')[0] || '1970-01-01';
      if (da !== db) return da.localeCompare(db);
      return (a.created_date || '').localeCompare(b.created_date || '');
    });

    const taken = new Set<string>();
    const duplicatesFixed: any[] = [];
    const missingFixed: any[] = [];
    let skipped = 0;

    // First pass: collect all currently-used (non-duplicate) account numbers
    // An account number is "kept" for its earliest member; later duplicates are reissued.
    const seen = new Map<string, string>(); // account_number -> first member id
    for (const m of members) {
      const acc = m.account_number;
      if (!acc) continue;
      if (seen.has(acc)) {
        // duplicate — will need reissue
        continue;
      }
      seen.set(acc, m.id);
      taken.add(acc);
    }

    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    let seq = 1;
    const nextUnique = () => {
      let acc: string;
      do {
        acc = `${dateStr}${String(seq).padStart(3, '0')}`;
        seq++;
      } while (taken.has(acc));
      taken.add(acc);
      return acc;
    };

    for (const m of members) {
      const acc = m.account_number;
      const joinStr = (m.join_date || m.created_date?.split('T')[0] || dateStr).replace(/-/g, '');
      if (!acc) {
        // Missing: issue a fresh unique number based on join date
        let candidate = `${joinStr}01`;
        while (taken.has(candidate)) {
          candidate = nextUnique();
        }
        taken.add(candidate);
        await base44.asServiceRole.entities.MemberProfile.update(m.id, { account_number: candidate });
        missingFixed.push({ id: m.id, name: m.full_name, old: null, new: candidate });
      } else if (seen.get(acc) !== m.id) {
        // Duplicate: reissue for the later member
        const newAcc = nextUnique();
        await base44.asServiceRole.entities.MemberProfile.update(m.id, { account_number: newAcc });
        duplicatesFixed.push({ id: m.id, name: m.full_name, old: acc, new: newAcc });
      } else {
        skipped++;
      }
    }

    return Response.json({
      total: members.length,
      duplicatesFixed: duplicatesFixed.length,
      missingFixed: missingFixed.length,
      unchanged: skipped,
      duplicatesFixedDetails: duplicatesFixed,
      missingFixedDetails: missingFixed,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}