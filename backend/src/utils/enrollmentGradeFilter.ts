/**
 * Utilidades compartidas para aislar calificaciones por curso/nivel (`level_id` / `COL-<id>`)
 * y priorizar matrículas activas (`is_retired = 0`) frente a matrículas retiradas cuando un
 * estudiante cambia de curso o especialidad en el mismo año académico.
 */

export interface LevelCatalogRow {
  id?: string | number | null;
  name?: string | null;
}

/**
 * Extrae el ID numérico de nivel desde un `grade_column_id` con formato `COL-<level_id>-...`.
 */
export function extractLevelIdFromColumnId(colId: unknown): string {
  const raw = String(colId ?? '').trim();
  if (!raw) return '';
  const match = raw.match(/^COL-(\d+)-/i);
  return match ? match[1] : '';
}

/**
 * Determina si dos nombres de curso normalizados son compatibles (respetando especialidad y letra).
 */
export function doCourseNamesMatch(
  courseA: string,
  courseB: string,
  normalizeKey: (raw: string) => string
): boolean {
  const a = normalizeKey(courseA);
  const b = normalizeKey(courseB);
  if (!a || !b) return false;
  if (a === b) return true;

  const isIndustrial = (s: string) =>
    s.includes('industrial') || s.includes('mecanica') || s.includes('510');
  const isParvulos = (s: string) =>
    s.includes('tecnico') || s.includes('parvulo') || s.includes('ninos') || s.includes('610');

  if (isIndustrial(a) !== isIndustrial(b)) return false;
  if (isParvulos(a) !== isParvulos(b)) return false;

  const sectionMatchA = a.match(/(?:^|\s)([abc])$/);
  const sectionMatchB = b.match(/(?:^|\s)([abc])$/);
  if (sectionMatchA && sectionMatchB && sectionMatchA[1] !== sectionMatchB[1]) {
    return false;
  }

  return a.includes(b) || b.includes(a);
}

/**
 * Resuelve el conjunto de `level_id` válidos para un nombre de curso usando el catálogo `levels`.
 * Prioriza coincidencia exacta normalizada antes de cualquier fallback por palabras clave.
 */
export function resolveMatchingLevelIdsForCourse(
  courseName: string,
  levelsRows: LevelCatalogRow[],
  normalizeKey: (raw: string) => string
): Set<string> {
  const result = new Set<string>();
  const targetKey = normalizeKey(courseName);
  if (!targetKey || !Array.isArray(levelsRows) || levelsRows.length === 0) {
    return result;
  }

  for (const lvl of levelsRows) {
    const idStr = String(lvl?.id ?? '').trim();
    if (!idStr) continue;
    if (normalizeKey(String(lvl?.name ?? '')) === targetKey) {
      result.add(idStr);
    }
  }
  if (result.size > 0) return result;

  for (const lvl of levelsRows) {
    const idStr = String(lvl?.id ?? '').trim();
    const lvlName = String(lvl?.name ?? '');
    if (!idStr || !lvlName) continue;
    if (doCourseNamesMatch(lvlName, courseName, normalizeKey)) {
      result.add(idStr);
    }
  }
  return result;
}

/**
 * Verifica estrictamente si una fila de calificación pertenece al curso/nivel destino.
 * Prioriza: 1) `effective_level_id` / `col_level_id` / `gc_level_id`,
 *           2) prefijo `COL-<level_id>-` del `grade_column_id`,
 *           3) `g.level_id`,
 *           4) nombre de nivel/curso (`col_level_name` / `course_name` / `level_name`).
 */
export function doesGradeBelongToCourse(
  gradeRow: any,
  targetCourseName: string,
  targetLevelIds: Set<string>,
  normalizeKey: (raw: string) => string
): boolean {
  const targetKey = normalizeKey(targetCourseName);
  if (!targetKey && targetLevelIds.size === 0) return true;

  const firstNonEmpty = (...vals: unknown[]): string => {
    for (const v of vals) {
      const s = String(v ?? '').trim();
      if (s !== '') return s;
    }
    return '';
  };

  const colPrefixLevelId = extractLevelIdFromColumnId(gradeRow?.grade_column_id);
  const explicitLevelId = firstNonEmpty(
    gradeRow?.effective_level_id,
    gradeRow?.col_level_id,
    gradeRow?.gc_level_id,
    colPrefixLevelId,
    gradeRow?.level_id
  );

  if (explicitLevelId && targetLevelIds.size > 0) {
    return targetLevelIds.has(explicitLevelId);
  }

  const gradeCourseRaw = String(
    gradeRow?.col_level_name ?? gradeRow?.course_name ?? gradeRow?.level_name ?? ''
  ).trim();

  if (gradeCourseRaw && targetCourseName) {
    return doCourseNamesMatch(gradeCourseRaw, targetCourseName, normalizeKey);
  }

  // Sin metadatos de nivel ni curso en la nota: mantener compatibilidad con registros legacy
  return true;
}

/**
 * Elimina notas duplicadas que apuntan al mismo `grade_column_id` para un mismo alumno
 * (por ejemplo, cuando una nota fue replicada entre `STU-<run>` y `STU-<run>-RET`),
 * dando prioridad a la fila cuyo `student_id` coincide exactamente con `preferredStudentId`.
 */
export function dedupeGradesByColumn<T extends Record<string, any>>(
  grades: T[],
  preferredStudentId?: string
): T[] {
  if (!Array.isArray(grades) || grades.length <= 1) return grades || [];

  const prefId = String(preferredStudentId ?? '').trim();
  const seenColIndex = new Map<string, number>();
  const result: T[] = [];

  for (const g of grades) {
    const colId = String(g?.grade_column_id ?? '').trim();
    if (!colId) {
      result.push(g);
      continue;
    }

    const existingIdx = seenColIndex.get(colId);
    if (existingIdx === undefined) {
      seenColIndex.set(colId, result.length);
      result.push(g);
      continue;
    }

    const existing = result[existingIdx];
    const existingIsPreferred = prefId !== '' && String(existing?.student_id ?? '').trim() === prefId;
    const candidateIsPreferred = prefId !== '' && String(g?.student_id ?? '').trim() === prefId;
    if (!existingIsPreferred && candidateIsPreferred) {
      result[existingIdx] = g;
    }
  }

  return result;
}

/**
 * Normaliza un RUN/RUT a su versión sin puntos y en minúsculas (`22989268-1`) para agrupar matrículas.
 */
export function normalizeRunKey(run: unknown): string {
  const cleaned = String(run ?? '').replace(/\./g, '').trim().toLowerCase();
  if (!cleaned) return '';
  return cleaned;
}

/**
 * Cuando un mismo estudiante (RUN + año académico) tiene tanto matrícula activa como retirada,
 * filtra los registros retirados para vistas de estudiante/apoderado (manteniendo los retirados
 * únicamente cuando NO existe matrícula activa en ese año).
 */
export function prioritizeActiveEnrollments<T extends Record<string, any>>(
  students: T[],
  isRetiredFn: (st: T) => boolean,
  getYearFn: (st: T) => string | number = (st) => st?.academic_year ?? '2026',
  getCourseFn: (st: T) => string = (st) => String(st?.desc_grado ?? st?.level_name ?? '').trim()
): {
  activeStudents: T[];
  activeRunYearSet: Set<string>;
  activeCourseByRunYear: Map<string, string>;
} {
  const activeRunYearSet = new Set<string>();
  const activeCourseByRunYear = new Map<string, string>();

  for (const st of students) {
    const runKey = normalizeRunKey(st?.run);
    if (!runKey || isRetiredFn(st)) continue;
    const yearKey = String(getYearFn(st) ?? '2026').trim();
    const composite = `${runKey}::${yearKey}`;
    activeRunYearSet.add(composite);
    const activeCourse = getCourseFn(st);
    if (activeCourse && !activeCourseByRunYear.has(composite)) {
      activeCourseByRunYear.set(composite, activeCourse);
    }
  }

  const activeStudents = students.filter((st) => {
    if (!isRetiredFn(st)) return true;
    const runKey = normalizeRunKey(st?.run);
    if (!runKey) return true;
    const yearKey = String(getYearFn(st) ?? '2026').trim();
    return !activeRunYearSet.has(`${runKey}::${yearKey}`);
  });

  return {
    activeStudents,
    activeRunYearSet,
    activeCourseByRunYear,
  };
}
