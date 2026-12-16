/**
 * Constructor consolidado del Panorama del Establecimiento (Liceo Completo).
 * Aplica normativa oficial MINEDUC Decreto 67/2018 (promoción, repitencia, Art. 11 asistencia,
 * redondeo exacto half-up, exención conceptual Religión/Orientación Dec. 924) y Dec. 481 (Parvularia).
 */
import {
  normalizeGradeBackend,
  roundGradeBackend,
  calculateAverageBackend,
  calculateRawAverageBackend,
  calculateWeightedAverageBackend,
  isConceptualSubjectBackend,
  isFinalManualColumnBackend
} from './gradeCalculations';
import {
  resolveMatchingLevelIdsForCourse,
  doesGradeBelongToCourse,
  dedupeGradesByColumn,
  doCourseNamesMatch,
  normalizeRunKey
} from './enrollmentGradeFilter';

export type SituationType = 'PROMOVIDO' | 'REPROBADO' | 'RETIRADO' | 'SIN_EVALUACION';

export interface SchoolOverviewHelpers {
  normalizeKey: (val: any) => string;
  getEquivalentSubjectKeys: (rawId: any, rawName?: any, dbSubjects?: any[]) => {
    ids: string[];
    lowerNames: string[];
    normNames: Set<string>;
    canonicalId: string;
    groupIndex: number;
  };
  getCanonicalSubjectForCourse: (rawId: any, rawName: any, courseName?: any) => { id: string; name: string } | null;
  getNormalizedCourse: (student: any) => string;
  sortCourses: (courses: string[]) => string[];
  isRetired: (student: any) => boolean;
}

export interface SchoolOverviewInputs {
  year: number;
  period: string;
  students: any[];
  courses: any[];
  subjects: any[];
  levels?: any[];
  grades: any[];
  assignments: any[];
  courseOrdersMap: Record<string, any[]>;
  personalityReportsMap: Record<string, any>;
  observations: any[];
  passes: any[];
  interviews: any[];
  calls: any[];
  institutional: Record<string, any>;
  helpers: SchoolOverviewHelpers;
}

const detectCicloFromCourse = (courseName: string): string => {
  const low = String(courseName || '').toLowerCase();
  if (low.includes('pre-kinder') || low.includes('prekinder') || low.includes('kinder') || low.includes('transici')) {
    return 'Educación Parvularia';
  }
  if (low.includes('básico') || low.includes('basico') || low.includes('laboral')) {
    return 'Educación Básica y Laboral';
  }
  if (low.includes('3° medio') || low.includes('3 medio') || low.includes('4° medio') || low.includes('4 medio') || low.includes('industrial') || low.includes('párvulo') || low.includes('parvulo')) {
    return 'Educación Media TP (3° y 4°)';
  }
  return 'Educación Media (1° y 2°)';
};

const isParvulariaCourseName = (courseName: string): boolean => {
  const low = String(courseName || '').toLowerCase();
  return low.includes('pre-kinder') || low.includes('prekinder') || low.includes('kinder') || low.includes('transici');
};

const is4MedioCourseName = (courseName: string): boolean => {
  const low = String(courseName || '').toLowerCase();
  return low.includes('4° medio') || low.includes('4 medio');
};

const isNearRoundingThresholdBackend = (rawVal: number | null | undefined): boolean => {
  if (rawVal === null || rawVal === undefined || isNaN(rawVal) || rawVal <= 0) return false;
  const hundredths = Math.round(rawVal * 1000) % 100;
  return (hundredths >= 40 && hundredths <= 59) || (rawVal >= 3.9 && rawVal < 4.0);
};

const getGradeSem = (g: any): 'sem1' | 'sem2' => {
  const p = String(g.effective_period || g.period || '').trim().toLowerCase();
  const colId = String(g.grade_column_id || '');
  if (colId.includes('S2') || p.includes('2') || p.includes('segundo')) {
    return 'sem2';
  }
  return 'sem1';
};

const computeSemesterNumericAverage = (semRows: any[]): { rounded: number | null; raw: number | null; partialValues: number[] } => {
  if (!semRows || semRows.length === 0) {
    return { rounded: null, raw: null, partialValues: [] };
  }
  const finalColItem = semRows.find(g => isFinalManualColumnBackend(g.col_title || g.evaluation_name, g.grade_column_id));
  const partialRows = semRows.filter(g => !isFinalManualColumnBackend(g.col_title || g.evaluation_name, g.grade_column_id));

  const details: { value: number; weight: number }[] = [];
  const partialValues: number[] = [];

  for (const g of partialRows) {
    const val = normalizeGradeBackend(g.effective_grade_value ?? g.grade_value ?? g.score);
    if (val === null) continue;
    const roundedVal = roundGradeBackend(val);
    partialValues.push(roundedVal);
    details.push({ value: roundedVal, weight: Number(g.col_weighting || 0) });
  }

  const weightedRes = calculateWeightedAverageBackend(details);
  if (weightedRes.rounded !== null) {
    return { rounded: weightedRes.rounded, raw: weightedRes.raw, partialValues };
  }

  const fallbackVal = finalColItem ? normalizeGradeBackend(finalColItem.effective_grade_value ?? finalColItem.grade_value ?? finalColItem.score) : null;
  if (fallbackVal !== null) {
    return { rounded: roundGradeBackend(fallbackVal), raw: fallbackVal, partialValues };
  }

  return { rounded: null, raw: null, partialValues };
};

const cleanDigitsRun = (run: any): string =>
  String(run || '').replace(/\./g, '').split('-')[0].replace(/[^0-9]/g, '');

const cleanAlnumRun = (run: any): string =>
  String(run || '').replace(/[^0-9kK]/g, '').toLowerCase();

const normalizeWithdrawalDate = (rawWd: any): string | null => {
  const wd = rawWd ? String(rawWd).trim() : '';
  if (!wd || wd === 'null' || wd === 'Invalid Date' || wd.startsWith('1899') || wd.startsWith('1900') || wd.startsWith('0000')) {
    return null;
  }
  return wd;
};

const normalizeGender = (g: any): 'M' | 'F' | '' => {
  const up = String(g || '').trim().toUpperCase();
  if (up === 'M' || up === 'H' || up.startsWith('MASC') || up === 'HOMBRE') return 'M';
  if (up === 'F' || up.startsWith('FEM') || up === 'MUJER') return 'F';
  return '';
};

const formatDisplayName = (st: any): string => {
  if (st.paternal_surname || st.first_name) {
    const ap = `${st.paternal_surname || ''} ${st.maternal_surname || ''}`.trim();
    const fn = String(st.first_name || '').trim();
    if (ap && fn) return `${ap}, ${fn}`;
  }
  return String(st.full_name || st.name || 'Sin Nombre').trim();
};

export const buildSchoolOverviewPayload = (inputs: SchoolOverviewInputs) => {
  const {
    year,
    period,
    students,
    courses,
    subjects,
    levels = [],
    grades,
    assignments,
    courseOrdersMap,
    personalityReportsMap,
    observations,
    passes,
    interviews,
    calls,
    institutional,
    helpers
  } = inputs;

  const {
    normalizeKey,
    getEquivalentSubjectKeys,
    getCanonicalSubjectForCourse,
    getNormalizedCourse,
    sortCourses,
    isRetired
  } = helpers;

  const isSem1Only = period === '1er Semestre' || period === 'Semestre 1';
  const isSem2Only = period === '2do Semestre' || period === 'Semestre 2';

  // 1. Indexar calificaciones por student_id una sola vez
  const gradesByStudentKey = new Map<string, any[]>();
  for (const g of grades) {
    const sid = String(g.student_id || '').trim();
    if (!sid) continue;
    let bucket = gradesByStudentKey.get(sid);
    if (!bucket) {
      bucket = [];
      gradesByStudentKey.set(sid, bucket);
    }
    bucket.push(g);
  }

  // 2. Indexar observaciones, atrasos, entrevistas y llamadas por id/run
  const obsMap = new Map<string, { pos: number; neg: number }>();
  const bumpObs = (k: string, isNeg: boolean) => {
    if (!k) return;
    const prev = obsMap.get(k) || { pos: 0, neg: 0 };
    if (isNeg) prev.neg += 1;
    else prev.pos += 1;
    obsMap.set(k, prev);
  };
  for (const o of observations) {
    const isNeg = String(o.type || '').toLowerCase().includes('negativ') || String(o.type || '').toLowerCase().includes('grave');
    const sId = String(o.student_id || o.studentId || '').trim();
    const sRun = cleanAlnumRun(o.student_run || '');
    if (sId) bumpObs(sId, isNeg);
    if (sRun) bumpObs(`RUN:${sRun}`, isNeg);
  }

  const passesMap = new Map<string, { total: number; unjustified: number }>();
  const bumpPass = (k: string, isUnj: boolean) => {
    if (!k) return;
    const prev = passesMap.get(k) || { total: 0, unjustified: 0 };
    prev.total += 1;
    if (isUnj) prev.unjustified += 1;
    passesMap.set(k, prev);
  };
  for (const p of passes) {
    if (p.academic_year && Number(p.academic_year) !== year) continue;
    const statusLow = String(p.status || '').toLowerCase();
    const isUnj = !statusLow.includes('justificad') || statusLow.includes('injustificad');
    const sId = String(p.student_id || '').trim();
    const sRun = cleanAlnumRun(p.student_run || '');
    if (sId) bumpPass(sId, isUnj);
    if (sRun) bumpPass(`RUN:${sRun}`, isUnj);
  }

  const interviewsMap = new Map<string, number>();
  for (const iv of interviews) {
    const sId = String(iv.student_id || '').trim();
    const sRun = cleanAlnumRun(iv.interviewee_run || iv.student_run || '');
    if (sId) interviewsMap.set(sId, (interviewsMap.get(sId) || 0) + 1);
    if (sRun) interviewsMap.set(`RUN:${sRun}`, (interviewsMap.get(`RUN:${sRun}`) || 0) + 1);
  }

  const callsMap = new Map<string, number>();
  for (const cl of calls) {
    if (cl.academic_year && Number(cl.academic_year) !== year) continue;
    const sId = String(cl.student_id || '').trim();
    const sRun = cleanAlnumRun(cl.student_run || '');
    if (sId) callsMap.set(sId, (callsMap.get(sId) || 0) + 1);
    if (sRun) callsMap.set(`RUN:${sRun}`, (callsMap.get(`RUN:${sRun}`) || 0) + 1);
  }

  // 3. Agrupar estudiantes por curso normalizado y mapear matrículas activas por RUN (traslados internos)
  const activeCourseByRun = new Map<string, string>();
  for (const st of students) {
    const isRetSt = isRetired(st) || String(st.estado_matricula || '').trim().toUpperCase() === 'RETIRADO';
    if (isRetSt) continue;
    const rKey = normalizeRunKey(st.run);
    const cName = getNormalizedCourse(st);
    if (rKey && cName && cName !== 'Sin Curso' && !activeCourseByRun.has(rKey)) {
      activeCourseByRun.set(rKey, cName);
    }
  }

  const studentsByCourse = new Map<string, any[]>();
  for (const st of students) {
    const cName = getNormalizedCourse(st);
    let arr = studentsByCourse.get(cName);
    if (!arr) {
      arr = [];
      studentsByCourse.set(cName, arr);
    }
    arr.push(st);
  }

  const courseNamesSet = new Set<string>(Array.from(studentsByCourse.keys()));
  for (const c of courses) {
    if (c.name) courseNamesSet.add(getNormalizedCourse(c));
  }
  const sortedCourses = sortCourses(Array.from(courseNamesSet).filter(c => c && c !== 'Sin Curso'));
  if (studentsByCourse.has('Sin Curso')) sortedCourses.push('Sin Curso');

  // Acumulador transversal por asignatura a través del liceo
  const subjectAlertAccum = new Map<
    string,
    {
      subjectName: string;
      isConceptual: boolean;
      coursesSet: Set<string>;
      coursesWithGradesSet: Set<string>;
      coursesWithoutGradesSet: Set<string>;
      evaluatedAvgs: number[];
      failedCount: number;
    }
  >();

  const ensureSubjectAccum = (canonicalName: string, isConcept: boolean) => {
    const k = normalizeKey(canonicalName);
    let rec = subjectAlertAccum.get(k);
    if (!rec) {
      rec = {
        subjectName: canonicalName,
        isConceptual: isConcept,
        coursesSet: new Set(),
        coursesWithGradesSet: new Set(),
        coursesWithoutGradesSet: new Set(),
        evaluatedAvgs: [],
        failedCount: 0
      };
      subjectAlertAccum.set(k, rec);
    }
    return rec;
  };

  // Acumuladores globales
  const allStudentsOut: any[] = [];
  const coursesOut: any[] = [];
  const cycleMap = new Map<
    string,
    {
      ciclo: string;
      cursosCount: number;
      matInicial: number;
      retirados: number;
      vigentes: number;
      promovidos: number;
      reprobados: number;
      sinEvaluacion: number;
      enRiesgo: number;
      studentAvgs: number[];
    }
  >();

  const cycleOrder = [
    'Educación Parvularia',
    'Educación Básica y Laboral',
    'Educación Media (1° y 2°)',
    'Educación Media TP (3° y 4°)'
  ];
  for (const cName of cycleOrder) {
    cycleMap.set(cName, {
      ciclo: cName,
      cursosCount: 0,
      matInicial: 0,
      retirados: 0,
      vigentes: 0,
      promovidos: 0,
      reprobados: 0,
      sinEvaluacion: 0,
      enRiesgo: 0,
      studentAvgs: []
    });
  }

  let gHombres = 0;
  let gMujeres = 0;
  let gRetiradosM = 0;
  let gRetiradosF = 0;
  let gPromovidosM = 0;
  let gPromovidosF = 0;
  let gReprobadosM = 0;
  let gReprobadosF = 0;
  let gArt11Count = 0;
  let gParvulariaPromovidos = 0;
  let gEgresados4Medio = 0;
  let gRepRendimiento = 0;
  let gRepInasistencia = 0;
  let gRepAmbas = 0;
  let gSinEvaluacion = 0;
  let gEnRiesgo = 0;
  let gAzulesTotal = 0;
  let gRojasTotal = 0;
  let gPieCount = 0;
  let gObsPos = 0;
  let gObsNeg = 0;
  let gAtrasosTotal = 0;
  let gAtrasosUnj = 0;
  let gEntrevistasTotal = 0;
  let gLlamadasTotal = 0;
  let gCasosBorde = 0;
  const gAllAttendanceValues: number[] = [];
  let gBajaAsistenciaCount = 0;
  const gAllStudentAvgs: number[] = [];
  let gCursosSinNotasCount = 0;

  // 4. Procesar curso por curso respetando estructura oficial
  for (const courseName of sortedCourses) {
    const rawStudentsInCourse = studentsByCourse.get(courseName) || [];
    const ciclo = detectCicloFromCourse(courseName);
    const isParvularia = isParvulariaCourseName(courseName);
    const is4Medio = is4MedioCourseName(courseName);

    // Profesor Jefe
    const matchedCourseObj = courses.find((c: any) => doCourseNamesMatch(String(c.name || ''), courseName, normalizeKey));
    const stTeacher = rawStudentsInCourse.find(
      (s: any) => s.profesor_jefe && s.profesor_jefe !== 'Sin Asignar' && s.profesor_jefe !== 'Profesor(a) Jefe'
    );
    const homeroomTeacher =
      (matchedCourseObj?.teacher && matchedCourseObj.teacher !== 'Sin Asignar' ? matchedCourseObj.teacher : null) ||
      stTeacher?.profesor_jefe ||
      'Sin Asignar';

    // Recopilar notas del curso filtradas estrictamente por nivel/curso
    const targetLevelIds = resolveMatchingLevelIdsForCourse(courseName, levels || [], normalizeKey);
    const courseGrades: any[] = [];
    const courseStudentIds = new Set<string>();
    const studentGradesLookup = new Map<string, any[]>();

    for (const st of rawStudentsInCourse) {
      const stIdStr = String(st.id || '').trim();
      const digits = cleanDigitsRun(st.run);
      const candidates = Array.from(new Set([stIdStr, digits ? `STU-${digits}` : ''].filter(Boolean)));
      const seenGradeIds = new Set<string>();
      const rawStGrades: any[] = [];
      for (const ck of candidates) {
        const list = gradesByStudentKey.get(ck) || [];
        for (const gr of list) {
          if (!doesGradeBelongToCourse(gr, courseName, targetLevelIds, normalizeKey)) continue;
          if (gr.id !== undefined && gr.id !== null) {
            const gKey = String(gr.id);
            if (seenGradeIds.has(gKey)) continue;
            seenGradeIds.add(gKey);
          }
          rawStGrades.push(gr);
        }
      }
      const stGrades = dedupeGradesByColumn(rawStGrades, stIdStr);
      for (const gr of stGrades) {
        courseGrades.push(gr);
      }
      courseStudentIds.add(stIdStr);
      studentGradesLookup.set(stIdStr, stGrades);
    }

    // Asignaturas del curso (misma lógica de /api/grades/course-overview)
    const courseAssigns = assignments.filter((a: any) => {
      const aLvlId = String(a.level_id ?? '').trim();
      if (aLvlId && targetLevelIds.size > 0 && targetLevelIds.has(aLvlId)) return true;
      const aLvlName = String(a.level_name ?? '').trim();
      if (aLvlName) return doCourseNamesMatch(aLvlName, courseName, normalizeKey);
      return false;
    });

    const assignedSubjectNames = new Set<string>();
    const assignedSubjectIds = new Set<string>();
    courseAssigns.forEach((a: any) => {
      const rawT = String(a.teacher_name || '').trim();
      if (rawT && rawT.toLowerCase() !== 'sin asignar') {
        if (a.subject_name) assignedSubjectNames.add(String(a.subject_name).trim().toLowerCase());
        if (a.subject_id) assignedSubjectIds.add(String(a.subject_id));
      }
    });

    if (Array.isArray(courseOrdersMap[courseName])) {
      courseOrdersMap[courseName].forEach((s: any) => {
        if (s.name) assignedSubjectNames.add(String(s.name).trim().toLowerCase());
        if (s.id) assignedSubjectIds.add(String(s.id));
      });
    }

    courseGrades.forEach((g: any) => {
      if (g.subject_name) assignedSubjectNames.add(String(g.subject_name).trim().toLowerCase());
      if (g.subject_id) assignedSubjectIds.add(String(g.subject_id));
    });

    let relevantSubjects = subjects.filter((sb: any) => {
      const sName = String(sb.name || '').trim().toLowerCase();
      return assignedSubjectNames.has(sName) || assignedSubjectIds.has(String(sb.id));
    });
    if (relevantSubjects.length === 0 && courseAssigns.length > 0) {
      relevantSubjects = courseAssigns.map((a: any, idx: number) => ({
        id: a.subject_id || idx + 1,
        name: a.subject_name
      }));
    }

    const seenSubjNames = new Set<string>();
    const seenEquivGroups = new Map<number, any>();
    const courseSubjects: any[] = [];
    for (const sb of relevantSubjects) {
      const canon = getCanonicalSubjectForCourse(sb.id, sb.name, courseName);
      const effectiveId = canon ? canon.id : sb.id;
      const effectiveName = canon ? canon.name : sb.name;
      const n = normalizeKey(effectiveName);
      if (!n || seenSubjNames.has(n)) continue;
      const eq = getEquivalentSubjectKeys(effectiveId, effectiveName, subjects);
      if (eq.groupIndex !== -1) {
        if (seenEquivGroups.has(eq.groupIndex)) continue;
        seenEquivGroups.set(eq.groupIndex, sb);
      }
      seenSubjNames.add(n);
      courseSubjects.push({ ...sb, id: effectiveId, name: effectiveName, _equiv: eq });
    }

    // Seguimiento por asignatura dentro del curso
    const subjectHadGradesInCourse = new Set<string>();

    // Contadores del curso
    let cMatInicial = rawStudentsInCourse.length;
    let cRetirados = 0;
    let cVigentes = 0;
    let cPromovidos = 0;
    let cPromovidosArt11 = 0;
    let cEgresados4Medio = 0;
    let cReprobados = 0;
    let cRepRendimiento = 0;
    let cRepInasistencia = 0;
    let cSinEvaluacion = 0;
    let cEnRiesgo = 0;
    let cAzules = 0;
    let cRojas = 0;
    let cPieCount = 0;
    let cObsPos = 0;
    let cObsNeg = 0;
    let cAtrasos = 0;
    let cAtrasosUnj = 0;
    let cEntrevistas = 0;
    let cPersReportsDone = 0;
    let cBajaAsistencia = 0;
    const cAttendanceVals: number[] = [];
    const cStudentAvgs: number[] = [];

    for (const st of rawStudentsInCourse) {
      const stId = String(st.id || '').trim();
      const stRun = String(st.run || '').trim();
      const runAlnum = cleanAlnumRun(stRun);
      const gender = normalizeGender(st.gender || st.sexo);
      if (gender === 'M') gHombres++;
      else if (gender === 'F') gMujeres++;

      const retiredFlag = isRetired(st) || String(st.estado_matricula || '').trim().toUpperCase() === 'RETIRADO';
      const withdrawalDate = retiredFlag ? normalizeWithdrawalDate(st.withdrawal_date || st.fecha_retiro) : null;
      const withdrawalReason = retiredFlag ? (st.withdrawal_reason || 'Retiro registrado') : null;

      // Convivencia y PIE del alumno
      const obsRec = obsMap.get(stId) || (runAlnum ? obsMap.get(`RUN:${runAlnum}`) : undefined) || { pos: 0, neg: 0 };
      const passRec = passesMap.get(stId) || (runAlnum ? passesMap.get(`RUN:${runAlnum}`) : undefined) || { total: 0, unjustified: 0 };
      const ivCount = interviewsMap.get(stId) ?? (runAlnum ? interviewsMap.get(`RUN:${runAlnum}`) : 0) ?? 0;
      const clCount = callsMap.get(stId) ?? (runAlnum ? callsMap.get(`RUN:${runAlnum}`) : 0) ?? 0;

      const isPie = Boolean(
        st.pie_program === 1 ||
        st.pie_program === true ||
        st.is_pie === 1 ||
        st.is_pie === true ||
        st.has_pie === 1 ||
        st.has_pie === true ||
        (st.pie_diagnosis && String(st.pie_diagnosis).trim().length > 0 && String(st.pie_diagnosis).trim().toLowerCase() !== 'no aplica')
      );
      if (isPie) {
        cPieCount++;
        gPieCount++;
      }

      cObsPos += obsRec.pos;
      cObsNeg += obsRec.neg;
      cAtrasos += passRec.total;
      cAtrasosUnj += passRec.unjustified;
      cEntrevistas += ivCount;
      gObsPos += obsRec.pos;
      gObsNeg += obsRec.neg;
      gAtrasosTotal += passRec.total;
      gAtrasosUnj += passRec.unjustified;
      gEntrevistasTotal += ivCount;
      gLlamadasTotal += clCount;

      const persReport =
        personalityReportsMap[stId] ||
        (stRun ? personalityReportsMap[stRun] : undefined) ||
        (runAlnum ? personalityReportsMap[runAlnum] : undefined);
      const hasPersonalityReport = Boolean(
        persReport &&
        ((persReport.sem1 && Object.keys(persReport.sem1).length > 0) ||
          (persReport.sem2 && Object.keys(persReport.sem2).length > 0))
      );
      if (hasPersonalityReport) cPersReportsDone++;

      const rawAtt = parseFloat(String(st.attendance_percentage ?? st.asistencia ?? '0').replace(',', '.')) || 0;
      const attendancePct = rawAtt > 0 && rawAtt <= 100 ? Math.round(rawAtt * 10) / 10 : null;
      const attendanceAlert = !retiredFlag && attendancePct !== null && attendancePct < 85;
      if (!retiredFlag && attendancePct !== null) {
        cAttendanceVals.push(attendancePct);
        gAllAttendanceValues.push(attendancePct);
        if (attendanceAlert) {
          cBajaAsistencia++;
          gBajaAsistenciaCount++;
        }
      }

      // Evaluar notas del estudiante
      const stGrades = studentGradesLookup.get(stId) || [];
      let stAzules = 0;
      let stRojas = 0;
      const stSem1Avgs: number[] = [];
      const stSem2Avgs: number[] = [];
      const stAnnualAvgs: number[] = [];
      const failedSubjects: { name: string; average: number }[] = [];
      let hasBorderline = false;

      if (!isParvularia) {
        for (const sb of courseSubjects) {
          const isConceptual = isConceptualSubjectBackend(sb.name);
          const eq = sb._equiv || getEquivalentSubjectKeys(sb.id, sb.name, subjects);
          const sbGrades = stGrades.filter(
            g =>
              eq.ids.includes(String(g.subject_id)) ||
              (g.subject_name && eq.normNames.has(normalizeKey(g.subject_name)))
          );
          if (sbGrades.length === 0) continue;

          const sem1SbGrades = sbGrades.filter(g => getGradeSem(g) === 'sem1');
          const sem2SbGrades = sbGrades.filter(g => getGradeSem(g) === 'sem2');

          const sem1Res = computeSemesterNumericAverage(sem1SbGrades);
          const sem2Res = computeSemesterNumericAverage(sem2SbGrades);

          // Contar parciales del período activo para azules/rojas
          const periodGrades = isSem1Only ? sem1Res.partialValues : isSem2Only ? sem2Res.partialValues : [...sem1Res.partialValues, ...sem2Res.partialValues];
          if (!isConceptual) {
            for (const pv of periodGrades) {
              if (pv >= 4.0) stAzules++;
              else stRojas++;
            }
          }

          if (isConceptual) {
            if (!retiredFlag && sbGrades.length > 0) {
              subjectHadGradesInCourse.add(normalizeKey(sb.name));
              ensureSubjectAccum(sb.name, true).coursesWithGradesSet.add(courseName);
            }
            continue;
          }

          if (sem1Res.rounded !== null) stSem1Avgs.push(sem1Res.rounded);
          if (sem2Res.rounded !== null) stSem2Avgs.push(sem2Res.rounded);

          let annualRounded: number | null = null;
          let annualRaw: number | null = null;
          if (sem1Res.rounded !== null && sem2Res.rounded !== null) {
            annualRaw = calculateRawAverageBackend([sem1Res.rounded, sem2Res.rounded]);
            annualRounded = calculateAverageBackend([sem1Res.rounded, sem2Res.rounded]);
          } else if (sem1Res.rounded !== null) {
            annualRaw = sem1Res.raw ?? sem1Res.rounded;
            annualRounded = sem1Res.rounded;
          } else if (sem2Res.rounded !== null) {
            annualRaw = sem2Res.raw ?? sem2Res.rounded;
            annualRounded = sem2Res.rounded;
          }
          if (annualRounded !== null) stAnnualAvgs.push(annualRounded);

          const periodAvg = isSem1Only ? sem1Res.rounded : isSem2Only ? sem2Res.rounded : annualRounded;
          const periodRawAvg = isSem1Only ? sem1Res.raw : isSem2Only ? sem2Res.raw : annualRaw;

          if (periodRawAvg !== null && isNearRoundingThresholdBackend(periodRawAvg)) {
            hasBorderline = true;
          }

          if (!retiredFlag && periodAvg !== null) {
            subjectHadGradesInCourse.add(normalizeKey(sb.name));
            const sAcc = ensureSubjectAccum(sb.name, false);
            sAcc.coursesWithGradesSet.add(courseName);
            sAcc.evaluatedAvgs.push(periodAvg);
            if (periodAvg < 4.0) {
              sAcc.failedCount += 1;
              failedSubjects.push({ name: sb.name, average: periodAvg });
            }
          }
        }
      }

      if (!retiredFlag) {
        cAzules += stAzules;
        cRojas += stRojas;
        gAzulesTotal += stAzules;
        gRojasTotal += stRojas;
      }

      const sem1Gen = calculateAverageBackend(stSem1Avgs);
      const sem2Gen = calculateAverageBackend(stSem2Avgs);
      const annualGen = calculateAverageBackend(stAnnualAvgs);

      const sem1RawGen = calculateRawAverageBackend(stSem1Avgs);
      const sem2RawGen = calculateRawAverageBackend(stSem2Avgs);
      const annualRawGen = calculateRawAverageBackend(stAnnualAvgs);

      const generalAvg = isSem1Only ? sem1Gen : isSem2Only ? sem2Gen : annualGen;
      const rawGeneralAvg = isSem1Only ? sem1RawGen : isSem2Only ? sem2RawGen : annualRawGen;

      if (isNearRoundingThresholdBackend(rawGeneralAvg)) {
        hasBorderline = true;
      }
      if (!retiredFlag && hasBorderline) {
        gCasosBorde++;
      }

      // Clasificación oficial de situación del estudiante
      let situation: SituationType = 'SIN_EVALUACION';
      let situationDetail = 'Sin notas registradas en el período';
      let isArt11 = false;
      let reprobadoReason: '' | 'Rendimiento' | 'Inasistencia' | 'Rendimiento e Inasistencia' = '';
      let isGraduating4Medio = false;
      let enRiesgo = false;

      if (retiredFlag) {
        cRetirados++;
        if (gender === 'M') gRetiradosM++;
        else if (gender === 'F') gRetiradosF++;
        situation = 'RETIRADO';
        const transferCourse = runAlnum ? activeCourseByRun.get(normalizeRunKey(stRun)) : undefined;
        const hasInternalTransfer = Boolean(transferCourse && transferCourse !== courseName);
        if (hasInternalTransfer) {
          situationDetail = withdrawalDate
            ? `Retirado (${withdrawalDate}) • Cambio interno a ${transferCourse}`
            : `Retirado • Cambio interno a ${transferCourse}`;
        } else {
          situationDetail = withdrawalDate ? `Retirado (${withdrawalDate})` : 'Retirado del establecimiento';
        }
      } else {
        cVigentes++;

        if (generalAvg !== null && generalAvg > 0) {
          cStudentAvgs.push(generalAvg);
          gAllStudentAvgs.push(generalAvg);
        }

        if (isParvularia) {
          situation = 'PROMOVIDO';
          cPromovidos++;
          gParvulariaPromovidos++;
          if (gender === 'M') gPromovidosM++;
          else if (gender === 'F') gPromovidosF++;
          situationDetail = hasPersonalityReport
            ? 'Promovido Ed. Parvularia (Dec. 481) • Informe al día'
            : 'Promovido Ed. Parvularia (Dec. 481) • Informe pendiente';
          if (attendanceAlert) {
            enRiesgo = true;
            cEnRiesgo++;
            gEnRiesgo++;
          }
        } else if (generalAvg === null || generalAvg <= 0) {
          situation = 'SIN_EVALUACION';
          cSinEvaluacion++;
          gSinEvaluacion++;
          situationDetail = 'Sin calificaciones registradas en el período';
        } else {
          // Decreto 67/2018 Art. 10 & Art. 11
          const failedCount = failedSubjects.length;
          let passesAcademics = false;
          if (failedCount === 0 && generalAvg >= 4.0) passesAcademics = true;
          else if (failedCount === 1 && generalAvg >= 4.5) passesAcademics = true;
          else if (failedCount === 2 && generalAvg >= 5.0) passesAcademics = true;

          const passesAttendance = attendancePct === null || attendancePct >= 85;
          const meetsArt11Attendance = attendancePct !== null && attendancePct >= 80 && attendancePct < 85;

          if (passesAcademics && passesAttendance) {
            situation = 'PROMOVIDO';
            cPromovidos++;
            if (is4Medio) {
              isGraduating4Medio = true;
              cEgresados4Medio++;
              gEgresados4Medio++;
              situationDetail = 'Promovido — Egresa 4° Medio TP';
            } else {
              situationDetail = failedCount > 0 ? `Promovido (${failedCount} asig. < 4,0 con prom. ${generalAvg.toFixed(1)})` : 'Promovido (Decreto 67)';
            }
            if (gender === 'M') gPromovidosM++;
            else if (gender === 'F') gPromovidosF++;

            if (failedCount > 0 || generalAvg < 4.5 || stRojas >= 3) {
              enRiesgo = true;
              cEnRiesgo++;
              gEnRiesgo++;
            }
          } else if (passesAcademics && meetsArt11Attendance) {
            situation = 'PROMOVIDO';
            isArt11 = true;
            cPromovidos++;
            cPromovidosArt11++;
            gArt11Count++;
            if (is4Medio) {
              isGraduating4Medio = true;
              cEgresados4Medio++;
              gEgresados4Medio++;
            }
            if (gender === 'M') gPromovidosM++;
            else if (gender === 'F') gPromovidosF++;
            situationDetail = `Promovido Dec. 67 Art. 11 (Asist. ${attendancePct}%)`;
            enRiesgo = true;
            cEnRiesgo++;
            gEnRiesgo++;
          } else {
            situation = 'REPROBADO';
            cReprobados++;
            if (gender === 'M') gReprobadosM++;
            else if (gender === 'F') gReprobadosF++;

            if (!passesAcademics && attendancePct !== null && attendancePct < 85) {
              reprobadoReason = 'Rendimiento e Inasistencia';
              cRepRendimiento++;
              cRepInasistencia++;
              gRepAmbas++;
              situationDetail = `Reprobado por Rendimiento (${failedCount} rojas, prom. ${generalAvg.toFixed(1)}) e Inasistencia (${attendancePct}%)`;
            } else if (!passesAcademics) {
              reprobadoReason = 'Rendimiento';
              cRepRendimiento++;
              gRepRendimiento++;
              if (failedCount >= 3) {
                situationDetail = `Reprobado por Rendimiento (${failedCount} asignaturas bajo 4,0)`;
              } else if (failedCount === 2) {
                situationDetail = `Reprobado por Rendimiento (2 asig. rojas con prom. ${generalAvg.toFixed(1)} < 5,0)`;
              } else if (failedCount === 1) {
                situationDetail = `Reprobado por Rendimiento (1 asig. roja con prom. ${generalAvg.toFixed(1)} < 4,5)`;
              } else {
                situationDetail = `Reprobado por Promedio General (${generalAvg.toFixed(1)} < 4,0)`;
              }
            } else {
              reprobadoReason = 'Inasistencia';
              cRepInasistencia++;
              gRepInasistencia++;
              situationDetail = `Reprobado por Inasistencia (${attendancePct}% < 85%)`;
            }
            enRiesgo = true;
            cEnRiesgo++;
            gEnRiesgo++;
          }
        }
      }

      allStudentsOut.push({
        id: stId,
        run: stRun,
        fullName: formatDisplayName(st),
        gender: gender || '-',
        listNumber: st.list_number || null,
        courseName,
        ciclo,
        situation,
        situationDetail,
        isRetired: retiredFlag,
        isParvularia,
        isGraduating4Medio,
        isArt11,
        reprobadoReason,
        enRiesgo,
        withdrawalDate,
        withdrawalReason,
        promedioGeneral: generalAvg,
        rawPromedioGeneral: rawGeneralAvg,
        promedioSem1: sem1Gen,
        promedioSem2: sem2Gen,
        failedSubjectsCount: failedSubjects.length,
        failedSubjects,
        azules: stAzules,
        rojas: stRojas,
        totalGrades: stAzules + stRojas,
        attendancePct,
        attendanceAlert,
        pieFlag: isPie,
        pieDiagnosis: st.pie_diagnosis || '',
        hasPersonalityReport,
        obsPositives: obsRec.pos,
        obsNegatives: obsRec.neg,
        latePasses: passRec.total,
        unjustifiedLates: passRec.unjustified,
        interviewsCount: ivCount,
        callsCount: clCount,
        borderlineAlert: hasBorderline
      });
    }

    // Registrar cobertura de asignaturas del curso
    const sinNotasSubjects: string[] = [];
    if (!isParvularia) {
      for (const sb of courseSubjects) {
        const isConcept = isConceptualSubjectBackend(sb.name);
        const sAcc = ensureSubjectAccum(sb.name, isConcept);
        sAcc.coursesSet.add(courseName);
        if (!subjectHadGradesInCourse.has(normalizeKey(sb.name))) {
          sinNotasSubjects.push(sb.name);
          sAcc.coursesWithoutGradesSet.add(courseName);
        }
      }
      if (courseSubjects.length > 0 && sinNotasSubjects.length === courseSubjects.length && cVigentes > 0) {
        gCursosSinNotasCount++;
      }
    }

    const cRawAvg = calculateRawAverageBackend(cStudentAvgs);
    const cPromCurso = calculateAverageBackend(cStudentAvgs) ?? 0;
    const cCalifTotal = cAzules + cRojas;
    const cAttAvg =
      cAttendanceVals.length > 0
        ? Math.round((cAttendanceVals.reduce((a, b) => a + b, 0) / cAttendanceVals.length) * 10) / 10
        : null;
    const evaluatedActive = isParvularia ? cVigentes : Math.max(0, cVigentes - cSinEvaluacion);
    const tasaPromocion = evaluatedActive > 0 ? Math.round((cPromovidos / evaluatedActive) * 1000) / 10 : 0;

    coursesOut.push({
      courseName,
      ciclo,
      homeroomTeacher,
      isParvularia,
      is4Medio,
      matInicial: cMatInicial,
      retirados: cRetirados,
      vigentes: cVigentes,
      promovidos: cPromovidos,
      promovidosArt11: cPromovidosArt11,
      egresados4Medio: cEgresados4Medio,
      reprobados: cReprobados,
      repRendimiento: cRepRendimiento,
      repInasistencia: cRepInasistencia,
      sinEvaluacion: cSinEvaluacion,
      enRiesgo: cEnRiesgo,
      tasaPromocion,
      promedioCurso: cPromCurso,
      rawPromedioCurso: cRawAvg,
      azulesCount: cAzules,
      rojasCount: cRojas,
      aprobacionParcialPct: cCalifTotal > 0 ? Math.round((cAzules / cCalifTotal) * 1000) / 10 : 0,
      asistenciaPromedio: cAttAvg,
      bajaAsistenciaCount: cBajaAsistencia,
      asignaturasCount: isParvularia ? 0 : courseSubjects.length,
      asignaturasSinNotasCount: sinNotasSubjects.length,
      sinNotasSubjects,
      personalityReportsDone: cPersReportsDone,
      pieCount: cPieCount,
      anotacionesPositivas: cObsPos,
      anotacionesNegativas: cObsNeg,
      atrasosTotal: cAtrasos,
      atrasosInjustificados: cAtrasosUnj,
      entrevistasTotal: cEntrevistas
    });

    // Acumular en ciclo correspondiente
    const cyc = cycleMap.get(ciclo);
    if (cyc) {
      cyc.cursosCount += 1;
      cyc.matInicial += cMatInicial;
      cyc.retirados += cRetirados;
      cyc.vigentes += cVigentes;
      cyc.promovidos += cPromovidos;
      cyc.reprobados += cReprobados;
      cyc.sinEvaluacion += cSinEvaluacion;
      cyc.enRiesgo += cEnRiesgo;
      cyc.studentAvgs.push(...cStudentAvgs);
    }
  }

  // 5. Consolidar totales generales
  const gMatInicial = allStudentsOut.length;
  const gVigentes = cSum(coursesOut, 'vigentes');
  const gRetirados = cSum(coursesOut, 'retirados');
  const gPromovidos = cSum(coursesOut, 'promovidos');
  const gReprobados = cSum(coursesOut, 'reprobados');
  const gCalificacionesTotal = gAzulesTotal + gRojasTotal;
  const gEvaluatedTotal = allStudentsOut.filter(s => !s.isRetired && s.situation !== 'SIN_EVALUACION').length;

  const schoolTotals = {
    year,
    period,
    matriculaInicial: gMatInicial,
    matriculaVigente: gVigentes,
    hombres: gHombres,
    mujeres: gMujeres,
    retirados: gRetirados,
    retiradosPct: gMatInicial > 0 ? Math.round((gRetirados / gMatInicial) * 1000) / 10 : 0,
    retiradosM: gRetiradosM,
    retiradosF: gRetiradosF,
    promovidos: gPromovidos,
    promovidosPctVigentes: gEvaluatedTotal > 0 ? Math.round((gPromovidos / gEvaluatedTotal) * 1000) / 10 : 0,
    promovidosPctMatricula: gMatInicial > 0 ? Math.round((gPromovidos / gMatInicial) * 1000) / 10 : 0,
    promovidosM: gPromovidosM,
    promovidosF: gPromovidosF,
    promovidosArt11: gArt11Count,
    promovidosParvularia: gParvulariaPromovidos,
    egresados4Medio: gEgresados4Medio,
    reprobados: gReprobados,
    reprobadosPctVigentes: gEvaluatedTotal > 0 ? Math.round((gReprobados / gEvaluatedTotal) * 1000) / 10 : 0,
    reprobadosM: gReprobadosM,
    reprobadosF: gReprobadosF,
    repRendimiento: gRepRendimiento,
    repInasistencia: gRepInasistencia,
    repAmbas: gRepAmbas,
    sinEvaluacion: gSinEvaluacion,
    enRiesgo: gEnRiesgo,
    promedioGeneralLiceo: calculateAverageBackend(gAllStudentAvgs) ?? 0,
    rawPromedioGeneralLiceo: calculateRawAverageBackend(gAllStudentAvgs),
    asistenciaPromedio:
      gAllAttendanceValues.length > 0
        ? Math.round((gAllAttendanceValues.reduce((a, b) => a + b, 0) / gAllAttendanceValues.length) * 10) / 10
        : null,
    conAsistenciaCount: gAllAttendanceValues.length,
    bajaAsistenciaCount: gBajaAsistenciaCount,
    azulesTotal: gAzulesTotal,
    rojasTotal: gRojasTotal,
    calificacionesTotal: gCalificacionesTotal,
    aprobacionNotasPct: gCalificacionesTotal > 0 ? Math.round((gAzulesTotal / gCalificacionesTotal) * 1000) / 10 : 0,
    totalCursos: coursesOut.length,
    cursosSinNotasCount: gCursosSinNotasCount,
    pieCount: gPieCount,
    anotacionesPositivas: gObsPos,
    anotacionesNegativas: gObsNeg,
    atrasosTotal: gAtrasosTotal,
    atrasosInjustificados: gAtrasosUnj,
    entrevistasTotal: gEntrevistasTotal,
    llamadasTotal: gLlamadasTotal,
    casosBordeCount: gCasosBorde
  };

  const ciclosSummary = Array.from(cycleMap.values())
    .filter(c => c.cursosCount > 0 || c.matInicial > 0)
    .map(c => {
      const evaluated = c.ciclo === 'Educación Parvularia' ? c.vigentes : Math.max(0, c.vigentes - c.sinEvaluacion);
      return {
        ciclo: c.ciclo,
        cursosCount: c.cursosCount,
        matInicial: c.matInicial,
        retirados: c.retirados,
        vigentes: c.vigentes,
        promovidos: c.promovidos,
        reprobados: c.reprobados,
        sinEvaluacion: c.sinEvaluacion,
        enRiesgo: c.enRiesgo,
        tasaPromocion: evaluated > 0 ? Math.round((c.promovidos / evaluated) * 1000) / 10 : 0,
        promedioCiclo: calculateAverageBackend(c.studentAvgs) ?? 0
      };
    });

  const subjectAlerts = Array.from(subjectAlertAccum.values())
    .map(acc => {
      const evaluatedCount = acc.evaluatedAvgs.length;
      const failRatePct = evaluatedCount > 0 ? Math.round((acc.failedCount / evaluatedCount) * 1000) / 10 : 0;
      const avgGrade = acc.isConceptual ? null : calculateAverageBackend(acc.evaluatedAvgs);
      return {
        subjectName: acc.subjectName,
        isConceptual: acc.isConceptual,
        coursesCount: acc.coursesSet.size,
        coursesWithGrades: acc.coursesWithGradesSet.size,
        coursesWithoutGrades: Array.from(acc.coursesWithoutGradesSet),
        studentsEvaluated: evaluatedCount,
        studentsFailed: acc.failedCount,
        failRatePct,
        avgGrade
      };
    })
    .sort((a, b) => {
      if (b.failRatePct !== a.failRatePct) return b.failRatePct - a.failRatePct;
      return b.coursesWithoutGrades.length - a.coursesWithoutGrades.length;
    });

  return {
    institutional,
    schoolTotals,
    ciclosSummary,
    courses: coursesOut,
    students: allStudentsOut,
    subjectAlerts
  };
};

const cSum = (arr: any[], key: string): number =>
  arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);
