import fs from 'fs';
import path from 'path';
import { pool, query } from '../config/db';

interface ParsedSeedRow {
  [col: string]: any;
}

/**
 * Parsea un valor literal SQL dentro de un VALUES (...) de PostgreSQL.
 */
function parseSqlTuple(tupleStr: string): any[] {
  const values: any[] = [];
  let i = 0;
  const len = tupleStr.length;

  while (i < len) {
    while (i < len && /\s/.test(tupleStr[i])) i++;
    if (i >= len) break;

    if (tupleStr[i] === "'") {
      i++;
      let str = '';
      while (i < len) {
        if (tupleStr[i] === "'") {
          if (tupleStr[i + 1] === "'") {
            str += "'";
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          str += tupleStr[i];
          i++;
        }
      }
      values.push(str);
    } else {
      let token = '';
      while (i < len && tupleStr[i] !== ',') {
        token += tupleStr[i];
        i++;
      }
      const trimmed = token.trim();
      if (/^NULL$/i.test(trimmed)) {
        values.push(null);
      } else if (/^TRUE$/i.test(trimmed)) {
        values.push(true);
      } else if (/^FALSE$/i.test(trimmed)) {
        values.push(false);
      } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        values.push(Number(trimmed));
      } else {
        values.push(trimmed);
      }
    }

    while (i < len && /\s/.test(tupleStr[i])) i++;
    if (i < len && tupleStr[i] === ',') {
      i++;
    }
  }

  return values;
}

/**
 * Extrae las filas históricas de la tabla "students" desde database/supabase_full_seed.sql.
 */
function loadStudentsFromSeedSql(seedPath: string): Map<string, ParsedSeedRow> {
  const raw = fs.readFileSync(seedPath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const map = new Map<string, ParsedSeedRow>();
  let currentCols: string[] | null = null;

  for (const line of lines) {
    const headerMatch = line.match(/^INSERT INTO\s+"students"\s*\(([^)]+)\)\s*VALUES\s*$/i);
    if (headerMatch) {
      currentCols = headerMatch[1].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
      continue;
    }

    if (currentCols && line.startsWith('(')) {
      const trimmed = line.trim().replace(/[,;]\s*$/, '');
      if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
        const inner = trimmed.slice(1, -1);
        const vals = parseSqlTuple(inner);
        if (vals.length === currentCols.length) {
          const obj: ParsedSeedRow = {};
          currentCols.forEach((col, idx) => {
            obj[col] = vals[idx];
          });
          if (obj.id) {
            map.set(String(obj.id), obj);
          }
        }
      }
      if (line.trim().endsWith(';')) {
        currentCols = null;
      }
    }
  }

  return map;
}

function normRun(run: any): string {
  return String(run || '').replace(/[^0-9kK]/g, '').toLowerCase();
}

function getEffectiveYear(row: any): number {
  const y = Number(row?.anno ?? row?.academic_year ?? row?.entry_year ?? 2026);
  return !isNaN(y) && y >= 2000 && y <= 2100 ? y : 2026;
}

function isEmptyOrNullStr(v: any): boolean {
  if (v === null || v === undefined) return true;
  const s = String(v).trim().toLowerCase();
  return s === '' || s === 'null' || s === 'undefined';
}

async function main() {
  const isApply = process.argv.includes('--apply');
  const seedPath = path.resolve(__dirname, '../../../database/supabase_full_seed.sql');

  if (!fs.existsSync(seedPath)) {
    throw new Error(`No se encontró respaldo seed en ${seedPath}`);
  }

  console.log(`Modo: ${isApply ? 'APLICAR EN SUPABASE (TRANSACCIÓN)' : 'DRY-RUN (SOLO LECTURA)'}`);
  const seedStudents = loadStudentsFromSeedSql(seedPath);
  console.log(`Registros cargados desde supabase_full_seed.sql: ${seedStudents.size}`);

  const [studentsRes, gradesAggRes, colsRes] = await Promise.all([
    query('SELECT * FROM students ORDER BY id'),
    query(`
      SELECT student_id,
             COUNT(*) AS grade_count,
             MIN(COALESCE(academic_year, 2026)) AS min_year
      FROM grades
      GROUP BY student_id
    `),
    query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'students'
      ORDER BY ordinal_position
    `)
  ]);

  const validDbColumns = new Set<string>(colsRes.rows.map((r: any) => String(r.column_name)));
  const allStudents: any[] = studentsRes.rows || [];
  const gradesByStudentId = new Map<string, { grade_count: number; min_year: number }>();
  for (const g of gradesAggRes.rows || []) {
    gradesByStudentId.set(String(g.student_id), {
      grade_count: Number(g.grade_count),
      min_year: Number(g.min_year)
    });
  }

  // Calcular folio correlativo 2027 limpio más alto existente (^2027-(\d{1,4})$)
  let maxSeq2027 = 0;
  const usedMats2027 = new Set<string>();
  for (const st of allStudents) {
    if (getEffectiveYear(st) !== 2027) continue;
    const mat = String(st.enrollment_number || '').trim();
    if (!isEmptyOrNullStr(mat)) {
      usedMats2027.add(mat);
      const m = mat.match(/^2027-(\d{1,4})$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxSeq2027) maxSeq2027 = n;
      }
    }
  }
  const allocateNextMat2027 = (): string => {
    let seq = maxSeq2027 + 1;
    let candidate = `2027-${String(seq).padStart(3, '0')}`;
    while (usedMats2027.has(candidate)) {
      seq++;
      candidate = `2027-${String(seq).padStart(3, '0')}`;
    }
    maxSeq2027 = seq;
    usedMats2027.add(candidate);
    return candidate;
  };

  // Agrupar por RUN normalizado
  const byRun = new Map<string, any[]>();
  for (const st of allStudents) {
    const k = normRun(st.run) || String(st.id);
    if (!byRun.has(k)) byRun.set(k, []);
    byRun.get(k)!.push(st);
  }

  const actions: any[] = [];

  for (const [rk, rows] of byRun.entries()) {
    const rows2026 = rows.filter(r => getEffectiveYear(r) === 2026);
    const rows2027 = rows.filter(r => getEffectiveYear(r) === 2027);

    // Caso 1: Existe una fila legacy STU-<run> marcada como 2027 (sin -2027) y NO existe fila 2026,
    // o bien existe una fila legacy marcada como 2027 JUNTO a una fila -2027 (ej. 27.402.507-7)
    const overwrittenLegacyRow = rows2027.find(r => {
      const idStr = String(r.id);
      const gInfo = gradesByStudentId.get(idStr);
      const has2026Grades = Boolean(gInfo && gInfo.min_year === 2026);
      const idHasNo2027Suffix = !idStr.includes('2027');
      const createdBeforeNov = r.created_at && new Date(r.created_at) < new Date('2026-11-01T00:00:00Z');
      const entryIs2026 = Number(r.entry_year) === 2026;
      const enrollDateBeforeNov = r.enrollment_date && String(r.enrollment_date) < '2026-11-01';
      return (
        rows2026.length === 0 &&
        (has2026Grades || idHasNo2027Suffix || createdBeforeNov || entryIs2026 || enrollDateBeforeNov)
      );
    });

    if (!overwrittenLegacyRow) continue;

    const seedRow = seedStudents.get(String(overwrittenLegacyRow.id));
    if (!seedRow) {
      throw new Error(`No existe respaldo 2026 en supabase_full_seed.sql para ${overwrittenLegacyRow.id} (${overwrittenLegacyRow.full_name})`);
    }

    const existingSeparate2027 = rows2027.find(r => String(r.id) !== String(overwrittenLegacyRow.id) && String(r.id).includes('2027'));
    const cleanDigitsWithDv = normRun(overwrittenLegacyRow.run).toUpperCase();
    const targetId2027 = existingSeparate2027 ? String(existingSeparate2027.id) : `STU-${cleanDigitsWithDv}-2027`;

    // Preparar la fila 2027 preservando 100% de la matrícula 2027 realizada
    const row2027Payload: Record<string, any> = {};
    if (existingSeparate2027) {
      // Caso duplicado (ej. 27.402.507-7): conservar STU-...-2027 y completar campos no nulos perdidos si estuvieran vacíos
      for (const col of validDbColumns) {
        if (col === 'id') continue;
        const val27 = existingSeparate2027[col];
        const valLegacy = overwrittenLegacyRow[col];
        if (isEmptyOrNullStr(val27) && !isEmptyOrNullStr(valLegacy) && col !== 'enrollment_number' && col !== 'enrollment_date' && col !== 'incorporation_date') {
          row2027Payload[col] = valLegacy;
        }
      }
    } else {
      for (const col of validDbColumns) {
        if (col === 'id') continue;
        row2027Payload[col] = overwrittenLegacyRow[col];
      }
      row2027Payload.id = targetId2027;
      row2027Payload.anno = 2027;
      row2027Payload.academic_year = 2027;
      row2027Payload.entry_year = seedRow.entry_year ?? overwrittenLegacyRow.entry_year ?? 2026;
      if (typeof row2027Payload.paternal_surname === 'string' && row2027Payload.paternal_surname.includes('\uFFFD')) {
        row2027Payload.paternal_surname = row2027Payload.paternal_surname.replace(/PI\uFFFDA/g, 'PIÑA');
      }

      // Normalizar matrícula 2027 si conservó el número 2026-XXX o tuvo espacio '2027 394'
      const curMat = String(overwrittenLegacyRow.enrollment_number || '').trim();
      if (/^2027\s+(\d{1,4})$/.test(curMat)) {
        const num = curMat.match(/^2027\s+(\d{1,4})$/)![1].padStart(3, '0');
        const fixed = `2027-${num}`;
        row2027Payload.enrollment_number = !usedMats2027.has(fixed) ? (usedMats2027.add(fixed), fixed) : allocateNextMat2027();
      } else if (!curMat || curMat.startsWith('2026-')) {
        row2027Payload.enrollment_number = allocateNextMat2027();
      }
    }

    // Preparar restauración exacta de la fila 2026 desde supabase_full_seed.sql
    const restore2026Fields = [
      'run', 'full_name', 'first_name', 'paternal_surname', 'maternal_surname',
      'desc_grado', 'letra_curso', 'cod_tipo_ensenanza', 'cod_grado',
      'status', 'is_retired', 'withdrawal_date', 'withdrawal_reason',
      'academic_year', 'anno', 'entry_year',
      'enrollment_number', 'enrollment_date', 'incorporation_date',
      'profesor_jefe', 'attendance_percentage', 'final_average', 'promedio_final',
      'enrolled_by_name', 'enrolled_by_run', 'enrolled_by_role',
      'guardian_name', 'guardian_run', 'guardian_phone', 'guardian_email', 'guardian_relation',
      'guardian_occupation', 'guardian_education', 'guardian_address',
      'guardian_sec_name', 'guardian_sec_run', 'guardian_sec_phone', 'guardian_sec_email', 'guardian_sec_relation',
      'father_name', 'father_run', 'father_phone', 'father_email', 'father_occupation', 'father_education', 'father_living',
      'mother_name', 'mother_run', 'mother_phone', 'mother_email', 'mother_occupation', 'mother_education', 'mother_living',
      'lives_with', 'family_members', 'total_siblings', 'school_siblings', 'school_age_siblings', 'liceo_siblings', 'sibling_position',
      'religion', 'has_religion', 'health_system', 'emergency_contact_name', 'emergency_contact_phone',
      'has_allergies', 'allergies_detail', 'has_chronic_disease', 'chronic_disease_detail', 'health_observations',
      'pie_program', 'pie_diagnosis', 'is_repeater', 'is_priority', 'is_preferential', 'is_vulnerable',
      'previous_school', 'has_complementary_insurance', 'complementary_insurance_name', 'complementary_insurance_coverage'
    ].filter(c => validDbColumns.has(c));

    const restore2026Payload: Record<string, any> = {};
    for (const col of restore2026Fields) {
      let val = seedRow[col] !== undefined ? seedRow[col] : null;
      if (typeof val === 'string' && val.includes('\uFFFD')) {
        const liveVal = overwrittenLegacyRow[col];
        if (typeof liveVal === 'string' && liveVal.trim() !== '' && !liveVal.includes('\uFFFD')) {
          val = liveVal;
        } else {
          // Corrección puntual de reemplazos conocidos por exportación previa del seed
          val = val
            .replace(/PI\uFFFDA/g, 'PIÑA')
            .replace(/PASMI\uFFFDO/g, 'PASMIÑO')
            .replace(/HERN\uFFFDNDEZ/g, 'HERNÁNDEZ')
            .replace(/MART\uFFFDN/g, 'MARTÍN')
            .replace(/JEREM\uFFFDAS/g, 'JEREMÍAS')
            .replace(/GONZ\uFFFDLEZ/g, 'GONZÁLEZ')
            .replace(/TOM\uFFFDS/g, 'TOMÁS')
            .replace(/POBLACI\uFFFDN/g, 'POBLACIÓN')
            .replace(/CALLEJ\uFFFDN/g, 'CALLEJÓN');
        }
      }
      restore2026Payload[col] = val;
    }
    restore2026Payload.anno = 2026;
    restore2026Payload.academic_year = 2026;
    restore2026Payload.entry_year = seedRow.entry_year || 2026;
    // Conservar list_number si seedRow tenía 0 y la fila actual tenía el list_number de 2026
    if (Number(seedRow.list_number || 0) > 0) {
      restore2026Payload.list_number = Number(seedRow.list_number);
    } else if (Number(overwrittenLegacyRow.list_number || 0) > 0) {
      restore2026Payload.list_number = Number(overwrittenLegacyRow.list_number);
    }

    actions.push({
      run: overwrittenLegacyRow.run,
      fullName: restore2026Payload.full_name,
      legacyId2026: overwrittenLegacyRow.id,
      mode: existingSeparate2027 ? 'MERGE_EXISTING_2027_AND_RESTORE_2026' : 'INSERT_2027_AND_RESTORE_2026',
      targetId2027,
      course2026: restore2026Payload.desc_grado,
      mat2026: restore2026Payload.enrollment_number,
      course2027: existingSeparate2027 ? existingSeparate2027.desc_grado : row2027Payload.desc_grado,
      mat2027: existingSeparate2027 ? existingSeparate2027.enrollment_number : row2027Payload.enrollment_number,
      oldMatOnLegacyRow: overwrittenLegacyRow.enrollment_number,
      row2027Payload,
      restore2026Payload
    });
  }

  console.log(`\nTotal estudiantes a restaurar/separar: ${actions.length}`);
  actions.forEach((a, idx) => {
    console.log(
      `${String(idx + 1).padStart(2)}. [${a.mode}] ${a.legacyId2026} -> ${a.targetId2027} | ${a.fullName} | 2026: ${a.course2026} (${a.mat2026}) | 2027: ${a.course2027} (${a.oldMatOnLegacyRow} -> ${a.mat2027})`
    );
  });

  if (!isApply) {
    console.log('\nDRY-RUN finalizado. No se modificó ningún dato en Supabase.');
    await pool?.end();
    return;
  }

  // Ejecutar dentro de transacción atómica en PostgreSQL
  if (!pool) throw new Error('Pool no inicializado');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const a of actions) {
      if (a.mode === 'INSERT_2027_AND_RESTORE_2026') {
        const cols = Object.keys(a.row2027Payload);
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const vals = cols.map(c => a.row2027Payload[c]);
        await client.query(
          `INSERT INTO students (${cols.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders})`,
          vals
        );
      } else if (a.mode === 'MERGE_EXISTING_2027_AND_RESTORE_2026' && Object.keys(a.row2027Payload).length > 0) {
        const cols = Object.keys(a.row2027Payload);
        const setClause = cols.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
        const vals = cols.map(c => a.row2027Payload[c]);
        vals.push(a.targetId2027);
        await client.query(
          `UPDATE students SET ${setClause} WHERE id = $${vals.length}`,
          vals
        );
      }

      // Restaurar fila original 2026
      const rCols = Object.keys(a.restore2026Payload);
      const rSet = rCols.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
      const rVals = rCols.map(c => a.restore2026Payload[c]);
      rVals.push(a.legacyId2026);
      await client.query(
        `UPDATE students SET ${rSet} WHERE id = $${rVals.length}`,
        rVals
      );
    }

    await client.query(
      `INSERT INTO audit_logs (id, user_name, user_role, action, details, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [
        `AUD-RESTORE-${Date.now()}`,
        'Sistema LTP (Migración Histórica 2026/2027)',
        'Admin',
        'RESTORE_2026_SPLIT_2027',
        `Restaurados ${actions.length} registros 2026 sobrescritos conservando íntegras sus matrículas independientes 2027.`
      ]
    );

    await client.query('COMMIT');
    console.log(`\n✅ TRANSACCIÓN COMPLETADA: ${actions.length} estudiantes restaurados en 2026 con matrícula independiente en 2027.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ ERROR EN TRANSACCIÓN — SE HIZO ROLLBACK COMPLETO:', err);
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
