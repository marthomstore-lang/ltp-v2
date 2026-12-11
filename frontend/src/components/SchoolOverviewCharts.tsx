import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PieChart as PieIcon,
  BarChart3,
  Info,
  Printer,
  X,
  BookOpen,
  Users,
  ShieldAlert,
  Clock,
  ChevronRight,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  SchoolOverviewPayload,
  CourseOverviewRow,
  SchoolStudentRow,
  SubjectAlertRow,
  StudentSituation
} from '../types/schoolOverview';
import { roundGrade } from '../utils/gradeCalculations';
import { PrintConfigToolbar } from './PrintConfigToolbar';
import { usePrintConfig, getPaperDimensionsCss, getMarginCss } from '../utils/printSettings';

interface SchoolOverviewChartsProps {
  data: SchoolOverviewPayload;
  filteredCourses: CourseOverviewRow[];
  filteredStudents: SchoolStudentRow[];
  onInspectStudent?: (student: SchoolStudentRow) => void;
  onSelectCourseForDetail?: (courseName: string) => void;
  selectedYear: string;
  selectedPeriod: string;
}

interface DrilldownModalState {
  title: string;
  subtitle: string;
  explanation: string;
  mode: 'students' | 'courses' | 'subject';
  students?: SchoolStudentRow[];
  courses?: CourseOverviewRow[];
  subject?: SubjectAlertRow;
}

const SITUATION_BADGE: Record<StudentSituation, { label: string; bg: string; color: string }> = {
  PROMOVIDO: { label: 'Promovido', bg: '#dcfce7', color: '#15803d' },
  REPROBADO: { label: 'Reprobado', bg: '#fee2e2', color: '#b91c1c' },
  RETIRADO: { label: 'Retirado', bg: '#ffedd5', color: '#c2410c' },
  SIN_EVALUACION: { label: 'Sin Notas', bg: '#f1f5f9', color: '#475569' }
};

/**
 * Envuelve cada tarjeta gráfica con encabezado, descripción visible ("qué muestra este gráfico"),
 * hallazgo automático y botón para abrir la tabla completa de detalle.
 */
const ChartCard: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  explanationTitle: string;
  explanationText: string;
  highlightSummary: string;
  showDetailsBox: boolean;
  onOpenTableDetail?: () => void;
  detailButtonLabel?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  title,
  subtitle,
  icon,
  explanationTitle,
  explanationText,
  highlightSummary,
  showDetailsBox,
  onOpenTableDetail,
  detailButtonLabel = 'Ver detalle completo',
  headerRight,
  children
}) => {
  const [localExpanded, setLocalExpanded] = useState<boolean>(false);
  const detailsVisible = showDetailsBox || localExpanded;

  return (
    <div
      className="soc-avoid-break"
      style={{
        background: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '1.15rem',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            {icon}
            <span>{title}</span>
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: '0.77rem', color: '#64748b' }}>{subtitle}</p>
        </div>

        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {headerRight}
          {!showDetailsBox && (
            <button
              type="button"
              onClick={() => setLocalExpanded(prev => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: localExpanded ? '#eef2ff' : '#f8fafc',
                color: '#4338ca',
                border: '1px solid #c7d2fe',
                borderRadius: '7px',
                padding: '0.28rem 0.58rem',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Info size={13} /> {localExpanded ? 'Ocultar explicación' : 'Qué muestra'}
            </button>
          )}
          {onOpenTableDetail && (
            <button
              type="button"
              onClick={onOpenTableDetail}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                background: '#eef2ff',
                color: '#3730a3',
                border: '1px solid #c7d2fe',
                borderRadius: '7px',
                padding: '0.28rem 0.65rem',
                fontSize: '0.73rem',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              <Eye size={13} /> {detailButtonLabel}
            </button>
          )}
        </div>
      </div>

      {/* Cuadro explicativo visible al abrir */}
      {detailsVisible && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderLeft: '4px solid #4f46e5',
            borderRadius: '8px',
            padding: '0.65rem 0.85rem',
            fontSize: '0.76rem',
            lineHeight: 1.45,
            color: '#334155'
          }}
        >
          <div style={{ fontWeight: 800, color: '#1e3a8a', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Info size={13} color="#4f46e5" />
            <span>{explanationTitle}</span>
          </div>
          <div>{explanationText}</div>
          <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a' }}>{highlightSummary}</div>
        </div>
      )}

      <div>{children}</div>
    </div>
  );
};

export const SchoolOverviewCharts: React.FC<SchoolOverviewChartsProps> = ({
  data,
  filteredCourses,
  filteredStudents,
  onInspectStudent,
  onSelectCourseForDetail,
  selectedYear,
  selectedPeriod
}) => {
  const [showAllExplanations, setShowAllExplanations] = useState<boolean>(true);
  const [courseChartMetric, setCourseChartMetric] = useState<'avg' | 'promotion' | 'risk'>('avg');
  const [cycleChartMetric, setCycleChartMetric] = useState<'counts' | 'rates'>('counts');
  const [drilldown, setDrilldown] = useState<DrilldownModalState | null>(null);
  const [hoveredDonutId, setHoveredDonutId] = useState<string | null>(null);

  // Impresión de informe gráfico
  const [showPrintChartsModal, setShowPrintChartsModal] = useState<boolean>(false);
  const [printConfig, updatePrintConfig, resetPrintConfig] = usePrintConfig('school_overview_charts', {
    paperSize: 'letter',
    orientation: 'portrait',
    marginPreset: 'normal',
    scalePercent: 95,
    density: 'normal',
    keepSectionsTogether: true,
    showOuterBorder: false
  });
  const printPaper = getPaperDimensionsCss(printConfig.paperSize, printConfig.orientation);
  const printMarginCss = getMarginCss(printConfig.marginPreset);

  // 1. Métricas reactivas según filtros activos (ciclo / búsqueda)
  const scopedTotals = useMemo(() => {
    const total = filteredStudents.length;
    const promovidos = filteredStudents.filter(s => s.situation === 'PROMOVIDO');
    const reprobados = filteredStudents.filter(s => s.situation === 'REPROBADO');
    const retirados = filteredStudents.filter(s => s.situation === 'RETIRADO');
    const sinNotas = filteredStudents.filter(s => s.situation === 'SIN_EVALUACION');
    const enRiesgo = filteredStudents.filter(s => s.enRiesgo);
    const art11 = promovidos.filter(s => s.isArt11);
    const parv = promovidos.filter(s => s.isParvularia);
    const egresa4M = promovidos.filter(s => s.isGraduating4Medio);
    const repRend = reprobados.filter(s => s.reprobadoReason === 'Rendimiento');
    const repInas = reprobados.filter(s => s.reprobadoReason === 'Inasistencia');
    const repAmbas = reprobados.filter(s => s.reprobadoReason === 'Rendimiento e Inasistencia');

    return {
      total,
      promovidos,
      reprobados,
      retirados,
      sinNotas,
      enRiesgo,
      art11,
      parv,
      egresa4M,
      repRend,
      repInas,
      repAmbas
    };
  }, [filteredStudents]);

  // 2. Histograma de notas (tramos de promedio general en activos evaluados no Parvularia)
  const gradeBuckets = useMemo(() => {
    const evaluated = filteredStudents.filter(
      s => !s.isRetired && !s.isParvularia && s.promedioGeneral !== null && s.promedioGeneral > 0
    );
    const defs = [
      { id: 'lt4', label: 'Insuficiente (< 4,0)', short: '< 4,0', color: '#dc2626', bg: '#fee2e2', min: 0, max: 3.99 },
      { id: '40_44', label: 'En Alerta (4,0 – 4,4)', short: '4,0–4,4', color: '#f59e0b', bg: '#fef3c7', min: 4.0, max: 4.49 },
      { id: '45_49', label: 'Suficiente (4,5 – 4,9)', short: '4,5–4,9', color: '#0284c7', bg: '#e0f2fe', min: 4.5, max: 4.99 },
      { id: '50_59', label: 'Bueno (5,0 – 5,9)', short: '5,0–5,9', color: '#2563eb', bg: '#dbeafe', min: 5.0, max: 5.99 },
      { id: '60_70', label: 'Muy Bueno (6,0 – 7,0)', short: '6,0–7,0', color: '#16a34a', bg: '#dcfce7', min: 6.0, max: 7.05 }
    ];
    return defs.map(d => {
      const list = evaluated.filter(s => {
        const g = roundGrade(s.promedioGeneral || 0);
        return g >= d.min && g <= d.max;
      });
      const pct = evaluated.length > 0 ? Math.round((list.length / evaluated.length) * 1000) / 10 : 0;
      return { ...d, students: list, count: list.length, pct, totalEvaluated: evaluated.length };
    });
  }, [filteredStudents]);

  // 3. Resumen por ciclos derivado de cursos filtrados
  const cycleChartRows = useMemo(() => {
    const map = new Map<
      string,
      {
        ciclo: string;
        courses: CourseOverviewRow[];
        matInicial: number;
        vigentes: number;
        promovidos: number;
        reprobados: number;
        retirados: number;
        sinEval: number;
        avgWeightedSum: number;
        avgCount: number;
      }
    >();
    for (const c of filteredCourses) {
      const prev = map.get(c.ciclo) || {
        ciclo: c.ciclo,
        courses: [],
        matInicial: 0,
        vigentes: 0,
        promovidos: 0,
        reprobados: 0,
        retirados: 0,
        sinEval: 0,
        avgWeightedSum: 0,
        avgCount: 0
      };
      prev.courses.push(c);
      prev.matInicial += c.matInicial;
      prev.vigentes += c.vigentes;
      prev.promovidos += c.promovidos;
      prev.reprobados += c.reprobados;
      prev.retirados += c.retirados;
      prev.sinEval += c.sinEvaluacion;
      if (!c.isParvularia && c.promedioCurso > 0) {
        prev.avgWeightedSum += c.promedioCurso;
        prev.avgCount += 1;
      }
      map.set(c.ciclo, prev);
    }
    return Array.from(map.values()).map(r => {
      const evalActive = Math.max(0, r.vigentes - (r.ciclo === 'Educación Parvularia' ? 0 : r.sinEval));
      return {
        ...r,
        tasaProm: evalActive > 0 ? Math.round((r.promovidos / evalActive) * 1000) / 10 : 0,
        avgCiclo: r.avgCount > 0 ? Math.round((r.avgWeightedSum / r.avgCount) * 10) / 10 : 0
      };
    });
  }, [filteredCourses]);

  // 4. Distribución de asistencia
  const attendanceBuckets = useMemo(() => {
    const active = filteredStudents.filter(s => !s.isRetired);
    const defs = [
      { id: 'opt', label: 'Óptima (90% – 100%)', color: '#16a34a', bg: '#dcfce7', match: (s: SchoolStudentRow) => s.attendancePct !== null && s.attendancePct >= 90 },
      { id: 'ok', label: 'Aceptable (85% – 89%)', color: '#2563eb', bg: '#dbeafe', match: (s: SchoolStudentRow) => s.attendancePct !== null && s.attendancePct >= 85 && s.attendancePct < 90 },
      { id: 'art11', label: 'Zona Art. 11 (80% – 84%)', color: '#f59e0b', bg: '#fef3c7', match: (s: SchoolStudentRow) => s.attendancePct !== null && s.attendancePct >= 80 && s.attendancePct < 85 },
      { id: 'crit', label: 'Crítica (< 80%)', color: '#dc2626', bg: '#fee2e2', match: (s: SchoolStudentRow) => s.attendancePct !== null && s.attendancePct < 80 },
      { id: 'sr', label: 'Sin Registro Cargado (S/R)', color: '#94a3b8', bg: '#f1f5f9', match: (s: SchoolStudentRow) => s.attendancePct === null }
    ];
    return defs.map(d => {
      const list = active.filter(d.match);
      const pct = active.length > 0 ? Math.round((list.length / active.length) * 1000) / 10 : 0;
      return { ...d, students: list, count: list.length, pct };
    });
  }, [filteredStudents]);

  // 5. Género y Convivencia
  const genderStats = useMemo(() => {
    const buildForGender = (gCode: string, label: string) => {
      const list = filteredStudents.filter(s => s.gender === gCode);
      return {
        code: gCode,
        label,
        list,
        total: list.length,
        promovidos: list.filter(s => s.situation === 'PROMOVIDO').length,
        reprobados: list.filter(s => s.situation === 'REPROBADO').length,
        retirados: list.filter(s => s.situation === 'RETIRADO').length,
        sinEval: list.filter(s => s.situation === 'SIN_EVALUACION').length
      };
    };
    return [buildForGender('M', 'Hombres'), buildForGender('F', 'Mujeres')];
  }, [filteredStudents]);

  const topCriticalSubjects = useMemo(() => {
    return data.subjectAlerts.filter(s => !s.isConceptual).slice(0, 12);
  }, [data.subjectAlerts]);

  // Donut SVG cálculo exacto por dasharray sobre circunferencia r=64 (C ≈ 402.12)
  const donutSegments = useMemo(() => {
    const r = 64;
    const circ = 2 * Math.PI * r;
    const denom = Math.max(1, scopedTotals.total);
    const items = [
      {
        id: 'PROMOVIDO' as StudentSituation,
        label: 'Promovidos',
        count: scopedTotals.promovidos.length,
        color: '#16a34a',
        students: scopedTotals.promovidos
      },
      {
        id: 'REPROBADO' as StudentSituation,
        label: 'Reprobados',
        count: scopedTotals.reprobados.length,
        color: '#dc2626',
        students: scopedTotals.reprobados
      },
      {
        id: 'RETIRADO' as StudentSituation,
        label: 'Retirados',
        count: scopedTotals.retirados.length,
        color: '#f97316',
        students: scopedTotals.retirados
      },
      {
        id: 'SIN_EVALUACION' as StudentSituation,
        label: 'Sin Notas',
        count: scopedTotals.sinNotas.length,
        color: '#94a3b8',
        students: scopedTotals.sinNotas
      }
    ];
    let offsetAcc = 0;
    return items.map(it => {
      const pct = scopedTotals.total > 0 ? Math.round((it.count / denom) * 1000) / 10 : 0;
      const dash = (it.count / denom) * circ;
      const dashOffset = -offsetAcc;
      offsetAcc += dash;
      return { ...it, pct, dash, dashOffset, circ, r };
    });
  }, [scopedTotals]);

  // Textos dinámicos para "Qué muestra"
  const bestCourseProm = useMemo(() => {
    const withEval = filteredCourses.filter(c => c.vigentes > 0);
    if (!withEval.length) return null;
    return [...withEval].sort((a, b) => b.tasaPromocion - a.tasaPromocion)[0];
  }, [filteredCourses]);

  const bestCourseAvg = useMemo(() => {
    const graded = filteredCourses.filter(c => !c.isParvularia && c.promedioCurso > 0);
    if (!graded.length) return null;
    return [...graded].sort((a, b) => b.promedioCurso - a.promedioCurso)[0];
  }, [filteredCourses]);

  const highestRepCourse = useMemo(() => {
    if (!filteredCourses.length) return null;
    return [...filteredCourses].sort((a, b) => b.reprobados - a.reprobados)[0];
  }, [filteredCourses]);

  const openStudentsDrilldown = (title: string, subtitle: string, explanation: string, list: SchoolStudentRow[]) => {
    setDrilldown({
      title,
      subtitle,
      explanation,
      mode: 'students',
      students: list
    });
  };

  // Contenido reutilizable de gráficos (para pantalla e impresión)
  const renderChartsContent = (isPrintLayout = false) => {
    const detailsOpen = isPrintLayout ? true : showAllExplanations;
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPrintLayout ? '1fr' : 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
          gap: '1.15rem'
        }}
      >
        {/* GRÁFICO 1: DONUT DISTRIBUCIÓN GENERAL */}
        <ChartCard
          title="1. Distribución Institucional: Promovidos, Reprobados y Retirados"
          subtitle={`Composición total del liceo (${scopedTotals.total} estudiantes • ${selectedPeriod} ${selectedYear})`}
          icon={<PieIcon size={18} color="#4f46e5" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText="Representa la proporción exacta de todos los estudiantes matriculados en el año escolar según su situación académica/administrativa oficial: Promovidos (Decreto 67/2018 o Parvularia Dec. 481), Reprobados (por rendimiento o inasistencia), Retirados del establecimiento y alumnos vigentes aún sin calificaciones registradas."
          highlightSummary={`Hallazgo actual: ${scopedTotals.promovidos.length} promovidos (${scopedTotals.total > 0 ? Math.round((scopedTotals.promovidos.length / scopedTotals.total) * 1000) / 10 : 0}% del total), ${scopedTotals.reprobados.length} reprobados, ${scopedTotals.retirados.length} retirados y ${scopedTotals.sinNotas.length} sin notas. Haz clic en cualquier arco o categoría para ver su nómina.`}
          showDetailsBox={detailsOpen}
          detailButtonLabel="Ver resumen causales"
          onOpenTableDetail={
            isPrintLayout
              ? undefined
              : () =>
                  openStudentsDrilldown(
                    'Detalle Global de Situación del Establecimiento',
                    `${scopedTotals.reprobados.length} Reprobados • ${scopedTotals.retirados.length} Retirados • ${scopedTotals.sinNotas.length} Sin Notas`,
                    'Se listan primero los estudiantes con alertas de reprobación, retiro o pendientes de evaluación.',
                    [...scopedTotals.reprobados, ...scopedTotals.retirados, ...scopedTotals.sinNotas, ...scopedTotals.art11]
                  )
          }
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', flexWrap: 'wrap', gap: '1rem' }}>
            <svg width="184" height="184" viewBox="0 0 184 184" style={{ flexShrink: 0 }}>
              <circle cx="92" cy="92" r="64" fill="none" stroke="#f1f5f9" strokeWidth="26" />
              <g transform="rotate(-90 92 92)">
                {donutSegments.map(seg =>
                  seg.count > 0 ? (
                    <circle
                      key={seg.id}
                      cx="92"
                      cy="92"
                      r={seg.r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredDonutId === seg.id ? 30 : 26}
                      strokeDasharray={`${seg.dash} ${seg.circ}`}
                      strokeDashoffset={seg.dashOffset}
                      style={{ cursor: isPrintLayout ? 'default' : 'pointer', transition: 'stroke-width 0.15s' }}
                      onMouseEnter={() => !isPrintLayout && setHoveredDonutId(seg.id)}
                      onMouseLeave={() => !isPrintLayout && setHoveredDonutId(null)}
                      onClick={() =>
                        !isPrintLayout &&
                        openStudentsDrilldown(
                          `Estudiantes: ${seg.label} (${seg.count})`,
                          `${seg.pct}% de la matrícula consultada (${scopedTotals.total})`,
                          `Listado completo de estudiantes clasificados como "${seg.label}" bajo normativa vigente.`,
                          seg.students
                        )
                      }
                    >
                      <title>{`${seg.label}: ${seg.count} estudiantes (${seg.pct}%) — Clic para ver nómina`}</title>
                    </circle>
                  ) : null
                )}
              </g>
              <text x="92" y="86" textAnchor="middle" fontSize="24" fontWeight="900" fill="#0f172a">
                {scopedTotals.total}
              </text>
              <text x="92" y="104" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748b">
                MATRICULADOS
              </text>
              <text x="92" y="118" textAnchor="middle" fontSize="10" fontWeight="800" fill="#15803d">
                {scopedTotals.total > 0 ? `${Math.round((scopedTotals.promovidos.length / scopedTotals.total) * 100)}% Prom.` : ''}
              </text>
            </svg>

            <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {donutSegments.map(seg => (
                <button
                  key={seg.id}
                  type="button"
                  disabled={isPrintLayout}
                  onClick={() =>
                    !isPrintLayout &&
                    openStudentsDrilldown(
                      `Estudiantes: ${seg.label} (${seg.count})`,
                      `${seg.pct}% de la matrícula consultada (${scopedTotals.total})`,
                      `Listado nominal exacto de estudiantes en situación "${seg.label}".`,
                      seg.students
                    )
                  }
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.45rem 0.65rem',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: hoveredDonutId === seg.id ? '#f8fafc' : '#ffffff',
                    cursor: isPrintLayout ? 'default' : 'pointer',
                    textAlign: 'left',
                    fontSize: '0.78rem'
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, color: '#1e293b' }}>
                    <span style={{ width: '11px', height: '11px', borderRadius: '3px', background: seg.color, display: 'inline-block' }} />
                    {seg.label}
                  </span>
                  <span style={{ fontWeight: 900, color: seg.color }}>
                    {seg.count} <span style={{ fontWeight: 700, color: '#64748b', fontSize: '0.72rem' }}>({seg.pct}%)</span>
                  </span>
                </button>
              ))}

              <div style={{ marginTop: '4px', padding: '0.45rem 0.65rem', background: '#f8fafc', borderRadius: '8px', fontSize: '0.71rem', color: '#475569' }}>
                <strong>Desglose específico:</strong> Parvularia ({scopedTotals.parv.length}) • Egresan 4°M ({scopedTotals.egresa4M.length}) • Art. 11 ({scopedTotals.art11.length}) • Repr. Rend. ({scopedTotals.repRend.length}) / Inasist. ({scopedTotals.repInas.length})
              </div>
            </div>
          </div>
        </ChartCard>

        {/* GRÁFICO 2: COMPARATIVA POR CICLOS EDUCATIVOS */}
        <ChartCard
          title="2. Comparativa por Niveles / Ciclos Educativos"
          subtitle="Desempeño comparado entre Parvularia, Básica/Laboral, Media HC y Media TP"
          icon={<BarChart3 size={18} color="#0284c7" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText="Agrupa los cursos del establecimiento en los 4 ciclos oficiales MINEDUC para comparar dónde se concentra la matrícula, las tasas de promoción, las repitencias y los retiros. Permite alternar entre cantidad de estudiantes y porcentaje de promoción / promedio."
          highlightSummary={
            cycleChartRows.length > 0
              ? `Hallazgo actual: ${cycleChartRows.map(c => `${c.ciclo.replace('Educación ', '')}: ${c.tasaProm}% prom. (${c.reprobados} repr., ${c.retirados} ret.)`).join(' | ')}.`
              : 'Sin datos de ciclos para el filtro actual.'
          }
          showDetailsBox={detailsOpen}
          detailButtonLabel="Ver tabla por ciclo"
          onOpenTableDetail={
            isPrintLayout
              ? undefined
              : () =>
                  setDrilldown({
                    title: 'Detalle de Cursos por Ciclo Educativo',
                    subtitle: `${filteredCourses.length} cursos visibles`,
                    explanation: 'Desglose completo de cursos agrupados por nivel de enseñanza.',
                    mode: 'courses',
                    courses: filteredCourses
                  })
          }
          headerRight={
            !isPrintLayout ? (
              <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '2px', borderRadius: '7px' }}>
                <button
                  type="button"
                  onClick={() => setCycleChartMetric('counts')}
                  style={{ border: 'none', borderRadius: '5px', padding: '0.2rem 0.5rem', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', background: cycleChartMetric === 'counts' ? '#ffffff' : 'transparent', color: cycleChartMetric === 'counts' ? '#1e3a8a' : '#64748b' }}
                >
                  Estudiantes
                </button>
                <button
                  type="button"
                  onClick={() => setCycleChartMetric('rates')}
                  style={{ border: 'none', borderRadius: '5px', padding: '0.2rem 0.5rem', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', background: cycleChartMetric === 'rates' ? '#ffffff' : 'transparent', color: cycleChartMetric === 'rates' ? '#1e3a8a' : '#64748b' }}
                >
                  % Promoción y Nota
                </button>
              </div>
            ) : undefined
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {cycleChartRows.map(c => {
              const denom = Math.max(1, c.matInicial);
              const wProm = (c.promovidos / denom) * 100;
              const wRep = (c.reprobados / denom) * 100;
              const wRet = (c.retirados / denom) * 100;
              const wSin = Math.max(0, 100 - wProm - wRep - wRet);
              return (
                <div
                  key={c.ciclo}
                  onClick={() =>
                    !isPrintLayout &&
                    setDrilldown({
                      title: `Ciclo: ${c.ciclo}`,
                      subtitle: `${c.courses.length} cursos • ${c.matInicial} matriculados`,
                      explanation: 'Lista de cursos que integran este nivel educativo junto a sus resultados.',
                      mode: 'courses',
                      courses: c.courses
                    })
                  }
                  style={{ cursor: isPrintLayout ? 'default' : 'pointer', padding: '0.45rem 0.6rem', borderRadius: '9px', border: '1px solid #f1f5f9', background: '#fcfdff' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.77rem', fontWeight: 800, marginBottom: '4px' }}>
                    <span style={{ color: '#0f172a' }}>{c.ciclo} ({c.courses.length} cursos)</span>
                    {cycleChartMetric === 'counts' ? (
                      <span style={{ fontSize: '0.73rem' }}>
                        <span style={{ color: '#15803d' }}>P:{c.promovidos}</span> •{' '}
                        <span style={{ color: '#b91c1c' }}>R:{c.reprobados}</span> •{' '}
                        <span style={{ color: '#c2410c' }}>Ret:{c.retirados}</span>{' '}
                        <span style={{ color: '#64748b' }}>/ {c.matInicial}</span>
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.73rem' }}>
                        <strong style={{ color: '#15803d' }}>{c.tasaProm}% Promoción</strong>
                        {c.avgCiclo > 0 && <strong style={{ color: '#2563eb', marginLeft: '8px' }}>• Prom. {roundGrade(c.avgCiclo).toFixed(1)}</strong>}
                      </span>
                    )}
                  </div>
                  {cycleChartMetric === 'counts' ? (
                    <svg width="100%" height="18" preserveAspectRatio="none" viewBox="0 0 100 18" style={{ borderRadius: '6px', overflow: 'hidden', display: 'block', background: '#f1f5f9' }}>
                      <rect x="0" y="0" width={wProm} height="18" fill="#16a34a" />
                      <rect x={wProm} y="0" width={wRep} height="18" fill="#dc2626" />
                      <rect x={wProm + wRep} y="0" width={wRet} height="18" fill="#f97316" />
                      <rect x={wProm + wRep + wRet} y="0" width={wSin} height="18" fill="#94a3b8" />
                    </svg>
                  ) : (
                    <svg width="100%" height="18" preserveAspectRatio="none" viewBox="0 0 100 18" style={{ borderRadius: '6px', overflow: 'hidden', display: 'block', background: '#f1f5f9' }}>
                      <rect x="0" y="0" width={Math.min(100, c.tasaProm)} height="18" fill="#2563eb" />
                    </svg>
                  )}
                </div>
              );
            })}
          </div>
        </ChartCard>

        {/* GRÁFICO 3: CURSO POR CURSO (CON LÍNEAS DE REFERENCIA) */}
        <ChartCard
          title="3. Comparativa Curso por Curso (Pre-Kínder a 4° Medio)"
          subtitle={`Mostrando ${filteredCourses.length} cursos ordenados según jerarquía MINEDUC`}
          icon={<BarChart3 size={18} color="#2563eb" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText={
            courseChartMetric === 'avg'
              ? 'Compara el promedio general de cada curso (escala 1,0 a 7,0). La línea roja marca la nota mínima de aprobación (4,0) y la línea azul destaca el nivel sobresaliente (5,5).'
              : courseChartMetric === 'promotion'
                ? 'Muestra el porcentaje (%) de estudiantes vigentes evaluados que promueven de curso en cada nivel.'
                : 'Suma los estudiantes Reprobados (rojo) y Retirados (naranjo) en cada curso para visualizar rápidamente dónde enfocar planes de retención y apoyo pedagógico.'
          }
          highlightSummary={`Hallazgo actual: ${bestCourseAvg ? `Mejor promedio: ${bestCourseAvg.courseName} (${roundGrade(bestCourseAvg.promedioCurso).toFixed(1)})` : 'Sin promedios aún'} • ${bestCourseProm ? `Mayor promoción: ${bestCourseProm.courseName} (${bestCourseProm.tasaPromocion}%)` : ''} • ${highestRepCourse && highestRepCourse.reprobados > 0 ? `Más reprobados: ${highestRepCourse.courseName} (${highestRepCourse.reprobados})` : 'Sin cursos con reprobación'}.`}
          showDetailsBox={detailsOpen}
          detailButtonLabel="Ver tabla cursos"
          onOpenTableDetail={
            isPrintLayout
              ? undefined
              : () =>
                  setDrilldown({
                    title: 'Tabla Detallada de Cursos',
                    subtitle: `${filteredCourses.length} cursos`,
                    explanation: 'Resumen de cada curso con su matrícula, promovidos, reprobados, retirados y promedios.',
                    mode: 'courses',
                    courses: filteredCourses
                  })
          }
          headerRight={
            !isPrintLayout ? (
              <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '2px', borderRadius: '7px' }}>
                {[
                  { id: 'avg' as const, label: 'Promedio' },
                  { id: 'promotion' as const, label: '% Promoción' },
                  { id: 'risk' as const, label: 'Reprob. + Retir.' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCourseChartMetric(opt.id)}
                    style={{ border: 'none', borderRadius: '5px', padding: '0.2rem 0.5rem', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', background: courseChartMetric === opt.id ? '#ffffff' : 'transparent', color: courseChartMetric === opt.id ? '#1e3a8a' : '#64748b' }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: isPrintLayout ? 'none' : '370px', overflowY: isPrintLayout ? 'visible' : 'auto', paddingRight: '4px' }}>
            {filteredCourses.map(c => {
              const maxRisk = Math.max(1, ...filteredCourses.map(x => x.reprobados + x.retirados));
              let barW = 0;
              let barColor = '#2563eb';
              let valueLabel = '-';

              if (courseChartMetric === 'avg') {
                barW = c.isParvularia ? 100 : c.promedioCurso > 0 ? Math.min(100, (c.promedioCurso / 7) * 100) : 0;
                barColor = c.isParvularia ? '#10b981' : c.promedioCurso >= 5.5 ? '#16a34a' : c.promedioCurso >= 4.0 ? '#2563eb' : '#dc2626';
                valueLabel = c.isParvularia ? 'Parv.' : c.promedioCurso > 0 ? roundGrade(c.promedioCurso).toFixed(1) : 'S/N';
              } else if (courseChartMetric === 'promotion') {
                barW = Math.min(100, c.tasaPromocion);
                barColor = c.tasaPromocion >= 95 ? '#16a34a' : c.tasaPromocion >= 85 ? '#2563eb' : '#d97706';
                valueLabel = `${c.tasaPromocion}%`;
              } else {
                const tot = c.reprobados + c.retirados;
                barW = tot > 0 ? Math.min(100, (tot / maxRisk) * 100) : 0;
                valueLabel = `${c.reprobados}R / ${c.retirados}Ret`;
              }

              return (
                <div
                  key={c.courseName}
                  onClick={() =>
                    !isPrintLayout &&
                    openStudentsDrilldown(
                      `Nómina del Curso: ${c.courseName}`,
                      `PJ: ${c.homeroomTeacher} • Promov.: ${c.promovidos} • Reprob.: ${c.reprobados} • Retir.: ${c.retirados}`,
                      `Estudiantes de ${c.courseName} ordenados por situación de cierre.`,
                      filteredStudents.filter(st => st.courseName === c.courseName)
                    )
                  }
                  style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1.35fr) 2fr 74px', alignItems: 'center', gap: '0.5rem', cursor: isPrintLayout ? 'default' : 'pointer', padding: '2px 4px', borderRadius: '6px' }}
                  title="Clic para abrir el detalle de estudiantes de este curso"
                >
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.courseName}
                  </span>
                  <div style={{ position: 'relative', height: '14px', background: '#f1f5f9', borderRadius: '6px', overflow: 'hidden' }}>
                    {courseChartMetric === 'risk' ? (
                      <div style={{ display: 'flex', width: `${barW}%`, height: '100%' }}>
                        {c.reprobados > 0 && (
                          <div style={{ width: `${(c.reprobados / Math.max(1, c.reprobados + c.retirados)) * 100}%`, background: '#dc2626', height: '100%' }} />
                        )}
                        {c.retirados > 0 && (
                          <div style={{ width: `${(c.retirados / Math.max(1, c.reprobados + c.retirados)) * 100}%`, background: '#f97316', height: '100%' }} />
                        )}
                      </div>
                    ) : (
                      <div style={{ width: `${barW}%`, height: '100%', background: barColor, borderRadius: '6px' }} />
                    )}
                    {courseChartMetric === 'avg' && (
                      <>
                        <div style={{ position: 'absolute', left: `${(4.0 / 7) * 100}%`, top: 0, bottom: 0, width: '1.5px', background: '#ef4444', opacity: 0.7 }} title="Mínimo aprobación (4,0)" />
                        <div style={{ position: 'absolute', left: `${(5.5 / 7) * 100}%`, top: 0, bottom: 0, width: '1.5px', background: '#1e3a8a', opacity: 0.45 }} title="Tramo destacado (5,5)" />
                      </>
                    )}
                  </div>
                  <span style={{ fontSize: '0.73rem', fontWeight: 800, textAlign: 'right', color: '#0f172a' }}>{valueLabel}</span>
                </div>
              );
            })}
          </div>
        </ChartCard>

        {/* GRÁFICO 4: HISTOGRAMA DE DISTRIBUCIÓN DE PROMEDIOS */}
        <ChartCard
          title="4. Distribución de Rendimiento Académico (Tramos de Notas)"
          subtitle="Agrupación por tramo de promedio general en estudiantes evaluados (1° Básico a 4° Medio)"
          icon={<BarChart3 size={18} color="#16a34a" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText="Clasifica a los estudiantes vigentes con calificaciones (excluyendo Parvularia) según su promedio general redondeado bajo Decreto 67: Insuficiente (<4,0), En Alerta (4,0–4,4), Suficiente (4,5–4,9), Bueno (5,0–5,9) y Muy Bueno / Excelencia (6,0–7,0)."
          highlightSummary={`Hallazgo actual: ${gradeBuckets.find(b => b.id === '60_70')?.count || 0} alumnos en tramo de Excelencia (6,0–7,0), ${gradeBuckets.find(b => b.id === '40_44')?.count || 0} en zona de alerta (4,0–4,4) y ${gradeBuckets.find(b => b.id === 'lt4')?.count || 0} con promedio general rojo (<4,0).`}
          showDetailsBox={detailsOpen}
          detailButtonLabel="Ver tramo alerta (<4,5)"
          onOpenTableDetail={
            isPrintLayout
              ? undefined
              : () => {
                  const lowList = [
                    ...(gradeBuckets.find(b => b.id === 'lt4')?.students || []),
                    ...(gradeBuckets.find(b => b.id === '40_44')?.students || [])
                  ];
                  openStudentsDrilldown(
                    `Estudiantes con Promedio General < 4,5 (${lowList.length})`,
                    'Tramos Insuficiente (<4,0) y En Alerta (4,0–4,4)',
                    'Alumnos que requieren refuerzo o seguimiento pedagógico prioritario.',
                    lowList
                  );
                }
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {gradeBuckets.map(b => (
              <div
                key={b.id}
                onClick={() =>
                  !isPrintLayout &&
                  openStudentsDrilldown(
                    `Tramo de Notas: ${b.label} (${b.count})`,
                    `${b.pct}% de ${b.totalEvaluated} estudiantes evaluados`,
                    `Listado de estudiantes cuyo promedio general redondeado está en ${b.short}.`,
                    b.students
                  )
                }
                style={{ cursor: isPrintLayout ? 'default' : 'pointer', padding: '0.35rem 0.5rem', borderRadius: '8px', border: '1px solid #f1f5f9' }}
                title="Clic para listar estudiantes en este rango de notas"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.77rem', fontWeight: 800, marginBottom: '3px' }}>
                  <span style={{ color: b.color }}>{b.label}</span>
                  <span style={{ color: '#0f172a' }}>
                    {b.count} alumnos <span style={{ color: '#64748b', fontWeight: 700 }}>({b.pct}%)</span>
                  </span>
                </div>
                <div style={{ height: '14px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${b.pct}%`, height: '100%', background: b.color, borderRadius: '999px' }} />
                </div>
              </div>
            ))}
          </div>
        </ChartCard>

        {/* GRÁFICO 5: ASIGNATURAS CRÍTICAS DEL LICEO */}
        <ChartCard
          title="5. Ranking de Asignaturas Críticas y Cobertura de Notas"
          subtitle="Top 12 asignaturas según tasa de reprobación transversal (< 4,0) en el establecimiento"
          icon={<BookOpen size={18} color="#dc2626" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText="Mide el porcentaje de alumnos que promedian bajo 4,0 en cada asignatura a lo largo de todos los cursos donde se imparte (excluyendo Religión y Orientación por ser conceptuales), e identifica asignaturas donde aún faltan cursos por registrar notas."
          highlightSummary={
            topCriticalSubjects.length > 0
              ? `Hallazgo actual: ${topCriticalSubjects[0].subjectName} lidera la reprobación con ${topCriticalSubjects[0].failRatePct}% (${topCriticalSubjects[0].studentsFailed}/${topCriticalSubjects[0].studentsEvaluated}, prom. ${topCriticalSubjects[0].avgGrade ? roundGrade(topCriticalSubjects[0].avgGrade).toFixed(1) : '-'}).`
              : 'Sin asignaturas numéricas evaluadas aún.'
          }
          showDetailsBox={detailsOpen}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
            {topCriticalSubjects.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No hay datos de asignaturas para mostrar.</p>
            ) : (
              topCriticalSubjects.map(sa => {
                const barW = Math.min(100, sa.failRatePct);
                return (
                  <div
                    key={sa.subjectName}
                    onClick={() =>
                      !isPrintLayout &&
                      setDrilldown({
                        title: `Detalle de Asignatura: ${sa.subjectName}`,
                        subtitle: `Impartida en ${sa.coursesCount} cursos • Promedio liceo: ${sa.avgGrade ? roundGrade(sa.avgGrade).toFixed(1) : '-'}`,
                        explanation: `${sa.studentsFailed} de ${sa.studentsEvaluated} estudiantes evaluados promedian bajo 4,0 (${sa.failRatePct}%).`,
                        mode: 'subject',
                        subject: sa,
                        students: filteredStudents.filter(st =>
                          st.failedSubjects.some(fs => fs.name.toLowerCase() === sa.subjectName.toLowerCase())
                        )
                      })
                    }
                    style={{ cursor: isPrintLayout ? 'default' : 'pointer', padding: '0.32rem 0.45rem', borderRadius: '8px', border: '1px solid #f1f5f9' }}
                    title="Clic para ver estudiantes reprobados y cursos sin notas en esta asignatura"
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', fontWeight: 700, marginBottom: '2px' }}>
                      <span style={{ color: '#0f172a' }}>
                        {sa.subjectName}{' '}
                        {sa.coursesWithoutGrades.length > 0 && (
                          <span style={{ fontSize: '0.66rem', color: '#b45309', background: '#fef3c7', padding: '1px 5px', borderRadius: '4px' }}>
                            {sa.coursesWithoutGrades.length} c/s notas
                          </span>
                        )}
                      </span>
                      <span style={{ color: sa.failRatePct >= 20 ? '#dc2626' : '#475569', fontWeight: 800 }}>
                        {sa.failRatePct}% repr. ({sa.studentsFailed}/{sa.studentsEvaluated}) • Prom {sa.avgGrade ? roundGrade(sa.avgGrade).toFixed(1) : '-'}
                      </span>
                    </div>
                    <div style={{ height: '10px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${barW}%`, height: '100%', background: sa.failRatePct >= 25 ? '#dc2626' : sa.failRatePct >= 10 ? '#f59e0b' : '#3b82f6' }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ChartCard>

        {/* GRÁFICO 6: GÉNERO, ASISTENCIA Y CONVIVENCIA */}
        <ChartCard
          title="6. Asistencia, Género, PIE y Convivencia Escolar"
          subtitle="Tramos de asistencia, desglose por sexo e indicadores de convivencia e inspectoría"
          icon={<ShieldAlert size={18} color="#d97706" />}
          explanationTitle="¿Qué muestra este gráfico?"
          explanationText="Resume tres dimensiones clave del liceo: (A) distribución de asistencia según umbral 85% del Decreto 67, (B) comparación entre Hombres y Mujeres en promoción/reprobación/retiro, y (C) indicadores de convivencia (anotaciones, atrasos e inclusión PIE)."
          highlightSummary={`Hallazgo actual: ${data.schoolTotals.conAsistenciaCount > 0 ? `Asistencia promedio ${data.schoolTotals.asistenciaPromedio}% (${data.schoolTotals.bajaAsistenciaCount} alumnos < 85%)` : 'Sin % de asistencia masiva cargada aún'} • PIE: ${data.schoolTotals.pieCount} estudiantes • Anotaciones: +${data.schoolTotals.anotacionesPositivas} / -${data.schoolTotals.anotacionesNegativas} • Atrasos: ${data.schoolTotals.atrasosTotal}.`}
          showDetailsBox={detailsOpen}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {/* Tramos de Asistencia */}
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={13} color="#0284c7" /> Distribución de Asistencia (Umbral Dec. 67: 85%)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {attendanceBuckets.map(ab => (
                  <div
                    key={ab.id}
                    onClick={() =>
                      !isPrintLayout &&
                      openStudentsDrilldown(
                        `Asistencia: ${ab.label} (${ab.count})`,
                        `${ab.pct}% de los estudiantes vigentes filtrados`,
                        'Nómina de estudiantes en este rango de asistencia.',
                        ab.students
                      )
                    }
                    style={{ display: 'grid', gridTemplateColumns: '155px 1fr 78px', alignItems: 'center', gap: '0.4rem', cursor: isPrintLayout ? 'default' : 'pointer', fontSize: '0.73rem' }}
                  >
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{ab.label}</span>
                    <div style={{ height: '10px', background: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${ab.pct}%`, height: '100%', background: ab.color }} />
                    </div>
                    <span style={{ textAlign: 'right', fontWeight: 800, color: ab.color }}>
                      {ab.count} ({ab.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Género */}
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.65rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Users size={13} color="#4f46e5" /> Trayectoria por Género (Hombres vs Mujeres)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.55rem' }}>
                {genderStats.map(g => (
                  <div
                    key={g.code}
                    onClick={() =>
                      !isPrintLayout &&
                      openStudentsDrilldown(
                        `Estudiantes — ${g.label} (${g.total})`,
                        `Promovidos: ${g.promovidos} • Reprobados: ${g.reprobados} • Retirados: ${g.retirados}`,
                        `Nómina filtrada por género (${g.label}).`,
                        g.list
                      )
                    }
                    style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '9px', padding: '0.55rem 0.7rem', cursor: isPrintLayout ? 'default' : 'pointer', fontSize: '0.73rem' }}
                  >
                    <div style={{ fontWeight: 900, color: '#0f172a', marginBottom: '3px' }}>
                      {g.label}: {g.total}
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', fontWeight: 700 }}>
                      <span style={{ color: '#15803d' }}>Prom: {g.promovidos}</span>
                      <span style={{ color: '#b91c1c' }}>Repr: {g.reprobados}</span>
                      <span style={{ color: '#c2410c' }}>Ret: {g.retirados}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ChartCard>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Barra superior de control de gráficos */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '0.75rem 1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}
      >
        <div>
          <strong style={{ color: '#0f172a', fontSize: '0.92rem' }}>
            Tablero Gráfico Interactivo del Establecimiento
          </strong>
          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
            Cada gráfico muestra automáticamente su explicación y cifras clave; haz clic en cualquier barra, arco o botón para abrir su detalle exacto.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setShowAllExplanations(prev => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.42rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #c7d2fe',
              background: showAllExplanations ? '#eef2ff' : '#f8fafc',
              color: '#3730a3',
              fontWeight: 800,
              fontSize: '0.78rem',
              cursor: 'pointer'
            }}
          >
            {showAllExplanations ? <EyeOff size={15} /> : <Eye size={15} />}
            {showAllExplanations ? 'Ocultar explicaciones fijas' : 'Mostrar qué muestra cada gráfico'}
          </button>

          <button
            type="button"
            onClick={() => setShowPrintChartsModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '8px',
              border: 'none',
              background: '#1e3a8a',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: '0.78rem',
              cursor: 'pointer'
            }}
          >
            <Printer size={15} /> Imprimir / PDF Gráficos
          </button>
        </div>
      </div>

      {/* Gráficos interactivos */}
      {renderChartsContent(false)}

      {/* MODAL DRILL-DOWN INTERACTIVO AL ABRIR DETALLE DE UN GRÁFICO */}
      {drilldown &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.78)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 2150,
              padding: '1rem'
            }}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: '16px',
                width: '100%',
                maxWidth: '920px',
                maxHeight: '88vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 24px 48px rgba(0,0,0,0.35)'
              }}
            >
              <div style={{ padding: '1rem 1.35rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: '#f8fafc' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900, color: '#0f172a' }}>{drilldown.title}</h3>
                  <div style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 700, marginTop: '2px' }}>{drilldown.subtitle}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>{drilldown.explanation}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrilldown(null)}
                  style={{ background: '#e2e8f0', border: 'none', borderRadius: '8px', padding: '0.35rem', cursor: 'pointer', color: '#334155' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '1rem 1.35rem', overflowY: 'auto' }}>
                {drilldown.mode === 'subject' && drilldown.subject && (
                  <div style={{ marginBottom: '1rem', padding: '0.75rem 0.9rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', fontSize: '0.79rem' }}>
                    <strong>Cursos sin notas en {drilldown.subject.subjectName}: </strong>
                    {drilldown.subject.coursesWithoutGrades.length > 0
                      ? drilldown.subject.coursesWithoutGrades.join(', ')
                      : 'Ninguno — todos los cursos tienen calificaciones registradas.'}
                  </div>
                )}

                {drilldown.mode === 'courses' && drilldown.courses && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', color: '#334155', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        <th style={{ padding: '0.5rem', textAlign: 'left' }}>Curso y Prof. Jefe</th>
                        <th style={{ padding: '0.5rem', textAlign: 'center' }}>Mat. Inic</th>
                        <th style={{ padding: '0.5rem', textAlign: 'center', color: '#15803d' }}>Promov.</th>
                        <th style={{ padding: '0.5rem', textAlign: 'center', color: '#b91c1c' }}>Reprob.</th>
                        <th style={{ padding: '0.5rem', textAlign: 'center', color: '#c2410c' }}>Retir.</th>
                        <th style={{ padding: '0.5rem', textAlign: 'center' }}>Prom.</th>
                        <th style={{ padding: '0.5rem', textAlign: 'right' }}>Ir</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drilldown.courses.map(c => (
                        <tr key={c.courseName} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.5rem' }}>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{c.courseName}</div>
                            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>PJ: {c.homeroomTeacher}</div>
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 700 }}>{c.matInicial}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 800, color: '#15803d' }}>
                            {c.promovidos} ({c.tasaPromocion}%)
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 800, color: '#b91c1c' }}>{c.reprobados}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 800, color: '#c2410c' }}>{c.retirados}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'center', fontWeight: 800 }}>
                            {c.isParvularia ? 'Parv.' : c.promedioCurso > 0 ? roundGrade(c.promedioCurso).toFixed(1) : '-'}
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'right' }}>
                            {onSelectCourseForDetail && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDrilldown(null);
                                  onSelectCourseForDetail(c.courseName);
                                }}
                                style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '0.25rem 0.55rem', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                              >
                                Asignaturas <ChevronRight size={12} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {(drilldown.mode === 'students' || drilldown.mode === 'subject') && drilldown.students && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.79rem' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', color: '#334155', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                        <th style={{ padding: '0.45rem', textAlign: 'center' }}>N°</th>
                        <th style={{ padding: '0.45rem', textAlign: 'left' }}>Estudiante y RUT</th>
                        <th style={{ padding: '0.45rem', textAlign: 'left' }}>Curso</th>
                        <th style={{ padding: '0.45rem', textAlign: 'left' }}>Situación / Detalle</th>
                        <th style={{ padding: '0.45rem', textAlign: 'center' }}>Prom.</th>
                        <th style={{ padding: '0.45rem', textAlign: 'center' }}>Asist.</th>
                        {onInspectStudent && <th style={{ padding: '0.45rem', textAlign: 'right' }}>Ficha</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {drilldown.students.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>
                            No se registran estudiantes en este segmento.
                          </td>
                        </tr>
                      ) : (
                        drilldown.students.map((st, i) => {
                          const meta = SITUATION_BADGE[st.situation];
                          return (
                            <tr key={st.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.45rem', textAlign: 'center', color: '#64748b', fontWeight: 700 }}>{i + 1}</td>
                              <td style={{ padding: '0.45rem' }}>
                                <div style={{ fontWeight: 800, color: '#0f172a' }}>{st.fullName}</div>
                                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{st.run}</div>
                              </td>
                              <td style={{ padding: '0.45rem', fontWeight: 600 }}>{st.courseName}</td>
                              <td style={{ padding: '0.45rem' }}>
                                <span style={{ background: meta.bg, color: meta.color, padding: '2px 7px', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800 }}>
                                  {meta.label}
                                </span>
                                <div style={{ fontSize: '0.69rem', color: '#475569', marginTop: '2px' }}>{st.situationDetail}</div>
                              </td>
                              <td style={{ padding: '0.45rem', textAlign: 'center', fontWeight: 900 }}>
                                {st.promedioGeneral ? roundGrade(st.promedioGeneral).toFixed(1) : '-'}
                              </td>
                              <td style={{ padding: '0.45rem', textAlign: 'center', fontWeight: 700 }}>
                                {st.attendancePct !== null ? `${st.attendancePct}%` : 'S/R'}
                              </td>
                              {onInspectStudent && (
                                <td style={{ padding: '0.45rem', textAlign: 'right' }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDrilldown(null);
                                      onInspectStudent(st);
                                    }}
                                    style={{ background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '0.2rem 0.45rem', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    Ver Ficha
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* PORTAL DE IMPRESIÓN DE GRÁFICOS CON EXPLICACIÓN */}
      {showPrintChartsModal &&
        createPortal(
          <div
            className="school-charts-print-portal"
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.85)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              zIndex: 2250,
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
                #root { display: none !important; }
                .school-charts-print-portal {
                  position: static !important;
                  display: block !important;
                  background: #ffffff !important;
                  padding: 0 !important;
                  overflow: visible !important;
                }
                .school-charts-print-portal .no-print { display: none !important; }
                .school-charts-print-sheet {
                  width: 100% !important;
                  max-width: 100% !important;
                  box-shadow: none !important;
                  border-radius: 0 !important;
                  margin: 0 !important;
                  padding: ${printConfig.showOuterBorder ? '5mm' : '0'} !important;
                  border: ${printConfig.showOuterBorder ? '1.5px solid #0f172a' : 'none'} !important;
                  zoom: ${printConfig.scalePercent / 100} !important;
                }
                .soc-avoid-break {
                  break-inside: avoid !important;
                  page-break-inside: avoid !important;
                }
              }
            `}</style>

            <div className="no-print" style={{ width: '100%', maxWidth: `${printPaper.widthMm}mm`, marginBottom: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ background: '#0f172a', color: '#ffffff', padding: '0.7rem 1.1rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.9rem' }}>Vista Previa Impresión — Informe Gráfico del Establecimiento ({selectedYear})</strong>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.45rem 1rem', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Printer size={15} /> Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPrintChartsModal(false)}
                    style={{ background: '#334155', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.45rem 0.85rem', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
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
                showDensity={false}
                showSectionKeepToggle={false}
                showBorderToggle={true}
                reportTitle="Formato de Hoja — Gráficos del Establecimiento"
              />
            </div>

            <div
              className="school-charts-print-sheet"
              style={{
                width: '100%',
                maxWidth: `${printPaper.widthMm}mm`,
                background: '#ffffff',
                borderRadius: '8px',
                padding: '1.2rem',
                boxShadow: '0 20px 40px rgba(0,0,0,0.35)',
                color: '#0f172a'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1e3a8a', paddingBottom: '8px', marginBottom: '12px' }}>
                <img src="/images/logo_mineduc.jpg" alt="MINEDUC" style={{ height: '38px', objectFit: 'contain' }} />
                <div style={{ textAlign: 'center', flex: 1 }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#1e3a8a' }}>REPÚBLICA DE CHILE • MINISTERIO DE EDUCACIÓN</div>
                  <div style={{ fontSize: '13px', fontWeight: 900 }}>{data.institutional.schoolName}</div>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#334155' }}>
                    INFORME GRÁFICO CONSOLIDADO DEL ESTABLECIMIENTO — AÑO {selectedYear} ({selectedPeriod})
                  </div>
                </div>
                <img src="/logo.png" alt="Logo Liceo" style={{ height: '40px', objectFit: 'contain' }} />
              </div>

              {renderChartsContent(true)}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
export default SchoolOverviewCharts;
