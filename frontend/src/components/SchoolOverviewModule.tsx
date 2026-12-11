import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Users,
  CheckCircle2,
  XCircle,
  UserMinus,
  AlertTriangle,
  TrendingUp,
  BookOpen,
  RefreshCw,
  Printer,
  Download,
  Search,
  FileText,
  BarChart3,
  Clock,
  Award,
  ChevronRight,
  Eye,
  X,
  GraduationCap,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { roundGrade } from '../utils/gradeCalculations';
import { FinalActaModal } from './FinalActaModal';
import { PrintConfigToolbar } from './PrintConfigToolbar';
import { usePrintConfig, getPaperDimensionsCss, getMarginCss } from '../utils/printSettings';

export type StudentSituation = 'PROMOVIDO' | 'REPROBADO' | 'RETIRADO' | 'SIN_EVALUACION';

interface SchoolTotals {
  year: number;
  period: string;
  matriculaInicial: number;
  matriculaVigente: number;
  hombres: number;
  mujeres: number;
  retirados: number;
  retiradosPct: number;
  retiradosM: number;
  retiradosF: number;
  promovidos: number;
  promovidosPctVigentes: number;
  promovidosPctMatricula: number;
  promovidosM: number;
  promovidosF: number;
  promovidosArt11: number;
  promovidosParvularia: number;
  egresados4Medio: number;
  reprobados: number;
  reprobadosPctVigentes: number;
  reprobadosM: number;
  reprobadosF: number;
  repRendimiento: number;
  repInasistencia: number;
  repAmbas: number;
  sinEvaluacion: number;
  enRiesgo: number;
  promedioGeneralLiceo: number;
  rawPromedioGeneralLiceo: number | null;
  asistenciaPromedio: number | null;
  conAsistenciaCount: number;
  bajaAsistenciaCount: number;
  azulesTotal: number;
  rojasTotal: number;
  calificacionesTotal: number;
  aprobacionNotasPct: number;
  totalCursos: number;
  cursosSinNotasCount: number;
  pieCount: number;
  anotacionesPositivas: number;
  anotacionesNegativas: number;
  atrasosTotal: number;
  atrasosInjustificados: number;
  entrevistasTotal: number;
  llamadasTotal: number;
  casosBordeCount: number;
}

interface CicloSummary {
  ciclo: string;
  cursosCount: number;
  matInicial: number;
  retirados: number;
  vigentes: number;
  promovidos: number;
  reprobados: number;
  sinEvaluacion: number;
  enRiesgo: number;
  tasaPromocion: number;
  promedioCiclo: number;
}

interface CourseOverviewRow {
  courseName: string;
  ciclo: string;
  homeroomTeacher: string;
  isParvularia: boolean;
  is4Medio: boolean;
  matInicial: number;
  retirados: number;
  vigentes: number;
  promovidos: number;
  promovidosArt11: number;
  egresados4Medio: number;
  reprobados: number;
  repRendimiento: number;
  repInasistencia: number;
  sinEvaluacion: number;
  enRiesgo: number;
  tasaPromocion: number;
  promedioCurso: number;
  rawPromedioCurso: number | null;
  azulesCount: number;
  rojasCount: number;
  aprobacionParcialPct: number;
  asistenciaPromedio: number | null;
  bajaAsistenciaCount: number;
  asignaturasCount: number;
  asignaturasSinNotasCount: number;
  sinNotasSubjects: string[];
  personalityReportsDone: number;
  pieCount: number;
  anotacionesPositivas: number;
  anotacionesNegativas: number;
  atrasosTotal: number;
  atrasosInjustificados: number;
  entrevistasTotal: number;
}

interface SchoolStudentRow {
  id: string;
  run: string;
  fullName: string;
  gender: string;
  listNumber: number | null;
  courseName: string;
  ciclo: string;
  situation: StudentSituation;
  situationDetail: string;
  isRetired: boolean;
  isParvularia: boolean;
  isGraduating4Medio: boolean;
  isArt11: boolean;
  reprobadoReason: string;
  enRiesgo: boolean;
  withdrawalDate: string | null;
  withdrawalReason: string | null;
  promedioGeneral: number | null;
  rawPromedioGeneral: number | null;
  promedioSem1: number | null;
  promedioSem2: number | null;
  failedSubjectsCount: number;
  failedSubjects: { name: string; average: number }[];
  azules: number;
  rojas: number;
  totalGrades: number;
  attendancePct: number | null;
  attendanceAlert: boolean;
  pieFlag: boolean;
  pieDiagnosis: string;
  hasPersonalityReport: boolean;
  obsPositives: number;
  obsNegatives: number;
  latePasses: number;
  unjustifiedLates: number;
  interviewsCount: number;
  callsCount: number;
  borderlineAlert: boolean;
}

interface SubjectAlertRow {
  subjectName: string;
  isConceptual: boolean;
  coursesCount: number;
  coursesWithGrades: number;
  coursesWithoutGrades: string[];
  studentsEvaluated: number;
  studentsFailed: number;
  failRatePct: number;
  avgGrade: number | null;
}

interface SchoolOverviewPayload {
  institutional: {
    schoolName: string;
    rbd: string;
    commune: string;
    region: string;
    directorName: string;
    utpName: string;
    inspectorGeneralName: string;
  };
  schoolTotals: SchoolTotals;
  ciclosSummary: CicloSummary[];
  courses: CourseOverviewRow[];
  students: SchoolStudentRow[];
  subjectAlerts: SubjectAlertRow[];
}

interface SchoolOverviewModuleProps {
  token: string;
  onSelectCourseForDetail?: (courseName: string) => void;
}

type InternalTab = 'courses' | 'students' | 'subjects' | 'analytics';
type StudentFilterType =
  | 'ALL'
  | 'PROMOVIDO'
  | 'REPROBADO'
  | 'RETIRADO'
  | 'SIN_EVALUACION'
  | 'EN_RIESGO'
  | 'BAJA_ASISTENCIA'
  | 'ART_11'
  | 'EGRESA_4M'
  | 'BORDE'
  | 'PIE';

const SITUATION_META: Record<StudentSituation, { label: string; bg: string; color: string; border: string }> = {
  PROMOVIDO: { label: 'Promovido', bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  REPROBADO: { label: 'Reprobado', bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' },
  RETIRADO: { label: 'Retirado', bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
  SIN_EVALUACION: { label: 'Sin Notas', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' }
};

const downloadCsvWithBom = (filename: string, headers: string[], rows: (string | number)[][]) => {
  const escapeCell = (val: string | number) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escapeCell).join(';'), ...rows.map(r => r.map(escapeCell).join(';'))];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const SchoolOverviewModule: React.FC<SchoolOverviewModuleProps> = ({
  token,
  onSelectCourseForDetail
}) => {
  const { token: ctxToken } = useAuth();
  const authToken =
    token ||
    ctxToken ||
    (typeof window !== 'undefined' ? sessionStorage.getItem('ltp_token') || localStorage.getItem('ltp_token') : '') ||
    '';

  const [selectedYear, setSelectedYear] = useState<string>('2026');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('Anual');
  const [selectedCiclo, setSelectedCiclo] = useState<string>('TODOS');
  const [searchText, setSearchText] = useState<string>('');

  const [activeSubTab, setActiveSubTab] = useState<InternalTab>('courses');
  const [studentFilter, setStudentFilter] = useState<StudentFilterType>('ALL');
  const [studentCourseFilter, setStudentCourseFilter] = useState<string>('TODOS');
  const [studentPage, setStudentPage] = useState<number>(1);
  const PAGE_SIZE = 50;

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<SchoolOverviewPayload | null>(null);

  const [detailStudent, setDetailStudent] = useState<SchoolStudentRow | null>(null);
  const [actaCourseName, setActaCourseName] = useState<string | null>(null);

  // Modal de impresión del Panorama Institucional
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [includeNominalInPrint, setIncludeNominalInPrint] = useState<boolean>(true);
  const [includeSignaturesInPrint, setIncludeSignaturesInPrint] = useState<boolean>(true);
  const [printConfig, updatePrintConfig, resetPrintConfig] = usePrintConfig('school_overview_report', {
    paperSize: 'letter',
    orientation: 'landscape',
    marginPreset: 'normal',
    scalePercent: 95,
    density: 'compact',
    keepSectionsTogether: true,
    showOuterBorder: true
  });
  const printPaper = getPaperDimensionsCss(printConfig.paperSize, printConfig.orientation);
  const printMarginCss = getMarginCss(printConfig.marginPreset);

  const fetchSchoolOverview = async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/reports/school-overview?year=${encodeURIComponent(selectedYear)}&period=${encodeURIComponent(selectedPeriod)}`,
        { headers: { Authorization: `Bearer ${authToken}` } }
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'No se pudo cargar el panorama consolidado del establecimiento.');
      }
      const json: SchoolOverviewPayload = await res.json();
      setData(json);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al cargar panorama del establecimiento.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchoolOverview();
  }, [authToken, selectedYear, selectedPeriod]);

  useEffect(() => {
    setStudentPage(1);
  }, [studentFilter, studentCourseFilter, selectedCiclo, searchText]);

  const filteredCourses = useMemo(() => {
    if (!data) return [];
    const q = searchText.trim().toLowerCase();
    return data.courses.filter(c => {
      if (selectedCiclo !== 'TODOS' && c.ciclo !== selectedCiclo) return false;
      if (!q) return true;
      const matchesCourseText =
        c.courseName.toLowerCase().includes(q) ||
        c.homeroomTeacher.toLowerCase().includes(q) ||
        c.ciclo.toLowerCase().includes(q);
      if (matchesCourseText) return true;
      return data.students.some(
        st =>
          st.courseName === c.courseName &&
          (st.fullName.toLowerCase().includes(q) || st.run.toLowerCase().includes(q))
      );
    });
  }, [data, selectedCiclo, searchText]);

  const filteredStudentsBase = useMemo(() => {
    if (!data) return [];
    const q = searchText.trim().toLowerCase();
    const qDigits = q.replace(/[^0-9k]/g, '');
    return data.students.filter(st => {
      if (selectedCiclo !== 'TODOS' && st.ciclo !== selectedCiclo) return false;
      if (studentCourseFilter !== 'TODOS' && st.courseName !== studentCourseFilter) return false;
      if (!q) return true;
      const runClean = st.run.toLowerCase().replace(/[^0-9k]/g, '');
      return (
        st.fullName.toLowerCase().includes(q) ||
        st.courseName.toLowerCase().includes(q) ||
        st.run.toLowerCase().includes(q) ||
        (qDigits.length >= 2 && runClean.includes(qDigits)) ||
        st.situationDetail.toLowerCase().includes(q)
      );
    });
  }, [data, selectedCiclo, studentCourseFilter, searchText]);

  const studentCounts = useMemo(() => {
    const counts: Record<StudentFilterType, number> = {
      ALL: filteredStudentsBase.length,
      PROMOVIDO: 0,
      REPROBADO: 0,
      RETIRADO: 0,
      SIN_EVALUACION: 0,
      EN_RIESGO: 0,
      BAJA_ASISTENCIA: 0,
      ART_11: 0,
      EGRESA_4M: 0,
      BORDE: 0,
      PIE: 0
    };
    for (const st of filteredStudentsBase) {
      counts[st.situation] += 1;
      if (st.enRiesgo) counts.EN_RIESGO += 1;
      if (st.attendanceAlert) counts.BAJA_ASISTENCIA += 1;
      if (st.isArt11) counts.ART_11 += 1;
      if (st.isGraduating4Medio) counts.EGRESA_4M += 1;
      if (st.borderlineAlert) counts.BORDE += 1;
      if (st.pieFlag) counts.PIE += 1;
    }
    return counts;
  }, [filteredStudentsBase]);

  const filteredStudents = useMemo(() => {
    return filteredStudentsBase.filter(st => {
      switch (studentFilter) {
        case 'PROMOVIDO':
        case 'REPROBADO':
        case 'RETIRADO':
        case 'SIN_EVALUACION':
          return st.situation === studentFilter;
        case 'EN_RIESGO':
          return st.enRiesgo;
        case 'BAJA_ASISTENCIA':
          return st.attendanceAlert;
        case 'ART_11':
          return st.isArt11;
        case 'EGRESA_4M':
          return st.isGraduating4Medio;
        case 'BORDE':
          return st.borderlineAlert;
        case 'PIE':
          return st.pieFlag;
        default:
          return true;
      }
    });
  }, [filteredStudentsBase, studentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const pagedStudents = useMemo(() => {
    const start = (studentPage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, studentPage]);

  const criticalNominalStudents = useMemo(() => {
    if (!data) return [];
    return filteredStudentsBase.filter(
      st => st.situation === 'REPROBADO' || st.situation === 'RETIRADO' || st.isArt11 || st.attendanceAlert
    );
  }, [filteredStudentsBase, data]);

  const totals = data?.schoolTotals;

  const jumpToStudentFilter = (filter: StudentFilterType, courseName: string = 'TODOS') => {
    setStudentFilter(filter);
    setStudentCourseFilter(courseName);
    setActiveSubTab('students');
  };

  const handleExportCoursesCsv = () => {
    if (!filteredCourses.length) return;
    const headers = [
      'Curso',
      'Ciclo / Enseñanza',
      'Profesor(a) Jefe',
      'Matrícula Inicial',
      'Vigentes',
      'Retirados',
      'Promovidos',
      'Prom. Art. 11',
      'Egresan 4°M',
      'Reprobados',
      'Repr. Rendimiento',
      'Repr. Inasistencia',
      'Sin Evaluación',
      'En Riesgo',
      '% Promoción',
      'Promedio Curso',
      'Asistencia Prom. %',
      'Notas Azules',
      'Notas Rojas',
      'Asig. Sin Notas',
      'Alumnos PIE',
      'Anot. Negativas',
      'Atrasos Total'
    ];
    const rows = filteredCourses.map(c => [
      c.courseName,
      c.ciclo,
      c.homeroomTeacher,
      c.matInicial,
      c.vigentes,
      c.retirados,
      c.promovidos,
      c.promovidosArt11,
      c.egresados4Medio,
      c.reprobados,
      c.repRendimiento,
      c.repInasistencia,
      c.sinEvaluacion,
      c.enRiesgo,
      `${c.tasaPromocion}%`,
      c.promedioCurso > 0 ? roundGrade(c.promedioCurso).toFixed(1) : '-',
      c.asistenciaPromedio !== null ? `${c.asistenciaPromedio}%` : 'S/R',
      c.azulesCount,
      c.rojasCount,
      c.asignaturasSinNotasCount,
      c.pieCount,
      c.anotacionesNegativas,
      c.atrasosTotal
    ]);
    downloadCsvWithBom(`Panorama_Cursos_${selectedYear}_${selectedPeriod}.csv`, headers, rows);
  };

  const handleExportStudentsCsv = () => {
    if (!filteredStudents.length) return;
    const headers = [
      'N° Lista',
      'Estudiante',
      'RUT',
      'Sexo',
      'Curso',
      'Ciclo',
      'Situación Final',
      'Detalle Situación (Decreto 67)',
      'Promedio General',
      'Promedio 1° Sem',
      'Promedio 2° Sem',
      'Asistencia %',
      'Cant. Asig. Reprobadas',
      'Asignaturas Reprobadas (<4,0)',
      'Notas Azules',
      'Notas Rojas',
      'Fecha Retiro',
      'Motivo Retiro',
      'PIE',
      'Anot. Positivas',
      'Anot. Negativas',
      'Atrasos Total',
      'Atrasos Injustif.'
    ];
    const rows = filteredStudents.map((st, idx) => [
      st.listNumber || idx + 1,
      st.fullName,
      st.run,
      st.gender,
      st.courseName,
      st.ciclo,
      SITUATION_META[st.situation].label,
      st.situationDetail,
      st.promedioGeneral ? roundGrade(st.promedioGeneral).toFixed(1) : '-',
      st.promedioSem1 ? roundGrade(st.promedioSem1).toFixed(1) : '-',
      st.promedioSem2 ? roundGrade(st.promedioSem2).toFixed(1) : '-',
      st.attendancePct !== null ? `${st.attendancePct}%` : 'S/R',
      st.failedSubjectsCount,
      st.failedSubjects.map(f => `${f.name} (${f.average.toFixed(1)})`).join(' | ') || '-',
      st.azules,
      st.rojas,
      st.withdrawalDate || '-',
      st.withdrawalReason || '-',
      st.pieFlag ? 'Sí' : 'No',
      st.obsPositives,
      st.obsNegatives,
      st.latePasses,
      st.unjustifiedLates
    ]);
    downloadCsvWithBom(`Nomina_Establecimiento_${studentFilter}_${selectedYear}_${selectedPeriod}.csv`, headers, rows);
  };

  if (loading && !data) {
    return (
      <div style={{ padding: '3rem 1.5rem', textAlign: 'center', background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0' }}>
        <RefreshCw size={32} color="#4f46e5" style={{ animation: 'spin 1s linear infinite', marginBottom: '0.75rem' }} />
        <h3 style={{ margin: '0 0 0.35rem 0', color: '#0f172a', fontWeight: 800 }}>
          Consolidando Panorama del Establecimiento...
        </h3>
        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
          Calculando matrícula, promovidos, reprobados, retirados y alertas académicas de todos los cursos ({selectedYear}).
        </p>
      </div>
    );
  }

  if (errorMsg && !data) {
    return (
      <div style={{ padding: '2rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '14px', color: '#991b1b' }}>
        <h3 style={{ marginTop: 0 }}>Error al cargar Panorama del Establecimiento</h3>
        <p style={{ marginBottom: '1rem' }}>{errorMsg}</p>
        <button
          onClick={fetchSchoolOverview}
          style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.55rem 1.1rem', fontWeight: 700, cursor: 'pointer' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  const matDenom = Math.max(1, totals?.matriculaInicial || 1);
  const pctPromBar = Math.round(((totals?.promovidos || 0) / matDenom) * 1000) / 10;
  const pctRepBar = Math.round(((totals?.reprobados || 0) / matDenom) * 1000) / 10;
  const pctRetBar = Math.round(((totals?.retirados || 0) / matDenom) * 1000) / 10;
  const pctSinBar = Math.max(0, Math.round((100 - pctPromBar - pctRepBar - pctRetBar) * 10) / 10);

  return (
    <div style={{ padding: '0.25rem', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {/* 1. ENCABEZADO Y FILTROS GLOBALES */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #312e81 100%)',
          color: '#ffffff',
          borderRadius: '16px',
          padding: '1.25rem 1.5rem',
          marginBottom: '1.25rem',
          boxShadow: '0 8px 20px -6px rgba(30, 58, 138, 0.35)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.3rem' }}>
              <span style={{ background: 'rgba(255,255,255,0.16)', padding: '0.25rem 0.7rem', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                Vista Consolidada Institucional • Decreto 67/2018 & Dec. 481
              </span>
              {loading && (
                <span style={{ fontSize: '0.75rem', color: '#bfdbfe', fontWeight: 700 }}>
                  Actualizando datos...
                </span>
              )}
            </div>
            <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Building2 size={24} color="#93c5fd" />
              Panorama Completo del Establecimiento
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.84rem', color: '#cbd5e1' }}>
              {data?.institutional.schoolName} (RBD {data?.institutional.rbd}) — Promovidos, Reprobados, Retirados, Asistencia y Convivencia en todos los niveles (Pre-Kínder a 4° Medio).
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={fetchSchoolOverview}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'rgba(255,255,255,0.14)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.28)',
                borderRadius: '8px',
                padding: '0.48rem 0.85rem',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={15} /> Actualizar
            </button>

            <button
              type="button"
              onClick={handleExportCoursesCsv}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.48rem 0.9rem',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
              title="Descargar cuadro resumen curso por curso en Excel (CSV)"
            >
              <Download size={15} /> Excel Cursos
            </button>

            <button
              type="button"
              onClick={handleExportStudentsCsv}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#d97706',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.48rem 0.9rem',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
              title="Descargar nómina completa de promovidos, reprobados y retirados en Excel (CSV)"
            >
              <Download size={15} /> Excel Nómina
            </button>

            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: '#ffffff',
                color: '#1e3a8a',
                border: 'none',
                borderRadius: '8px',
                padding: '0.48rem 1rem',
                fontWeight: 800,
                fontSize: '0.8rem',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(0,0,0,0.2)'
              }}
            >
              <Printer size={15} /> Imprimir / PDF Liceo
            </button>
          </div>
        </div>

        {/* Filtros de barra oscura */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', background: 'rgba(15, 23, 42, 0.35)', padding: '0.75rem 0.95rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#cbd5e1' }}>Año:</label>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(e.target.value)}
              style={{ padding: '0.36rem 0.6rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.25)', background: '#0f172a', color: '#ffffff', fontWeight: 700, fontSize: '0.82rem' }}
            >
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2027">2027</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#cbd5e1' }}>Período:</label>
            <select
              value={selectedPeriod}
              onChange={e => setSelectedPeriod(e.target.value)}
              style={{ padding: '0.36rem 0.65rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.25)', background: '#0f172a', color: '#ffffff', fontWeight: 700, fontSize: '0.82rem' }}
            >
              <option value="Anual">Anual (Promoción Final Dec. 67)</option>
              <option value="1er Semestre">1er Semestre (Proyección)</option>
              <option value="2do Semestre">2do Semestre (Proyección)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#cbd5e1' }}>Nivel / Ciclo:</label>
            <select
              value={selectedCiclo}
              onChange={e => setSelectedCiclo(e.target.value)}
              style={{ padding: '0.36rem 0.65rem', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.25)', background: '#0f172a', color: '#ffffff', fontWeight: 700, fontSize: '0.82rem' }}
            >
              <option value="TODOS">Todos los Niveles del Liceo</option>
              <option value="Educación Parvularia">Educación Parvularia (PK - K)</option>
              <option value="Educación Básica y Laboral">Educación Básica (1° a 8°) y Laboral</option>
              <option value="Educación Media (1° y 2°)">Educación Media (1° y 2° Medio)</option>
              <option value="Educación Media TP (3° y 4°)">Educación Media TP (3° y 4° Medio)</option>
            </select>
          </div>

          <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '210px' }}>
            <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder="Buscar curso, profesor jefe, alumno o RUT..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '0.4rem 0.75rem 0.4rem 2rem',
                borderRadius: '7px',
                border: '1px solid rgba(255,255,255,0.22)',
                background: 'rgba(15, 23, 42, 0.75)',
                color: '#ffffff',
                fontSize: '0.82rem',
                outline: 'none'
              }}
            />
          </div>
        </div>
      </div>

      {/* 2. TARJETAS KPI GLOBALES + BARRA DE PROPORCIÓN */}
      {totals && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.9rem', marginBottom: '1rem' }}>
            {/* Matrícula */}
            <div
              onClick={() => jumpToStudentFilter('ALL')}
              style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1rem 1.15rem', cursor: 'pointer', boxShadow: '0 2px 5px rgba(0,0,0,0.03)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Matrícula Total</span>
                <Users size={18} color="#2563eb" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>{totals.matriculaInicial}</div>
              <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: '0.3rem', fontWeight: 600 }}>
                <strong style={{ color: '#059669' }}>{totals.matriculaVigente} vigentes</strong> • {totals.totalCursos} cursos
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                Hombres: {totals.hombres} | Mujeres: {totals.mujeres} | PIE: {totals.pieCount}
              </div>
            </div>

            {/* Promovidos */}
            <div
              onClick={() => jumpToStudentFilter('PROMOVIDO')}
              style={{ background: '#f0fdf4', borderRadius: '14px', border: '1.5px solid #86efac', padding: '1rem 1.15rem', cursor: 'pointer', boxShadow: '0 2px 5px rgba(22,163,74,0.08)' }}
              title="Clic para ver nómina de estudiantes promovidos"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase' }}>Promovidos</span>
                <CheckCircle2 size={19} color="#16a34a" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 900, color: '#14532d', lineHeight: 1.1 }}>{totals.promovidos}</span>
                <span style={{ background: '#dcfce7', color: '#15803d', padding: '2px 7px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                  {totals.promovidosPctVigentes}%
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#166534', marginTop: '0.3rem', fontWeight: 600 }}>
                Sobre {totals.matriculaVigente - totals.sinEvaluacion} eval. ({totals.promovidosPctMatricula}% de mat. total)
              </div>
              <div style={{ fontSize: '0.69rem', color: '#15803d', marginTop: '0.15rem' }}>
                Parv.: {totals.promovidosParvularia} • Egresan 4°M: {totals.egresados4Medio} • Art.11: {totals.promovidosArt11}
              </div>
            </div>

            {/* Reprobados */}
            <div
              onClick={() => jumpToStudentFilter('REPROBADO')}
              style={{ background: '#fef2f2', borderRadius: '14px', border: '1.5px solid #fca5a5', padding: '1rem 1.15rem', cursor: 'pointer', boxShadow: '0 2px 5px rgba(220,38,38,0.08)' }}
              title="Clic para ver nómina de estudiantes reprobados y causas"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b91c1c', textTransform: 'uppercase' }}>Reprobados</span>
                <XCircle size={19} color="#dc2626" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 900, color: '#7f1d1d', lineHeight: 1.1 }}>{totals.reprobados}</span>
                <span style={{ background: '#fee2e2', color: '#b91c1c', padding: '2px 7px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                  {totals.reprobadosPctVigentes}%
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#991b1b', marginTop: '0.3rem', fontWeight: 600 }}>
                Rendimiento: {totals.repRendimiento} • Inasist.: {totals.repInasistencia}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#b91c1c', marginTop: '0.15rem' }}>
                Ambas causales: {totals.repAmbas} | H: {totals.reprobadosM} / M: {totals.reprobadosF}
              </div>
            </div>

            {/* Retirados */}
            <div
              onClick={() => jumpToStudentFilter('RETIRADO')}
              style={{ background: '#fff7ed', borderRadius: '14px', border: '1.5px solid #fdba74', padding: '1rem 1.15rem', cursor: 'pointer', boxShadow: '0 2px 5px rgba(234,88,12,0.08)' }}
              title="Clic para ver nómina completa de retirados con fechas y motivos"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#c2410c', textTransform: 'uppercase' }}>Retirados</span>
                <UserMinus size={19} color="#ea580c" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 900, color: '#7c2d12', lineHeight: 1.1 }}>{totals.retirados}</span>
                <span style={{ background: '#ffedd5', color: '#c2410c', padding: '2px 7px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                  {totals.retiradosPct}%
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#9a3412', marginTop: '0.3rem', fontWeight: 600 }}>
                Tasa de retiro sobre matrícula total
              </div>
              <div style={{ fontSize: '0.69rem', color: '#c2410c', marginTop: '0.15rem' }}>
                Hombres: {totals.retiradosM} | Mujeres: {totals.retiradosF}
              </div>
            </div>

            {/* Promedio General & Aprobación Parcial */}
            <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1rem 1.15rem', boxShadow: '0 2px 5px rgba(0,0,0,0.03)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Promedio Liceo</span>
                <BarChart3 size={18} color="#4f46e5" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 900, color: totals.promedioGeneralLiceo >= 5.5 ? '#16a34a' : totals.promedioGeneralLiceo >= 4.0 ? '#2563eb' : '#dc2626', lineHeight: 1.1 }}>
                  {totals.promedioGeneralLiceo > 0 ? roundGrade(totals.promedioGeneralLiceo).toFixed(1) : '-'}
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#2563eb' }}>
                  {totals.aprobacionNotasPct}% notas azules
                </span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#475569', marginTop: '0.3rem', fontWeight: 600 }}>
                {totals.azulesTotal.toLocaleString('es-CL')} azules / {totals.rojasTotal.toLocaleString('es-CL')} rojas
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748b', marginTop: '0.15rem' }}>
                Asistencia Prom.: {totals.asistenciaPromedio !== null ? `${totals.asistenciaPromedio}% (${totals.conAsistenciaCount} reg.)` : 'Sin registro'}
              </div>
            </div>

            {/* En Riesgo / Pendientes */}
            <div
              onClick={() => jumpToStudentFilter('EN_RIESGO')}
              style={{ background: '#fffbeb', borderRadius: '14px', border: '1px solid #fde68a', padding: '1rem 1.15rem', cursor: 'pointer', boxShadow: '0 2px 5px rgba(217,119,6,0.06)' }}
              title="Clic para revisar estudiantes en alerta temprana, baja asistencia o casos borde"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase' }}>Alertas y Pendientes</span>
                <AlertTriangle size={18} color="#d97706" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 900, color: '#92400e', lineHeight: 1.1 }}>{totals.enRiesgo}</span>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#b45309' }}>en riesgo</span>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#92400e', marginTop: '0.3rem', fontWeight: 600 }}>
                Sin evaluación: {totals.sinEvaluacion} • Asist. &lt;85%: {totals.bajaAsistenciaCount}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#b45309', marginTop: '0.15rem' }}>
                Casos borde (.x4/.x5): {totals.casosBordeCount}
              </div>
            </div>
          </div>

          {/* Barra Proporcional Visual del Establecimiento */}
          <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '0.8rem 1.15rem', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.45rem', fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
              <span>Distribución Institucional de la Matrícula ({totals.matriculaInicial} estudiantes):</span>
              <div style={{ display: 'flex', gap: '0.9rem', flexWrap: 'wrap', fontSize: '0.74rem' }}>
                <span style={{ color: '#15803d' }}>● Promovidos {pctPromBar}% ({totals.promovidos})</span>
                <span style={{ color: '#dc2626' }}>● Reprobados {pctRepBar}% ({totals.reprobados})</span>
                <span style={{ color: '#ea580c' }}>● Retirados {pctRetBar}% ({totals.retirados})</span>
                <span style={{ color: '#64748b' }}>● Sin Notas {pctSinBar}% ({totals.sinEvaluacion})</span>
              </div>
            </div>
            <div style={{ width: '100%', height: '14px', borderRadius: '999px', overflow: 'hidden', display: 'flex', background: '#f1f5f9' }}>
              {pctPromBar > 0 && <div style={{ width: `${pctPromBar}%`, background: '#16a34a', transition: 'width 0.3s' }} title={`Promovidos: ${pctPromBar}%`} />}
              {pctRepBar > 0 && <div style={{ width: `${pctRepBar}%`, background: '#dc2626', transition: 'width 0.3s' }} title={`Reprobados: ${pctRepBar}%`} />}
              {pctRetBar > 0 && <div style={{ width: `${pctRetBar}%`, background: '#f97316', transition: 'width 0.3s' }} title={`Retirados: ${pctRetBar}%`} />}
              {pctSinBar > 0 && <div style={{ width: `${pctSinBar}%`, background: '#94a3b8', transition: 'width 0.3s' }} title={`Sin Notas: ${pctSinBar}%`} />}
            </div>
          </div>
        </>
      )}

      {/* 3. SUB-NAVEGACIÓN INTERNA DEL PANORAMA DEL ESTABLECIMIENTO */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.1rem' }}>
        {[
          { id: 'courses' as InternalTab, label: `Resumen por Ciclos y Cursos (${filteredCourses.length})`, icon: Building2 },
          { id: 'students' as InternalTab, label: `Nómina Nominal: Promovidos / Reprobados / Retirados (${filteredStudents.length})`, icon: Users },
          { id: 'subjects' as InternalTab, label: `Asignaturas Críticas y Cobertura (${data?.subjectAlerts.length || 0})`, icon: BookOpen },
          { id: 'analytics' as InternalTab, label: 'Ranking Comparativo, Retiros y Convivencia', icon: TrendingUp }
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.58rem 1rem',
                borderRadius: '10px',
                border: active ? '1.5px solid #4f46e5' : '1px solid #e2e8f0',
                background: active ? '#eef2ff' : '#ffffff',
                color: active ? '#3730a3' : '#475569',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer'
              }}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 4. CONTENIDO TAB 1: RESUMEN POR CICLOS Y CURSOS */}
      {activeSubTab === 'courses' && data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Resumen por Ciclos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
            {data.ciclosSummary
              .filter(c => selectedCiclo === 'TODOS' || c.ciclo === selectedCiclo)
              .map(c => (
                <div
                  key={c.ciclo}
                  onClick={() => setSelectedCiclo(prev => (prev === c.ciclo ? 'TODOS' : c.ciclo))}
                  style={{
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: selectedCiclo === c.ciclo ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                    padding: '0.95rem 1.1rem',
                    cursor: 'pointer',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.03)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#1e293b' }}>{c.ciclo}</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 800, background: '#f1f5f9', color: '#475569', padding: '2px 7px', borderRadius: '999px' }}>
                      {c.cursosCount} cursos
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem', textAlign: 'center', marginBottom: '0.5rem' }}>
                    <div style={{ background: '#f8fafc', borderRadius: '8px', padding: '0.35rem 0.2rem' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#64748b' }}>Mat. Inic</div>
                      <div style={{ fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>{c.matInicial}</div>
                    </div>
                    <div style={{ background: '#f0fdf4', borderRadius: '8px', padding: '0.35rem 0.2rem' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#15803d' }}>Promov.</div>
                      <div style={{ fontSize: '1rem', fontWeight: 900, color: '#15803d' }}>{c.promovidos}</div>
                    </div>
                    <div style={{ background: '#fef2f2', borderRadius: '8px', padding: '0.35rem 0.2rem' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#b91c1c' }}>Reprob.</div>
                      <div style={{ fontSize: '1rem', fontWeight: 900, color: '#b91c1c' }}>{c.reprobados}</div>
                    </div>
                    <div style={{ background: '#fff7ed', borderRadius: '8px', padding: '0.35rem 0.2rem' }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#c2410c' }}>Retir.</div>
                      <div style={{ fontSize: '1rem', fontWeight: 900, color: '#c2410c' }}>{c.retirados}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>
                    <span>Promoción: <strong style={{ color: '#15803d' }}>{c.tasaPromocion}%</strong></span>
                    <span>Promedio: <strong style={{ color: '#2563eb' }}>{c.promedioCiclo > 0 ? roundGrade(c.promedioCiclo).toFixed(1) : 'Parv.'}</strong></span>
                  </div>
                </div>
              ))}
          </div>

          {/* Tabla Curso por Curso */}
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem', boxShadow: '0 2px 6px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                Situación Académica y Trayectoria por Curso (Pre-Kínder a 4° Medio)
              </h3>
              <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>
                Haz clic en los conteos de cada curso para ver la nómina o abre su Acta Oficial / Panorama
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#475569', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '0.65rem 0.6rem', textAlign: 'left', minWidth: '190px' }}>Curso y Prof. Jefe</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>Mat. Inic.</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>Vigentes</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center', color: '#15803d' }}>Promovidos</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center', color: '#b91c1c' }}>Reprobados</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center', color: '#c2410c' }}>Retirados</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>En Riesgo / Sin Notas</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>Prom. Curso</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>Asist. Prom.</th>
                    <th style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>Convivencia</th>
                    <th style={{ padding: '0.65rem 0.5rem', textAlign: 'right', minWidth: '165px' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCourses.map(c => (
                    <tr
                      key={c.courseName}
                      style={{ borderBottom: '1px solid #f1f5f9' }}
                    >
                      <td style={{ padding: '0.65rem 0.6rem' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.84rem' }}>{c.courseName}</div>
                        <div style={{ fontSize: '0.71rem', color: '#64748b', marginTop: '2px' }}>
                          PJ: {c.homeroomTeacher} {c.pieCount > 0 ? `• PIE: ${c.pieCount}` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontWeight: 700, color: '#334155' }}>
                        {c.matInicial}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontWeight: 800, color: '#0f172a' }}>
                        {c.vigentes}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => jumpToStudentFilter('PROMOVIDO', c.courseName)}
                          style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', borderRadius: '7px', padding: '0.22rem 0.5rem', fontWeight: 800, fontSize: '0.78rem', cursor: 'pointer' }}
                          title={c.isParvularia ? `Ed. Parvularia • ${c.personalityReportsDone}/${c.vigentes} informes al hogar con registro` : `${c.tasaPromocion}% de promoción`}
                        >
                          {c.promovidos} ({c.tasaPromocion}%)
                        </button>
                        {c.promovidosArt11 > 0 && (
                          <div style={{ fontSize: '0.64rem', color: '#b45309', fontWeight: 700, marginTop: '2px' }}>
                            Art. 11: {c.promovidosArt11}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>
                        {c.reprobados > 0 ? (
                          <button
                            type="button"
                            onClick={() => jumpToStudentFilter('REPROBADO', c.courseName)}
                            style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', borderRadius: '7px', padding: '0.22rem 0.5rem', fontWeight: 800, fontSize: '0.78rem', cursor: 'pointer' }}
                            title={`Rendimiento: ${c.repRendimiento} | Inasistencia: ${c.repInasistencia}`}
                          >
                            {c.reprobados}
                          </button>
                        ) : (
                          <span style={{ color: '#94a3b8', fontWeight: 700 }}>0</span>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center' }}>
                        {c.retirados > 0 ? (
                          <button
                            type="button"
                            onClick={() => jumpToStudentFilter('RETIRADO', c.courseName)}
                            style={{ background: '#ffedd5', color: '#c2410c', border: '1px solid #fdba74', borderRadius: '7px', padding: '0.22rem 0.5rem', fontWeight: 800, fontSize: '0.78rem', cursor: 'pointer' }}
                          >
                            {c.retirados}
                          </button>
                        ) : (
                          <span style={{ color: '#94a3b8', fontWeight: 700 }}>0</span>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontSize: '0.73rem' }}>
                        {c.enRiesgo > 0 && (
                          <span
                            onClick={() => jumpToStudentFilter('EN_RIESGO', c.courseName)}
                            style={{ background: '#fef3c7', color: '#92400e', padding: '2px 6px', borderRadius: '6px', fontWeight: 800, cursor: 'pointer', marginRight: '3px' }}
                          >
                            ⚠️ {c.enRiesgo}
                          </span>
                        )}
                        {c.sinEvaluacion > 0 && (
                          <span
                            onClick={() => jumpToStudentFilter('SIN_EVALUACION', c.courseName)}
                            style={{ background: '#f1f5f9', color: '#475569', padding: '2px 6px', borderRadius: '6px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            ⏳ {c.sinEvaluacion}
                          </span>
                        )}
                        {c.enRiesgo === 0 && c.sinEvaluacion === 0 && <span style={{ color: '#94a3b8' }}>-</span>}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontWeight: 900, fontSize: '0.88rem' }}>
                        {c.isParvularia ? (
                          <span style={{ fontSize: '0.7rem', color: '#059669', background: '#ecfdf5', padding: '2px 7px', borderRadius: '6px' }}>
                            Parv. ({c.personalityReportsDone}/{c.vigentes})
                          </span>
                        ) : c.promedioCurso > 0 ? (
                          <span style={{ color: c.promedioCurso >= 5.5 ? '#16a34a' : c.promedioCurso >= 4.0 ? '#2563eb' : '#dc2626' }}>
                            {roundGrade(c.promedioCurso).toFixed(1)}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>-</span>
                        )}
                        {!c.isParvularia && c.asignaturasSinNotasCount > 0 && (
                          <div style={{ fontSize: '0.64rem', color: '#d97706', fontWeight: 700 }} title={`Sin notas en: ${c.sinNotasSubjects.join(', ')}`}>
                            {c.asignaturasSinNotasCount} asig. s/n
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontSize: '0.76rem', fontWeight: 700 }}>
                        {c.asistenciaPromedio !== null ? (
                          <span style={{ color: c.asistenciaPromedio < 85 ? '#dc2626' : '#059669' }}>
                            {c.asistenciaPromedio}%
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>S/R</span>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.4rem', textAlign: 'center', fontSize: '0.71rem', color: '#475569' }}>
                        <div>
                          <span title="Anotaciones Negativas" style={{ color: c.anotacionesNegativas > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>
                            -{c.anotacionesNegativas}
                          </span>{' '}
                          / <span title="Atrasos Totales" style={{ fontWeight: 700 }}>⏱ {c.atrasosTotal}</span>
                        </div>
                        {c.entrevistasTotal > 0 && (
                          <div style={{ fontSize: '0.65rem', color: '#4f46e5', fontWeight: 600 }}>Entrev.: {c.entrevistasTotal}</div>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => jumpToStudentFilter('ALL', c.courseName)}
                            style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.26rem 0.45rem', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer' }}
                            title="Ver lista de estudiantes de este curso"
                          >
                            Nómina
                          </button>
                          {!c.isParvularia && (
                            <button
                              type="button"
                              onClick={() => setActaCourseName(c.courseName)}
                              style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '0.26rem 0.45rem', fontSize: '0.71rem', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                              title="Abrir Acta Oficial MINEDUC de este curso"
                            >
                              <FileText size={11} /> Acta
                            </button>
                          )}
                          {onSelectCourseForDetail && (
                            <button
                              type="button"
                              onClick={() => onSelectCourseForDetail(c.courseName)}
                              style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '0.26rem 0.45rem', fontSize: '0.71rem', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                              title="Abrir Panorama y Reporte por Asignatura en este curso"
                            >
                              Asig. <ChevronRight size={11} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {totals && (
                  <tfoot>
                    <tr style={{ background: '#eef2ff', borderTop: '2px solid #4f46e5', fontWeight: 900, color: '#1e1b4b', fontSize: '0.82rem' }}>
                      <td style={{ padding: '0.7rem 0.6rem' }}>TOTAL ESTABLECIMIENTO ({filteredCourses.length} cursos)</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center' }}>{filteredCourses.reduce((a, b) => a + b.matInicial, 0)}</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center' }}>{filteredCourses.reduce((a, b) => a + b.vigentes, 0)}</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center', color: '#15803d' }}>{filteredCourses.reduce((a, b) => a + b.promovidos, 0)}</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center', color: '#b91c1c' }}>{filteredCourses.reduce((a, b) => a + b.reprobados, 0)}</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center', color: '#c2410c' }}>{filteredCourses.reduce((a, b) => a + b.retirados, 0)}</td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center' }}>
                        ⚠️ {filteredCourses.reduce((a, b) => a + b.enRiesgo, 0)} / ⏳ {filteredCourses.reduce((a, b) => a + b.sinEvaluacion, 0)}
                      </td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center', color: '#1e3a8a' }}>
                        {totals.promedioGeneralLiceo > 0 ? roundGrade(totals.promedioGeneralLiceo).toFixed(1) : '-'}
                      </td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center' }}>
                        {totals.asistenciaPromedio !== null ? `${totals.asistenciaPromedio}%` : 'S/R'}
                      </td>
                      <td style={{ padding: '0.7rem 0.4rem', textAlign: 'center', fontSize: '0.72rem' }}>
                        -{filteredCourses.reduce((a, b) => a + b.anotacionesNegativas, 0)} / ⏱ {filteredCourses.reduce((a, b) => a + b.atrasosTotal, 0)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. CONTENIDO TAB 2: NÓMINA NOMINAL COMPLETA */}
      {activeSubTab === 'students' && data && (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem', boxShadow: '0 2px 6px rgba(0,0,0,0.03)' }}>
          {/* Selector de filtro de situación y curso */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.9rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'ALL', label: `Todos (${studentCounts.ALL})`, bg: '#f1f5f9', color: '#334155' },
                  { id: 'PROMOVIDO', label: `🟢 Promovidos (${studentCounts.PROMOVIDO})`, bg: '#dcfce7', color: '#15803d' },
                  { id: 'REPROBADO', label: `🔴 Reprobados (${studentCounts.REPROBADO})`, bg: '#fee2e2', color: '#b91c1c' },
                  { id: 'RETIRADO', label: `🟠 Retirados (${studentCounts.RETIRADO})`, bg: '#ffedd5', color: '#c2410c' },
                  { id: 'EN_RIESGO', label: `⚠️ En Riesgo (${studentCounts.EN_RIESGO})`, bg: '#fef3c7', color: '#92400e' },
                  { id: 'SIN_EVALUACION', label: `⏳ Sin Notas (${studentCounts.SIN_EVALUACION})`, bg: '#e2e8f0', color: '#475569' },
                  { id: 'BAJA_ASISTENCIA', label: `📉 Asist. <85% (${studentCounts.BAJA_ASISTENCIA})`, bg: '#fee2e2', color: '#991b1b' },
                  { id: 'ART_11', label: `⚖️ Art. 11 (${studentCounts.ART_11})`, bg: '#fef9c3', color: '#854d0e' },
                  { id: 'BORDE', label: `🔍 Borde .x4/.x5 (${studentCounts.BORDE})`, bg: '#fef3c7', color: '#b45309' },
                  { id: 'PIE', label: `🧩 PIE (${studentCounts.PIE})`, bg: '#ede9fe', color: '#6d28d9' },
                  { id: 'EGRESA_4M', label: `🎓 Egresan 4°M (${studentCounts.EGRESA_4M})`, bg: '#dbeafe', color: '#1d4ed8' }
                ] as { id: StudentFilterType; label: string; bg: string; color: string }[]
              ).map(f => {
                const active = studentFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStudentFilter(f.id)}
                    style={{
                      padding: '0.35rem 0.7rem',
                      borderRadius: '999px',
                      border: active ? `2px solid ${f.color}` : '1px solid #e2e8f0',
                      background: active ? f.bg : '#ffffff',
                      color: active ? f.color : '#64748b',
                      fontWeight: 800,
                      fontSize: '0.75rem',
                      cursor: 'pointer'
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>Curso:</label>
              <select
                value={studentCourseFilter}
                onChange={e => setStudentCourseFilter(e.target.value)}
                style={{ padding: '0.4rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}
              >
                <option value="TODOS">Todos los Cursos ({data.courses.length})</option>
                {data.courses.map(c => (
                  <option key={c.courseName} value={c.courseName}>{c.courseName}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Tabla Nominal */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#475569', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center', width: '40px' }}>N°</th>
                  <th style={{ padding: '0.6rem 0.55rem', textAlign: 'left', minWidth: '210px' }}>Estudiante & RUT</th>
                  <th style={{ padding: '0.6rem 0.55rem', textAlign: 'left' }}>Curso</th>
                  <th style={{ padding: '0.6rem 0.55rem', textAlign: 'left', minWidth: '210px' }}>Situación / Motivo (Dec. 67)</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Prom. Gral</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Asist.</th>
                  <th style={{ padding: '0.6rem 0.5rem', textAlign: 'left' }}>Asignaturas Reprobadas (&lt;4,0)</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Convivencia</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {pagedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                      No hay estudiantes que coincidan con el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  pagedStudents.map((st, idx) => {
                    const meta = SITUATION_META[st.situation];
                    return (
                      <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9', background: st.situation === 'REPROBADO' ? '#fffafa' : st.situation === 'RETIRADO' ? '#fffcf9' : '#ffffff' }}>
                        <td style={{ padding: '0.55rem 0.45rem', textAlign: 'center', color: '#64748b', fontWeight: 700 }}>
                          {(studentPage - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td style={{ padding: '0.55rem 0.55rem' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{st.fullName}</div>
                          <div style={{ fontSize: '0.71rem', color: '#64748b', display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            <span>{st.run}</span>
                            {st.pieFlag && (
                              <span style={{ background: '#ede9fe', color: '#6d28d9', padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800 }}>
                                PIE
                              </span>
                            )}
                            {st.borderlineAlert && (
                              <span style={{ background: '#fef9c3', color: '#b45309', padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800 }}>
                                .x4/.x5
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem 0.55rem', fontWeight: 700, color: '#334155', fontSize: '0.78rem' }}>
                          {st.courseName}
                        </td>
                        <td style={{ padding: '0.55rem 0.55rem' }}>
                          <span style={{ display: 'inline-block', background: meta.bg, color: meta.color, border: `1px solid ${meta.border}`, padding: '2px 8px', borderRadius: '999px', fontSize: '0.71rem', fontWeight: 800 }}>
                            {meta.label}
                          </span>
                          <div style={{ fontSize: '0.7rem', color: '#475569', marginTop: '2px' }}>
                            {st.situationDetail}
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem 0.45rem', textAlign: 'center', fontWeight: 900, fontSize: '0.88rem' }}>
                          {st.promedioGeneral ? (
                            <span style={{ color: st.promedioGeneral >= 5.5 ? '#16a34a' : st.promedioGeneral >= 4.0 ? '#2563eb' : '#dc2626' }}>
                              {roundGrade(st.promedioGeneral).toFixed(1)}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>-</span>
                          )}
                          <div style={{ fontSize: '0.64rem', color: '#64748b', fontWeight: 600 }}>
                            {st.azules}A / {st.rojas}R
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem 0.45rem', textAlign: 'center', fontWeight: 700 }}>
                          {st.attendancePct !== null ? (
                            <span style={{ color: st.attendancePct < 85 ? '#dc2626' : '#059669' }}>{st.attendancePct}%</span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>S/R</span>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.5rem' }}>
                          {st.failedSubjects.length === 0 ? (
                            <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>Ninguna</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                              {st.failedSubjects.map((fs, fIdx) => (
                                <span key={fIdx} style={{ background: '#fee2e2', color: '#991b1b', padding: '1px 6px', borderRadius: '5px', fontSize: '0.68rem', fontWeight: 700 }}>
                                  {fs.name} ({fs.average.toFixed(1)})
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.45rem', textAlign: 'center', fontSize: '0.7rem', color: '#475569' }}>
                          <span style={{ color: '#16a34a', fontWeight: 700 }}>+{st.obsPositives}</span> /{' '}
                          <span style={{ color: st.obsNegatives > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>-{st.obsNegatives}</span>
                          {st.latePasses > 0 && <div style={{ fontSize: '0.64rem' }}>⏱ {st.latePasses} ({st.unjustifiedLates} inj.)</div>}
                        </td>
                        <td style={{ padding: '0.55rem 0.45rem', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setDetailStudent(st)}
                            style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '0.25rem 0.5rem', cursor: 'pointer', fontWeight: 700, fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                          >
                            <Eye size={12} /> Ficha
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginación */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
              <span style={{ color: '#64748b', fontWeight: 600 }}>
                Mostrando {pagedStudents.length} de {filteredStudents.length} estudiantes (Página {studentPage} de {totalPages})
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  disabled={studentPage <= 1}
                  onClick={() => setStudentPage(p => Math.max(1, p - 1))}
                  style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: studentPage <= 1 ? 'not-allowed' : 'pointer', fontWeight: 700 }}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={studentPage >= totalPages}
                  onClick={() => setStudentPage(p => Math.min(totalPages, p + 1))}
                  style={{ padding: '0.35rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: studentPage >= totalPages ? 'not-allowed' : 'pointer', fontWeight: 700 }}
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. CONTENIDO TAB 3: ASIGNATURAS CRÍTICAS Y COBERTURA */}
      {activeSubTab === 'subjects' && data && (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem', boxShadow: '0 2px 6px rgba(0,0,0,0.03)' }}>
          <div style={{ marginBottom: '0.9rem' }}>
            <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
              Panorama Transversal de Asignaturas Críticas y Cobertura de Registro
            </h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
              Identifica qué asignaturas registran mayor reprobación en el liceo y en qué cursos aún no se han cargado calificaciones en el período seleccionado.
            </p>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.81rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#475569', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.6rem 0.55rem', textAlign: 'left' }}>Asignatura</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Cursos c/ Notas</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Alumnos Eval.</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center', color: '#dc2626' }}>Reprobados (&lt;4,0)</th>
                  <th style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>Promedio Liceo</th>
                  <th style={{ padding: '0.6rem 0.55rem', textAlign: 'left' }}>Cursos Sin Notas Registradas (UTP)</th>
                </tr>
              </thead>
              <tbody>
                {data.subjectAlerts.map(sa => (
                  <tr key={sa.subjectName} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.6rem 0.55rem', fontWeight: 800, color: '#0f172a' }}>
                      {sa.subjectName}
                      {sa.isConceptual && (
                        <span style={{ marginLeft: '0.4rem', fontSize: '0.65rem', background: '#ede9fe', color: '#6d28d9', padding: '1px 6px', borderRadius: '999px', fontWeight: 800 }}>
                          Conceptual
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '0.6rem 0.45rem', textAlign: 'center', fontWeight: 700, color: '#334155' }}>
                      {sa.coursesWithGrades} / {sa.coursesCount}
                    </td>
                    <td style={{ padding: '0.6rem 0.45rem', textAlign: 'center', fontWeight: 700 }}>{sa.studentsEvaluated}</td>
                    <td style={{ padding: '0.6rem 0.45rem', textAlign: 'center' }}>
                      {sa.isConceptual ? (
                        <span style={{ color: '#94a3b8' }}>N/A</span>
                      ) : sa.studentsFailed > 0 ? (
                        <span style={{ background: sa.failRatePct >= 25 ? '#fee2e2' : '#fef3c7', color: sa.failRatePct >= 25 ? '#b91c1c' : '#92400e', padding: '2px 8px', borderRadius: '999px', fontWeight: 800, fontSize: '0.75rem' }}>
                          {sa.studentsFailed} ({sa.failRatePct}%)
                        </span>
                      ) : (
                        <span style={{ color: '#16a34a', fontWeight: 700 }}>0 (0%)</span>
                      )}
                    </td>
                    <td style={{ padding: '0.6rem 0.45rem', textAlign: 'center', fontWeight: 900, color: sa.avgGrade && sa.avgGrade >= 5.5 ? '#16a34a' : sa.avgGrade && sa.avgGrade >= 4.0 ? '#2563eb' : '#dc2626' }}>
                      {sa.isConceptual ? 'Concept.' : sa.avgGrade ? roundGrade(sa.avgGrade).toFixed(1) : '-'}
                    </td>
                    <td style={{ padding: '0.6rem 0.55rem' }}>
                      {sa.coursesWithoutGrades.length === 0 ? (
                        <span style={{ color: '#15803d', fontSize: '0.73rem', fontWeight: 700 }}>✓ Todos los cursos con notas</span>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                          {sa.coursesWithoutGrades.map(cn => (
                            <span key={cn} style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: '5px', fontSize: '0.69rem', fontWeight: 700 }}>
                              {cn}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. CONTENIDO TAB 4: RANKING COMPARATIVO, RETIROS Y CONVIVENCIA */}
      {activeSubTab === 'analytics' && data && totals && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: '1.15rem' }}>
          {/* Comparativa de Promedios y Tasas de Promoción */}
          <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem' }}>
            <h3 style={{ margin: '0 0 0.85rem 0', fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <BarChart3 size={18} color="#4f46e5" /> Promedio y Tasa de Promoción por Curso
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {filteredCourses.map(c => {
                const avgPct = c.promedioCurso > 0 ? Math.min(100, Math.round((c.promedioCurso / 7) * 100)) : c.tasaPromocion;
                return (
                  <div key={c.courseName}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                      <span style={{ color: '#1e293b' }}>{c.courseName}</span>
                      <span>
                        <strong style={{ color: '#15803d' }}>Promoc. {c.tasaPromocion}%</strong>
                        {!c.isParvularia && c.promedioCurso > 0 && (
                          <span style={{ color: '#2563eb', marginLeft: '0.5rem' }}>
                            • Nota {roundGrade(c.promedioCurso).toFixed(1)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div style={{ height: '9px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${avgPct}%`, height: '100%', background: c.reprobados > 0 ? 'linear-gradient(90deg, #4f46e5, #f59e0b)' : 'linear-gradient(90deg, #4f46e5, #16a34a)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Retiros y Convivencia Institucional */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            {/* Resumen Convivencia e Inspectoría */}
            <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem' }}>
              <h3 style={{ margin: '0 0 0.85rem 0', fontSize: '1rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <ShieldAlert size={18} color="#d97706" /> Convivencia Escolar, Inspectoría y PIE
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
                <div style={{ background: '#f0fdf4', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#15803d' }}>Anot. Positivas</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#14532d' }}>{totals.anotacionesPositivas}</div>
                </div>
                <div style={{ background: '#fef2f2', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#b91c1c' }}>Anot. Negativas</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#7f1d1d' }}>{totals.anotacionesNegativas}</div>
                </div>
                <div style={{ background: '#fffbeb', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#b45309' }}>Atrasos / Pases</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#78350f' }}>{totals.atrasosTotal}</div>
                  <div style={{ fontSize: '0.65rem', color: '#92400e', fontWeight: 700 }}>{totals.atrasosInjustificados} injustif.</div>
                </div>
                <div style={{ background: '#eef2ff', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#4338ca' }}>Entrevistas</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#312e81' }}>{totals.entrevistasTotal}</div>
                </div>
                <div style={{ background: '#ecfeff', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0e7490' }}>Llamadas Apod.</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#155e75' }}>{totals.llamadasTotal}</div>
                </div>
                <div style={{ background: '#f5f3ff', borderRadius: '10px', padding: '0.7rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#6d28d9' }}>Alumnos PIE</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#4c1d95' }}>{totals.pieCount}</div>
                </div>
              </div>
            </div>

            {/* Nómina rápida de Retiros */}
            <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.15rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#9a3412', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <UserMinus size={18} color="#ea580c" /> Registro Consolidado de Retirados ({data.students.filter(s => s.isRetired).length})
                </h3>
                <button
                  type="button"
                  onClick={() => jumpToStudentFilter('RETIRADO')}
                  style={{ background: '#fff7ed', color: '#c2410c', border: '1px solid #fdba74', borderRadius: '6px', padding: '0.28rem 0.65rem', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                >
                  Ver todos
                </button>
              </div>
              <div style={{ maxHeight: '290px', overflowY: 'auto' }}>
                {data.students.filter(s => s.isRetired).length === 0 ? (
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.82rem' }}>No se registran estudiantes retirados en este año.</p>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.77rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                        <th style={{ padding: '0.4rem' }}>Estudiante</th>
                        <th style={{ padding: '0.4rem' }}>Curso</th>
                        <th style={{ padding: '0.4rem' }}>Fecha / Motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.students.filter(s => s.isRetired).slice(0, 25).map(st => (
                        <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.45rem 0.4rem', fontWeight: 700 }}>{st.fullName}</td>
                          <td style={{ padding: '0.45rem 0.4rem', color: '#475569' }}>{st.courseName}</td>
                          <td style={{ padding: '0.45rem 0.4rem', color: '#c2410c' }}>
                            {st.withdrawalDate || 'S/F'} • {st.withdrawalReason || 'Retiro'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETALLE INDIVIDUAL DEL ESTUDIANTE */}
      {detailStudent && createPortal((
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 2100,
            padding: '1rem'
          }}
        >
          <div style={{ background: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '1.4rem', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#0f172a' }}>{detailStudent.fullName}</h3>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                  RUT: <strong>{detailStudent.run}</strong> • {detailStudent.courseName} ({detailStudent.ciclo})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer', color: '#475569' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ background: SITUATION_META[detailStudent.situation].bg, border: `1px solid ${SITUATION_META[detailStudent.situation].border}`, borderRadius: '10px', padding: '0.8rem 1rem', marginBottom: '1rem' }}>
              <div style={{ fontWeight: 900, color: SITUATION_META[detailStudent.situation].color, fontSize: '0.9rem' }}>
                Situación ({selectedPeriod}): {SITUATION_META[detailStudent.situation].label}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#334155', marginTop: '2px' }}>{detailStudent.situationDetail}</div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.6rem', marginBottom: '1rem', textAlign: 'center' }}>
              <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>Prom. Gral</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#1e3a8a' }}>
                  {detailStudent.promedioGeneral ? roundGrade(detailStudent.promedioGeneral).toFixed(1) : '-'}
                </div>
              </div>
              <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>1° Sem / 2° Sem</div>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#334155', marginTop: '4px' }}>
                  {detailStudent.promedioSem1 ? roundGrade(detailStudent.promedioSem1).toFixed(1) : '-'} / {detailStudent.promedioSem2 ? roundGrade(detailStudent.promedioSem2).toFixed(1) : '-'}
                </div>
              </div>
              <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>Asistencia</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: detailStudent.attendanceAlert ? '#dc2626' : '#059669' }}>
                  {detailStudent.attendancePct !== null ? `${detailStudent.attendancePct}%` : 'S/R'}
                </div>
              </div>
              <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 700 }}>Notas A / R</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: '4px' }}>
                  <span style={{ color: '#2563eb' }}>{detailStudent.azules}</span> / <span style={{ color: '#dc2626' }}>{detailStudent.rojas}</span>
                </div>
              </div>
            </div>

            {detailStudent.failedSubjects.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#991b1b', marginBottom: '0.4rem' }}>
                  Asignaturas con Promedio Bajo 4,0 ({detailStudent.failedSubjects.length}):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {detailStudent.failedSubjects.map((fs, idx) => (
                    <span key={idx} style={{ background: '#fee2e2', color: '#991b1b', padding: '0.3rem 0.65rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 800 }}>
                      {fs.name}: {fs.average.toFixed(1)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.8rem', fontSize: '0.8rem', color: '#334155' }}>
              <strong>Convivencia y Apoyos:</strong> Anotaciones +{detailStudent.obsPositives} / -{detailStudent.obsNegatives} • Atrasos: {detailStudent.latePasses} ({detailStudent.unjustifiedLates} inj.) • Entrevistas: {detailStudent.interviewsCount} • Llamadas: {detailStudent.callsCount}
              {detailStudent.pieFlag && <div style={{ marginTop: '4px', color: '#6d28d9', fontWeight: 700 }}>Programa PIE activo {detailStudent.pieDiagnosis ? `(${detailStudent.pieDiagnosis})` : ''}</div>}
            </div>
          </div>
        </div>
      ), document.body)}

      {/* MODAL ACTA FINAL DIRECTA DESDE EL PANORAMA */}
      {actaCourseName && (
        <FinalActaModal
          courseName={actaCourseName}
          academicYear={selectedYear}
          onClose={() => setActaCourseName(null)}
        />
      )}

      {/* PORTAL DE IMPRESIÓN OFICIAL DEL PANORAMA DEL ESTABLECIMIENTO */}
      {showPrintModal && data && totals && createPortal((
        <div
          className="school-overview-print-portal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.85)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            zIndex: 2200,
            overflowY: 'auto',
            padding: '1.25rem'
          }}
        >
          <style>{`
            @media print {
              @page {
                size: ${printPaper.cssSize};
                margin: ${printMarginCss};
              }
              html, body {
                background: #ffffff !important;
                margin: 0 !important;
                padding: 0 !important;
                height: auto !important;
                overflow: visible !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #root {
                display: none !important;
              }
              .school-overview-print-portal {
                position: static !important;
                display: block !important;
                background: #ffffff !important;
                padding: 0 !important;
                overflow: visible !important;
              }
              .school-overview-print-portal .no-print {
                display: none !important;
              }
              .school-overview-print-sheet {
                width: 100% !important;
                max-width: 100% !important;
                box-shadow: none !important;
                border-radius: 0 !important;
                margin: 0 !important;
                padding: ${printConfig.showOuterBorder ? '5mm' : '0'} !important;
                border: ${printConfig.showOuterBorder ? '1.5px solid #0f172a' : 'none'} !important;
                zoom: ${printConfig.scalePercent / 100} !important;
              }
              .so-avoid-break {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              .so-table thead {
                display: table-header-group !important;
              }
              .so-table tr {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
            }
          `}</style>

          {/* Barra de Control y Configuración de Impresión */}
          <div className="no-print" style={{ width: '100%', maxWidth: `${printPaper.widthMm}mm`, marginBottom: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ background: '#0f172a', color: '#ffffff', padding: '0.75rem 1.15rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.92rem' }}>Vista Previa — Panorama del Establecimiento ({selectedYear})</strong>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={includeNominalInPrint} onChange={e => setIncludeNominalInPrint(e.target.checked)} />
                  Incluir nómina crítica (Reprobados / Retirados / Art. 11)
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={includeSignaturesInPrint} onChange={e => setIncludeSignaturesInPrint(e.target.checked)} />
                  Firmas Dirección / UTP / Inspectoría
                </label>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ background: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '0.45rem 1rem', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Printer size={15} /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  style={{ background: '#334155', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '0.45rem 0.85rem', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cerrar
                </button>
              </div>
            </div>

            <PrintConfigToolbar
              config={printConfig}
              onChange={updatePrintConfig}
              onReset={resetPrintConfig}
              theme="dark"
              showSectionKeepToggle={false}
              showBorderToggle={true}
              reportTitle="Formato de Hoja — Panorama del Establecimiento"
            />
          </div>

          {/* Hoja Imprimible */}
          <div
            className="school-overview-print-sheet"
            style={{
              width: '100%',
              maxWidth: `${printPaper.widthMm}mm`,
              background: '#ffffff',
              borderRadius: '8px',
              padding: '1.25rem',
              boxShadow: '0 20px 40px rgba(0,0,0,0.35)',
              color: '#0f172a',
              fontFamily: 'Arial, sans-serif',
              fontSize: printConfig.density === 'compact' ? '10px' : printConfig.density === 'comfortable' ? '12px' : '11px'
            }}
          >
            {/* Membrete */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1e3a8a', paddingBottom: '8px', marginBottom: '10px' }}>
              <img src="/images/logo_mineduc.jpg" alt="MINEDUC" style={{ height: '38px', objectFit: 'contain' }} />
              <div style={{ textAlign: 'center', flex: 1 }}>
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#1e3a8a' }}>REPÚBLICA DE CHILE • MINISTERIO DE EDUCACIÓN</div>
                <div style={{ fontSize: '13px', fontWeight: 900 }}>{data.institutional.schoolName}</div>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#334155' }}>
                  PANORAMA GENERAL DEL ESTABLECIMIENTO — AÑO {selectedYear} ({selectedPeriod})
                </div>
              </div>
              <img src="/logo.png" alt="Logo Liceo" style={{ height: '40px', objectFit: 'contain' }} />
            </div>

            {/* KPIs Impresos */}
            <div className="so-avoid-break" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', marginBottom: '10px', textAlign: 'center' }}>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#475569' }}>MATRÍCULA INICIAL</div>
                <div style={{ fontSize: '14px', fontWeight: 900 }}>{totals.matriculaInicial}</div>
                <div style={{ fontSize: '8px' }}>Vigentes: {totals.matriculaVigente}</div>
              </div>
              <div style={{ border: '1px solid #86efac', background: '#f0fdf4', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#15803d' }}>PROMOVIDOS</div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#15803d' }}>{totals.promovidos} ({totals.promovidosPctVigentes}%)</div>
                <div style={{ fontSize: '8px' }}>4°M: {totals.egresados4Medio} | Art.11: {totals.promovidosArt11}</div>
              </div>
              <div style={{ border: '1px solid #fca5a5', background: '#fef2f2', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#b91c1c' }}>REPROBADOS</div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#b91c1c' }}>{totals.reprobados} ({totals.reprobadosPctVigentes}%)</div>
                <div style={{ fontSize: '8px' }}>Rend: {totals.repRendimiento} | Inas: {totals.repInasistencia}</div>
              </div>
              <div style={{ border: '1px solid #fdba74', background: '#fff7ed', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#c2410c' }}>RETIRADOS</div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#c2410c' }}>{totals.retirados} ({totals.retiradosPct}%)</div>
                <div style={{ fontSize: '8px' }}>H: {totals.retiradosM} | M: {totals.retiradosF}</div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#1e3a8a' }}>PROMEDIO LICEO</div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#1e3a8a' }}>
                  {totals.promedioGeneralLiceo > 0 ? roundGrade(totals.promedioGeneralLiceo).toFixed(1) : '-'}
                </div>
                <div style={{ fontSize: '8px' }}>Azules: {totals.aprobacionNotasPct}%</div>
              </div>
              <div style={{ border: '1px solid #fde68a', background: '#fffbeb', borderRadius: '6px', padding: '5px' }}>
                <div style={{ fontSize: '8px', fontWeight: 700, color: '#b45309' }}>SIN NOTAS / RIESGO</div>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#92400e' }}>{totals.sinEvaluacion} / {totals.enRiesgo}</div>
                <div style={{ fontSize: '8px' }}>PIE: {totals.pieCount} | Asist: {totals.asistenciaPromedio ?? 'S/R'}%</div>
              </div>
            </div>

            {/* Tabla por Curso Imprimible */}
            <table className="so-table" style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '12px', fontSize: 'inherit' }}>
              <thead>
                <tr style={{ background: '#1e293b', color: '#ffffff' }}>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #334155' }}>Curso</th>
                  <th style={{ padding: '4px 6px', textAlign: 'left', border: '1px solid #334155' }}>Profesor(a) Jefe</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Mat. Inic</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Vigentes</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Promov.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>% Prom.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Reprob.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Retir.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Sin Eval.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Prom.</th>
                  <th style={{ padding: '4px', textAlign: 'center', border: '1px solid #334155' }}>Asist.</th>
                </tr>
              </thead>
              <tbody>
                {filteredCourses.map(c => (
                  <tr key={c.courseName}>
                    <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{c.courseName}</td>
                    <td style={{ padding: '3px 6px', border: '1px solid #cbd5e1' }}>{c.homeroomTeacher}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{c.matInicial}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{c.vigentes}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700, color: '#15803d' }}>{c.promovidos}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{c.tasaPromocion}%</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700, color: c.reprobados > 0 ? '#b91c1c' : '#64748b' }}>{c.reprobados}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center', color: c.retirados > 0 ? '#c2410c' : '#64748b' }}>{c.retirados}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{c.sinEvaluacion}</td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700 }}>
                      {c.isParvularia ? 'Parv.' : c.promedioCurso > 0 ? roundGrade(c.promedioCurso).toFixed(1) : '-'}
                    </td>
                    <td style={{ padding: '3px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{c.asistenciaPromedio !== null ? `${c.asistenciaPromedio}%` : 'S/R'}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Nómina Crítica en Impresión si está habilitada */}
            {includeNominalInPrint && criticalNominalStudents.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ fontWeight: 800, fontSize: '10px', textTransform: 'uppercase', marginBottom: '4px', color: '#0f172a' }}>
                  Nómina de Estudiantes Reprobados, Retirados y Casos Art. 11 ({criticalNominalStudents.length}):
                </div>
                <table className="so-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'inherit' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', color: '#1e293b' }}>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Estudiante</th>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'left' }}>RUT</th>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Curso</th>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Situación</th>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center' }}>Prom.</th>
                      <th style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Detalle / Causa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {criticalNominalStudents.map(st => (
                      <tr key={st.id}>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{st.fullName}</td>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1' }}>{st.run}</td>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1' }}>{st.courseName}</td>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1', fontWeight: 700 }}>{SITUATION_META[st.situation].label}</td>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                          {st.promedioGeneral ? roundGrade(st.promedioGeneral).toFixed(1) : '-'}
                        </td>
                        <td style={{ padding: '2.5px 5px', border: '1px solid #cbd5e1' }}>{st.situationDetail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Firmas */}
            {includeSignaturesInPrint && (
              <div className="so-avoid-break" style={{ marginTop: '28px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', textAlign: 'center', fontSize: '9px' }}>
                <div>
                  <div style={{ borderTop: '1px solid #0f172a', width: '80%', margin: '0 auto', paddingTop: '4px', fontWeight: 800 }}>
                    {data.institutional.utpName}
                  </div>
                  <div>Jefatura Unidad Técnico Pedagógica</div>
                </div>
                <div>
                  <div style={{ borderTop: '1px solid #0f172a', width: '80%', margin: '0 auto', paddingTop: '4px', fontWeight: 800 }}>
                    {data.institutional.inspectorGeneralName}
                  </div>
                  <div>Inspectoría General</div>
                </div>
                <div>
                  <div style={{ borderTop: '1px solid #0f172a', width: '80%', margin: '0 auto', paddingTop: '4px', fontWeight: 800 }}>
                    {data.institutional.directorName}
                  </div>
                  <div>Dirección del Establecimiento</div>
                </div>
              </div>
            )}
          </div>
        </div>
      ), document.body)}
    </div>
  );
};

export default SchoolOverviewModule;
