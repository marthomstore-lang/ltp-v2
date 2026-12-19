import React, { useState, useEffect, useMemo } from 'react';
import { Lock, Unlock, Save, Plus, Edit2, Trash2, Printer, ArrowUpDown, BarChart2, Layers, Star, BookOpen, AlertTriangle, Clipboard, Zap, Sparkles, FileSpreadsheet, X, Award, TrendingUp } from 'lucide-react';
import Swal from 'sweetalert2';
import { useAuth } from '../context/AuthContext';
import { PrintGradeReportModal } from './PrintGradeReportModal';
import { ReorderStudentsModal } from './ReorderStudentsModal';
import { CumulativeGradesModal } from './CumulativeGradesModal';
import {
  getStudentCourse,
  isStudentRetired,
  getStudentWithdrawalDate,
  sortCoursesList,
  isParvulariaCourse,
  isBasic1To6Course,
  getDefaultSubjectsForCourse
} from '../utils/course';
import {
  normalizeGradeNumber,
  roundGrade,
  calculateRawAverage,
  calculateAverage,
  formatGrade,
  isConceptualSubject,
  numberToConcept,
  isNearRoundingThreshold
} from '../utils/gradeCalculations';
import { isUserDirective } from '../utils/roles';

interface GradeColumn {
  id: string;
  title: string;
  position?: number;
  period?: string;
  is_cumulative?: boolean;
  sub_evaluations_count?: number;
}

interface Student {
  id: string;
  run?: string;
  full_name: string;
  list_number?: number;
  enrollment_number?: string;
  profesor_jefe?: string;
}

interface GradesSheetProps {
  token: string;
  initialCourseName?: string;
  initialSubjectName?: string;
  onBackToGrid?: () => void;
}

// 1 COLUMNA INICIAL POR DEFECTO (N1) - EL DOCENTE AGREGA MÁS SEGÚN REQUIERA
const defaultSingleColumn: GradeColumn[] = [
  { id: 'col-1', title: 'N1' }
];

export const GradesSheet: React.FC<GradesSheetProps> = ({
  token,
  initialCourseName,
  initialSubjectName,
  onBackToGrid
}) => {
  const { user } = useAuth();
  const isAdminOrDirective = user?.role === 'Admin' || user?.role === 'Director' || isUserDirective(user);
  const isAdmin = isAdminOrDirective;

  const [levelId, setLevelId] = useState<number>(1);
  const [subjectId, setSubjectId] = useState<number>(1);
  const [academicYear, setAcademicYear] = useState<number>(2026);
  const [period, setPeriod] = useState<string>('1er Semestre');

  // MODO DE ESCALA DE NOTAS: 'decimal' (ej: 6,5 / 6.5) vs 'entera' (ej: 65)
  const [gradeScaleMode, setGradeScaleMode] = useState<'decimal' | 'entera'>('decimal');

  const [allLevels, setAllLevels] = useState<any[]>([]);
  const [allSubjects, setAllSubjects] = useState<any[]>([]);
  const [teacherAssignments, setTeacherAssignments] = useState<any[]>([]);
  const [coursesInfo, setCoursesInfo] = useState<any[]>([]);
  const [rawStudents, setRawStudents] = useState<any[]>([]);
  const [courseSubjectOrders, setCourseSubjectOrders] = useState<Record<string, any[]>>({});

  const [students, setStudents] = useState<Student[]>([]);
  const [columns, setColumns] = useState<GradeColumn[]>(defaultSingleColumn);
  const tableContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [gradesMap, setGradesMap] = useState<Record<string, number>>({});
  const gradesMapRef = React.useRef<Record<string, number>>({});
  const [editingCell, setEditingCell] = useState<{ key: string; text: string; freshFocus?: boolean } | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [showReorderModal, setShowReorderModal] = useState<boolean>(false);
  const [selectedCumulativeCol, setSelectedCumulativeCol] = useState<GradeColumn | null>(null);
  const [cumulativeColumnsMap, setCumulativeColumnsMap] = useState<Record<string, { isCumulative: boolean; count: number }>>({});
  const [printCourseOverview, setPrintCourseOverview] = useState<any>(null);

  // MODAL ASISTENTE PARA PEGAR DESDE EXCEL
  const [showPasteModal, setShowPasteModal] = useState<boolean>(false);
  const [pasteTargetColId, setPasteTargetColId] = useState<string>('all');
  const [pastedRawText, setPastedRawText] = useState<string>('');

  useEffect(() => {
    gradesMapRef.current = gradesMap;
  }, [gradesMap]);

  // FUNCIÓN PARA ORDENAR ALUMNOS STRICTAMENTE POR NÚMERO DE LISTA (NUMÉRICO)
  const sortStudentsByListNumber = (arr: Student[]) => {
    return [...arr].sort((a, b) => {
      const rawA = typeof a.list_number === 'number' ? a.list_number : parseInt(String(a.list_number || 0), 10);
      const rawB = typeof b.list_number === 'number' ? b.list_number : parseInt(String(b.list_number || 0), 10);
      const numA = rawA > 0 ? rawA : 9999;
      const numB = rawB > 0 ? rawB : 9999;
      if (numA !== numB) return numA - numB;
      return (a.full_name || '').localeCompare(b.full_name || '', 'es', { sensitivity: 'base' });
    });
  };

  // Helper de normalización para comparar nombres sin tildes ni mayúsculas
  const normalizeStr = (str: any) =>
    String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  // Comprueba si un candidato (nombre, RUT, ID) coincide con el usuario conectado
  const isUserMatch = (cand: any) => {
    if (!user || !cand) return false;
    const c = normalizeStr(cand);
    const uName = normalizeStr(user.name);
    const uRun = normalizeStr(user.run).replace(/[^0-9k]/g, '');
    const cRun = c.replace(/[^0-9k]/g, '');
    const uId = normalizeStr(user.id);

    if (c === uName) return true;
    if (uId && c === uId) return true;
    if (uRun && cRun && uRun === cRun && uRun.length >= 6) return true;
    if (c.length > 5 && (uName.includes(c) || c.includes(uName))) return true;

    // Comparación independiente del orden de palabras (ej: "APELLIDOS NOMBRES" vs "NOMBRES APELLIDOS")
    const cWords = c.split(/\s+/).filter(w => w.length >= 3 && !['del', 'las', 'los', 'san'].includes(w));
    const uWords = uName.split(/\s+/).filter(w => w.length >= 3 && !['del', 'las', 'los', 'san'].includes(w));
    if (cWords.length >= 2 && uWords.length >= 2) {
      const matchCount = cWords.filter(cw =>
        uWords.includes(cw) ||
        (cw === 'insotroza' && uWords.includes('inostroza')) ||
        (cw === 'inostroza' && uWords.includes('insotroza'))
      ).length;
      const minRequired = Math.min(cWords.length, uWords.length);
      if (matchCount >= minRequired || matchCount >= 3) return true;
    }

    return false;
  };

  // Determina si el usuario conectado es Profesor(a) Jefe del curso especificado
  const isHomeroomTeacherOfCourse = (courseName: string): boolean => {
    if (isAdmin) return true;
    if (!user || !courseName) return false;
    const nCourse = normalizeStr(courseName);

    // 1. En tabla courses (campo teacher)
    const courseMatches = coursesInfo.filter(c => normalizeStr(c.name) === nCourse);
    if (courseMatches.some(c => isUserMatch(c.teacher))) return true;

    // 2. En nómina de alumnos (campo profesor_jefe)
    const studentMatch = rawStudents.find(s => {
      const sC = normalizeStr(getStudentCourse(s));
      return (sC === nCourse || normalizeStr(s.desc_grado) === nCourse) && isUserMatch(s.profesor_jefe);
    });
    if (studentMatch) return true;

    return false;
  };

  // CARGAR CURSOS, ESTUDIANTES, ASIGNATURAS, ASIGNACIONES DOCENTES Y ORDEN DE ASIGNATURAS
  useEffect(() => {
    Promise.all([
      fetch(`/api/courses?year=${academicYear}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ({ courses: [] })),
      fetch(`/api/students?year=${academicYear}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ([])),
      fetch('/api/subjects', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ([])),
      fetch('/api/assignments', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ([])),
      fetch('/api/config/course-subject-order', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ({ orders: {} }))
    ]).then(([coursesRes, studentsData, subjectsData, assignmentsData, orderRes]) => {
      const cList = (coursesRes && Array.isArray(coursesRes.courses)) ? coursesRes.courses : [];
      const sList = Array.isArray(studentsData) ? studentsData : [];
      const subList = Array.isArray(subjectsData) ? subjectsData : [];
      const aList = Array.isArray(assignmentsData) ? assignmentsData : [];
      const orders = (orderRes && orderRes.orders && typeof orderRes.orders === 'object') ? orderRes.orders : {};

      setCoursesInfo(cList);
      setRawStudents(sList);
      setAllSubjects(subList);
      setTeacherAssignments(aList);
      setCourseSubjectOrders(orders);

      const savedCourses = cList.map((c: any) => c.name);
      const studentCourses = sList.map((s: any) => getStudentCourse(s)).filter(Boolean);
      // REGLA MINEDUC: Pre-Kínder y Kínder (Educación Parvularia) no se evalúan con notas numéricas
      // y no deben aparecer en la nómina de calificaciones.
      const combined = Array.from(new Set([...savedCourses, ...studentCourses]))
        .filter(c => !isParvulariaCourse(c));
      const sorted = sortCoursesList(combined);

      if (sorted.length > 0) {
        const usedIds = new Set<number>();
        setAllLevels(sorted.map((cName, idx) => {
          const nName = normalizeStr(cName);
          const foundCourse = cList.find((c: any) => normalizeStr(c.name) === nName);
          let canonicalId = foundCourse && foundCourse.level_id ? Number(foundCourse.level_id) : 0;
          if (!canonicalId || isNaN(canonicalId) || usedIds.has(canonicalId)) {
            canonicalId = idx + 1;
            while (usedIds.has(canonicalId)) canonicalId++;
          }
          usedIds.add(canonicalId);
          return { id: canonicalId, name: cName };
        }));
      } else {
        setAllLevels([]);
      }
    }).catch(() => {
      setAllLevels([]);
      setAllSubjects([]);
    });
  }, [token, academicYear]);

  // 1. CURSOS PERMITIDOS SEGÚN ROL Y ASIGNACIONES
  const allowedLevels = useMemo(() => {
    if (isAdmin) return allLevels;
    if (!user) return [];

    return allLevels.filter(lvl => {
      const cName = lvl.name;
      const nCourse = normalizeStr(cName);

      // Si es Profesor Jefe de este curso -> TIENE ACCESO TOTAL AL CURSO
      if (isHomeroomTeacherOfCourse(cName)) return true;

      // Si tiene al menos una asignatura asignada en este curso -> TIENE ACCESO
      const hasAssignment = teacherAssignments.some(a => {
        const matchTeacher = isUserMatch(a.teacher_name || a.teacher_id) || isUserMatch(a.teacher_name_2 || a.teacher_id_2);
        if (!matchTeacher) return false;
        const aLevel = normalizeStr(a.level_name || a.level_id);
        return aLevel === nCourse || nCourse.includes(aLevel) || aLevel.includes(nCourse);
      });

      return hasAssignment;
    });
  }, [isAdmin, user, allLevels, coursesInfo, rawStudents, teacherAssignments]);

  const currentLevelObj = allowedLevels.find(l => l.id === levelId) || allowedLevels[0];
  const currentCourseName = currentLevelObj ? currentLevelObj.name : '';
  const isCurrentCourseHomeroom = isHomeroomTeacherOfCourse(currentCourseName);

  // 2. ASIGNATURAS PERMITIDAS PARA EL CURSO SELECCIONADO
  const allowedSubjects = useMemo(() => {
    if (!currentCourseName || !user) return [];

    // Pre-Kínder y Kínder no tienen asignaturas evaluadas con notas numéricas
    if (isParvulariaCourse(currentCourseName)) {
      return [];
    }

    // 1. Obtener las asignaturas oficiales que aplican a este curso específico
    const nCourse = normalizeStr(currentCourseName);
    const isBasic1To6 = isBasic1To6Course(currentCourseName) || /\b[1-6](\xba|°|\s)?\s*basico/.test(nCourse) || ['1', '2', '3', '4', '5', '6'].includes(nCourse);

    const getCanonicalSubGroup = (nameOrId: any, idVal?: any): string => {
      const n = normalizeStr(nameOrId);
      const idStr = String(idVal ?? nameOrId ?? '').trim();
      if (idStr === '111' || idStr === '120' || n === 'educacion fisica y salud') return 'eq_ed_fisica';
      if (idStr === '115' || idStr === '117' || n === 'ingles' || n === 'idioma extranjero ingles') return 'eq_ingles';
      if (idStr === '105' || idStr === '116' || n === 'lenguaje y comunicacion' || n === 'lengua y literatura') return 'eq_lenguaje';
      if (idStr === '113' || idStr === '119' || n === 'tecnologia' || n === 'educacion tecnologica') return 'eq_tecnologia';
      return n || `id_${idStr}`;
    };

    const findSubjectInDb = (nameOrId: any, fallbackId?: any) => {
      const grp = getCanonicalSubGroup(nameOrId, fallbackId);
      if (grp === 'eq_ed_fisica') {
        return { id: 120, name: 'Educación Física y Salud' };
      }
      if (grp === 'eq_ingles') {
        return { id: 117, name: 'Idioma Extranjero Inglés' };
      }
      if (grp === 'eq_tecnologia') {
        return { id: 113, name: 'Tecnología' };
      }
      if (grp === 'eq_lenguaje') {
        return isBasic1To6
          ? { id: 105, name: 'Lenguaje y Comunicación' }
          : { id: 116, name: 'Lengua y Literatura' };
      }
      const n = normalizeStr(nameOrId);
      const fbStr = fallbackId !== undefined && fallbackId !== null ? String(fallbackId).trim() : '';
      let found = allSubjects.find(sub => (fbStr && String(sub.id) === fbStr) || String(sub.id) === String(nameOrId) || normalizeStr(sub.name) === n);
      if (!found && n.includes('historia')) {
        found = allSubjects.find(sub => normalizeStr(sub.name).includes('historia'));
      }
      return found;
    };

    const courseAssigns = teacherAssignments.filter(a => {
      const aLevel = normalizeStr(a.level_name || a.level_id);
      const isSameCourse = aLevel === nCourse || nCourse.includes(aLevel) || aLevel.includes(nCourse);
      if (!isSameCourse) return false;
      const tName = String(a.teacher_name || '').trim();
      return Boolean(tName && tName.toLowerCase() !== 'sin asignar');
    });

    const subMap = new Map<string, { id: number; name: string }>();

    // Si existe un orden personalizado para este curso, agregarlo primero
    if (courseSubjectOrders[currentCourseName] && Array.isArray(courseSubjectOrders[currentCourseName]) && courseSubjectOrders[currentCourseName].length > 0) {
      courseSubjectOrders[currentCourseName].forEach((s: any, idx: number) => {
        const found = findSubjectInDb(s.name, s.id);
        const numId = found ? Number(found.id) : (parseInt(String(s.id), 10) || (idx + 1));
        const subName = found ? found.name : s.name;
        const groupKey = getCanonicalSubGroup(subName, numId);
        if (subName && !subMap.has(groupKey)) {
          subMap.set(groupKey, { id: numId, name: subName });
        }
      });
    }

    // Agregar todas las asignaturas realmente asignadas a docentes en este curso (con su ID y denominación canónica)
    courseAssigns.forEach((a: any, idx: number) => {
      const found = findSubjectInDb(a.subject_name, a.subject_id);
      const numId = found ? Number(found.id) : (parseInt(String(a.subject_id), 10) || (idx + 100));
      const subName = found ? found.name : (a.subject_name || `Asignatura ${numId}`);
      const groupKey = getCanonicalSubGroup(subName, numId);
      if (subName && !subMap.has(groupKey)) {
        subMap.set(groupKey, { id: numId, name: subName });
      }
    });

    // Si aún no hay asignaturas (o para completar el plan base), usar currículum oficial MINEDUC del nivel
    if (subMap.size === 0) {
      const defaultNames = getDefaultSubjectsForCourse(currentCourseName);
      defaultNames.forEach((name, idx) => {
        const found = findSubjectInDb(name);
        const numId = found ? Number(found.id) : (idx + 1);
        const subName = found ? found.name : name;
        const groupKey = getCanonicalSubGroup(subName, numId);
        if (!subMap.has(groupKey)) {
          subMap.set(groupKey, { id: numId, name: subName });
        }
      });
    }

    let courseSubs: { id: number; name: string }[] = Array.from(subMap.values());

    // Si aún así no hay ninguna configurada para este curso, fallback a allSubjects
    if (courseSubs.length === 0) {
      courseSubs = allSubjects;
    }

    // 2. Si es Admin o es Profesor Jefe de este curso -> TIENE ACCESO A TODAS LAS ASIGNATURAS DEL CURSO
    if (isAdmin || isCurrentCourseHomeroom) {
      return courseSubs;
    }

    // 3. SI NO ES PROFESOR JEFE NI ADMIN -> SOLO VE LAS ASIGNATURAS QUE TIENE ASIGNADAS EN ESTE CURSO
    const myAssignmentsInCourse = teacherAssignments.filter(a => {
      const matchTeacher = isUserMatch(a.teacher_name || a.teacher_id) || isUserMatch(a.teacher_name_2 || a.teacher_id_2);
      if (!matchTeacher) return false;
      const aLevel = normalizeStr(a.level_name || a.level_id);
      return aLevel === nCourse || nCourse.includes(aLevel) || aLevel.includes(nCourse);
    });

    return courseSubs.filter(s => {
      const sNameNorm = normalizeStr(s.name);
      const sGroup = getCanonicalSubGroup(s.name, s.id);
      return myAssignmentsInCourse.some(a => {
        const aSubNorm = normalizeStr(a.subject_name || a.subject_id);
        const aGroup = getCanonicalSubGroup(a.subject_name, a.subject_id);
        return aGroup === sGroup || aSubNorm === sNameNorm || String(a.subject_id) === String(s.id) || aSubNorm.includes(sNameNorm) || sNameNorm.includes(aSubNorm);
      });
    });
  }, [isAdmin, currentCourseName, user, allSubjects, teacherAssignments, isCurrentCourseHomeroom, courseSubjectOrders]);

  // Sincronizar automáticamente con initialCourseName cuando se abre desde las tarjetas de cursos
  useEffect(() => {
    if (allowedLevels.length > 0 && initialCourseName) {
      const found = allowedLevels.find(l => normalizeStr(l.name) === normalizeStr(initialCourseName));
      if (found && found.id !== levelId) {
        setLevelId(found.id);
      }
    }
  }, [allowedLevels, initialCourseName]);

  // Asegurar que levelId siempre pertenezca a allowedLevels
  useEffect(() => {
    if (allowedLevels.length > 0 && !allowedLevels.some(l => l.id === levelId)) {
      if (initialCourseName) {
        const found = allowedLevels.find(l => normalizeStr(l.name) === normalizeStr(initialCourseName));
        if (found) {
          setLevelId(found.id);
          return;
        }
      }
      setLevelId(allowedLevels[0].id);
    }
  }, [allowedLevels, levelId, initialCourseName]);

  // Sincronizar automáticamente con initialSubjectName cuando se abre desde las tarjetas
  useEffect(() => {
    if (allowedSubjects.length > 0 && initialSubjectName && initialSubjectName !== 'Jefatura de Curso') {
      const found = allowedSubjects.find(s => normalizeStr(s.name) === normalizeStr(initialSubjectName));
      if (found && found.id !== subjectId) {
        setSubjectId(found.id);
      }
    }
  }, [allowedSubjects, initialSubjectName]);

  // Asegurar que subjectId siempre pertenezca a allowedSubjects
  useEffect(() => {
    if (allowedSubjects.length > 0 && !allowedSubjects.some(s => s.id === subjectId)) {
      if (initialSubjectName && initialSubjectName !== 'Jefatura de Curso') {
        const found = allowedSubjects.find(s => normalizeStr(s.name) === normalizeStr(initialSubjectName));
        if (found) {
          setSubjectId(found.id);
          return;
        }
      }
      setSubjectId(allowedSubjects[0].id);
    }
  }, [allowedSubjects, subjectId, initialSubjectName]);

  // ASIGNATURA ACTUAL Y DETECCIÓN DE ASIGNATURA CONCEPTUAL (RELIGIÓN / ORIENTACIÓN)
  const currentSubjectObj = allowedSubjects.find(s => s.id === subjectId) || allowedSubjects[0];
  const currentSubjectName = currentSubjectObj ? currentSubjectObj.name : '';

  const isConceptual = useMemo(() => isConceptualSubject(currentSubjectName), [currentSubjectName]);

  const conceptToNumber = (concept: string): number => {
    const c = (concept || '').toUpperCase().trim();
    if (c === 'MB' || c === 'M') return 7.0;
    if (c === 'B') return 5.5;
    if (c === 'S') return 4.5;
    if (c === 'I') return 3.0;
    const n = parseFloat(concept);
    return isNaN(n) ? 7.0 : n;
  };

  const getConceptBadgeStyle = (concept: string) => {
    const c = (concept || '').toUpperCase().trim();
    switch (c) {
      case 'MB':
        return { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'MB (Muy Bueno)' };
      case 'B':
        return { bg: '#dbeafe', color: '#1e40af', border: '#93c5fd', label: 'B (Bueno)' };
      case 'S':
        return { bg: '#fef3c7', color: '#b45309', border: '#fde68a', label: 'S (Suficiente)' };
      case 'I':
        return { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', label: 'I (Insuficiente)' };
      default:
        return { bg: '#ffffff', color: '#64748b', border: '#cbd5e1', label: '-' };
    }
  };

  const s1Columns = useMemo(() => {
    return columns
      .filter(c => c.period === '1er Semestre' || (!c.period && !c.id.includes('S2')))
      .sort((a, b) => (a.position || 0) - (b.position || 0));
  }, [columns]);

  const s2Columns = useMemo(() => {
    return columns
      .filter(c => c.period === '2do Semestre' || c.id.includes('S2'))
      .sort((a, b) => (a.position || 0) - (b.position || 0));
  }, [columns]);

  // Columnas regulares de evaluación para el período activo
  const evalColumns = useMemo(() => {
    let activeCols: GradeColumn[] = [];
    if (period === '1er Semestre') {
      activeCols = s1Columns;
    } else if (period === '2do Semestre') {
      activeCols = s2Columns;
    } else {
      activeCols = columns.slice().sort((a, b) => {
        const pA = a.period === '2do Semestre' || a.id.includes('S2') ? 2 : 1;
        const pB = b.period === '2do Semestre' || b.id.includes('S2') ? 2 : 1;
        if (pA !== pB) return pA - pB;
        return (a.position || 0) - (b.position || 0);
      });
    }
    if (!isConceptual) return activeCols;
    return activeCols.filter(c => c.title.toLowerCase().trim() !== 'promedio' && !c.id.includes('FINAL'));
  }, [columns, s1Columns, s2Columns, period, isConceptual]);

  // ID de la columna que almacena el promedio final conceptual
  const finalColumnId = useMemo(() => {
    const existing = columns.find(c => c.title.toLowerCase().trim() === 'promedio' || c.id.includes('FINAL'));
    if (existing) return existing.id;
    const periodCode = period.includes('2') ? 'S2' : 'S1';
    return `COL-${levelId}-${subjectId}-${periodCode}-FINAL`;
  }, [columns, levelId, subjectId, period]);

  // Helper para formatear notas según la escala (decimal o entera) con aproximación oficial MINEDUC
  const formatGradeValue = (val: number | null | undefined): string => {
    return formatGrade(val, gradeScaleMode);
  };

  // Helper para renderizar promedio o nota en concepto si la asignatura es conceptual
  const renderConceptOrGrade = (val: number | null | undefined, isConcept: boolean) => {
    if (val === null || val === undefined || isNaN(val) || val <= 0) return '-';
    if (!isConcept) return formatGradeValue(val);
    const c = numberToConcept(val);
    const badge = getConceptBadgeStyle(c);
    return (
      <span style={{
        display: 'inline-block',
        padding: '0.15rem 0.5rem',
        borderRadius: '6px',
        fontWeight: 800,
        fontSize: '0.85rem',
        background: badge.bg,
        color: badge.color,
        border: `1.5px solid ${badge.border}`
      }}>
        {c}
      </span>
    );
  };

  const getStudentSemesterRawVals = (studentId: string, cols: GradeColumn[]): number[] => {
    const validCols = cols.filter(c => !c.id.includes('FINAL') && c.title.toLowerCase().trim() !== 'promedio');
    const vals: number[] = [];
    validCols.forEach(col => {
      const val = gradesMap[`${studentId}_${col.id}`];
      if (val && val > 0) vals.push(val);
    });
    return vals;
  };

  // Promedio sin redondeo (para auditoría y tooltip Decreto 67)
  const getStudentSemester1RawAvg = (studentId: string): number | null =>
    calculateRawAverage(getStudentSemesterRawVals(studentId, s1Columns));

  const getStudentSemester2RawAvg = (studentId: string): number | null =>
    calculateRawAverage(getStudentSemesterRawVals(studentId, s2Columns));

  // Promedio de 1er Semestre para un estudiante (Aproximación oficial MINEDUC: >= .05 sube a décima superior)
  const getStudentSemester1Avg = (studentId: string): number | null =>
    calculateAverage(getStudentSemesterRawVals(studentId, s1Columns));

  // Promedio de 2do Semestre para un estudiante (Aproximación oficial MINEDUC: >= .05 sube a décima superior)
  const getStudentSemester2Avg = (studentId: string): number | null =>
    calculateAverage(getStudentSemesterRawVals(studentId, s2Columns));

  const getStudentAnnualRawAvg = (studentId: string): number | null => {
    const p1 = getStudentSemester1Avg(studentId);
    const p2 = getStudentSemester2Avg(studentId);
    if (p1 !== null && p2 !== null) return calculateRawAverage([p1, p2]);
    if (p1 !== null) return getStudentSemester1RawAvg(studentId) ?? p1;
    if (p2 !== null) return getStudentSemester2RawAvg(studentId) ?? p2;
    return null;
  };

  // Promedio Anual para un estudiante (Regla oficial MINEDUC Decreto 67: media aritmética P1 y P2)
  const getStudentAnnualAvg = (studentId: string): number | null => {
    const p1 = getStudentSemester1Avg(studentId);
    const p2 = getStudentSemester2Avg(studentId);
    if (p1 !== null && p2 !== null) {
      return calculateAverage([p1, p2]);
    }
    if (p1 !== null) return p1;
    if (p2 !== null) return p2;
    return null;
  };

  // Promedio de una columna específica para el curso
  const calculateColumnAverage = (colId: string): number | null => {
    const vals: number[] = [];
    students.forEach(s => {
      if (isStudentRetired(s)) return;
      const val = gradesMap[`${s.id}_${colId}`];
      if (val && val > 0) vals.push(val);
    });
    return calculateAverage(vals);
  };

  // Resumen de promedios del curso en esta asignatura
  const courseAverages = useMemo(() => {
    const activeStudents = students.filter(s => !isStudentRetired(s));
    if (activeStudents.length === 0) {
      return { avgS1: null, avgS2: null, avgAnual: null, passedCount: 0, atRiskCount: 0, totalEvaluated: 0 };
    }

    const s1List: number[] = [];
    const s2List: number[] = [];
    const anList: number[] = [];
    let passed = 0;
    let atRisk = 0;

    activeStudents.forEach(s => {
      const p1 = getStudentSemester1Avg(s.id);
      const p2 = getStudentSemester2Avg(s.id);
      const an = getStudentAnnualAvg(s.id);

      if (p1 !== null) s1List.push(p1);
      if (p2 !== null) s2List.push(p2);
      if (an !== null) {
        anList.push(an);
        if (an < 4.0) atRisk++;
        else passed++;
      }
    });

    const avgS1 = calculateAverage(s1List);
    const avgS2 = calculateAverage(s2List);
    const avgAnual = calculateAverage(anList);

    return {
      avgS1,
      avgS2,
      avgAnual,
      passedCount: passed,
      atRiskCount: atRisk,
      totalEvaluated: anList.length
    };
  }, [students, s1Columns, s2Columns, gradesMap]);

  // CARGAR ALUMNOS, COLUMNAS Y CALIFICACIONES
  useEffect(() => {
    if (!currentLevelObj || allowedSubjects.length === 0) {
      setStudents([]);
      setColumns(defaultSingleColumn);
      setGradesMap({});
      return;
    }

    // Esperar a que levelId y subjectId estén sincronizados con los cursos/asignaturas permitidos
    // para evitar disparar una petición fantasma del primer curso antes de aplicar initialCourseName
    const validLevel = allowedLevels.find(l => l.id === levelId);
    const validSubject = allowedSubjects.find(s => s.id === subjectId);
    if (!validLevel || !validSubject) {
      return;
    }

    let isCancelled = false;
    const courseParam = validLevel.name;
    const targetLevelId = validLevel.id;
    const targetSubjectId = validSubject.id;

    // Alumnos del nivel seleccionado (SIEMPRE ORDENADOS POR N° DE LISTA) Y FILTRADOS POR AÑO
    fetch(`/api/students?course=${encodeURIComponent(courseParam)}&year=${academicYear}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (isCancelled) return;
        if (Array.isArray(data) && data.length > 0) {
          setStudents(sortStudentsByListNumber(data));
        } else {
          setStudents([]);
        }
      })
      .catch(err => console.error(err));

    // Columnas de todo el año lectivo
    fetch(`/api/grade-columns?levelId=${targetLevelId}&subjectId=${targetSubjectId}&courseName=${encodeURIComponent(courseParam)}&subjectName=${encodeURIComponent(validSubject.name)}&academicYear=${academicYear}&period=Anual`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (isCancelled) return;
        if (Array.isArray(data) && data.length > 0) {
          const mapped = data.map((c: any) => ({
            ...c,
            period: c.period || (c.id?.includes('S2') ? '2do Semestre' : '1er Semestre'),
            is_cumulative: Boolean(Number(c.is_cumulative)) || c.is_cumulative === true || c.title?.toLowerCase().includes('acumulativ')
          }));
          setColumns(mapped);
          const cumMap: Record<string, { isCumulative: boolean; count: number }> = {};
          mapped.forEach((c: any) => {
            if (c.is_cumulative) {
              cumMap[c.id] = { isCumulative: true, count: 2 };
            }
          });
          setCumulativeColumnsMap(prev => ({ ...prev, ...cumMap }));
        } else {
          setColumns(defaultSingleColumn);
        }
      })
      .catch(() => {
        if (!isCancelled) setColumns(defaultSingleColumn);
      });

    // Calificaciones de todo el año lectivo
    fetch(`/api/grades?levelId=${targetLevelId}&subjectId=${targetSubjectId}&courseName=${encodeURIComponent(courseParam)}&subjectName=${encodeURIComponent(validSubject.name)}&academicYear=${academicYear}&period=Anual`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (isCancelled) return;
        if (Array.isArray(data)) {
          const map: Record<string, number> = {};
          data.forEach((g: any) => {
            const rawVal = parseFloat(g.grade_value);
            if (!isNaN(rawVal)) {
              map[`${g.student_id}_${g.grade_column_id}`] = rawVal > 7.0 && rawVal <= 70.0 ? rawVal / 10.0 : rawVal;
            }
          });
          setGradesMap(map);
        }
      })
      .catch(err => console.error(err));

    // Reglas de Cierre Semestral / Candados por Curso y Asignatura
    fetch('/api/config/period-locks', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(locks => {
        if (isCancelled) return;
        if (!Array.isArray(locks) || locks.length === 0) {
          setIsLocked(false);
          return;
        }
        const targetCourse = normalizeStr(validLevel.name);
        const targetSubj = normalizeStr(validSubject.name);
        const targetPeriod = normalizeStr(period || '1er Semestre');

        let matchedPriority = -1;
        let lockedState = false;

        for (const rule of locks) {
          const rPeriod = normalizeStr(rule.period);
          const periodMatch =
            rPeriod === targetPeriod ||
            rPeriod.includes('ambos') ||
            rPeriod.includes('anual') ||
            rPeriod === 'todos' ||
            (targetPeriod.includes('final') && (rPeriod.includes('1er') || rPeriod.includes('2do')));
          if (!periodMatch) continue;

          const rCourse = normalizeStr(rule.level_name);
          const rSubj = normalizeStr(rule.subject_name);
          const isAllCourses = !rCourse || rCourse.includes('todos los cursos') || rCourse === 'todos' || rCourse === 'global';
          const isAllSubjects = !rSubj || rSubj.includes('todas las asignaturas') || rSubj === 'todas' || rSubj === 'todos';

          const courseMatches = isAllCourses || (targetCourse && (rCourse === targetCourse || targetCourse.includes(rCourse) || rCourse.includes(targetCourse)));
          const subjMatches = isAllSubjects || (targetSubj && rSubj === targetSubj);

          if (!courseMatches || !subjMatches) continue;

          let priority = 0;
          if (!isAllCourses && !isAllSubjects) priority = 3;
          else if (!isAllCourses && isAllSubjects) priority = 2;
          else if (isAllCourses && !isAllSubjects) priority = 1;
          else priority = 0;

          if (priority >= matchedPriority) {
            matchedPriority = priority;
            lockedState = Boolean(rule.is_locked);
          }
        }

        setIsLocked(lockedState);
      })
      .catch(() => {
        if (!isCancelled) setIsLocked(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [levelId, subjectId, academicYear, period, token, currentLevelObj, allowedLevels, allowedSubjects]);

  useEffect(() => {
    if (!showPrintModal || !currentCourseName) return;
    fetch(`/api/grades/course-overview?courseName=${encodeURIComponent(currentCourseName)}&year=${academicYear}&period=${encodeURIComponent(period)}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(data => {
        if (data && Array.isArray(data.students)) {
          setPrintCourseOverview(data);
        }
      })
      .catch(() => {});
  }, [showPrintModal, currentCourseName, academicYear, period, token]);

  const dirtyCellsRef = React.useRef<Set<string>>(new Set());

  // CAMBIO LOCAL DE NOTA CON SOPORTE PARA CONCEPTOS (MB, B, S, I) Y ESCALA 10-70 / DECIMAL
  const handleGradeChange = (studentId: string, columnId: string, valStr: string) => {
    const st = students.find(s => s.id === studentId);
    if (st && isStudentRetired(st)) return;

    const key = `${studentId}_${columnId}`;
    dirtyCellsRef.current.add(key);

    if (!valStr || !valStr.trim()) {
      setEditingCell({ key, text: '', freshFocus: false });
      gradesMapRef.current = { ...gradesMapRef.current, [key]: 0 };
      setGradesMap(prev => ({ ...prev, [key]: 0 }));
      return;
    }

    if (isConceptual) {
      const v = valStr.toUpperCase().replace(/[^MBSI0-9.,]/g, '').slice(0, 2);
      setEditingCell({ key, text: v, freshFocus: false });
      let mappedVal = 0;
      if (v === 'MB' || v === 'M') mappedVal = 7.0;
      else if (v === 'B') mappedVal = 5.5;
      else if (v === 'S') mappedVal = 4.5;
      else if (v === 'I') mappedVal = 3.0;
      else {
        let num = parseFloat(v.replace(',', '.'));
        if (!isNaN(num) && num > 0) {
          if (num > 7.0 && num <= 70.0) num = num / 10.0;
          if (num >= 6.0) mappedVal = 7.0;
          else if (num >= 5.0) mappedVal = 5.5;
          else if (num >= 4.0) mappedVal = 4.5;
          else mappedVal = 3.0;
        }
      }

      gradesMapRef.current = { ...gradesMapRef.current, [key]: mappedVal };
      setGradesMap(prev => ({
        ...prev,
        [key]: mappedVal
      }));
      return;
    }

    let raw = valStr;
    const prevFormatted = formatCellValue(gradesMapRef.current[key]);

    // Si la casilla tenía un valor previo formateado (ej. "5,0") y al hacer clic el cursor quedó al final
    // sin reemplazar la selección (ej. el usuario tecleó "5" generando "5,05" o tecleó "4" generando "5,04"):
    if (editingCell?.key === key && editingCell.freshFocus && prevFormatted && raw.length > prevFormatted.length && raw.startsWith(prevFormatted)) {
      raw = raw.slice(prevFormatted.length);
    } else if (/^([1-7])[,.]0([1-9])$/.test(raw)) {
      raw = raw.replace(/^([1-7])[,.]0([1-9])$/, '$1,$2');
    }

    // Permitir dígitos y a lo sumo un separador decimal (coma o punto)
    let cleaned = raw.replace(/[^0-9,.]/g, '');
    const sepMatch = cleaned.match(/[,.]/);
    if (sepMatch && sepMatch.index !== undefined) {
      const intPart = cleaned.slice(0, sepMatch.index).slice(0, 1);
      const decPart = cleaned.slice(sepMatch.index + 1).replace(/[,.]/g, '').slice(0, 1);
      cleaned = `${intPart},${decPart}`;
    } else {
      // Sin coma ni punto (ej: "54"), permitir hasta 2 dígitos mientras escribe
      cleaned = cleaned.slice(0, 2);
    }

    setEditingCell({ key, text: cleaned, freshFocus: false });

    let val = parseFloat(cleaned.replace(',', '.'));
    if (isNaN(val) || val <= 0) {
      gradesMapRef.current = { ...gradesMapRef.current, [key]: 0 };
      setGradesMap(prev => ({ ...prev, [key]: 0 }));
      return;
    }

    // Normalizar escala enteros (ej: 54 -> 5.4, 65 -> 6.5)
    if (val > 7.0 && val <= 70.0) {
      val = roundGrade(val / 10.0);
    } else if (val > 70.0) {
      val = 7.0;
    }

    gradesMapRef.current = { ...gradesMapRef.current, [key]: val };
    setGradesMap(prev => ({
      ...prev,
      [key]: val
    }));
  };

  // HELPER UNIVERSAL PARA CONVERTIR TEXTO A NOTA VÁLIDA (1.0 A 7.0 O CONCEPTUAL)
  const parseRawGrade = (valStr: string): number => {
    if (!valStr) return 0;
    if (isConceptual) {
      const v = valStr.toUpperCase().replace(/[^MBSI0-9.,]/g, '').slice(0, 2);
      if (v === 'MB' || v === 'M') return 7.0;
      if (v === 'B') return 5.5;
      if (v === 'S') return 4.5;
      if (v === 'I') return 3.0;
      const num = parseFloat(v.replace(',', '.'));
      if (!isNaN(num) && num > 0) {
        if (num > 7.0 && num <= 70.0) return num / 10.0;
        if (num >= 6.0) return 7.0;
        if (num >= 5.0) return 5.5;
        if (num >= 4.0) return 4.5;
        return 3.0;
      }
      return 0;
    }
    const cleaned = valStr.trim().replace(/[^0-9.,]/g, '');
    if (!cleaned) return 0;
    const digitsOnly = cleaned.replace(/[.,]/g, '');
    let val = parseFloat(cleaned.replace(',', '.'));
    if (!cleaned.includes(',') && !cleaned.includes('.')) {
      if (digitsOnly.length === 1) {
        val = parseInt(digitsOnly, 10);
      } else if (digitsOnly.length >= 2) {
        val = parseInt(digitsOnly.slice(0, 2), 10) / 10.0;
      }
    }
    if (isNaN(val) || val <= 0) return 0;
    if (val > 7.0 && val <= 70.0) val = val / 10.0;
    if (val > 7.0) val = 7.0;
    return roundGrade(val);
  };

  // PEGAR DIRECTO DESDE EXCEL EN LAS CELDAS DE CALIFICACIONES (CTRL + V)
  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startStudentIndex: number,
    startColIndex: number
  ) => {
    const pasteData = e.clipboardData.getData('text');
    if (!pasteData) return;

    const lines = pasteData.split(/\r\n|\n|\r/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) return;

    if (lines.length === 1 && !lines[0].includes('\t')) {
      return; // Dejar que el input regular procese un pegado de 1 sola celda
    }

    e.preventDefault();

    const newMap = { ...gradesMapRef.current };
    let appliedCount = 0;

    lines.forEach((line, lineOffset) => {
      const targetStudentIdx = startStudentIndex + lineOffset;
      if (targetStudentIdx >= students.length) return;
      const targetStudent = students[targetStudentIdx];
      if (isStudentRetired(targetStudent)) return;

      const cols = line.split('\t');
      cols.forEach((colVal, colOffset) => {
        const targetColIdx = startColIndex + colOffset;
        if (targetColIdx >= evalColumns.length) return;
        const targetCol = evalColumns[targetColIdx];

        const val = parseRawGrade(colVal);

        if (val > 0) {
          const key = `${targetStudent.id}_${targetCol.id}`;
          newMap[key] = val;
          dirtyCellsRef.current.add(key);
          appliedCount++;
        }
      });
    });

    if (appliedCount > 0) {
      gradesMapRef.current = newMap;
      setGradesMap(newMap);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `¡${appliedCount} notas pegadas desde Excel! Recuerda presionar "Guardar Calificaciones".`,
        timer: 3000,
        showConfirmButton: false
      });
    }
  };

  // ASIGNACIÓN RÁPIDA MASIVA / RELLENAR NOTA BASE (EJ: 7,0 O NOTA DE GUÍA)
  const handleBulkFillColumn = async (col: GradeColumn) => {
    const defaultVal = isConceptual ? 'MB' : '7.0';
    const inputPlaceholder = isConceptual ? 'MB, B, S, I' : 'Ej: 7.0 o 70';
    const labelTitle = isConceptual ? 'Concepto a Asignar (MB, B, S, I):' : 'Nota a Asignar (1,0 - 7,0):';

    const { value: formValues } = await Swal.fire({
      title: `⚡ Asignar Nota Masiva: ${col.title}`,
      html: `
        <div style="text-align: left; font-size: 0.88rem; color: #334155; margin-top: 0.5rem;">
          <label style="font-weight: 700; display: block; margin-bottom: 0.35rem;">${labelTitle}</label>
          <input id="swal-bulk-grade" type="text" class="swal2-input" placeholder="${inputPlaceholder}" value="${defaultVal}" style="margin: 0 0 1rem 0; width: 100%; font-size: 1.15rem; font-weight: 800; text-align: center; color: #4338ca;">
          
          <label style="font-weight: 700; display: block; margin-bottom: 0.35rem;">¿A quiénes aplicar?:</label>
          <div style="display: flex; flex-direction: column; gap: 0.5rem; background: #f8fafc; padding: 0.75rem; border-radius: 8px; border: 1px solid #e2e8f0;">
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
              <input type="radio" name="bulk-mode" value="empty" checked style="accent-color: #4f46e5;">
              <span><strong>Solo casillas vacías</strong> (conservar las notas que ya ingresaste)</span>
            </label>
            <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
              <input type="radio" name="bulk-mode" value="all" style="accent-color: #4f46e5;">
              <span><strong>A todos los estudiantes</strong> activos del curso</span>
            </label>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Aplicar Nota',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#4f46e5',
      preConfirm: () => {
        const gradeInput = (document.getElementById('swal-bulk-grade') as HTMLInputElement)?.value;
        const mode = (document.querySelector('input[name="bulk-mode"]:checked') as HTMLInputElement)?.value;
        const parsed = parseRawGrade(gradeInput || '');
        if (!parsed || parsed < 1.0 || parsed > 7.0) {
          Swal.showValidationMessage(isConceptual ? 'Ingresa un concepto válido (MB, B, S, I)' : 'Ingresa una calificación válida entre 1,0 y 7,0');
          return false;
        }
        return { grade: parsed, mode };
      }
    });

    if (formValues) {
      const { grade, mode } = formValues;
      const newMap = { ...gradesMap };
      let updatedCount = 0;

      students.forEach(st => {
        if (isStudentRetired(st)) return;
        const key = `${st.id}_${col.id}`;
        const current = newMap[key];
        if (mode === 'all' || !current || current <= 0) {
          newMap[key] = grade;
          dirtyCellsRef.current.add(key);
          updatedCount++;
        }
      });

      gradesMapRef.current = newMap;
      setGradesMap(newMap);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Se asignó ${isConceptual ? numberToConcept(grade) : grade.toFixed(1).replace('.', ',')} a ${updatedCount} estudiantes. Recuerda presionar "Guardar Calificaciones".`,
        timer: 3000,
        showConfirmButton: false
      });
    }
  };

  // APLICAR NOTAS DESDE EL MODAL ASISTENTE DE EXCEL
  const handleApplyPastedModalText = () => {
    if (!pastedRawText || !pastedRawText.trim()) {
      Swal.fire('Atención', 'Pega primero las notas copiadas de Excel en el cuadro de texto.', 'warning');
      return;
    }

    const lines = pastedRawText.split(/\r\n|\n|\r/).map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) {
      Swal.fire('Atención', 'No se encontraron líneas de texto para procesar.', 'warning');
      return;
    }

    const newMap = { ...gradesMap };
    let appliedCount = 0;

    const targetCol = evalColumns.find(c => c.id === pasteTargetColId);

    lines.forEach((line, lineOffset) => {
      if (lineOffset >= students.length) return;
      const st = students[lineOffset];
      if (isStudentRetired(st)) return;

      if (targetCol) {
        // Pegar a una sola columna seleccionada
        const parts = line.split('\t');
        const lastPart = parts[parts.length - 1];
        const parsed = parseRawGrade(lastPart) || parseRawGrade(parts[0]);
        if (parsed > 0) {
          const key = `${st.id}_${targetCol.id}`;
          newMap[key] = parsed;
          dirtyCellsRef.current.add(key);
          appliedCount++;
        }
      } else {
        // Modo 'all': Pegar multicolumna
        const cols = line.split('\t');
        cols.forEach((colVal, cIdx) => {
          if (cIdx >= evalColumns.length) return;
          const col = evalColumns[cIdx];
          const parsed = parseRawGrade(colVal);
          if (parsed > 0) {
            const key = `${st.id}_${col.id}`;
            newMap[key] = parsed;
            dirtyCellsRef.current.add(key);
            appliedCount++;
          }
        });
      }
    });

    if (appliedCount > 0) {
      gradesMapRef.current = newMap;
      setGradesMap(newMap);
      setShowPasteModal(false);
      setPastedRawText('');
      Swal.fire({
        icon: 'success',
        title: '¡Notas Importadas con Éxito!',
        text: `Se aplicaron ${appliedCount} calificaciones a los estudiantes del curso. Recuerda hacer clic en "Guardar Calificaciones" para persistir en la base de datos.`,
        confirmButtonColor: '#4f46e5'
      });
    } else {
      Swal.fire('Atención', 'No se reconocieron notas válidas en el texto pegado.', 'warning');
    }
  };

  // GUARDAR NOTA EN LA BASE DE DATOS
  const handleSaveGrade = async (studentId: string, columnId: string) => {
    const st = students.find(s => s.id === studentId);
    if (st && isStudentRetired(st)) return;

    const key = `${studentId}_${columnId}`;
    setEditingCell(prev => (prev?.key === key ? null : prev));

    if (!dirtyCellsRef.current.has(key)) return;
    dirtyCellsRef.current.delete(key);

    const val = gradesMapRef.current[key] ?? gradesMap[key] ?? 0;

    try {
      const res = await fetch('/api/grades', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          studentId,
          gradeColumnId: columnId,
          gradeValue: val > 0 ? val : 0,
          levelId,
          subjectId,
          courseName: currentCourseName,
          subjectName: currentSubjectName,
          academicYear,
          period
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando calificación');

      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: val > 0 ? 'Nota guardada' : 'Nota eliminada', timer: 1000, showConfirmButton: false });
    } catch (err: any) {
      Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Nota guardada en pantalla', timer: 1000, showConfirmButton: false });
    }
  };

  // FORMATO DE VISUALIZACIÓN DE NOTA EN CASILLA
  const formatCellValue = (val: number | string | undefined | null) => {
    if (val === undefined || val === null || val === '' || val === 0 || val === '0') return '';

    if (isConceptual) {
      if (typeof val === 'string' && ['MB', 'B', 'S', 'I'].includes(val.toUpperCase().trim())) {
        return val.toUpperCase().trim();
      }
      return numberToConcept(val);
    }

    let num = typeof val === 'number' ? val : parseFloat(String(val));
    if (isNaN(num) || num <= 0) return '';

    if (num > 7.0 && num <= 70.0) num = num / 10.0;
    return formatGrade(num, gradeScaleMode, '');
  };

  // NAVEGACIÓN TIPO EXCEL POR TECLADO (ENTER, FLECHAS ARRIBA, ABAJO, IZQUIERDA, DERECHA)
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    sIndex: number,
    cIndex: number,
    studentId: string,
    colId: string
  ) => {
    let targetS = sIndex;
    let targetC = cIndex;

    if (e.key === 'Enter') {
      e.preventDefault();
      handleSaveGrade(studentId, colId);
      if (e.shiftKey) {
        targetS = Math.max(0, sIndex - 1);
      } else {
        targetS = Math.min(students.length - 1, sIndex + 1);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleSaveGrade(studentId, colId);
      targetS = Math.min(students.length - 1, sIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleSaveGrade(studentId, colId);
      targetS = Math.max(0, sIndex - 1);
    } else if (e.key === 'ArrowRight') {
      const input = e.currentTarget;
      if (
        input.selectionStart === input.value.length ||
        (input.selectionStart === 0 && input.selectionEnd === input.value.length)
      ) {
        if (cIndex < columns.length - 1) {
          e.preventDefault();
          handleSaveGrade(studentId, colId);
          targetC = cIndex + 1;
        }
      }
    } else if (e.key === 'ArrowLeft') {
      const input = e.currentTarget;
      if (
        input.selectionStart === 0 ||
        (input.selectionStart === 0 && input.selectionEnd === input.value.length)
      ) {
        if (cIndex > 0) {
          e.preventDefault();
          handleSaveGrade(studentId, colId);
          targetC = cIndex - 1;
        }
      }
    }

    if (targetS !== sIndex || targetC !== cIndex) {
      const targetElement = document.getElementById(`grade-input-${targetS}-${targetC}`) as HTMLInputElement | null;
      if (targetElement) {
        targetElement.focus();
        targetElement.select();
      }
    }
  };

  // RENOMBRAR LA COLUMNA / EVALUACIÓN
  const handleRenameColumn = async (col: GradeColumn) => {
    if (isLocked) return;
    const { value: newTitle } = await Swal.fire({
      title: 'Renombrar Evaluación',
      text: `Escribe el nuevo nombre para "${col.title}":`,
      input: 'text',
      inputValue: col.title,
      showCancelButton: true,
      confirmButtonText: 'Guardar Nombre',
      cancelButtonText: 'Cancelar',
      inputValidator: (value) => {
        if (!value || !value.trim()) {
          return 'Debes escribir un nombre válido para la evaluación.';
        }
      }
    });

    if (newTitle && newTitle.trim() !== '') {
      const cleanTitle = newTitle.trim();
      setColumns(prev => prev.map(c => c.id === col.id ? { ...c, title: cleanTitle } : c));

      try {
        await fetch('/api/grade-columns/rename', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ id: col.id, title: cleanTitle })
        });
      } catch (err) {
        console.error(err);
      }

      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Evaluación renombrada', timer: 1500, showConfirmButton: false });
    }
  };

  // ELIMINAR COLUMNA DE EVALUACIÓN CON DOBLE VERIFICACIÓN POR CONTRASEÑA
  const handleDeleteColumn = async (col: GradeColumn) => {
    if (isLocked) return;
    const result = await Swal.fire({
      title: '🔒 Doble Verificación de Seguridad',
      html: `
        <div style="font-size: 0.92rem; color: #1e293b; margin-bottom: 0.75rem; text-align: left;">
          ¿Estás seguro de eliminar la evaluación <strong>"${col.title}"</strong>?
        </div>
        <div style="font-size: 0.82rem; color: #991b1b; background: #fee2e2; padding: 0.65rem 0.85rem; border-radius: 8px; border: 1px solid #fca5a5; margin-bottom: 0.85rem; text-align: left; line-height: 1.45;">
          ⚠️ <strong>Advertencia Crítica:</strong> Se eliminará permanentemente esta columna y <strong>todas las calificaciones</strong> que hayan sido ingresadas en ella para los estudiantes del curso.
        </div>
        <div style="font-size: 0.85rem; color: #334155; text-align: left; margin-bottom: 0.4rem; font-weight: 700;">
          Para proceder de forma segura, ingresa tu contraseña de usuario:
        </div>
      `,
      input: 'password',
      inputPlaceholder: 'Ingresa tu contraseña para autorizar...',
      inputAttributes: {
        autocapitalize: 'off',
        autocorrect: 'off'
      },
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: '🔒 Confirmar Eliminación Segura',
      cancelButtonText: 'Cancelar',
      showLoaderOnConfirm: true,
      preConfirm: async (password) => {
        if (!password || !password.trim()) {
          Swal.showValidationMessage('Debes ingresar tu contraseña para verificar la acción.');
          return false;
        }
        try {
          const resp = await fetch('/api/auth/verify-password', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ password: password.trim() })
          });
          const data = await resp.json();
          if (!resp.ok || !data.success) {
            Swal.showValidationMessage(data.error || 'Contraseña incorrecta. Doble verificación rechazada.');
            return false;
          }
          return true;
        } catch (err: any) {
          Swal.showValidationMessage('Error al verificar credenciales en el servidor.');
          return false;
        }
      },
      allowOutsideClick: () => !Swal.isLoading()
    });

    if (result.isConfirmed) {
      setColumns(prev => prev.filter(c => c.id !== col.id));
      try {
        await fetch(`/api/grade-columns?id=${encodeURIComponent(col.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch (err) {
        console.error(err);
      }
      Swal.fire({
        icon: 'success',
        title: 'Evaluación Eliminada',
        text: `La evaluación "${col.title}" fue eliminada de forma segura tras la doble verificación.`,
        timer: 2000,
        showConfirmButton: false
      });
    }
  };

  const [savingAll, setSavingAll] = useState<boolean>(false);

  // AGREGAR NUEVA COLUMNA DE NOTA / EVALUACIÓN CON PERSISTENCIA EN BD
  const handleAddColumn = async () => {
    const targetPeriod = (period === 'Anual' || period === 'Todos') ? '1er Semestre' : period;
    const currentPeriodCols = targetPeriod === '2do Semestre' ? s2Columns : s1Columns;
    const nextIndex = currentPeriodCols.length + 1;
    const defaultName = `N${nextIndex}`;
    const { value: title } = await Swal.fire({
      title: 'Agregar Nueva Evaluación',
      text: `Ingresa el nombre de la nueva evaluación para ${targetPeriod} (ej: ${defaultName}, Taller 1, Prueba 1):`,
      input: 'text',
      inputValue: defaultName,
      showCancelButton: true,
      confirmButtonText: 'Crear Evaluación',
      cancelButtonText: 'Cancelar'
    });

    if (title && title.trim() !== '') {
      const cleanTitle = title.trim();
      const periodCode = targetPeriod === '2do Semestre' ? 'S2' : 'S1';
      const tempId = `COL-${levelId}-${subjectId}-${periodCode}-${Date.now()}`;
      try {
        const res = await fetch('/api/grade-columns', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            levelId,
            subjectId,
            courseName: currentCourseName,
            subjectName: currentSubjectName,
            academicYear,
            period: targetPeriod,
            title: cleanTitle,
            weighting: 0,
            position: nextIndex
          })
        });
        const data = await res.json();
        const createdId = data.id || tempId;
        const newCol: GradeColumn = {
          id: createdId,
          title: cleanTitle,
          period: data.period || targetPeriod,
          position: data.position || nextIndex,
          is_cumulative: false
        };
        setColumns(prev => [...prev, newCol]);

        // Auto-scroll horizontal y foco automático para que aparezca visible inmediatamente en la ventana
        setTimeout(() => {
          if (tableContainerRef.current) {
            tableContainerRef.current.scrollTo({
              left: tableContainerRef.current.scrollWidth,
              behavior: 'smooth'
            });
          }
          if (students.length > 0) {
            const firstInput = document.getElementById(`grade-input-0-${currentPeriodCols.length}`) ||
                               document.querySelector(`input[data-col-id="${createdId}"]`);
            (firstInput as HTMLInputElement)?.focus();
          }
        }, 150);

        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `Evaluación "${cleanTitle}" creada y habilitada en la planilla`,
          timer: 2000,
          showConfirmButton: false
        });
      } catch (err) {
        const newCol: GradeColumn = {
          id: tempId,
          title: cleanTitle,
          period: targetPeriod,
          position: nextIndex,
          is_cumulative: false
        };
        setColumns(prev => [...prev, newCol]);
      }
    }
  };

  // AGREGAR NUEVA EVALUACIÓN ACUMULATIVA CON N SUB-NOTAS
  const handleAddCumulativeColumn = async () => {
    const targetPeriod = (period === 'Anual' || period === 'Todos') ? '1er Semestre' : period;
    const currentPeriodCols = targetPeriod === '2do Semestre' ? s2Columns : s1Columns;
    const nextIndex = currentPeriodCols.length + 1;
    const defaultName = `N${nextIndex} (Acumulativa)`;
    const { value: title } = await Swal.fire({
      title: 'Crear Evaluación Acumulativa',
      html: `
        <div style="text-align: left; font-size: 0.88rem; color: #475569; margin-bottom: 0.75rem; line-height: 1.4;">
          Una <strong>evaluación acumulativa</strong> (${targetPeriod}) te permite crear N sub-evaluaciones con nombre propio (ej: <em>Control 1</em>, <em>Guía de Trabajo</em>, <em>Disertación</em>) e ingresar sus notas para calcular automáticamente el promedio resultante.
        </div>
      `,
      input: 'text',
      inputValue: defaultName,
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Crear y Gestionar Sub-Notas',
      cancelButtonText: 'Cancelar'
    });

    if (title && title.trim() !== '') {
      const cleanTitle = title.trim();
      const periodCode = targetPeriod === '2do Semestre' ? 'S2' : 'S1';
      const tempId = `COL-${levelId}-${subjectId}-${periodCode}-${Date.now()}`;
      try {
        const res = await fetch('/api/grade-columns', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            levelId,
            subjectId,
            courseName: currentCourseName,
            subjectName: currentSubjectName,
            academicYear,
            period: targetPeriod,
            title: cleanTitle,
            weighting: 0,
            position: nextIndex,
            is_cumulative: 1
          })
        });
        const data = await res.json();
        const createdId = data.id || tempId;
        const newCol: GradeColumn = {
          id: createdId,
          title: cleanTitle,
          period: data.period || targetPeriod,
          position: data.position || nextIndex,
          is_cumulative: true
        };
        setColumns(prev => [...prev, newCol]);
        setCumulativeColumnsMap(prev => ({
          ...prev,
          [createdId]: { isCumulative: true, count: 2 }
        }));

        // Persistir inmediatamente el diseño base de sub-evaluaciones en BD
        const defaultSubEvals = [
          { id: 'sub-1', title: 'Sub-Nota 1 (Guía / Tarea)' },
          { id: 'sub-2', title: 'Sub-Nota 2 (Control / Trabajo)' }
        ];
        fetch('/api/grades/cumulative', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            gradeColumnId: createdId,
            title: cleanTitle,
            subEvaluations: defaultSubEvals,
            subGrades: {},
            levelId,
            subjectId,
            courseName: currentCourseName,
            subjectName: currentSubjectName,
            academicYear,
            period: targetPeriod
          })
        }).catch(e => console.warn('Error inicializando sub-evaluaciones:', e));

        // Auto-scroll horizontal para que aparezca visible inmediatamente en la ventana
        setTimeout(() => {
          if (tableContainerRef.current) {
            tableContainerRef.current.scrollTo({
              left: tableContainerRef.current.scrollWidth,
              behavior: 'smooth'
            });
          }
        }, 150);

        // Abrir inmediatamente la ventana modal de notas acumulativas para esta columna
        setSelectedCumulativeCol(newCol);
      } catch (err) {
        const newCol: GradeColumn = {
          id: tempId,
          title: cleanTitle,
          period: period,
          position: nextIndex,
          is_cumulative: true
        };
        setColumns(prev => [...prev, newCol]);
        setSelectedCumulativeCol(newCol);
      }
    }
  };

  // GUARDADO MASIVO / MANUAL DE TODAS LAS NOTAS EN LA BASE DE DATOS
  const handleSaveAllGrades = async () => {
    setSavingAll(true);
    try {
      const gradesToSave: any[] = [];
      students.forEach(st => {
        if (isStudentRetired(st)) return;
        evalColumns.forEach(col => {
          const val = gradesMap[`${st.id}_${col.id}`];
          if (val !== undefined && val > 0) {
            gradesToSave.push({
              studentId: st.id,
              gradeColumnId: col.id,
              gradeValue: val,
              levelId,
              subjectId,
              courseName: currentCourseName,
              subjectName: currentSubjectName,
              academicYear,
              period
            });
          }
        });
        if (isConceptual) {
          const finalVal = gradesMap[`${st.id}_${finalColumnId}`];
          if (finalVal !== undefined && finalVal > 0) {
            gradesToSave.push({
              studentId: st.id,
              gradeColumnId: finalColumnId,
              gradeValue: finalVal,
              levelId,
              subjectId,
              courseName: currentCourseName,
              subjectName: currentSubjectName,
              academicYear,
              period
            });
          }
        }
      });

      if (gradesToSave.length === 0) {
        Swal.fire({
          icon: 'info',
          title: 'Sin calificaciones para guardar',
          text: 'No has ingresado notas en las casillas todavía.',
          timer: 2000,
          showConfirmButton: false
        });
        setSavingAll(false);
        return;
      }

      const res = await fetch('/api/grades/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          grades: gradesToSave,
          levelId,
          subjectId,
          courseName: currentCourseName,
          subjectName: currentSubjectName,
          academicYear,
          period
        })
      });

      if (!res.ok) throw new Error('Error al guardar en el servidor');

      Swal.fire({
        icon: 'success',
        title: '¡Calificaciones Guardadas!',
        text: `Se guardaron ${gradesToSave.length} notas exitosamente en la base de datos.`,
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err: any) {
      Swal.fire({
        icon: 'error',
        title: 'Error de guardado',
        text: err.message || 'No se pudieron guardar las calificaciones.'
      });
    } finally {
      setSavingAll(false);
    }
  };

  // SUGERIR Y PRE-RELLENAR CONCEPTOS PREDOMINANTES CON CONFIRMACIÓN
  const handlePrefillPredominantConcepts = async () => {
    const result = await Swal.fire({
      title: '⭐ Rellenar Promedios Conceptuales',
      html: `
        <div style="text-align: left; font-size: 0.9rem; color: #334155; line-height: 1.5;">
          Esta función calcula el <strong>concepto predominante</strong> según las evaluaciones ingresadas (N1, N2, etc.) para cada estudiante y pre-rellena las casillas de promedio conceptual pendientes.<br/><br/>
          <em>Podrás modificar manualmente cualquier concepto después.</em>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, Rellenar Conceptos',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#16a34a'
    });

    if (!result.isConfirmed) return;

    const newMap = { ...gradesMap };
    const gradesToSave: any[] = [];

    students.forEach(st => {
      if (isStudentRetired(st)) return;
      const existing = newMap[`${st.id}_${finalColumnId}`];
      if (existing && existing > 0) return;

      const vals: number[] = [];
      evalColumns.forEach(c => {
        const val = newMap[`${st.id}_${c.id}`];
        if (val && val > 0) vals.push(val);
      });

      const avgNum = calculateAverage(vals);
      if (avgNum !== null && avgNum > 0) {
        const concept = numberToConcept(avgNum);
        const numVal = conceptToNumber(concept);
        newMap[`${st.id}_${finalColumnId}`] = numVal;
        gradesToSave.push({
          studentId: st.id,
          gradeColumnId: finalColumnId,
          gradeValue: numVal,
          levelId,
          subjectId,
          courseName: currentCourseName,
          subjectName: currentSubjectName,
          academicYear,
          period
        });
      }
    });

    setGradesMap(newMap);

    if (gradesToSave.length > 0) {
      try {
        await fetch('/api/grades/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ grades: gradesToSave, levelId, subjectId, courseName: currentCourseName, subjectName: currentSubjectName, academicYear, period })
        });
        Swal.fire({
          icon: 'success',
          title: 'Promedios Conceptuales Rellenados',
          text: `Se asignó y guardó el concepto predominante para ${gradesToSave.length} estudiantes. Puedes ajustar cualquiera manualmente.`,
          timer: 2500,
          showConfirmButton: false
        });
      } catch (e) {
        Swal.fire({ icon: 'info', title: 'Conceptos cargados en pantalla', text: 'Haz clic en Guardar Calificaciones para persistir.' });
      }
    } else {
      Swal.fire({ icon: 'info', title: 'Sin cambios', text: 'Todos los estudiantes ya tienen promedio asignado o no registran notas evaluadas.' });
    }
  };

  // CÁLCULO DE PROMEDIO ARITMÉTICO Y REDONDEO SEGÚN REGLA MINEDUC (helper formateado legado)
  const getStudentFormattedPeriodAvg = (studentId: string) => {
    if (period === '1er Semestre') {
      const s1 = getStudentSemester1Avg(studentId);
      return formatGradeValue(s1);
    }
    if (period === '2do Semestre') {
      const s2 = getStudentSemester2Avg(studentId);
      return formatGradeValue(s2);
    }
    const an = getStudentAnnualAvg(studentId);
    return formatGradeValue(an);
  };

  return (
    <div style={{ background: '#ffffff', borderRadius: '14px', padding: '1.5rem', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.06)', border: '1px solid #e2e8f0', fontFamily: 'Inter, sans-serif' }}>
      
      {/* BOTÓN VOLVER A MIS CURSOS ASIGNADOS (TARJETAS) */}
      {onBackToGrid && (
        <div style={{ marginBottom: '1.25rem' }}>
          <button
            onClick={onBackToGrid}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#334155',
              fontWeight: 700,
              fontSize: '0.85rem',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = '#e2e8f0';
              e.currentTarget.style.color = '#0f172a';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = '#f8fafc';
              e.currentTarget.style.color = '#334155';
            }}
          >
            ← Volver a Mis Cursos Asignados
          </button>
        </div>
      )}

      {/* BADGE INFORMATIVO DE ROL Y SUPERVISIÓN */}
      <div style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        {isCurrentCourseHomeroom && !isAdmin && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '0.45rem 0.9rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700 }}>
            <Star size={16} color="#059669" fill="#10b981" />
            <span>⭐ Eres Profesor(a) Jefe de {currentCourseName} — Acceso y control total a todas las asignaturas</span>
          </div>
        )}
        {!isCurrentCourseHomeroom && !isAdmin && allowedSubjects.length > 0 && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '0.45rem 0.9rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700 }}>
            <BookOpen size={16} color="#2563eb" />
            <span>Docente de Asignatura — Visualizando únicamente tu(s) asignatura(s) asignada(s) en {currentCourseName}</span>
          </div>
        )}
        {isAdmin && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#f8fafc', color: '#334155', border: '1px solid #cbd5e1', padding: '0.45rem 0.9rem', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 700 }}>
            <span>🛡️ Modo Administrador / UTP — Acceso completo a todos los cursos y asignaturas</span>
          </div>
        )}
      </div>

      {/* AVISO SI EL DOCENTE NO TIENE NINGÚN CURSO ASIGNADO */}
      {allowedLevels.length === 0 && !isAdmin ? (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '2.5rem', textAlign: 'center', margin: '1.5rem 0' }}>
          <AlertTriangle size={52} color="#d97706" style={{ margin: '0 auto 1rem' }} />
          <h3 style={{ color: '#92400e', marginBottom: '0.5rem', fontWeight: 700, fontSize: '1.2rem' }}>Sin cursos ni asignaturas asignadas</h3>
          <p style={{ color: '#b45309', maxWidth: '620px', margin: '0 auto', fontSize: '0.92rem', lineHeight: '1.6' }}>
            Tu perfil docente (<strong>{user?.name}</strong>) no registra asignaciones docentes vigentes ni jefaturas de curso en el sistema para este período académico. Solicita al Administrador o a UTP registrar tus asignaciones en el panel institucional (Configuración ➔ 6.4 Asignación Docente / 6.5 Profesor Jefe).
          </p>
        </div>
      ) : (
      <>
      {/* CONTROLES DE FILTROS Y ACCIONES */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center', background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Nivel / Curso</label>
          <select value={levelId} onChange={e => setLevelId(Number(e.target.value))} style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, background: '#ffffff', color: '#0f172a', cursor: 'pointer' }}>
            {allowedLevels.length === 0 ? (
              <option value="">-- Sin Cursos Asignados --</option>
            ) : (
              allowedLevels.map(l => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))
            )}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Asignatura</label>
          <select value={subjectId} onChange={e => setSubjectId(Number(e.target.value))} style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, background: '#ffffff', color: '#0f172a', cursor: 'pointer' }}>
            {allowedSubjects.length === 0 ? (
              <option value="">-- Sin Asignaturas Disponibles --</option>
            ) : (
              allowedSubjects.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))
            )}
          </select>
        </div>

        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Período</label>
          <select value={period} onChange={e => setPeriod(e.target.value)} style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, background: '#ffffff', color: '#0f172a' }}>
            <option value="1er Semestre">1er Semestre</option>
            <option value="2do Semestre">2do Semestre</option>
            <option value="Anual">Vista Anual Consolidada (1° y 2° Sem)</option>
          </select>
        </div>

        {/* SELECTOR DE ESCALA DE NOTAS (DECIMAL 1,0-7,0 VS ENTERA 10-70) */}
        {!isConceptual ? (
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', display: 'block', textTransform: 'uppercase' }}>Escala de Notas</label>
            <select
              value={gradeScaleMode}
              onChange={e => setGradeScaleMode(e.target.value as any)}
              style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, background: '#ffffff', color: '#4f46e5', cursor: 'pointer' }}
            >
              <option value="decimal">Escala Decimal (1,0 - 7,0)</option>
              <option value="entera">Escala Entera (10 - 70)</option>
            </select>
          </div>
        ) : (
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#166534', display: 'block', textTransform: 'uppercase' }}>Escala de Calificación</label>
            <div style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #86efac', fontWeight: 800, background: '#f0fdf4', color: '#166534', fontSize: '0.85rem' }}>
              Conceptos (MB, B, S, I)
            </div>
          </div>
        )}

        <button
          onClick={() => setShowReorderModal(true)}
          disabled={isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 700, fontSize: '0.85rem', cursor: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer', opacity: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1, marginTop: 'auto' }}
          title="Modificar manualmente el número de lista u orden alfabético A-Z"
        >
          <ArrowUpDown size={16} color="#4f46e5" /> Reordenar Lista N°
        </button>

        <button
          onClick={handleAddColumn}
          disabled={isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontWeight: 700, fontSize: '0.85rem', cursor: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer', opacity: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1, marginTop: 'auto' }}
        >
          <Plus size={16} /> + Evaluación
        </button>

        {!isConceptual && (
          <button
            onClick={handleAddCumulativeColumn}
            disabled={isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.85rem',
              cursor: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer',
              opacity: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1,
              marginTop: 'auto',
              boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)'
            }}
            title="Crear una evaluación que calcula el promedio de N sub-notas con nombre propio"
          >
            <BarChart2 size={16} /> + Nota Acumulativa
          </button>
        )}

        {isConceptual && (
          <button
            onClick={handlePrefillPredominantConcepts}
            disabled={isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: '1px solid #86efac',
              background: '#f0fdf4',
              color: '#166534',
              fontWeight: 800,
              fontSize: '0.85rem',
              cursor: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer',
              opacity: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1,
              marginTop: 'auto',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
            }}
            title="Sugerir y pre-rellenar el concepto predominante (MB, B, S, I) según las evaluaciones existentes para los alumnos sin promedio asignado"
          >
            <Star size={16} color="#16a34a" /> Rellenar Conceptos Predominantes
          </button>
        )}

        <button
          onClick={() => {
            setPastedRawText('');
            setShowPasteModal(true);
          }}
          disabled={isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0 || evalColumns.length === 0}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.55rem 1rem',
            borderRadius: '8px',
            border: '1px solid #c7d2fe',
            background: '#eef2ff',
            color: '#4338ca',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0 || evalColumns.length === 0) ? 'not-allowed' : 'pointer',
            opacity: (isLocked || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0 || evalColumns.length === 0) ? 0.6 : 1,
            marginTop: 'auto',
            boxShadow: '0 1px 2px rgba(67, 56, 202, 0.1)'
          }}
          title="Copiar una o varias columnas de notas en Excel y pegarlas aquí directamente"
        >
          <FileSpreadsheet size={16} color="#4338ca" /> Pegar desde Excel
        </button>

        <button
          onClick={handleSaveAllGrades}
          disabled={isLocked || savingAll || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.55rem 1.25rem',
            borderRadius: '8px',
            border: 'none',
            background: '#16a34a',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: (isLocked || savingAll || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer',
            opacity: (isLocked || savingAll || isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1,
            marginTop: 'auto',
            boxShadow: '0 2px 4px rgba(22, 163, 74, 0.3)'
          }}
          title="Guardar todas las calificaciones ingresadas en la base de datos"
        >
          <Save size={16} /> {savingAll ? 'Guardando...' : 'Guardar Calificaciones'}
        </button>

        <button
          onClick={() => setShowPrintModal(true)}
          disabled={isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 1rem', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#ffffff', fontWeight: 700, fontSize: '0.85rem', cursor: (isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 'not-allowed' : 'pointer', opacity: (isParvulariaCourse(currentCourseName) || allowedSubjects.length === 0) ? 0.6 : 1, marginTop: 'auto' }}
        >
          <Printer size={16} /> Imprimir Informes
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {isLocked ? (
            <span style={{ color: '#ef4444', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', background: '#fee2e2', padding: '0.3rem 0.75rem', borderRadius: '9999px', fontSize: '0.8rem' }}>
              <Lock size={15} /> Semestre Cerrado
            </span>
          ) : (
            <span style={{ color: '#15803d', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', background: '#dcfce7', padding: '0.3rem 0.75rem', borderRadius: '9999px', fontSize: '0.8rem' }}>
              <Unlock size={15} /> Edición Habilitada
            </span>
          )}
        </div>
      </div>

      {/* BANNER DE CIERRE SEMESTRAL / BLOQUEO ACTIVO */}
      {isLocked && (
        <div style={{ background: '#fef2f2', border: '1.5px solid #fca5a5', borderRadius: '10px', padding: '0.75rem 1.25rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '10px', color: '#991b1b', fontWeight: 700, fontSize: '0.86rem' }}>
          <Lock size={18} color="#dc2626" />
          <span>
            <strong>Planilla Cerrada para Edición ({currentCourseName} — {currentSubjectName} — {period}):</strong> El bloqueo de notas por semestre o curso se encuentra activo. Para habilitar el ingreso de calificaciones, un Administrador puede desbloquearlo en <em>Configuración ➔ 6.8 Cierre Semestral</em>.
          </span>
        </div>
      )}

      {/* BANNER INFORMATIVO PARA ASIGNATURA CONCEPTUAL (RELIGIÓN / ORIENTACIÓN) */}
      {isConceptual && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '0.75rem 1.25rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#166534', fontWeight: 700 }}>
            <span style={{ fontSize: '1.1rem' }}>📖</span>
            <span>
              <strong>Asignatura Conceptual ({currentSubjectName}):</strong> Conforme al Decreto 67 y Decreto 924 del MINEDUC, las evaluaciones y el promedio final se expresan en conceptos (<strong>MB</strong>, <strong>B</strong>, <strong>S</strong>, <strong>I</strong>). El promedio se debe rellenar de forma manual y no altera el promedio numérico general del estudiante.
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '0.15rem 0.5rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>MB: Muy Bueno</span>
            <span style={{ background: '#dbeafe', color: '#1e40af', border: '1px solid #93c5fd', padding: '0.15rem 0.5rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>B: Bueno</span>
            <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '0.15rem 0.5rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>S: Suficiente</span>
            <span style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', padding: '0.15rem 0.5rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>I: Insuficiente</span>
          </div>
        </div>
      )}

      {/* KPI RESUMEN DE PROMEDIOS DEL CURSO EN ESTA ASIGNATURA */}
      {!isParvulariaCourse(currentCourseName) && allowedSubjects.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1.25rem'
        }}>
          {/* Promedio 1° Semestre */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Promedio 1° Semestre</div>
              <div style={{
                fontSize: '1.45rem',
                fontWeight: 900,
                color: courseAverages.avgS1 ? (courseAverages.avgS1 < 4.0 ? '#dc2626' : '#2563eb') : '#94a3b8',
                lineHeight: 1.2,
                marginTop: '2px'
              }}>
                {formatGradeValue(courseAverages.avgS1)}
              </div>
            </div>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={20} />
            </div>
          </div>

          {/* Promedio 2° Semestre */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Promedio 2° Semestre</div>
              <div style={{
                fontSize: '1.45rem',
                fontWeight: 900,
                color: courseAverages.avgS2 ? (courseAverages.avgS2 < 4.0 ? '#dc2626' : '#059669') : '#94a3b8',
                lineHeight: 1.2,
                marginTop: '2px'
              }}>
                {formatGradeValue(courseAverages.avgS2)}
              </div>
            </div>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={20} />
            </div>
          </div>

          {/* Promedio Anual del Curso ⭐ */}
          <div style={{
            background: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%)',
            border: '1px solid #d8b4fe',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 2px 6px rgba(126, 34, 206, 0.08)'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#7c3aed', fontWeight: 800, textTransform: 'uppercase' }}>⭐ Promedio Anual Curso</div>
              <div style={{
                fontSize: '1.55rem',
                fontWeight: 900,
                color: courseAverages.avgAnual ? (courseAverages.avgAnual < 4.0 ? '#dc2626' : '#6b21a8') : '#94a3b8',
                lineHeight: 1.2,
                marginTop: '2px'
              }}>
                {formatGradeValue(courseAverages.avgAnual)}
              </div>
            </div>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#ffffff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #e9d5ff' }}>
              <Award size={22} />
            </div>
          </div>

          {/* Alumnos Evaluados y Rendimiento */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Estado de Alumnos</div>
            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#16a34a', background: '#dcfce7', padding: '2px 7px', borderRadius: '6px' }}>
                ✓ {courseAverages.passedCount} aprobados
              </span>
              {courseAverages.atRiskCount > 0 && (
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#dc2626', background: '#fee2e2', padding: '2px 7px', borderRadius: '6px' }}>
                  ⚠ {courseAverages.atRiskCount} en riesgo
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PLANILLA DE CALIFICACIONES (SIEMPRE ORDENADA STRICTAMENTE POR N° DE LISTA) */}
      {isParvulariaCourse(currentCourseName) ? (
        <div style={{ background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: '12px', padding: '2.5rem', textAlign: 'center', margin: '1.5rem 0' }}>
          <AlertTriangle size={52} color="#d97706" style={{ margin: '0 auto 1rem' }} />
          <h3 style={{ color: '#92400e', marginBottom: '0.5rem', fontWeight: 800, fontSize: '1.25rem' }}>
            Educación Parvularia ({currentCourseName})
          </h3>
          <p style={{ color: '#b45309', maxWidth: '640px', margin: '0 auto', fontSize: '0.95rem', lineHeight: '1.6' }}>
            Conforme a la normativa MINEDUC y las <strong>Bases Curriculares de la Educación Parvularia (BCEP)</strong>, los niveles de Pre-Kínder y Kínder no contemplan asignaturas tradicionales ni calificaciones numéricas (escala 1.0 a 7.0). Su evaluación es formativa y cualitativa a través de informes al hogar.
          </p>
        </div>
      ) : allowedSubjects.length === 0 ? (
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '2.5rem', textAlign: 'center', margin: '1.5rem 0' }}>
          <p style={{ color: '#64748b', fontWeight: 700, fontSize: '1rem', margin: 0 }}>
            No hay asignaturas disponibles para visualizar en este curso.
          </p>
        </div>
      ) : (
      <div ref={tableContainerRef} className="table-responsive-wrapper" style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
        <table className="grades-table-mobile" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              <th style={{ width: '45px', padding: '0.8rem 0.5rem', textAlign: 'center' }}>N°</th>
              <th style={{ width: '105px', padding: '0.8rem 0.5rem', textAlign: 'center', minWidth: '95px' }}>N° Matrícula</th>
              <th style={{ padding: '0.8rem 1rem', textAlign: 'left', minWidth: '220px' }}>Estudiante</th>
              {period === '2do Semestre' && (
                <th style={{ textAlign: 'center', background: '#f1f5f9', color: '#334155', fontWeight: 800, padding: '0.8rem 0.65rem', borderLeft: '2px solid #cbd5e1', borderRight: '2px solid #cbd5e1' }} title="Promedio obtenido en 1er Semestre (Referencial)">
                  PROM. 1° SEM
                </th>
              )}
              {evalColumns.map(col => {
                const isCumulative = col.is_cumulative || col.title?.toLowerCase().includes('acumulativ') || cumulativeColumnsMap[col.id]?.isCumulative;

                return (
                  <th
                    key={col.id}
                    style={{
                      textAlign: 'center',
                      padding: '0.6rem 0.5rem',
                      position: 'relative',
                      background: isCumulative ? '#faf5ff' : 'transparent',
                      borderLeft: isCumulative ? '2px solid #e9d5ff' : 'none',
                      borderRight: isCumulative ? '2px solid #e9d5ff' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem', color: isCumulative ? '#6b21a8' : '#0f172a', fontWeight: 800 }}
                      >
                        <span onClick={() => !isLocked && handleRenameColumn(col)} style={{ cursor: isLocked ? 'default' : 'pointer' }} title={isLocked ? col.title : 'Renombrar evaluación'}>{col.title}</span>
                        {!isLocked && (
                          <>
                            <span onClick={() => handleBulkFillColumn(col)} style={{ cursor: 'pointer', display: 'inline-flex' }} title="⚡ Asignación Masiva / Nota Base">
                              <Zap size={13} color="#f59e0b" />
                            </span>
                            <span onClick={() => handleRenameColumn(col)} style={{ cursor: 'pointer', display: 'inline-flex', marginLeft: '2px' }} title="Renombrar evaluación">
                              <Edit2 size={13} color={isCumulative ? '#9333ea' : '#4f46e5'} />
                            </span>
                            <span onClick={() => handleDeleteColumn(col)} style={{ cursor: 'pointer', display: 'inline-flex', marginLeft: '2px' }} title="Eliminar evaluación">
                              <Trash2 size={13} color="#ef4444" />
                            </span>
                          </>
                        )}
                      </div>

                      {isCumulative ? (
                        <button
                          onClick={() => setSelectedCumulativeCol(col)}
                          style={{
                            background: '#f3e8ff',
                            border: '1px solid #d8b4fe',
                            color: '#7e22ce',
                            borderRadius: '6px',
                            padding: '0.15rem 0.45rem',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            marginTop: '2px'
                          }}
                          title="Gestionar sub-notas acumulativas (Controles, Guías, etc.)"
                        >
                          <BarChart2 size={11} /> Sub-Notas
                        </button>
                      ) : null}
                    </div>
                  </th>
                );
              })}
              {period !== '2do Semestre' && (
                <th style={{ textAlign: 'center', background: isConceptual ? '#f0fdf4' : '#eff6ff', color: isConceptual ? '#166534' : '#1e40af', fontWeight: 800, padding: '0.8rem 0.75rem' }}>
                  {isConceptual ? 'PROM. 1° SEM (MANUAL)' : 'PROM. 1° SEM'}
                </th>
              )}
              <th style={{ textAlign: 'center', background: '#ecfdf5', color: '#047857', fontWeight: 800, padding: '0.8rem 0.75rem' }} title="Promedio 2do Semestre">
                PROM. 2° SEM
              </th>
              <th style={{ textAlign: 'center', background: '#faf5ff', color: '#6b21a8', fontWeight: 900, padding: '0.8rem 0.75rem', borderLeft: '2px solid #e9d5ff' }} title="Promedio Anual (Media oficial MINEDUC)">
                ⭐ PROM. ANUAL
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((s, idx) => {
              const retired = isStudentRetired(s);
              const retiredDate = getStudentWithdrawalDate(s);
              const p1 = getStudentSemester1Avg(s.id);
              const p2 = getStudentSemester2Avg(s.id);
              const pAnual = getStudentAnnualAvg(s.id);

              return (
                <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9', background: retired ? '#fef2f2' : 'transparent' }}>
                  <td style={{ textAlign: 'center', padding: '0.65rem 0.5rem', color: retired ? '#dc2626' : '#64748b', fontWeight: 700 }}>
                    {s.list_number || idx + 1}
                  </td>
                  <td style={{ textAlign: 'center', padding: '0.65rem 0.5rem', color: retired ? '#dc2626' : '#4f46e5', fontWeight: 700, fontSize: '0.8rem', textDecoration: retired ? 'line-through' : 'none' }}>
                    {s.enrollment_number || 'S/N'}
                  </td>
                  <td style={{ padding: '0.65rem 1rem', fontWeight: 700, color: retired ? '#dc2626' : '#0f172a', textTransform: 'uppercase' }}>
                    <span style={{ textDecoration: retired ? 'line-through' : 'none' }}>{s.full_name}</span>
                    {retired && (
                      <span style={{ marginLeft: '8px', fontSize: '0.7rem', color: '#991b1b', background: '#fee2e2', border: '1px solid #fca5a5', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700, textTransform: 'none' }}>
                        🔴 RETIRADO {retiredDate ? `(${retiredDate})` : ''}
                      </span>
                    )}
                  </td>
                  {period === '2do Semestre' && (() => {
                    const p1Raw = getStudentSemester1RawAvg(s.id);
                    const p1Border = !isConceptual && isNearRoundingThreshold(p1Raw);
                    const p1Title = !isConceptual && p1 !== null && p1Raw !== null
                      ? `Promedio 1er Semestre (Referencial) • Exacto: ${p1Raw.toFixed(2).replace('.', ',')} → Aprox. Decreto 67: ${formatGrade(p1, gradeScaleMode)}${p1Border ? ' (Caso borde .x4/.x5)' : ''}`
                      : 'Promedio obtenido en 1er Semestre (Referencial)';
                    return (
                      <td
                        style={{
                          textAlign: 'center',
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          color: isConceptual ? (p1 ? (p1 < 4.0 ? '#dc2626' : '#166534') : '#94a3b8') : (p1 ? (p1 < 4.0 ? '#dc2626' : '#1e40af') : '#94a3b8'),
                          background: isConceptual ? '#f0fdf4' : (p1Border ? '#fef9c3' : '#f8fafc'),
                          padding: '0.65rem 0.75rem',
                          borderLeft: '2px solid #e2e8f0',
                          borderRight: '2px solid #e2e8f0'
                        }}
                        title={p1Title}
                      >
                        {renderConceptOrGrade(p1, isConceptual)}
                      </td>
                    );
                  })()}
                  {evalColumns.map((col, cIdx) => {
                    const isCumulative = col.is_cumulative || col.title?.toLowerCase().includes('acumulativ') || cumulativeColumnsMap[col.id]?.isCumulative;
                    const key = `${s.id}_${col.id}`;
                    const rawVal = gradesMap[key];
                    const formattedVal = formatCellValue(rawVal);
                    const isEditingThis = editingCell?.key === key;
                    const displayVal = isEditingThis ? editingCell.text : formattedVal;
                    const numForColor = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal));
                    const isRed = !isConceptual && !isNaN(numForColor) && numForColor > 0 && numForColor < 4.0;
                    const conceptBadge = isConceptual && formattedVal ? getConceptBadgeStyle(formattedVal) : null;

                    return (
                      <td
                        key={col.id}
                        style={{
                          textAlign: 'center',
                          padding: '0.4rem',
                          background: isCumulative ? '#faf5ff' : 'transparent',
                          borderLeft: isCumulative ? '1px solid #f3e8ff' : 'none',
                          borderRight: isCumulative ? '1px solid #f3e8ff' : 'none'
                        }}
                      >
                        <div style={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
                          <input
                            id={`grade-input-${idx}-${cIdx}`}
                            data-col-id={col.id}
                            type="text"
                            disabled={isLocked || retired}
                            value={displayVal}
                            onChange={e => handleGradeChange(s.id, col.id, e.target.value)}
                            onPaste={e => handleCellPaste(e, idx, cIdx)}
                            onBlur={() => handleSaveGrade(s.id, col.id)}
                            onKeyDown={e => handleKeyDown(e, idx, cIdx, s.id, col.id)}
                            onFocus={e => {
                              if (!retired) {
                                setEditingCell({ key, text: formattedVal, freshFocus: true });
                                e.target.select();
                                setTimeout(() => { try { e.target.select(); } catch (_) {} }, 0);
                              }
                            }}
                            onMouseUp={e => {
                              if (!retired && editingCell?.key === key && editingCell.freshFocus) {
                                e.preventDefault();
                                try { e.currentTarget.select(); } catch (_) {}
                              }
                            }}
                            placeholder={isConceptual ? 'MB/B/S/I' : '-'}
                            title={retired ? `Estudiante retirado ${retiredDate ? `(${retiredDate})` : ''}: No admite ingreso de calificaciones` : (isConceptual ? 'Ingresa concepto (MB, B, S, I)' : undefined)}
                            style={{
                              width: isConceptual ? '75px' : '65px',
                              textAlign: 'center',
                              fontWeight: 800,
                              color: retired ? '#94a3b8' : isConceptual ? (conceptBadge ? conceptBadge.color : '#0f172a') : (isRed ? '#ef4444' : formattedVal ? (isCumulative ? '#7e22ce' : '#2563eb') : '#0f172a'),
                              padding: '0.4rem',
                              borderRadius: '6px',
                              border: retired ? '1px dashed #cbd5e1' : isConceptual ? (conceptBadge && formattedVal ? `1.5px solid ${conceptBadge.border}` : '1px solid #cbd5e1') : (isCumulative ? '1px solid #d8b4fe' : '1px solid #cbd5e1'),
                              background: retired ? '#f1f5f9' : (isConceptual && conceptBadge && formattedVal ? conceptBadge.bg : '#ffffff'),
                              cursor: retired ? 'not-allowed' : 'text',
                              outline: 'none',
                              fontSize: isConceptual ? '0.9rem' : '0.95rem'
                            }}
                          />
                          {isCumulative && !retired && (
                            <button
                              onClick={() => setSelectedCumulativeCol(col)}
                              style={{
                                position: 'absolute',
                                right: '-8px',
                                top: '-6px',
                                background: '#7e22ce',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '50%',
                                width: '16px',
                                height: '16px',
                                fontSize: '0.6rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                padding: 0
                              }}
                              title="Abrir desglose de sub-notas acumulativas"
                            >
                              +
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                  {/* Promedio 1° Semestre (si no estamos en vista exclusiva de 2do Semestre) */}
                  {period !== '2do Semestre' && (
                    isConceptual && period === '1er Semestre' ? (() => {
                      const finalVal = gradesMap[`${s.id}_${finalColumnId}`];
                      const currentConcept = finalVal ? numberToConcept(finalVal) : '';
                      const badge = getConceptBadgeStyle(currentConcept);

                      return (
                        <td style={{ textAlign: 'center', background: '#f0fdf4', padding: '0.4rem 0.5rem' }}>
                          <select
                            value={currentConcept}
                            disabled={isLocked || retired}
                            onChange={async (e) => {
                              const newConcept = e.target.value;
                              const numVal = newConcept ? conceptToNumber(newConcept) : 0;
                              setGradesMap(prev => ({
                                ...prev,
                                [`${s.id}_${finalColumnId}`]: numVal
                              }));

                              if (!retired) {
                                try {
                                  await fetch('/api/grades', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`
                                    },
                                    body: JSON.stringify({
                                      studentId: s.id,
                                      gradeColumnId: finalColumnId,
                                      gradeValue: numVal,
                                      levelId,
                                      subjectId,
                                      courseName: currentCourseName,
                                      subjectName: currentSubjectName,
                                      academicYear,
                                      period: '1er Semestre'
                                    })
                                  });
                                  Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Promedio ${newConcept || 'eliminado'} guardado`, timer: 1000, showConfirmButton: false });
                                } catch (_) {}
                              }
                            }}
                            style={{
                              padding: '0.35rem 0.5rem',
                              borderRadius: '8px',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              border: `1.5px solid ${badge.border}`,
                              background: badge.bg,
                              color: badge.color,
                              cursor: retired ? 'not-allowed' : 'pointer',
                              outline: 'none',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                            }}
                            title="Promedio 1er Semestre conceptual llenado manualmente por el docente"
                          >
                            <option value="">- (Sin asignar)</option>
                            <option value="MB">MB (Muy Bueno)</option>
                            <option value="B">B (Bueno)</option>
                            <option value="S">S (Suficiente)</option>
                            <option value="I">I (Insuficiente)</option>
                          </select>
                        </td>
                      );
                    })() : (() => {
                      const p1Raw = getStudentSemester1RawAvg(s.id);
                      const p1Border = !isConceptual && isNearRoundingThreshold(p1Raw);
                      const p1Title = !isConceptual && p1 !== null && p1Raw !== null
                        ? `Promedio exacto 1° Sem: ${p1Raw.toFixed(2).replace('.', ',')} → Aprox. Decreto 67: ${formatGrade(p1, gradeScaleMode)}${p1Border ? ' (Caso borde .x4/.x5)' : ''}`
                        : undefined;
                      return (
                        <td
                          title={p1Title}
                          style={{
                            textAlign: 'center',
                            fontWeight: 800,
                            fontSize: '0.98rem',
                            color: isConceptual ? '#166534' : (p1 ? (p1 < 4.0 ? '#dc2626' : '#1d4ed8') : '#94a3b8'),
                            background: isConceptual ? '#f0fdf4' : (p1Border ? '#fef9c3' : '#eff6ff'),
                            padding: '0.65rem 0.75rem'
                          }}
                        >
                          {renderConceptOrGrade(p1, isConceptual)}
                        </td>
                      );
                    })()
                  )}

                  {/* Promedio 2° Semestre */}
                  {isConceptual && period === '2do Semestre' ? (() => {
                    const finalVal = gradesMap[`${s.id}_${finalColumnId}`];
                    const currentConcept = finalVal ? numberToConcept(finalVal) : '';
                    const badge = getConceptBadgeStyle(currentConcept);

                    return (
                      <td style={{ textAlign: 'center', background: '#f0fdf4', padding: '0.4rem 0.5rem' }}>
                        <select
                          value={currentConcept}
                          disabled={isLocked || retired}
                          onChange={async (e) => {
                            const newConcept = e.target.value;
                            const numVal = newConcept ? conceptToNumber(newConcept) : 0;
                            setGradesMap(prev => ({
                              ...prev,
                              [`${s.id}_${finalColumnId}`]: numVal
                            }));

                            if (!retired) {
                              try {
                                await fetch('/api/grades', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${token}`
                                  },
                                  body: JSON.stringify({
                                    studentId: s.id,
                                    gradeColumnId: finalColumnId,
                                    gradeValue: numVal,
                                    levelId,
                                    subjectId,
                                    courseName: currentCourseName,
                                    subjectName: currentSubjectName,
                                    academicYear,
                                    period: '2do Semestre'
                                  })
                                });
                                Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Promedio ${newConcept || 'eliminado'} guardado`, timer: 1000, showConfirmButton: false });
                              } catch (_) {}
                            }
                          }}
                          style={{
                            padding: '0.35rem 0.5rem',
                            borderRadius: '8px',
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            border: `1.5px solid ${badge.border}`,
                            background: badge.bg,
                            color: badge.color,
                            cursor: retired ? 'not-allowed' : 'pointer',
                            outline: 'none',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                          }}
                          title="Promedio 2do Semestre conceptual llenado manualmente por el docente"
                        >
                          <option value="">- (Sin asignar)</option>
                          <option value="MB">MB (Muy Bueno)</option>
                          <option value="B">B (Bueno)</option>
                          <option value="S">S (Suficiente)</option>
                          <option value="I">I (Insuficiente)</option>
                        </select>
                      </td>
                    );
                  })() : (() => {
                    const p2Raw = getStudentSemester2RawAvg(s.id);
                    const p2Border = !isConceptual && isNearRoundingThreshold(p2Raw);
                    const p2Title = !isConceptual && p2 !== null && p2Raw !== null
                      ? `Promedio exacto 2° Sem: ${p2Raw.toFixed(2).replace('.', ',')} → Aprox. Decreto 67: ${formatGrade(p2, gradeScaleMode)}${p2Border ? ' (Caso borde .x4/.x5)' : ''}`
                      : undefined;
                    return (
                      <td
                        title={p2Title}
                        style={{
                          textAlign: 'center',
                          fontWeight: 800,
                          fontSize: '0.98rem',
                          color: isConceptual ? '#166534' : (p2 ? (p2 < 4.0 ? '#dc2626' : '#047857') : '#94a3b8'),
                          background: isConceptual ? '#f0fdf4' : (p2Border ? '#fef9c3' : '#ecfdf5'),
                          padding: '0.65rem 0.75rem'
                        }}
                      >
                        {renderConceptOrGrade(p2, isConceptual)}
                      </td>
                    );
                  })()}

                  {/* Promedio Anual ⭐ */}
                  {(() => {
                    const pAnualRaw = getStudentAnnualRawAvg(s.id);
                    const pAnBorder = !isConceptual && isNearRoundingThreshold(pAnualRaw);
                    const pAnTitle = !isConceptual && pAnual !== null && pAnualRaw !== null
                      ? `Promedio exacto Anual: ${pAnualRaw.toFixed(2).replace('.', ',')} → Aprox. Decreto 67: ${formatGrade(pAnual, gradeScaleMode)}${pAnBorder ? ' (Caso borde .x4/.x5)' : ''}`
                      : undefined;
                    return (
                      <td
                        title={pAnTitle}
                        style={{
                          textAlign: 'center',
                          fontWeight: 900,
                          fontSize: '1.05rem',
                          color: isConceptual ? '#5b21b6' : (pAnual ? (pAnual < 4.0 ? '#dc2626' : '#6b21a8') : '#94a3b8'),
                          background: isConceptual ? '#f0fdf4' : (pAnBorder ? '#fef9c3' : '#faf5ff'),
                          padding: '0.65rem 0.75rem',
                          borderLeft: '2px solid #e9d5ff'
                        }}
                      >
                        {renderConceptOrGrade(pAnual, isConceptual)}
                      </td>
                    );
                  })()}
                </tr>
              );
            })}
          </tbody>
          <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 10, background: '#f8fafc', boxShadow: '0 -2px 6px rgba(0,0,0,0.06)' }}>
            <tr style={{ borderTop: '2px solid #cbd5e1', fontWeight: 800, fontSize: '0.85rem' }}>
              <td colSpan={3} style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                PROMEDIO DEL CURSO ({currentCourseName})
              </td>
              {period === '2do Semestre' && (
                <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 800, color: '#334155', background: '#f1f5f9' }}>
                  {renderConceptOrGrade(courseAverages.avgS1, isConceptual)}
                </td>
              )}
              {evalColumns.map(col => {
                const colAvg = calculateColumnAverage(col.id);
                return (
                  <td key={col.id} style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 800, color: colAvg ? (colAvg < 4.0 ? '#dc2626' : '#1e293b') : '#94a3b8' }}>
                    {renderConceptOrGrade(colAvg, isConceptual)}
                  </td>
                );
              })}
              {period !== '2do Semestre' && (
                <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 800, color: '#1d4ed8', background: '#eff6ff' }}>
                  {renderConceptOrGrade(courseAverages.avgS1, isConceptual)}
                </td>
              )}
              <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 800, color: '#047857', background: '#ecfdf5' }}>
                {renderConceptOrGrade(courseAverages.avgS2, isConceptual)}
              </td>
              <td style={{ textAlign: 'center', padding: '0.75rem 0.5rem', fontWeight: 900, color: '#6b21a8', background: '#faf5ff' }}>
                {renderConceptOrGrade(courseAverages.avgAnual, isConceptual)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      )}

      {/* MODAL PARA REORDENAR LA LISTA DE ESTUDIANTES */}
      {showReorderModal && (
        <ReorderStudentsModal
          students={students}
          token={token}
          onClose={() => setShowReorderModal(false)}
          onSuccess={(updated) => {
            if (Array.isArray(updated) && updated.length > 0) {
              setStudents(sortStudentsByListNumber(updated));
            }
          }}
        />
      )}

      {/* MODAL DE IMPRESIÓN DE INFORMES DE NOTAS */}
      {showPrintModal && (
        <PrintGradeReportModal
          courseName={currentCourseName || 'Curso'}
          academicYear={academicYear}
          period={period}
          initialScaleMode={gradeScaleMode}
          homeroomTeacher={printCourseOverview?.homeroomTeacher || (printCourseOverview as any)?.profesorJefe || (students.find((s: any) => s.profesor_jefe && s.profesor_jefe !== 'Sin Asignar')?.profesor_jefe) || undefined}
          onClose={() => setShowPrintModal(false)}
          students={students.map((s, idx) => {
            const overviewSt = printCourseOverview?.students?.find((os: any) => String(os.id) === String(s.id) || (s.run && os.run === s.run));
            const stHomeroom = (s as any).profesor_jefe || (overviewSt as any)?.homeroomTeacher || (overviewSt as any)?.profesor_jefe || printCourseOverview?.homeroomTeacher;

            const isCurrConcept = isConceptual || isConceptualSubject(currentSubjectName);
            const nVals: Record<string, number | string> = {};
            evalColumns.slice(0, 10).forEach((col, cIdx) => {
              const val = gradesMap[`${s.id}_${col.id}`];
              if (val !== undefined && val > 0) {
                nVals[`n${cIdx + 1}`] = isCurrConcept ? numberToConcept(val) : roundGrade(val);
              } else {
                nVals[`n${cIdx + 1}`] = '-';
              }
            });

            // Desglose limpio para 1er y 2do semestre del sujeto activo en pantalla (excluyendo columnas FINAL de promedio manual)
            const s1NVals: Record<string, number | string> = {};
            const cleanS1Cols = s1Columns.filter(c => !c.id.includes('FINAL') && c.title.toLowerCase().trim() !== 'promedio');
            cleanS1Cols.slice(0, 10).forEach((col, cIdx) => {
              const val = gradesMap[`${s.id}_${col.id}`];
              s1NVals[`n${cIdx + 1}`] = (val !== undefined && val > 0)
                ? (isCurrConcept ? numberToConcept(val) : roundGrade(val))
                : '-';
            });

            const s2NVals: Record<string, number | string> = {};
            const cleanS2Cols = s2Columns.filter(c => !c.id.includes('FINAL') && c.title.toLowerCase().trim() !== 'promedio');
            cleanS2Cols.slice(0, 10).forEach((col, cIdx) => {
              const val = gradesMap[`${s.id}_${col.id}`];
              s2NVals[`n${cIdx + 1}`] = (val !== undefined && val > 0)
                ? (isCurrConcept ? numberToConcept(val) : roundGrade(val))
                : '-';
            });

            let azulCount = 0;
            let rojaCount = 0;
            evalColumns.forEach(col => {
              const val = gradesMap[`${s.id}_${col.id}`];
              if (val && val > 0) {
                if (val >= 4.0) azulCount++;
                else rojaCount++;
              }
            });

            const p1 = getStudentSemester1Avg(s.id);
            const p2 = getStudentSemester2Avg(s.id);
            const pAnual = getStudentAnnualAvg(s.id);

            const currentPeriodAvg = period === '1er Semestre'
              ? p1
              : period === '2do Semestre'
              ? p2
              : pAnual;

            const activeAvg = currentPeriodAvg !== null && currentPeriodAvg !== undefined && !isNaN(currentPeriodAvg) && currentPeriodAvg > 0
              ? (isCurrConcept ? numberToConcept(currentPeriodAvg) : roundGrade(currentPeriodAvg))
              : '-';

            // Recalcular promedios generales cuando existen ediciones locales en pantalla que aún no se reflejan en printCourseOverview
            let dynPromSem1 = (overviewSt as any)?.promedioSem1 ?? (!isCurrConcept && p1 !== null ? p1 : undefined);
            let dynPromSem2 = (overviewSt as any)?.promedioSem2 ?? (!isCurrConcept && p2 !== null ? p2 : undefined);
            let dynPromGeneral = overviewSt?.promedioGeneral ?? (isCurrConcept ? 0 : activeAvg);

            if (!isCurrConcept && overviewSt?.subjectGrades) {
              const recalcGeneral = (targetP: '1er Semestre' | '2do Semestre' | 'Anual'): number | null => {
                const subAvgs: number[] = [];
                Object.entries(overviewSt.subjectGrades).forEach(([sbKey, sbPerf]: [string, any]) => {
                  if (sbPerf?.isConceptual || isConceptualSubject(sbKey)) return;
                  if (normalizeStr(sbKey) === normalizeStr(currentSubjectName)) {
                    const localVal = targetP === '1er Semestre' ? p1 : (targetP === '2do Semestre' ? p2 : pAnual);
                    if (localVal !== null && localVal > 0) subAvgs.push(roundGrade(localVal));
                  } else {
                    const rawSub = targetP === '1er Semestre'
                      ? (sbPerf?.sem1?.numericAverage ?? sbPerf?.sem1?.average)
                      : (targetP === '2do Semestre'
                          ? (sbPerf?.sem2?.numericAverage ?? sbPerf?.sem2?.average)
                          : (sbPerf?.annualAverage !== '-' ? sbPerf?.annualAverage : sbPerf?.average));
                    const nVal = normalizeGradeNumber(rawSub);
                    if (nVal !== null && nVal > 0) subAvgs.push(roundGrade(nVal));
                  }
                });
                return calculateAverage(subAvgs);
              };
              const rS1 = recalcGeneral('1er Semestre');
              const rS2 = recalcGeneral('2do Semestre');
              if (rS1 !== null) dynPromSem1 = rS1;
              if (rS2 !== null) dynPromSem2 = rS2;
              const targetMode = period === '2do Semestre' ? '2do Semestre' : (period === '1er Semestre' ? '1er Semestre' : 'Anual');
              const rGen = recalcGeneral(targetMode);
              if (rGen !== null) dynPromGeneral = rGen;
            }

            return {
              id: s.id,
              listNumber: s.list_number || idx + 1,
              fullName: s.full_name,
              run: s.run || '',
              course: currentCourseName || 'Curso',
              promedioGeneral: dynPromGeneral,
              promedioSem1: dynPromSem1,
              promedioSem2: dynPromSem2,
              azules: overviewSt?.azules ?? azulCount,
              rojas: overviewSt?.rojas ?? rojaCount,
              homeroomTeacher: stHomeroom && stHomeroom !== 'Sin Asignar' ? stHomeroom : undefined,
              subjectGrades: (allowedSubjects.length > 0 ? allowedSubjects : allSubjects).map(sub => {
                const isSubConcept = isConceptualSubject(sub.name);
                const perf = overviewSt?.subjectGrades?.[sub.name] ||
                  (overviewSt?.subjectGrades ? Object.entries(overviewSt.subjectGrades).find(([k]) => normalizeStr(k) === normalizeStr(sub.name))?.[1] as any : null);
                if (sub.id === subjectId) {
                  const s1EffectiveAvg = isCurrConcept
                    ? (p1 !== null ? numberToConcept(p1) : (perf?.sem1?.average ? (typeof perf.sem1.average === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.sem1.average.toUpperCase()) ? perf.sem1.average.toUpperCase() : numberToConcept(perf.sem1.average)) : '-'))
                    : (p1 !== null ? roundGrade(p1) : (perf?.sem1?.average || '-'));
                  const s2EffectiveAvg = isCurrConcept
                    ? (p2 !== null ? numberToConcept(p2) : (perf?.sem2?.average ? (typeof perf.sem2.average === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.sem2.average.toUpperCase()) ? perf.sem2.average.toUpperCase() : numberToConcept(perf.sem2.average)) : '-'))
                    : (p2 !== null ? roundGrade(p2) : (perf?.sem2?.average || '-'));
                  const annEffectiveAvg = isCurrConcept
                    ? (pAnual !== null ? numberToConcept(pAnual) : (perf?.annualAverage ? (typeof perf.annualAverage === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.annualAverage.toUpperCase()) ? perf.annualAverage.toUpperCase() : numberToConcept(perf.annualAverage)) : activeAvg))
                    : (pAnual !== null ? roundGrade(pAnual) : (perf?.annualAverage || activeAvg));

                  return {
                    name: sub.name,
                    isConceptual: isCurrConcept,
                    ...nVals,
                    average: activeAvg,
                    annualAverage: annEffectiveAvg,
                    sem1: {
                      ...(perf?.sem1 || {}),
                      ...s1NVals,
                      average: s1EffectiveAvg
                    },
                    sem2: {
                      ...(perf?.sem2 || {}),
                      ...s2NVals,
                      average: s2EffectiveAvg
                    }
                  };
                }
                if (perf && Array.isArray(perf.grades)) {
                  const subNVals: Record<string, number | string> = {};
                  for (let i = 1; i <= 10; i++) {
                    const gradeItem = perf.grades[i - 1];
                    const rawVal = gradeItem ? gradeItem.value : '-';
                    subNVals[`n${i}`] = isSubConcept ? (gradeItem?.concept || (rawVal !== '-' ? numberToConcept(rawVal) : '-')) : rawVal;
                  }
                  const effAvg = isSubConcept
                    ? (perf.conceptAverage || (typeof perf.average === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.average.toUpperCase()) ? perf.average.toUpperCase() : numberToConcept(perf.average)))
                    : (perf.average || '-');
                  const effAnnAvg = isSubConcept
                    ? (typeof perf.annualAverage === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.annualAverage.toUpperCase()) ? perf.annualAverage.toUpperCase() : numberToConcept(perf.annualAverage || effAvg))
                    : (perf.annualAverage || perf.average || '-');

                  const sem1Sub = perf?.sem1 ? {
                    ...perf.sem1,
                    average: isSubConcept ? (typeof perf.sem1.average === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.sem1.average.toUpperCase()) ? perf.sem1.average.toUpperCase() : numberToConcept(perf.sem1.average)) : perf.sem1.average
                  } : undefined;
                  if (sem1Sub && isSubConcept) {
                    for (let i = 1; i <= 10; i++) {
                      const sVal = (sem1Sub as any)[`n${i}`];
                      if (sVal !== undefined && sVal !== '-') (sem1Sub as any)[`n${i}`] = numberToConcept(sVal);
                    }
                  }

                  const sem2Sub = perf?.sem2 ? {
                    ...perf.sem2,
                    average: isSubConcept ? (typeof perf.sem2.average === 'string' && ['MB', 'B', 'S', 'I'].includes(perf.sem2.average.toUpperCase()) ? perf.sem2.average.toUpperCase() : numberToConcept(perf.sem2.average)) : perf.sem2.average
                  } : undefined;
                  if (sem2Sub && isSubConcept) {
                    for (let i = 1; i <= 10; i++) {
                      const sVal = (sem2Sub as any)[`n${i}`];
                      if (sVal !== undefined && sVal !== '-') (sem2Sub as any)[`n${i}`] = numberToConcept(sVal);
                    }
                  }

                  return {
                    name: sub.name,
                    isConceptual: isSubConcept,
                    ...subNVals,
                    average: effAvg,
                    annualAverage: effAnnAvg,
                    sem1: sem1Sub,
                    sem2: sem2Sub
                  };
                }
                return {
                  name: sub.name,
                  isConceptual: isSubConcept,
                  n1: '-', n2: '-', n3: '-', n4: '-', n5: '-', n6: '-', n7: '-', n8: '-', n9: '-', n10: '-',
                  average: '-',
                  annualAverage: '-',
                  sem1: perf?.sem1,
                  sem2: perf?.sem2
                };
              })
            };
          })}
        />
      )}

      {/* MODAL DE NOTAS ACUMULATIVAS */}
      {selectedCumulativeCol && (
        <CumulativeGradesModal
          token={token}
          gradeColumnId={selectedCumulativeCol.id}
          columnTitle={selectedCumulativeCol.title}
          courseName={currentCourseName || 'Curso'}
          subjectName={(allowedSubjects.find(s => s.id === subjectId) || allSubjects.find(s => s.id === subjectId))?.name || 'Asignatura'}
          levelId={levelId}
          subjectId={subjectId}
          academicYear={academicYear}
          period={period}
          students={students}
          isLocked={isLocked}
          onClose={() => setSelectedCumulativeCol(null)}
          onSaved={(calculatedAverages, subCount) => {
            const updatedMap = { ...gradesMap };
            Object.entries(calculatedAverages).forEach(([studentId, avgVal]) => {
              updatedMap[`${studentId}_${selectedCumulativeCol.id}`] = avgVal;
            });
            setGradesMap(updatedMap);
            setCumulativeColumnsMap(prev => ({
              ...prev,
              [selectedCumulativeCol.id]: { isCumulative: true, count: subCount }
            }));
          }}
        />
      )}

      {/* MODAL ASISTENTE PARA PEGAR DESDE EXCEL */}
      {showPasteModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          zIndex: 5000,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '1.25rem'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
            border: '1px solid #cbd5e1',
            overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              background: '#4338ca',
              color: '#ffffff',
              padding: '1rem 1.5rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileSpreadsheet size={20} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Asistente para Pegar desde Excel
                </h3>
              </div>
              <button
                onClick={() => setShowPasteModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#166534' }}>
                💡 <strong>Instrucciones sencillas:</strong>
                <ol style={{ margin: '0.4rem 0 0 1.25rem', padding: 0 }}>
                  <li>Selecciona la columna de notas en tu archivo Excel o Google Sheets y presiona <code>Ctrl + C</code> (Copiar).</li>
                  <li>Pega el contenido aquí abajo con <code>Ctrl + V</code>.</li>
                  <li>El sistema asignará automáticamente cada nota según el orden de lista de los estudiantes.</li>
                </ol>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                  ¿A qué columna deseas asignar las notas pegadas?:
                </label>
                <select
                  value={pasteTargetColId}
                  onChange={e => setPasteTargetColId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    color: '#4338ca',
                    background: '#f8fafc'
                  }}
                >
                  <option value="all">Todas las columnas consecutivas (si copiaste varias columnas)</option>
                  {evalColumns.map(col => (
                    <option key={col.id} value={col.id}>
                      {col.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                  Pega aquí las notas copiadas de Excel (Ctrl + V):
                </label>
                <textarea
                  value={pastedRawText}
                  onChange={e => setPastedRawText(e.target.value)}
                  placeholder={isConceptual ? `Ejemplo:\nMB\nB\nS\nI` : `Ejemplo:\n6.5\n5.0\n7.0\n4.2`}
                  rows={6}
                  style={{
                    width: '100%',
                    padding: '0.65rem',
                    borderRadius: '8px',
                    border: '1.5px solid #a5b4fc',
                    fontFamily: 'monospace',
                    fontSize: '0.9rem',
                    boxSizing: 'border-box',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Previsualización en tiempo real */}
              {pastedRawText.trim() && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#4338ca', marginBottom: '0.5rem' }}>
                    Previsualización de Asignación:
                  </div>
                  <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', color: '#64748b' }}>
                          <th style={{ padding: '4px 8px', textAlign: 'center', width: '35px' }}>N°</th>
                          <th style={{ padding: '4px 8px', textAlign: 'left' }}>Estudiante</th>
                          <th style={{ padding: '4px 8px', textAlign: 'center', width: '90px' }}>Nota Leída</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pastedRawText.split(/\r\n|\n|\r/).filter(l => l.trim().length > 0).slice(0, 15).map((line, lIdx) => {
                          const st = students[lIdx];
                          const parts = line.split('\t');
                          const gradeVal = parseRawGrade(parts[parts.length - 1]) || parseRawGrade(parts[0]);
                          return (
                            <tr key={lIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={{ textAlign: 'center', padding: '3px 6px', fontWeight: 700, color: '#64748b' }}>
                                {st?.list_number || lIdx + 1}
                              </td>
                              <td style={{ padding: '3px 6px', color: st ? (isStudentRetired(st) ? '#dc2626' : '#1e293b') : '#94a3b8' }}>
                                {st ? st.full_name : `Fila adicional ${lIdx + 1}`}
                                {st && isStudentRetired(st) ? ' (Retirado - Se omitirá)' : ''}
                              </td>
                              <td style={{ textAlign: 'center', padding: '3px 6px', fontWeight: 800, color: isConceptual ? '#1e40af' : (gradeVal >= 4 ? '#16a34a' : gradeVal > 0 ? '#ef4444' : '#94a3b8') }}>
                                {gradeVal > 0 ? (isConceptual ? numberToConcept(gradeVal) : gradeVal.toFixed(1).replace('.', ',')) : 'Inválida'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{
              background: '#f8fafc',
              padding: '0.85rem 1.5rem',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem'
            }}>
              <button
                onClick={() => setShowPasteModal(false)}
                className="btn btn-secondary"
                style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleApplyPastedModalText}
                disabled={!pastedRawText.trim()}
                className="btn btn-primary"
                style={{ padding: '0.45rem 1.25rem', fontSize: '0.85rem', fontWeight: 800 }}
              >
                <Sparkles size={15} /> Aplicar Notas a la Planilla
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};

export default GradesSheet;
