import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Settings, Award, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { roundGrade, calculateAverage, numberToConcept } from '../utils/gradeCalculations';
import { PrintConfigToolbar } from './PrintConfigToolbar';
import { usePrintConfig, getPaperDimensionsCss, getMarginCss } from '../utils/printSettings';

interface SubjectColumn {
  colNumber: number;
  internalName: string;
  officialCode: number | string;
  officialName: string;
  teacherName: string;
  teacherRun: string;
  teacherStatus: string;
}

interface StudentActaRow {
  listNumber: number;
  id: string;
  fullName: string;
  run: string;
  gender: 'M' | 'F';
  birthDate: string;
  subjectGrades: Record<string, string>;
  promedio: string;
  religion: string;
  orientacion: string;
  attendance: string;
  sf: 'P' | 'R' | 'Y';
  observaciones: string;
}

interface StatsGroup {
  m: number;
  f: number;
  total: number;
}

interface ActaData {
  institution: {
    schoolName: string;
    rbd: string;
    commune: string;
    province: string;
    region: string;
    directorName: string;
    directorRun: string;
  };
  course: {
    name: string;
    level: string;
    modality: string;
    specialty: string;
    academicYear: number;
    homeroomTeacher: string;
    homeroomTeacherRun?: string;
  };
  legal: {
    decretoEvaluacion: string;
    decretoPlanes: string;
    resolucionReconocimiento: string;
  };
  subjectColumns: SubjectColumn[];
  students: StudentActaRow[];
  stats: {
    matInicial: StatsGroup;
    retirados: StatsGroup;
    matFinal: StatsGroup;
    promovidos: StatsGroup;
    repRendimiento: StatsGroup;
    repInasistencia: StatsGroup;
    repTotal: StatsGroup;
  };
  verificationCode: string;
}

interface FinalActaModalProps {
  courseName: string;
  academicYear?: number | string;
  courseData?: any;
  onClose: () => void;
}

export const FinalActaModal: React.FC<FinalActaModalProps> = ({
  courseName,
  academicYear = 2026,
  courseData,
  onClose
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actaData, setActaData] = useState<ActaData | null>(null);
  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [printConfig, updatePrintConfig, resetPrintConfig] = usePrintConfig('acta_final_mineduc', {
    paperSize: 'legal',
    orientation: 'landscape',
    marginPreset: 'narrow',
    scalePercent: 100,
    density: 'compact',
    keepSectionsTogether: true,
    showOuterBorder: false
  });
  const paperDim = getPaperDimensionsCss(printConfig.paperSize, printConfig.orientation);
  const marginCss = getMarginCss(printConfig.marginPreset);

  // Formulario de ajustes de impresión / metadatos oficiales
  const [editableDecretoEval, setEditableDecretoEval] = useState<string>('Decreto N° 67 / 2018');
  const [editableDecretoPlanes, setEditableDecretoPlanes] = useState<string>('Decreto Exento N° 193 / 2019');
  const [editableResolucion, setEditableResolucion] = useState<string>('Res. Ex. N° 0925 de 1982');
  const [editableEncargadoActa, setEditableEncargadoActa] = useState<string>('');
  const [editableEncargadoRun, setEditableEncargadoRun] = useState<string>('');
  const [editableProfesorJefe, setEditableProfesorJefe] = useState<string>('');
  const [editableProfesorRun, setEditableProfesorRun] = useState<string>('');
  const [editableDirector, setEditableDirector] = useState<string>('');
  const [editableDirectorRun, setEditableDirectorRun] = useState<string>('');
  const [editableFechaEmision, setEditableFechaEmision] = useState<string>(() => {
    const today = new Date();
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return `${today.getDate()} de ${meses[today.getMonth()]} de ${today.getFullYear()}`;
  });

  const { token: authContextToken } = useAuth();
  const token = authContextToken || sessionStorage.getItem('ltp_token') || localStorage.getItem('ltp_token') || localStorage.getItem('token') || '';

  const loadActa = async () => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(
        `/api/reports/acta-final?courseName=${encodeURIComponent(courseName)}&academicYear=${academicYear}${token ? `&token=${encodeURIComponent(token)}` : ''}`,
        {
          headers
        }
      );
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Error al obtener datos del acta oficial.');
      }
      const data: ActaData = await res.json();

      // Si se pasa courseData desde GradesOverview, sincronizar al 100% el orden de columnas y notas visuales
      if (courseData && Array.isArray(courseData.subjects) && Array.isArray(courseData.students) && courseData.subjects.length > 0) {
        const visibleRegularSubs = courseData.subjects.filter((s: any) => {
          const l = (s.name || '').toLowerCase();
          return !s.isConceptual && !l.includes('relig') && !l.includes('orientac');
        });

        if (visibleRegularSubs.length > 0) {
          // Reorganizar subjectColumns para coincidir exactamente con el orden en pantalla
          const reorderedCols: SubjectColumn[] = visibleRegularSubs.map((vs: any, idx: number) => {
            const existingCol = data.subjectColumns.find(c => c.internalName.toLowerCase() === vs.name.toLowerCase() || c.officialName.toLowerCase() === vs.name.toLowerCase());
            return {
              colNumber: idx + 1,
              internalName: vs.name,
              officialCode: existingCol?.officialCode || (idx + 1),
              officialName: (existingCol?.officialName || vs.name).toUpperCase(),
              teacherName: (existingCol?.teacherName || vs.teacher || 'DOCENTE ASIGNADO').toUpperCase(),
              teacherRun: existingCol?.teacherRun || '',
              teacherStatus: 'TITULADO'
            };
          });
          data.subjectColumns = reorderedCols;

          // Sincronizar calificaciones por columna y promedios con la pantalla
          data.students = data.students.map((st) => {
            const liveSt = courseData.students.find((ls: any) =>
              (ls.run && st.run && ls.run.replace(/[^0-9k]/gi, '') === st.run.replace(/[^0-9k]/gi, '')) ||
              ls.id === st.id ||
              (ls.fullName && st.fullName && ls.fullName.toLowerCase() === st.fullName.toLowerCase())
            );

            if (liveSt && liveSt.subjectGrades) {
              const updatedSubjectGrades: Record<string, string> = {};
              const numericAverages: number[] = [];

              for (const col of reorderedCols) {
                const subPerf = liveSt.subjectGrades[col.internalName] ||
                  Object.entries(liveSt.subjectGrades).find(([k]) => k.toLowerCase() === col.internalName.toLowerCase())?.[1];

                const rawVal = subPerf?.annualAverage ?? subPerf?.average;
                if (st.sf === 'Y' || rawVal === undefined || rawVal === null || rawVal === '-' || rawVal === '') {
                  updatedSubjectGrades[String(col.colNumber)] = '-';
                } else {
                  const numVal = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(',', '.'));
                  if (!isNaN(numVal) && numVal > 0) {
                    const rounded = roundGrade(numVal);
                    updatedSubjectGrades[String(col.colNumber)] = rounded.toFixed(1).replace('.', ',');
                    numericAverages.push(rounded);
                  } else {
                    updatedSubjectGrades[String(col.colNumber)] = '-';
                  }
                }
              }

              let gpaStr = st.promedio;
              let generalAvgNum = 0;
              if (st.sf !== 'Y') {
                if (typeof liveSt.promedioGeneral === 'number' && liveSt.promedioGeneral > 0) {
                  generalAvgNum = roundGrade(liveSt.promedioGeneral);
                  gpaStr = generalAvgNum.toFixed(1).replace('.', ',');
                } else if (numericAverages.length > 0) {
                  generalAvgNum = calculateAverage(numericAverages) ?? 0;
                  if (generalAvgNum > 0) gpaStr = generalAvgNum.toFixed(1).replace('.', ',');
                }
              }

              // Religión
              const reliPerf = liveSt.subjectGrades['Religión'] ||
                Object.entries(liveSt.subjectGrades).find(([k]) => k.toLowerCase().includes('relig'))?.[1];
              let updatedReli = st.religion;
              if (reliPerf && (reliPerf.annualAverage || reliPerf.average)) {
                const c = numberToConcept(reliPerf.annualAverage ?? reliPerf.average);
                if (c !== '-') updatedReli = c;
              }

              // Orientación
              const orPerf = liveSt.subjectGrades['Orientación'] ||
                Object.entries(liveSt.subjectGrades).find(([k]) => k.toLowerCase().includes('orientac'))?.[1];
              let updatedOrientacion = st.orientacion;
              if (orPerf && (orPerf.annualAverage || orPerf.average)) {
                const c = numberToConcept(orPerf.annualAverage ?? orPerf.average);
                if (c !== '-') updatedOrientacion = c;
              }

              // Recalcular situación final (sf) según Decreto 67/2018 cuando existen calificaciones sincronizadas
              let updatedSf = st.sf;
              let updatedObs = st.observaciones;
              if (st.sf !== 'Y' && numericAverages.length > 0 && generalAvgNum > 0) {
                const failedSubs = numericAverages.filter(v => v < 4.0).length;
                const attVal = parseFloat(String(st.attendance || '92').replace('%', '')) || 0;
                const passesAcademics =
                  (failedSubs === 0 && generalAvgNum >= 4.0) ||
                  (failedSubs === 1 && generalAvgNum >= 4.5) ||
                  (failedSubs === 2 && generalAvgNum >= 5.0);
                const passesAttendance = attVal >= 85.0;
                if (passesAcademics && passesAttendance) {
                  updatedSf = 'P';
                  updatedObs = '';
                } else if (!passesAttendance && passesAcademics) {
                  if (attVal >= 80.0) {
                    updatedSf = 'P';
                    updatedObs = 'Dec. 67 Art. 11';
                  } else {
                    updatedSf = 'R';
                    updatedObs = 'Reprobado Inasistencia';
                  }
                } else {
                  updatedSf = 'R';
                  updatedObs = failedSubs > 0 ? `${failedSubs} asig. reprobadas` : '';
                }
              }

              return {
                ...st,
                subjectGrades: updatedSubjectGrades,
                promedio: gpaStr,
                religion: updatedReli,
                orientacion: updatedOrientacion,
                sf: updatedSf,
                observaciones: updatedObs
              };
            }
            return st;
          });

          // Recalcular cuadro estadístico del acta en base a la nómina sincronizada
          if (data.stats) {
            let matInicialM = 0, matInicialF = 0;
            let retM = 0, retF = 0;
            let promM = 0, promF = 0;
            let repRendM = 0, repRendF = 0;
            let repAsisM = 0, repAsisF = 0;

            data.students.forEach((st) => {
              const isM = st.gender === 'M';
              if (isM) matInicialM++; else matInicialF++;
              if (st.sf === 'Y') {
                if (isM) retM++; else retF++;
              } else if (st.sf === 'P') {
                if (isM) promM++; else promF++;
              } else if (st.sf === 'R') {
                if (String(st.observaciones || '').toLowerCase().includes('inasistencia')) {
                  if (isM) repAsisM++; else repAsisF++;
                } else {
                  if (isM) repRendM++; else repRendF++;
                }
              }
            });

            data.stats = {
              matInicial: { m: matInicialM, f: matInicialF, total: matInicialM + matInicialF },
              retirados: { m: retM, f: retF, total: retM + retF },
              matFinal: { m: matInicialM - retM, f: matInicialF - retF, total: (matInicialM - retM) + (matInicialF - retF) },
              promovidos: { m: promM, f: promF, total: promM + promF },
              repRendimiento: { m: repRendM, f: repRendF, total: repRendM + repRendF },
              repInasistencia: { m: repAsisM, f: repAsisF, total: repAsisM + repAsisF },
              repTotal: { m: repRendM + repAsisM, f: repRendF + repAsisF, total: (repRendM + repAsisM) + (repRendF + repAsisF) }
            };
          }
        }
      }

      setActaData(data);

      setEditableDecretoEval(data.legal.decretoEvaluacion || 'Decreto N° 67 / 2018');
      setEditableDecretoPlanes(data.legal.decretoPlanes || 'Decreto Exento N° 2960 / 2012');
      setEditableResolucion(data.legal.resolucionReconocimiento || 'Res. Ex. N° 0925 de 1982');
      setEditableProfesorJefe(data.course.homeroomTeacher || 'MAGALY DE LAS NIEVES SEGURA NOVOA');
      setEditableProfesorRun(data.course.homeroomTeacherRun || '9.453.480-1');
      setEditableDirector(data.institution.directorName || 'VÍCTOR ROBINSON OJEDA OJEDA');
      setEditableDirectorRun(data.institution.directorRun || '14.230.851-7');
      setEditableEncargadoActa(data.course.homeroomTeacher || 'MAGALY DE LAS NIEVES SEGURA NOVOA');
      setEditableEncargadoRun(data.course.homeroomTeacherRun || '9.453.480-1');
    } catch (err: any) {
      console.error('Error cargando acta:', err);
      setError(err.message || 'No se pudo generar el acta.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActa();
  }, [courseName, academicYear]);

  // Manejo de scroll en body y tecla Escape para volver atrás
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handlePrint = () => {
    window.print();
  };

  const modalContent = (
    <div className="final-acta-portal final-acta-overlay" style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.85)',
      zIndex: 999999,
      display: 'flex',
      flexDirection: 'column',
      overflowY: 'auto'
    }}>
      {/* BARRA SUPERIOR DE ACCIONES (OCULTA AL IMPRIMIR) */}
      <div className="no-print" style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        backgroundColor: '#0f172a',
        borderBottom: '1px solid #334155',
        padding: '0.75rem 1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        color: '#ffffff',
        boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Award size={22} style={{ color: '#fbbf24' }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', letterSpacing: '0.3px' }}>
              ACTA OFICIAL DE CALIFICACIONES FINALES Y PROMOCIÓN ESCOLAR (MINEDUC)
            </div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              {courseName} — Año Lectivo {academicYear}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            onClick={() => setShowConfig(!showConfig)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #475569',
              padding: '0.45rem 0.9rem',
              borderRadius: '6px',
              fontSize: '0.8rem',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            <Settings size={15} /> Metadatos y Firmas
          </button>

          <button
            onClick={loadActa}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #475569',
              padding: '0.45rem 0.8rem',
              borderRadius: '6px',
              fontSize: '0.8rem',
              cursor: 'pointer',
              fontWeight: 600
            }}
            title="Recargar datos desde la base de datos"
          >
            <RefreshCw size={14} /> Recargar
          </button>

          <button
            onClick={handlePrint}
            disabled={loading || !actaData}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#059669',
              color: '#ffffff',
              border: 'none',
              padding: '0.5rem 1.25rem',
              borderRadius: '6px',
              fontSize: '0.85rem',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 700,
              boxShadow: '0 2px 6px rgba(5,150,105,0.4)'
            }}
          >
            <Printer size={16} /> Imprimir Acta (Landscape / Oficio)
          </button>

          <button
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#ef4444',
              color: '#ffffff',
              border: 'none',
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
            title="Cerrar"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* CONFIGURACIÓN DE HOJA Y ESCALA DEL ACTA OFICIAL (OCULTA AL IMPRIMIR) */}
      <div className="no-print" style={{ padding: '0.5rem 1.5rem', backgroundColor: '#0f172a', borderBottom: '1px solid #334155' }}>
        <PrintConfigToolbar
          config={printConfig}
          onChange={updatePrintConfig}
          onReset={resetPrintConfig}
          allowOrientationChange={true}
          showDensity={false}
          theme="dark"
          reportTitle="Configurar Hoja y Escala del Acta Final"
        />
      </div>

      {/* PANEL DESPLEGABLE DE METADATOS Y FIRMAS (OCULTO AL IMPRIMIR) */}
      {showConfig && actaData && (
        <div className="no-print" style={{
          backgroundColor: '#1e293b',
          borderBottom: '2px solid #475569',
          padding: '1.25rem 2rem',
          color: '#f1f5f9',
          fontSize: '0.85rem'
        }}>
          <div style={{ fontWeight: 700, marginBottom: '0.75rem', color: '#38bdf8' }}>
            Ajustes de Decretos Legales y Firmantes Oficiales del Acta
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1rem'
          }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Decreto de Evaluación</label>
              <input
                type="text"
                value={editableDecretoEval}
                onChange={e => setEditableDecretoEval(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Decreto Planes y Programas</label>
              <input
                type="text"
                value={editableDecretoPlanes}
                onChange={e => setEditableDecretoPlanes(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Resolución Reconocimiento Oficial</label>
              <input
                type="text"
                value={editableResolucion}
                onChange={e => setEditableResolucion(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Encargado(a) Confección Acta</label>
              <input
                type="text"
                value={editableEncargadoActa}
                onChange={e => setEditableEncargadoActa(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>R.U.N. Encargado(a)</label>
              <input
                type="text"
                value={editableEncargadoRun}
                onChange={e => setEditableEncargadoRun(e.target.value)}
                placeholder="Ej: 15.654.321-K"
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Profesor(a) Jefe</label>
              <input
                type="text"
                value={editableProfesorJefe}
                onChange={e => setEditableProfesorJefe(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>R.U.N. Profesor(a) Jefe</label>
              <input
                type="text"
                value={editableProfesorRun}
                onChange={e => setEditableProfesorRun(e.target.value)}
                placeholder="Ej: 16.789.012-3"
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Director(a) del Establecimiento</label>
              <input
                type="text"
                value={editableDirector}
                onChange={e => setEditableDirector(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>R.U.N. Director(a)</label>
              <input
                type="text"
                value={editableDirectorRun}
                onChange={e => setEditableDirectorRun(e.target.value)}
                placeholder="Ej: 12.345.678-9"
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Fecha de Emisión</label>
              <input
                type="text"
                value={editableFechaEmision}
                onChange={e => setEditableFechaEmision(e.target.value)}
                style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ÁREA DE CONTENIDO Y VISTA PREVIA IMPRIMIBLE */}
      <div style={{ flex: 1, padding: '1.5rem', display: 'flex', justifyContent: 'center' }}>
        {loading && (
          <div style={{ color: '#ffffff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px', gap: '1rem' }}>
            <RefreshCw className="animate-spin" size={36} style={{ color: '#38bdf8' }} />
            <p style={{ fontWeight: 600 }}>Generando Acta Oficial de Calificaciones Finales y Promoción Escolar...</p>
          </div>
        )}

        {error && !loading && (
          <div style={{ background: '#7f1d1d', border: '1px solid #b91c1c', borderRadius: '8px', padding: '1.5rem', maxWidth: '600px', color: '#fecaca', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <AlertCircle size={28} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: '#ffffff' }}>Error al generar Acta</div>
              <p style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>{error}</p>
              <button onClick={loadActa} style={{ marginTop: '0.75rem', background: '#dc2626', color: '#fff', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600 }}>
                Reintentar
              </button>
            </div>
          </div>
        )}

        {!loading && actaData && (
          <div className="acta-print-container" style={{
            backgroundColor: '#ffffff',
            color: '#000000',
            width: '100%',
            maxWidth: '1240px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
            fontFamily: '"Helvetica Neue", Arial, sans-serif'
          }}>

            {/* ======================================================== */}
            {/* PÁGINA 1: CUADRO GENERAL DE CALIFICACIONES Y PROMOCIÓN   */}
            {/* ======================================================== */}
            <div className="acta-page acta-page-1" style={{
              padding: actaData.students.length > 35 ? '3mm 4mm 2mm 4mm' : '6mm 6mm 4mm 6mm',
              boxSizing: 'border-box'
            }}>
              
              {/* CABECERA GUBERNAMENTAL OFICIAL */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #000000', paddingBottom: '3px', marginBottom: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '32px', height: '32px', border: '1px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '7.5px', textAlign: 'center', lineHeight: '1.1' }}>
                    ESCUDO<br />CHILE
                  </div>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      MINISTERIO DE EDUCACIÓN
                    </div>
                    <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase' }}>
                      DIVISIÓN DE EDUCACIÓN GENERAL
                    </div>
                    <div style={{ fontSize: '7px', color: '#333' }}>
                      DOCUMENTO OFICIAL DEL ESTADO DE CHILE
                    </div>
                  </div>
                </div>

                <div style={{ border: '2px solid #000000', padding: '3px 8px', textAlign: 'center', minWidth: '300px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.4px' }}>
                    ACTA DE REGISTRO DE CALIFICACIONES FINALES Y PROMOCIÓN ESCOLAR
                  </div>
                  <div style={{ fontSize: '8.5px', fontWeight: 800, marginTop: '1px' }}>
                    CURSO: {actaData.course.name.toUpperCase()} — AÑO ESCOLAR: {actaData.course.academicYear}
                  </div>
                </div>
              </div>

              {/* CUADRO IDENTIFICATORIO DEL ESTABLECIMIENTO Y DECRETOS */}
              <div style={{
                border: '1px solid #000000',
                fontSize: '7px',
                lineHeight: '1.2',
                marginBottom: '4px',
                display: 'grid',
                gridTemplateColumns: '1.2fr 1fr'
              }}>
                <div style={{ padding: '2px 4px', borderRight: '1px solid #000000' }}>
                  <div><strong>REGIÓN:</strong> {actaData.institution.region}</div>
                  <div><strong>PROVINCIA:</strong> {actaData.institution.province} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>COMUNA:</strong> {actaData.institution.commune}</div>
                  <div><strong>ESTABLECIMIENTO:</strong> {actaData.institution.schoolName}</div>
                  <div><strong>R.B.D.:</strong> {actaData.institution.rbd}</div>
                  <div><strong>PROFESOR(A) JEFE:</strong> {editableProfesorJefe.toUpperCase()}</div>
                </div>
                <div style={{ padding: '2px 4px' }}>
                  <div><strong>MODALIDAD:</strong> {actaData.course.modality}</div>
                  <div><strong>ESPECIALIDAD:</strong> {actaData.course.specialty}</div>
                  <div><strong>DEC. EVALUACIÓN N°:</strong> {editableDecretoEval}</div>
                  <div><strong>DEC. PLANES Y PROG. N°:</strong> {editableDecretoPlanes}</div>
                  <div><strong>RES. REC. OFICIAL N°:</strong> {editableResolucion}</div>
                </div>
              </div>

              {/* TABLA PRINCIPAL DE ALUMNOS Y NOTAS */}
              <div className="acta-table-scroll-container" style={{ width: '100%', overflowX: 'auto' }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  border: '1px solid #000000',
                  fontSize: actaData.students.length > 35 ? '6px' : '7.2px',
                  textAlign: 'center',
                  lineHeight: actaData.students.length > 35 ? '1.0' : '1.1'
                }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #000000' }}>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '20px' }}>N°</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 3px', textAlign: 'left', minWidth: '160px' }}>
                        NÓMINA DE ALUMNOS (APELLIDOS Y NOMBRES)
                      </th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '58px' }}>R.U.N.</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '14px' }}>SEX</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '46px' }}>F. NAC.</th>
                      <th colSpan={actaData.subjectColumns.length} style={{ border: '1px solid #000', padding: '1.5px', letterSpacing: '0.4px' }}>
                        CALIFICACIONES POR ASIGNATURA O SUBSECTOR (NUMERACIÓN 1 A {actaData.subjectColumns.length})
                      </th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '24px', backgroundColor: '#e2e8f0', fontWeight: 800 }}>PROM.</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '20px' }}>RELI.</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '18px' }}>ORIE.</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '24px' }}>% ASIS</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 1px', width: '18px', fontWeight: 900 }}>S.F.</th>
                      <th rowSpan={2} style={{ border: '1px solid #000', padding: '2px 3px', textAlign: 'left', minWidth: '80px' }}>OBSERVACIONES</th>
                    </tr>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #000000' }}>
                      {actaData.subjectColumns.map(col => (
                        <th
                          key={col.colNumber}
                          style={{
                            border: '1px solid #000',
                            padding: '1.5px 0.5px',
                            width: '22px',
                            fontWeight: 800,
                            fontSize: '7px'
                          }}
                          title={`Columna ${col.colNumber}: [${col.officialCode}] ${col.officialName}`}
                        >
                          {col.colNumber}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {actaData.students.map((st) => (
                      <tr key={st.id} style={{
                        height: actaData.students.length > 35 ? '9.5px' : '12px',
                        borderBottom: '1px solid #000000',
                        backgroundColor: st.sf === 'Y' ? '#f8fafc' : 'transparent'
                      }}>
                        <td style={{ border: '1px solid #000', padding: '0.5px', fontWeight: 700 }}>{st.listNumber}</td>
                        <td style={{ border: '1px solid #000', padding: '0.5px 3px', textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {st.fullName}
                        </td>
                        <td style={{ border: '1px solid #000', padding: '0.5px', fontFamily: 'monospace', fontSize: actaData.students.length > 35 ? '6px' : '6.8px' }}>{st.run}</td>
                        <td style={{ border: '1px solid #000', padding: '0.5px' }}>{st.gender}</td>
                        <td style={{ border: '1px solid #000', padding: '0.5px', fontSize: actaData.students.length > 35 ? '5.8px' : '6.8px' }}>{st.birthDate}</td>

                        {/* NOTAS POR ASIGNATURA */}
                        {actaData.subjectColumns.map(col => {
                          const gradeVal = st.subjectGrades[String(col.colNumber)] || '-';
                          const isRed = gradeVal !== '-' && parseFloat(gradeVal.replace(',', '.')) < 4.0;
                          return (
                            <td
                              key={col.colNumber}
                              style={{
                                border: '1px solid #000',
                                padding: '0.5px',
                                fontFamily: 'monospace',
                                fontWeight: gradeVal !== '-' ? 700 : 400,
                                color: isRed ? '#b91c1c' : '#000000'
                              }}
                            >
                              {gradeVal}
                            </td>
                          );
                        })}

                        {/* PROMEDIO GENERAL */}
                        <td style={{
                          border: '1px solid #000',
                          padding: '0.5px',
                          backgroundColor: '#f1f5f9',
                          fontFamily: 'monospace',
                          fontWeight: 800
                        }}>
                          {st.promedio}
                        </td>

                        {/* RELIGIÓN Y ORIENTACIÓN */}
                        <td style={{ border: '1px solid #000', padding: '0.5px', fontWeight: 600 }}>{st.religion}</td>
                        <td style={{ border: '1px solid #000', padding: '0.5px', color: '#64748b' }}>{st.orientacion}</td>

                        {/* ASISTENCIA */}
                        <td style={{ border: '1px solid #000', padding: '0.5px', fontFamily: 'monospace' }}>{st.attendance}</td>

                        {/* SITUACIÓN FINAL (P / R / Y) */}
                        <td style={{
                          border: '1px solid #000',
                          padding: '0.5px',
                          fontWeight: 900,
                          color: st.sf === 'P' ? '#047857' : st.sf === 'R' ? '#b91c1c' : '#64748b'
                        }}>
                          {st.sf}
                        </td>

                        {/* OBSERVACIONES */}
                        <td style={{ border: '1px solid #000', padding: '0.5px 2px', textAlign: 'left', fontSize: actaData.students.length > 35 ? '5.8px' : '6.5px', whiteSpace: 'nowrap' }}>
                          {st.observaciones}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* PIE DE PÁGINA 1 */}
              <div style={{ marginTop: '3px', display: 'flex', justifyContent: 'space-between', fontSize: '6.5px', color: '#475569' }}>
                <div>
                  <strong>Simbología:</strong> P = Promovido(a) &nbsp;|&nbsp; R = Reprobado(a) &nbsp;|&nbsp; Y = Retirado(a) &nbsp;|&nbsp; RELI: MB (Muy Bueno), B (Bueno), S (Suficiente), I (Insuficiente), N/O (No Observa)
                </div>
                <div>
                  <strong>Cód. Verificación:</strong> {actaData.verificationCode} &nbsp;|&nbsp; PÁGINA 1 DE 2
                </div>
              </div>
            </div>

            {/* SALTO DE PÁGINA PARA IMPRESIÓN */}
            <div className="page-break" style={{ pageBreakBefore: 'always', breakBefore: 'page' }} />

            {/* ======================================================== */}
            {/* PÁGINA 2: SUBSECTORES, RESUMEN ESTADÍSTICO Y FIRMAS      */}
            {/* ======================================================== */}
            <div className="acta-page acta-page-2" style={{
              padding: '5mm 6mm 4mm 6mm',
              boxSizing: 'border-box'
            }}>
              
              {/* CABECERA PÁGINA 2 */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #000', paddingBottom: '3px', marginBottom: '6px' }}>
                <div style={{ fontSize: '8.5px', fontWeight: 800 }}>
                  {actaData.institution.schoolName} — R.B.D. {actaData.institution.rbd}
                </div>
                <div style={{ fontSize: '8.5px', fontWeight: 900, textTransform: 'uppercase' }}>
                  ACTA DE CALIFICACIONES FINALES Y PROMOCIÓN ESCOLAR — PÁGINA 2
                </div>
                <div style={{ fontSize: '7.5px', color: '#475569' }}>
                  CURSO: {actaData.course.name.toUpperCase()} ({actaData.course.academicYear})
                </div>
              </div>

              {/* TABLA DE ASIGNATURAS / SUBSECTORES Y DOCENTES */}
              <div style={{ marginBottom: '8px' }}>
                <div style={{ fontSize: '7.5px', fontWeight: 900, textTransform: 'uppercase', marginBottom: '2px', letterSpacing: '0.4px' }}>
                  NÓMINA DE ASIGNATURAS, SUBSECTORES OFICIALES (MINEDUC) Y DOCENTES A CARGO
                </div>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  border: '1px solid #000',
                  fontSize: '7px'
                }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #000' }}>
                      <th style={{ border: '1px solid #000', padding: '2px', width: '22px', textAlign: 'center' }}>N°</th>
                      <th style={{ border: '1px solid #000', padding: '2px', width: '55px', textAlign: 'center' }}>CÓD. MINEDUC</th>
                      <th style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'left' }}>ASIGNATURA O SUBSECTOR OFICIAL</th>
                      <th style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'left' }}>NOMBRE DEL PROFESOR(A)</th>
                      <th style={{ border: '1px solid #000', padding: '2px', width: '65px', textAlign: 'center' }}>R.U.N.</th>
                      <th style={{ border: '1px solid #000', padding: '2px', width: '55px', textAlign: 'center' }}>CONDICIÓN</th>
                      <th style={{ border: '1px solid #000', padding: '2px', width: '80px', textAlign: 'center' }}>FIRMA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {actaData.subjectColumns.map(col => (
                      <tr key={col.colNumber} style={{ height: '12px', borderBottom: '1px solid #000' }}>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 800 }}>{col.colNumber}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>
                          {col.officialCode}
                        </td>
                        <td style={{ border: '1px solid #000', padding: '1px 4px', fontWeight: 700 }}>
                          {col.officialName}
                        </td>
                        <td style={{ border: '1px solid #000', padding: '1px 4px' }}>
                          {col.teacherName}
                        </td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontFamily: 'monospace', fontSize: '6.5px' }}>
                          {col.teacherRun || '-'}
                        </td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '6.5px' }}>
                          {col.teacherStatus}
                        </td>
                        <td style={{ border: '1px solid #000' }}></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* SECCIÓN INFERIOR: RESUMEN ESTADÍSTICO Y FIRMAS */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1.6fr',
                gap: '8px',
                marginTop: '6px'
              }}>
                
                {/* CUADRO RESUMEN ESTADÍSTICO OFICIAL */}
                <div>
                  <div style={{ fontSize: '7.5px', fontWeight: 900, textTransform: 'uppercase', marginBottom: '2px', letterSpacing: '0.4px' }}>
                    RESUMEN ESTADÍSTICO DE RENDIMIENTO ESCOLAR
                  </div>
                  <table style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    border: '1px solid #000',
                    fontSize: '7px'
                  }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #000' }}>
                        <th style={{ border: '1px solid #000', padding: '2px 3px', textAlign: 'left' }}>CONCEPTO</th>
                        <th style={{ border: '1px solid #000', padding: '2px', width: '35px', textAlign: 'center' }}>VAR. (M)</th>
                        <th style={{ border: '1px solid #000', padding: '2px', width: '35px', textAlign: 'center' }}>DAM. (F)</th>
                        <th style={{ border: '1px solid #000', padding: '2px', width: '40px', textAlign: 'center', backgroundColor: '#e2e8f0' }}>TOTAL</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px' }}>MATRÍCULA INICIAL</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.matInicial.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.matInicial.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 800 }}>{actaData.stats.matInicial.total}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px' }}>RETIRADOS DURANTE EL AÑO</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.retirados.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.retirados.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 800 }}>{actaData.stats.retirados.total}</td>
                      </tr>
                      <tr style={{ backgroundColor: '#f8fafc' }}>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px', fontWeight: 800 }}>MATRÍCULA FINAL</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.matFinal.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.matFinal.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 900 }}>{actaData.stats.matFinal.total}</td>
                      </tr>
                      <tr style={{ color: '#047857' }}>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px', fontWeight: 800 }}>TOTAL PROMOVIDOS (P)</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.promovidos.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.promovidos.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 900 }}>{actaData.stats.promovidos.total}</td>
                      </tr>
                      <tr style={{ color: '#b91c1c' }}>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px' }}>REPROBADOS POR RENDIMIENTO</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.repRendimiento.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.repRendimiento.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 800 }}>{actaData.stats.repRendimiento.total}</td>
                      </tr>
                      <tr style={{ color: '#b91c1c' }}>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px' }}>REPROBADOS POR INASISTENCIA</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.repInasistencia.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center' }}>{actaData.stats.repInasistencia.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 800 }}>{actaData.stats.repInasistencia.total}</td>
                      </tr>
                      <tr style={{ backgroundColor: '#fee2e2', color: '#991b1b' }}>
                        <td style={{ border: '1px solid #000', padding: '1.5px 3px', fontWeight: 800 }}>TOTAL REPROBADOS (R)</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.repTotal.m}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 700 }}>{actaData.stats.repTotal.f}</td>
                        <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 900 }}>{actaData.stats.repTotal.total}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* CUADRO DE FIRMAS Y TIMBRE OFICIAL */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr',
                    gap: '6px',
                    textAlign: 'center',
                    fontSize: '7px'
                  }}>
                    {/* FIRMA 1 */}
                    <div style={{ border: '1px solid #000', padding: '16px 2px 4px 2px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minHeight: '52px' }}>
                      <div style={{ borderTop: '1px dotted #000', paddingTop: '2px' }}>
                        <div style={{ fontWeight: 800 }}>{editableEncargadoActa.toUpperCase()}</div>
                        <div style={{ fontSize: '6.5px' }}>R.U.N. {editableEncargadoRun || '—'}</div>
                        <div style={{ fontWeight: 700, fontSize: '6px', marginTop: '1px' }}>ENCARGADO(A) CONFECCIÓN ACTA</div>
                      </div>
                    </div>

                    {/* FIRMA 2 */}
                    <div style={{ border: '1px solid #000', padding: '16px 2px 4px 2px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minHeight: '52px' }}>
                      <div style={{ borderTop: '1px dotted #000', paddingTop: '2px' }}>
                        <div style={{ fontWeight: 800 }}>{editableProfesorJefe.toUpperCase()}</div>
                        <div style={{ fontSize: '6.5px' }}>R.U.N. {editableProfesorRun || '—'}</div>
                        <div style={{ fontWeight: 700, fontSize: '6px', marginTop: '1px' }}>PROFESOR(A) JEFE</div>
                      </div>
                    </div>

                    {/* FIRMA 3 */}
                    <div style={{ border: '1px solid #000', padding: '16px 2px 4px 2px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minHeight: '52px' }}>
                      <div style={{ borderTop: '1px dotted #000', paddingTop: '2px' }}>
                        <div style={{ fontWeight: 800 }}>{editableDirector.toUpperCase()}</div>
                        <div style={{ fontSize: '6.5px' }}>R.U.N. {editableDirectorRun || '—'}</div>
                        <div style={{ fontWeight: 700, fontSize: '6px', marginTop: '1px' }}>DIRECTOR(A) / TIMBRE</div>
                      </div>
                    </div>
                  </div>

                  {/* LUGAR, FECHA Y CÓDIGO DE VALIDACIÓN */}
                  <div style={{
                    marginTop: '4px',
                    padding: '3px 4px',
                    border: '1px solid #000',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '7px'
                  }}>
                    <div>
                      <strong>LUGAR Y FECHA DE EMISIÓN:</strong> {actaData.institution.commune}, {editableFechaEmision}.
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <svg width="80" height="12" viewBox="0 0 100 16">
                        <rect x="0" y="0" width="2" height="16" fill="#000" />
                        <rect x="3" y="0" width="1" height="16" fill="#000" />
                        <rect x="6" y="0" width="3" height="16" fill="#000" />
                        <rect x="11" y="0" width="1" height="16" fill="#000" />
                        <rect x="14" y="0" width="2" height="16" fill="#000" />
                        <rect x="18" y="0" width="4" height="16" fill="#000" />
                        <rect x="24" y="0" width="1" height="16" fill="#000" />
                        <rect x="27" y="0" width="3" height="16" fill="#000" />
                        <rect x="32" y="0" width="2" height="16" fill="#000" />
                        <rect x="36" y="0" width="1" height="16" fill="#000" />
                        <rect x="39" y="0" width="3" height="16" fill="#000" />
                        <rect x="44" y="0" width="2" height="16" fill="#000" />
                        <rect x="48" y="0" width="4" height="16" fill="#000" />
                        <rect x="54" y="0" width="1" height="16" fill="#000" />
                        <rect x="57" y="0" width="2" height="16" fill="#000" />
                        <rect x="61" y="0" width="3" height="16" fill="#000" />
                        <rect x="66" y="0" width="1" height="16" fill="#000" />
                        <rect x="69" y="0" width="2" height="16" fill="#000" />
                        <rect x="73" y="0" width="4" height="16" fill="#000" />
                        <rect x="79" y="0" width="1" height="16" fill="#000" />
                        <rect x="82" y="0" width="3" height="16" fill="#000" />
                        <rect x="87" y="0" width="2" height="16" fill="#000" />
                        <rect x="91" y="0" width="1" height="16" fill="#000" />
                        <rect x="94" y="0" width="3" height="16" fill="#000" />
                        <rect x="98" y="0" width="2" height="16" fill="#000" />
                      </svg>
                      <div>
                        <strong>CÓD. VERIFICACIÓN:</strong> {actaData.verificationCode}
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* PIE DE PÁGINA 2 */}
              <div style={{ marginTop: '4px', display: 'flex', justifyContent: 'space-between', fontSize: '6.5px', color: '#475569' }}>
                <div>
                  Registro de Calificaciones Finales y Promoción Escolar conforme a normativa vigente MINEDUC (Decreto N° 67 / 2018).
                </div>
                <div>
                  PÁGINA 2 DE 2
                </div>
              </div>

            </div>

          </div>
        )}
      </div>

      {/* ESTILOS DE IMPRESIÓN OFICIAL CONFIGURABLES */}
      <style>{`
        @media print {
          @page {
            size: ${paperDim.cssSize};
            margin: ${marginCss};
          }

          html, body {
            background-color: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* OCULTAR COMPLETAMENTE TODO EL RESTO DE LA APLICACIÓN (#root) */
          #root,
          #root * {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            max-height: 0 !important;
            overflow: hidden !important;
          }

          body > *:not(.final-acta-portal) {
            display: none !important;
            visibility: hidden !important;
          }

          .final-acta-portal,
          .final-acta-portal * {
            visibility: visible !important;
          }

          .final-acta-portal {
            display: block !important;
            position: static !important;
            width: 100% !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            z-index: 99999999 !important;
            overflow: visible !important;
          }

          .no-print,
          .no-print * {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .acta-print-container {
            box-shadow: none !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            zoom: ${printConfig.scalePercent / 100} !important;
          }

          .acta-table-scroll-container {
            overflow: visible !important;
            width: 100% !important;
            display: block !important;
          }

          .acta-table-scroll-container table {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }

          .acta-table-scroll-container thead {
            display: table-header-group !important;
          }

          .acta-table-scroll-container tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .acta-page {
            box-sizing: border-box !important;
            overflow: visible !important;
            border: ${printConfig.showOuterBorder ? '1.5px solid #0f172a' : 'none'} !important;
          }

          .acta-page-1 {
            page-break-before: avoid !important;
            break-before: avoid !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: auto !important;
            break-inside: auto !important;
            overflow: visible !important;
          }

          .acta-page-2 {
            page-break-before: always !important;
            break-before: page !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            overflow: visible !important;
          }

          .page-break {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};

export default FinalActaModal;
