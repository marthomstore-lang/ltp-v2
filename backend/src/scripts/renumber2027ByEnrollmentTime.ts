import fs from 'fs';
import path from 'path';
import { pool, query } from '../config/db';

function normRun(run: any): string {
  return String(run || '').replace(/[^0-9kK]/g, '').toLowerCase();
}

function fmtChile(dt: Date): string {
  return dt.toLocaleString('sv-SE', { timeZone: 'America/Santiago' });
}

async function main() {
  const isApply = process.argv.includes('--apply');
  console.log(`Modo: ${isApply ? 'APLICAR EN SUPABASE (TRANSACCIÓN)' : 'DRY-RUN (SOLO LECTURA)'}`);

  const [stdRes, audRes] = await Promise.all([
    query(`
      SELECT id, run, full_name, desc_grado, enrollment_number, enrollment_date, created_at
      FROM students
      WHERE COALESCE(anno, academic_year, entry_year, 2026) = 2027
    `),
    query(`
      SELECT action, details, created_at
      FROM audit_logs
      WHERE action IN ('CREATE_STUDENT', 'UPDATE_STUDENT')
        AND details LIKE '%Año 2027%'
      ORDER BY created_at ASC
    `)
  ]);

  const firstAuditByRun = new Map<string, any>();
  for (const a of audRes.rows || []) {
    const matches = String(a.details || '').match(/\(([0-9kK.\-]+)\)/g);
    if (!matches) continue;
    for (const grp of matches) {
      const nr = normRun(grp);
      if (nr.length >= 6 && !firstAuditByRun.has(nr)) {
        firstAuditByRun.set(nr, a);
      }
    }
  }

  const novCutoff = new Date('2026-11-01T00:00:00Z');
  const enriched = (stdRes.rows || []).map((s: any) => {
    const nr = normRun(s.run);
    const aud = firstAuditByRun.get(nr);
    const cDate = s.created_at ? new Date(s.created_at) : null;
    const isModernCreated = Boolean(cDate && cDate >= novCutoff);

    let effectiveDt: Date;
    let source: string;
    if (aud && isModernCreated && cDate) {
      const audDate = new Date(aud.created_at);
      effectiveDt = audDate <= cDate ? audDate : cDate;
      source = 'audit+created_at';
    } else if (aud) {
      effectiveDt = new Date(aud.created_at);
      source = 'audit_log';
    } else if (isModernCreated && cDate) {
      effectiveDt = cDate;
      source = 'created_at';
    } else if (s.enrollment_date) {
      effectiveDt = new Date(`${s.enrollment_date}T23:59:59-03:00`);
      source = 'enrollment_date_fallback';
    } else {
      effectiveDt = cDate || new Date();
      source = 'fallback_now';
    }

    return {
      ...s,
      effectiveDt,
      source
    };
  });

  enriched.sort((a: any, b: any) => {
    const diff = a.effectiveDt.getTime() - b.effectiveDt.getTime();
    if (diff !== 0) return diff;
    return String(a.id).localeCompare(String(b.id));
  });

  const plan = enriched.map((row: any, idx: number) => {
    const seq = idx + 1;
    const newEnrollmentNumber = `2027-${String(seq).padStart(3, '0')}`;
    return {
      seq,
      id: row.id,
      run: row.run,
      fullName: row.full_name,
      course: row.desc_grado,
      oldEnrollmentNumber: row.enrollment_number,
      newEnrollmentNumber,
      effectiveDt: row.effectiveDt,
      source: row.source
    };
  });

  const fallbackCount = plan.filter(p => p.source.includes('fallback')).length;
  const changedCount = plan.filter(p => p.oldEnrollmentNumber !== p.newEnrollmentNumber).length;

  console.log(`Total alumnos 2027: ${plan.length} | Cambios de folio: ${changedCount} | Fallbacks: ${fallbackCount}`);
  console.log('Primeros 10:');
  plan.slice(0, 10).forEach(p => {
    console.log(`  ${String(p.seq).padStart(3)}. ${fmtChile(p.effectiveDt)} [${p.source}] | ${p.oldEnrollmentNumber} -> ${p.newEnrollmentNumber} | ${p.fullName}`);
  });
  console.log('Últimos 10:');
  plan.slice(-10).forEach(p => {
    console.log(`  ${String(p.seq).padStart(3)}. ${fmtChile(p.effectiveDt)} [${p.source}] | ${p.oldEnrollmentNumber} -> ${p.newEnrollmentNumber} | ${p.fullName}`);
  });

  if (!isApply) {
    console.log('\nDRY-RUN finalizado. No se modificó ningún dato en Supabase.');
    await pool?.end();
    return;
  }

  // Guardar respaldo previo antes de aplicar en Supabase
  const backupDir = path.resolve(__dirname, '../../../scratch');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, 'backup_2027_pre_renumber_20261218.json');
  fs.writeFileSync(backupPath, JSON.stringify(plan, null, 2), 'utf8');
  console.log(`Respaldo previo guardado en: ${backupPath}`);

  if (!pool) throw new Error('Pool no inicializado');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(20272027)');

    for (const item of plan) {
      await client.query(
        `UPDATE students
         SET enrollment_number = $1
         WHERE id = $2
           AND COALESCE(anno, academic_year, entry_year, 2026) = 2027`,
        [item.newEnrollmentNumber, item.id]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (id, user_name, user_role, action, details, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [
        `AUD-RENUM2027-${Date.now()}`,
        'Sistema LTP (Reordenamiento Cronológico 2027)',
        'Admin',
        'RENUMBER_2027_CHRONOLOGICAL',
        `Reasignados ${plan.length} N° de matrícula 2027 (2027-001 a 2027-${String(plan.length).padStart(3, '0')}) estrictamente por fecha y hora real de matrícula.`
      ]
    );

    await client.query('COMMIT');
    console.log(`\n✅ REORDENAMIENTO COMPLETADO: ${plan.length} matrículas 2027 numeradas de 2027-001 a 2027-${String(plan.length).padStart(3, '0')}.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ ERROR EN REORDENAMIENTO — ROLLBACK EJECUTADO:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
