import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, User, Users, Save, FileSpreadsheet, Award, Layers } from 'lucide-react';
import Swal from 'sweetalert2';
import {
  PERSONALITY_REPORT_TEMPLATES,
  ReportLevelKey,
  detectReportTemplateKey,
  getQualifierStyle
} from '../utils/personalityIndicators';
import {
  roundGrade,
  formatGrade,
  isConceptualSubject as isConceptualSubjectUtil,
  numberToConcept as numberToConceptUtil
} from '../utils/gradeCalculations';
import { PrintConfigToolbar } from './PrintConfigToolbar';
import { usePrintConfig, getPaperDimensionsCss, getMarginCss } from '../utils/printSettings';

// HELPERS PARA ASIGNATURAS CONCEPTUALES (RELIGIÓN Y ORIENTACIÓN - DECRETOS 67/2018 Y 924/1983 MINEDUC)
export const isConceptualSubject = isConceptualSubjectUtil;
export const numberToConcept = numberToConceptUtil;

export interface SubjectSemesterBreakdown {
  n1?: number | string;
  n2?: number | string;
  n3?: number | string;
  n4?: number | string;
  n5?: number | string;
  n6?: number | string;
  n7?: number | string;
  n8?: number | string;
  n9?: number | string;
  n10?: number | string;
  average?: number | string;
}

export interface SubjectGrade {
  name: string;
  isConceptual?: boolean;
  n1?: number | string;
  n2?: number | string;
  n3?: number | string;
  n4?: number | string;
  n5?: number | string;
  n6?: number | string;
  n7?: number | string;
  n8?: number | string;
  n9?: number | string;
  n10?: number | string;
  average?: number | string;
  annualAverage?: number | string;
  sem1?: SubjectSemesterBreakdown;
  sem2?: SubjectSemesterBreakdown;
}

export interface StudentReportData {
  id: string;
  listNumber?: number;
  fullName: string;
  run: string;
  course: string;
  promedioGeneral: number | string;
  promedioSem1?: number | string;
  promedioSem2?: number | string;
  azules: number;
  rojas: number;
  subjectGrades: SubjectGrade[];
  homeroomTeacher?: string;
}

interface PrintGradeReportModalProps {
  courseName: string;
  academicYear?: number | string;
  period?: string;
  homeroomTeacher?: string;
  directorName?: string;
  students: StudentReportData[];
  onClose: () => void;
  initialStudentId?: string;
  initialReportType?: 'grades' | 'personality' | 'both';
  initialScaleMode?: 'decimal' | 'entera';
}

export const PrintGradeReportModal: React.FC<PrintGradeReportModalProps> = ({
  courseName,
  academicYear = 2026,
  period = '1er Semestre',
  homeroomTeacher,
  directorName = 'Dirección del Establecimiento',
  students = [],
  onClose,
  initialStudentId,
  initialReportType = 'grades',
  initialScaleMode = 'decimal'
}) => {
  const [printMode, setPrintMode] = useState<'single' | 'all'>('single');
  const [reportType, setReportType] = useState<'grades' | 'personality' | 'both'>(initialReportType);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || (students.length > 0 ? students[0].id : '')
  );
  // Configuración persistente de hoja e impresión (Papel, Márgenes, Escala, Densidad)
  const [printConfig, updatePrintConfig, resetPrintConfig] = usePrintConfig('grade_and_home_reports', {
    paperSize: 'letter',
    orientation: 'portrait',
    marginPreset: 'narrow',
    scalePercent: 100,
    density: 'compact',
    keepSectionsTogether: true,
    showOuterBorder: false
  });
  const printScale = printConfig.scalePercent;
  const setPrintScale = (pct: number) => updatePrintConfig({ scalePercent: pct });
  const paperDim = getPaperDimensionsCss(printConfig.paperSize, printConfig.orientation);
  const marginCss = getMarginCss(printConfig.marginPreset);
  // Escala de notas en el informe (decimal 1.0-7.0 o entera 10-70)
  const [gradeScaleMode, setGradeScaleMode] = useState<'decimal' | 'entera'>(initialScaleMode);

  // Pauta oficial de Informe al Hogar / Personalidad según nivel del curso
  const [reportLevelKey, setReportLevelKey] = useState<ReportLevelKey>(() =>
    detectReportTemplateKey(courseName)
  );
  const [allReportsMap, setAllReportsMap] = useState<Record<string, any>>({});
  const [savingPersonality, setSavingPersonality] = useState<boolean>(false);

  // Obtener profesor jefe inicial válido
  const resolveInitialHomeroomTeacher = () => {
    if (homeroomTeacher && homeroomTeacher !== 'Profesor(a) Jefe' && homeroomTeacher !== 'Sin Asignar') {
      return homeroomTeacher.startsWith('Prof.') || homeroomTeacher.startsWith('Educ.') ? homeroomTeacher : `Prof. ${homeroomTeacher}`;
    }
    const foundInStudents = students.find(s => s.homeroomTeacher && s.homeroomTeacher !== 'Profesor(a) Jefe' && s.homeroomTeacher !== 'Sin Asignar');
    if (foundInStudents && foundInStudents.homeroomTeacher) {
      const t = foundInStudents.homeroomTeacher;
      return t.startsWith('Prof.') || t.startsWith('Educ.') ? t : `Prof. ${t}`;
    }
    return '';
  };

  // Nombres editables para las firmas
  const [teacherInput, setTeacherInput] = useState<string>(resolveInitialHomeroomTeacher);
  const [directorInput, setDirectorInput] = useState<string>(directorName);
  const [staffList, setStaffList] = useState<any[]>([]);

  useEffect(() => {
    setReportLevelKey(detectReportTemplateKey(courseName));
  }, [courseName]);

  // Carga automática y persistente del profesor jefe oficial del curso
  useEffect(() => {
    if (homeroomTeacher && homeroomTeacher !== 'Profesor(a) Jefe' && homeroomTeacher !== 'Sin Asignar') {
      const formatted = homeroomTeacher.startsWith('Prof.') || homeroomTeacher.startsWith('Educ.') ? homeroomTeacher : `Prof. ${homeroomTeacher}`;
      setTeacherInput(formatted);
      return;
    }
    const foundInStudents = students.find(s => s.homeroomTeacher && s.homeroomTeacher !== 'Profesor(a) Jefe' && s.homeroomTeacher !== 'Sin Asignar');
    if (foundInStudents && foundInStudents.homeroomTeacher) {
      const t = foundInStudents.homeroomTeacher;
      const formatted = t.startsWith('Prof.') || t.startsWith('Educ.') ? t : `Prof. ${t}`;
      setTeacherInput(formatted);
      return;
    }

    // Consulta de respaldo directa a la nómina de cursos de la institución
    fetch('/api/courses')
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.courses)) {
          const normCourse = courseName.toLowerCase().replace(/[^a-z0-9]/g, '');
          const found = data.courses.find((c: any) => {
            const nc = (c.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return nc === normCourse || nc.includes(normCourse) || normCourse.includes(nc);
          });
          if (found && found.teacher && found.teacher !== 'Sin Asignar' && found.teacher !== 'Profesor(a) Jefe') {
            const t = found.teacher.trim();
            const formatted = t.startsWith('Prof.') || t.startsWith('Educ.') ? t : `Prof. ${t}`;
            setTeacherInput(formatted);
          }
        }
      })
      .catch(() => {});
  }, [homeroomTeacher, courseName, students]);

  useEffect(() => {
    fetch('/api/staff')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setStaffList(data);
        }
      })
      .catch(() => {});

    fetch('/api/config/institutional-settings')
      .then(res => res.json())
      .then(data => {
        if (data && data.directorName) {
          setDirectorInput(data.directorName);
        }
      })
      .catch(() => {});

    fetch('/api/personality-reports')
      .then(res => res.json())
      .then(data => {
        if (data && data.reports) {
          setAllReportsMap(data.reports);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleTriggerPrint = () => {
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const selectedStudent = students.find(s => s.id === selectedStudentId) || students[0];
  const studentsToPrint = printMode === 'all' ? students : selectedStudent ? [selectedStudent] : [];

  const getStudentReportKey = (st: StudentReportData) =>
    String(st.id || st.run || st.fullName || 'student').trim();

  const getStudentEvaluation = (st: StudentReportData) => {
    const key = getStudentReportKey(st);
    const byId = allReportsMap[key];
    const isBaseYear2026 = (Number(academicYear) || 2026) === 2026;
    const byRun = isBaseYear2026 && st.run ? allReportsMap[String(st.run).trim()] : undefined;
    return byId || byRun || { sem1: {}, sem2: {}, observations: '' };
  };

  const handleUpdateIndicator = (
    st: StudentReportData,
    semester: 'sem1' | 'sem2',
    indicatorId: string,
    value: string
  ) => {
    const key = getStudentReportKey(st);
    setAllReportsMap(prev => {
      const existing = prev[key] || { sem1: {}, sem2: {}, observations: '' };
      return {
        ...prev,
        [key]: {
          ...existing,
          studentName: st.fullName,
          studentRun: st.run,
          course: st.course || courseName,
          levelKey: reportLevelKey,
          [semester]: {
            ...(existing[semester] || {}),
            [indicatorId]: value
          }
        }
      };
    });
  };

  const handleUpdateObservations = (st: StudentReportData, text: string) => {
    const key = getStudentReportKey(st);
    setAllReportsMap(prev => {
      const existing = prev[key] || { sem1: {}, sem2: {}, observations: '' };
      return {
        ...prev,
        [key]: {
          ...existing,
          studentName: st.fullName,
          studentRun: st.run,
          course: st.course || courseName,
          levelKey: reportLevelKey,
          observations: text
        }
      };
    });
  };

  const handleQuickFillStudent = (st: StudentReportData, semester: 'sem1' | 'sem2', qualifier: string) => {
    const tpl = PERSONALITY_REPORT_TEMPLATES[reportLevelKey];
    const nextSem: Record<string, string> = {};
    tpl.ambitos.forEach(amb =>
      amb.sections.forEach(sec =>
        sec.indicators.forEach(ind => {
          nextSem[ind.id] = qualifier;
        })
      )
    );
    const key = getStudentReportKey(st);
    setAllReportsMap(prev => {
      const existing = prev[key] || { sem1: {}, sem2: {}, observations: '' };
      return {
        ...prev,
        [key]: {
          ...existing,
          studentName: st.fullName,
          studentRun: st.run,
          course: st.course || courseName,
          levelKey: reportLevelKey,
          [semester]: nextSem
        }
      };
    });
  };

  const handleSaveStudentPersonality = async (st: StudentReportData) => {
    if (!st) return;
    setSavingPersonality(true);
    try {
      const key = getStudentReportKey(st);
      const evalData = getStudentEvaluation(st);
      const authToken = sessionStorage.getItem('ltp_token') || '';
      const res = await fetch('/api/personality-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          studentKey: key,
          reportData: {
            studentName: st.fullName,
            studentRun: st.run,
            course: st.course || courseName,
            levelKey: reportLevelKey,
            sem1: evalData.sem1 || {},
            sem2: evalData.sem2 || {},
            observations: evalData.observations || ''
          }
        })
      });
      if (!res.ok) throw new Error('Error al guardar en Supabase');
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Informe de ${st.fullName} guardado`,
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err: any) {
      Swal.fire('Error', err.message || 'No se pudo guardar el informe', 'error');
    } finally {
      setSavingPersonality(false);
    }
  };

  // Actualizar automáticamente el profesor jefe si el estudiante seleccionado tiene uno asignado
  useEffect(() => {
    if (selectedStudent && selectedStudent.homeroomTeacher && selectedStudent.homeroomTeacher !== 'Sin Asignar' && selectedStudent.homeroomTeacher !== 'Profesor(a) Jefe') {
      const t = selectedStudent.homeroomTeacher.trim();
      const formatted = t.startsWith('Prof.') || t.startsWith('Educ.')
        ? t
        : `Prof. ${t}`;
      setTeacherInput(formatted);
    }
  }, [selectedStudentId, selectedStudent]);

  // Función para filtrar solo las asignaturas que tienen al menos una nota o promedio válido
  const hasAnyGrade = (sub: SubjectGrade) => {
    const isConceptStr = (v: any) => typeof v === 'string' && ['MB', 'B', 'S', 'I'].includes(v.trim().toUpperCase());
    if (period === 'Anual') {
      const hasSem1Note = sub.sem1 && ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'].some(k => {
        const val = (sub.sem1 as any)[k];
        return val !== undefined && val !== null && val !== '' && val !== '-' && val !== 0 && val !== '0';
      });
      const hasSem1Avg = sub.sem1?.average && sub.sem1.average !== '-';
      const hasSem2Note = sub.sem2 && ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'].some(k => {
        const val = (sub.sem2 as any)[k];
        return val !== undefined && val !== null && val !== '' && val !== '-' && val !== 0 && val !== '0';
      });
      const hasSem2Avg = sub.sem2?.average && sub.sem2.average !== '-';
      const hasAnnAvg = sub.annualAverage && sub.annualAverage !== '-';
      if (hasSem1Note || hasSem1Avg || hasSem2Note || hasSem2Avg || hasAnnAvg) return true;
    }
    const keys: (keyof SubjectGrade)[] = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10'];
    const hasNote = keys.some(k => {
      const val = sub[k];
      if (val === undefined || val === null || val === '' || val === '-' || val === 0 || val === '0') return false;
      if (isConceptStr(val)) return true;
      const num = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
      return !isNaN(num) && num > 0;
    });
    const hasAvg = sub.average && sub.average !== '-' && (isConceptStr(sub.average) || (!isNaN(typeof sub.average === 'number' ? sub.average : parseFloat(String(sub.average).replace(',', '.'))) && Number(sub.average) > 0));
    return hasNote || Boolean(hasAvg);
  };

  const currentTemplate = PERSONALITY_REPORT_TEMPLATES[reportLevelKey];

  const modalContent = (
    <div className="print-grade-modal-portal print-modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 999999,
      padding: '1rem',
      fontFamily: 'Inter, sans-serif'
    }}>
      {/* IMPRESION CSS OBLIGATORIA EN PANTALLA Y EN IMPRESORA */}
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
            min-height: 100% !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* Ocultar aplicación principal (#root) y todo lo ajeno al modal */
          #root,
          #root * {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            max-height: 0 !important;
            overflow: hidden !important;
          }

          body > *:not(.print-grade-modal-portal) {
            display: none !important;
            visibility: hidden !important;
          }

          .print-grade-modal-portal,
          .print-grade-modal-portal * {
            visibility: visible !important;
          }

          .print-grade-modal-portal {
            display: block !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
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

          .print-only {
            display: block !important;
          }

          .print-modal-dialog {
            max-width: 100% !important;
            width: 100% !important;
            max-height: none !important;
            height: auto !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            display: block !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .print-modal-scroll-area {
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            height: auto !important;
            display: block !important;
          }

          .printable-report-page {
            page-break-after: always !important;
            break-after: page !important;
            box-shadow: none !important;
            border: ${printConfig.showOuterBorder ? '1.5px solid #0f172a' : 'none'} !important;
            border-radius: 0 !important;
            margin: 0 auto !important;
            padding: ${printConfig.showOuterBorder ? '3mm 4mm' : '0'} !important;
            width: 100% !important;
            max-width: 100% !important;
            background: #ffffff !important;
            box-sizing: border-box !important;
            zoom: ${printScale / 100} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          .grade-report-page {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .personality-report-page {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }

          .personality-ambito-block {
            page-break-inside: auto !important;
            break-inside: auto !important;
          }

          .personality-ambito-thead {
            display: table-header-group !important;
          }

          .personality-section-tbody.keep-together {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .personality-section-header-row {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }

          .personality-footer-block {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .printable-report-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }

          table {
            page-break-inside: auto;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          thead {
            display: table-header-group;
          }

          tr, td, th {
            page-break-inside: avoid;
            break-inside: avoid;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
        .print-only {
          display: none;
        }
      `}</style>

      <div className="print-modal-dialog" style={{
        background: '#ffffff',
        borderRadius: '16px',
        maxWidth: '1020px',
        width: '100%',
        maxHeight: '95vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
        border: '1px solid #e2e8f0',
        overflow: 'hidden'
      }}>

        {/* CONTROLES SUPERIORES (NO SE IMPRIMEN) */}
        <div className="no-print" style={{
          padding: '1rem 1.5rem',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Printer color="#4f46e5" size={22} />
                Emisión de Informes Oficiales — {courseName}
              </h2>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                Año Lectivo: {academicYear} | Período: {period}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              {/* SELECTOR DE TIPO DE INFORME */}
              <div style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '8px', gap: '2px' }}>
                <button
                  onClick={() => setReportType('grades')}
                  style={{
                    border: 'none',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    background: reportType === 'grades' ? '#ffffff' : 'transparent',
                    color: reportType === 'grades' ? '#4f46e5' : '#475569',
                    boxShadow: reportType === 'grades' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  <FileSpreadsheet size={14} /> Notas
                </button>
                <button
                  onClick={() => setReportType('personality')}
                  style={{
                    border: 'none',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    background: reportType === 'personality' ? '#ffffff' : 'transparent',
                    color: reportType === 'personality' ? '#0f766e' : '#475569',
                    boxShadow: reportType === 'personality' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  <Award size={14} /> Informe Hogar / Personalidad
                </button>
                <button
                  onClick={() => setReportType('both')}
                  style={{
                    border: 'none',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    background: reportType === 'both' ? '#ffffff' : 'transparent',
                    color: reportType === 'both' ? '#1e40af' : '#475569',
                    boxShadow: reportType === 'both' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  <Layers size={14} /> Ambos
                </button>
              </div>

              {/* SELECTOR MODO DE IMPRESIÓN */}
              <div style={{ display: 'flex', background: '#cbd5e1', padding: '3px', borderRadius: '8px' }}>
                <button
                  onClick={() => setPrintMode('single')}
                  style={{
                    border: 'none',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    background: printMode === 'single' ? '#ffffff' : 'transparent',
                    color: printMode === 'single' ? '#4f46e5' : '#475569',
                    boxShadow: printMode === 'single' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  <User size={14} /> 1 por 1
                </button>
                <button
                  onClick={() => setPrintMode('all')}
                  style={{
                    border: 'none',
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    background: printMode === 'all' ? '#ffffff' : 'transparent',
                    color: printMode === 'all' ? '#4f46e5' : '#475569',
                    boxShadow: printMode === 'all' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                  }}
                >
                  <Users size={14} /> Curso ({students.length})
                </button>
              </div>

              {/* SELECTOR DE ESTUDIANTE INDIVIDUAL */}
              {printMode === 'single' && (
                <select
                  value={selectedStudentId}
                  onChange={e => setSelectedStudentId(e.target.value)}
                  style={{
                    padding: '0.42rem 0.7rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    color: '#0f172a',
                    background: '#ffffff',
                    maxWidth: '240px'
                  }}
                >
                  {students.map((st, idx) => (
                    <option key={st.id} value={st.id}>
                      {(st.listNumber || idx + 1)}. {st.fullName}
                    </option>
                  ))}
                </select>
              )}

              {/* SELECTOR DE ESCALA DE IMPRESIÓN */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#e2e8f0', padding: '3px 8px', borderRadius: '8px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155' }}>
                  📏 Zoom:
                </span>
                <select
                  value={printScale}
                  onChange={e => setPrintScale(Number(e.target.value))}
                  style={{
                    padding: '0.36rem 0.5rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    background: '#ffffff',
                    color: '#0f172a',
                    cursor: 'pointer'
                  }}
                  title="Ajuste de escala para asegurar que el informe quepa en 1 sola hoja de papel"
                >
                  <option value={100}>100% (Ajuste 1 Hoja)</option>
                  <option value={90}>90% (Compacto)</option>
                  <option value={85}>85% (Recomendado TP)</option>
                  <option value={80}>80% (Reducido)</option>
                  <option value={75}>75% (Muy reducido)</option>
                  <option value={70}>70% (Ultra compacto)</option>
                </select>
              </div>

              {/* SELECTOR DE ESCALA DE CALIFICACIONES (DECIMAL VS ENTERA) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#e2e8f0', padding: '3px 8px', borderRadius: '8px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155' }}>
                  🎯 Notas:
                </span>
                <select
                  value={gradeScaleMode}
                  onChange={e => setGradeScaleMode(e.target.value as 'decimal' | 'entera')}
                  style={{
                    padding: '0.36rem 0.5rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    background: '#ffffff',
                    color: '#0f172a',
                    cursor: 'pointer'
                  }}
                  title="Elegir visualización de notas en escala decimal (1.0 - 7.0) o entera (10 - 70)"
                >
                  <option value="decimal">1.0 - 7.0</option>
                  <option value="entera">10 - 70</option>
                </select>
              </div>

              {/* BOTÓN IMPRIMIR */}
              <button
                onClick={handleTriggerPrint}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.5rem 1.1rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#4f46e5',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  boxShadow: '0 4px 6px -1px rgba(79, 70, 229, 0.3)'
                }}
              >
                <Printer size={17} /> Imprimir {printMode === 'single' ? 'Informe' : `Curso (${students.length})`}
              </button>

              {/* BOTÓN CERRAR */}
              <button
                onClick={onClose}
                style={{
                  background: '#cbd5e1',
                  border: 'none',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#334155'
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* BANNER INFORMATIVO DE IMPRESIÓN EN 1 HOJA */}
          <div style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '8px',
            padding: '0.45rem 0.85rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            fontSize: '0.74rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#166534', fontWeight: 700 }}>
              <span>✅</span>
              <span><strong>Diseño 1 Hoja por Alumno:</strong> Encabezado, notas, resumen y firmas compactados para entrar en 1 sola hoja Carta/A4.</span>
            </div>
            <div style={{ color: '#15803d', fontSize: '0.71rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>💡 En su impresora desmarque <em>"Encabezado y pie de página"</em>:</span>
              <div style={{ display: 'flex', gap: '3px' }}>
                <button
                  type="button"
                  onClick={() => setPrintScale(100)}
                  style={{
                    border: '1px solid #86efac',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: printScale === 100 ? '#16a34a' : '#ffffff',
                    color: printScale === 100 ? '#ffffff' : '#166534',
                    fontWeight: 800,
                    fontSize: '0.68rem',
                    cursor: 'pointer'
                  }}
                >
                  100%
                </button>
                <button
                  type="button"
                  onClick={() => setPrintScale(85)}
                  style={{
                    border: '1px solid #86efac',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: printScale === 85 ? '#16a34a' : '#ffffff',
                    color: printScale === 85 ? '#ffffff' : '#166534',
                    fontWeight: 800,
                    fontSize: '0.68rem',
                    cursor: 'pointer'
                  }}
                >
                  85%
                </button>
                <button
                  type="button"
                  onClick={() => setPrintScale(70)}
                  style={{
                    border: '1px solid #86efac',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: printScale === 70 ? '#16a34a' : '#ffffff',
                    color: printScale === 70 ? '#ffffff' : '#166534',
                    fontWeight: 800,
                    fontSize: '0.68rem',
                    cursor: 'pointer'
                  }}
                >
                  70%
                </button>
              </div>
            </div>
          </div>

          {/* CONFIGURACIÓN COMPLETA DE HOJA E IMPRESIÓN */}
          <PrintConfigToolbar
            config={printConfig}
            onChange={updatePrintConfig}
            onReset={resetPrintConfig}
            allowOrientationChange={true}
            showDensity={reportType !== 'grades'}
            showSectionKeepToggle={reportType !== 'grades'}
            showBorderToggle={true}
            reportTitle="Configurar Hoja e Impresión"
          />

          {/* BARRA DE CONFIGURACIÓN DE PAUTA DE PERSONALIDAD / HOGAR */}
          {(reportType === 'personality' || reportType === 'both') && (
            <div style={{
              background: '#f0fdf4',
              border: '1px solid #bbf7d0',
              borderRadius: '10px',
              padding: '0.65rem 1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#166534' }}>
                  📚 Pauta Oficial (Pre-Kínder a 4° Medio):
                </span>
                <select
                  value={reportLevelKey}
                  onChange={e => setReportLevelKey(e.target.value as ReportLevelKey)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid #86efac',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    background: '#ffffff',
                    color: '#0f172a',
                    cursor: 'pointer'
                  }}
                >
                  {Object.values(PERSONALITY_REPORT_TEMPLATES).map(tpl => (
                    <option key={tpl.key} value={tpl.key}>
                      {tpl.levelLabel} — {tpl.reportTitle}
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudent && printMode === 'single' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#15803d' }}>Rellenar 1er Sem:</span>
                  {currentTemplate.scale.map(sc => (
                    <button
                      key={`qf1-${sc.code}`}
                      type="button"
                      onClick={() => handleQuickFillStudent(selectedStudent, 'sem1', sc.code)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${sc.color}`,
                        background: sc.bgColor,
                        color: sc.color,
                        fontWeight: 800,
                        fontSize: '0.72rem',
                        cursor: 'pointer'
                      }}
                    >
                      {sc.code}
                    </button>
                  ))}

                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#15803d', marginLeft: '0.35rem' }}>2do Sem:</span>
                  {currentTemplate.scale.map(sc => (
                    <button
                      key={`qf2-${sc.code}`}
                      type="button"
                      onClick={() => handleQuickFillStudent(selectedStudent, 'sem2', sc.code)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${sc.color}`,
                        background: sc.bgColor,
                        color: sc.color,
                        fontWeight: 800,
                        fontSize: '0.72rem',
                        cursor: 'pointer'
                      }}
                    >
                      {sc.code}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleSaveStudentPersonality(selectedStudent)}
                    disabled={savingPersonality}
                    style={{
                      marginLeft: '0.4rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.85rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#16a34a',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.76rem',
                      cursor: savingPersonality ? 'wait' : 'pointer'
                    }}
                  >
                    <Save size={14} /> {savingPersonality ? 'Guardando...' : 'Guardar en Nube'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* EDICIÓN DE NOMBRES PARA FIRMAS CON SELECTOR DE DOCENTES/DIRECTIVOS */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', background: '#ffffff', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 800, color: '#1e293b' }}>
                  ✍️ Nombre Educador(a) / Profesor(a) Jefe:
                </label>
                <select
                  onChange={e => {
                    if (e.target.value) setTeacherInput(e.target.value);
                  }}
                  value=""
                  style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e293b', fontWeight: 700, cursor: 'pointer', maxWidth: '210px' }}
                >
                  <option value="">👤 Elegir de Funcionarios...</option>
                  {staffList.map(s => {
                    const fullName = s.full_name || s.name;
                    const val = fullName.startsWith('Prof.') ? fullName : `Prof. ${fullName}`;
                    return (
                      <option key={s.id || s.run} value={val}>
                        {fullName}
                      </option>
                    );
                  })}
                </select>
              </div>
              <input
                type="text"
                value={teacherInput}
                onChange={e => setTeacherInput(e.target.value)}
                placeholder="Ej: Prof. Solange Isabel Umanzor Dastres"
                style={{ width: '100%', padding: '0.38rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 800, color: '#1e293b' }}>
                  ✍️ Nombre del Director(a):
                </label>
                <select
                  onChange={e => {
                    if (e.target.value) setDirectorInput(e.target.value);
                  }}
                  value=""
                  style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e293b', fontWeight: 700, cursor: 'pointer', maxWidth: '210px' }}
                >
                  <option value="">🎓 Elegir de Directivos...</option>
                  {staffList.map(s => {
                    const fullName = s.full_name || s.name;
                    const val = fullName.startsWith('Don') || fullName.startsWith('Dña') ? fullName : `Don/Dña. ${fullName}`;
                    return (
                      <option key={s.id || s.run} value={val}>
                        {fullName}
                      </option>
                    );
                  })}
                </select>
              </div>
              <input
                type="text"
                value={directorInput}
                onChange={e => setDirectorInput(e.target.value)}
                placeholder="Ej: Juan Pérez González"
                style={{ width: '100%', padding: '0.38rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', boxSizing: 'border-box' }}
              />
            </div>
          </div>
        </div>

        {/* VISTA PREVIA / DOCUMENTOS IMPRIMIBLES */}
        <div className="print-modal-scroll-area" style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', background: '#525659' }}>
          {studentsToPrint.length === 0 ? (
            <div style={{ background: '#ffffff', padding: '3rem', borderRadius: '12px', textAlign: 'center', color: '#64748b' }}>
              No se encontraron alumnos para este curso.
            </div>
          ) : (
            studentsToPrint.map((st, sIndex) => {
              const avgNum = roundGrade(st.promedioGeneral);
              const isApproved = avgNum <= 0 || avgNum >= 4.0;
              const displayCourseName = st.course && st.course !== 'Curso' ? st.course : courseName;
              const activeSubjectGrades = st.subjectGrades ? st.subjectGrades.filter(hasAnyGrade) : [];
              const studentEval = getStudentEvaluation(st);

              return (
                <React.Fragment key={st.id || sIndex}>
                  {/* =================================================================== */}
                  {/* PÁGINA 1: INFORME DE CALIFICACIONES (SI ESTÁ ACTIVO)                */}
                  {/* =================================================================== */}
                  {(reportType === 'grades' || reportType === 'both') && (
                    <div
                      className="printable-report-page grade-report-page"
                      style={{
                        background: '#ffffff',
                        borderRadius: '8px',
                        padding: '1.25rem 1.5rem',
                        marginBottom: '1.5rem',
                        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.3)',
                        color: '#0f172a',
                        fontFamily: 'Arial, sans-serif',
                        zoom: printScale !== 100 ? `${printScale}%` : undefined
                      }}
                    >
                      {/* ENCABEZADO INSTITUCIONAL CON LOGOS Y FRANJA MINISTERIAL */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', paddingBottom: '0.35rem' }}>
                        <div style={{ width: '105px' }}>
                          <img
                            src="/images/logo_mineduc.jpg"
                            alt="Ministerio de Educación"
                            style={{ maxHeight: '42px', maxWidth: '105px', objectFit: 'contain' }}
                          />
                        </div>

                        <div style={{ flex: 1, textAlign: 'center' }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#004b87', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            REPÚBLICA DE CHILE • MINISTERIO DE EDUCACIÓN
                          </div>
                          <div style={{ fontSize: '0.98rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3px', color: '#1e293b', lineHeight: 1.15 }}>
                            LICEO TÉCNICO PROFESIONAL CAMPANARIO MARCOS DELUCCHI FONCK
                          </div>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
                            RBD: 3941-1 • Yungay, Región del Ñuble
                          </div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 900, color: '#004b87', textTransform: 'uppercase', marginTop: '2px' }}>
                            INFORME DE CALIFICACIONES — {period} ({academicYear})
                          </div>
                        </div>

                        <div style={{ width: '105px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <img
                            src="/images/logo_liceo.png"
                            alt="Insignia LTP Campanario"
                            style={{ maxHeight: '46px', maxWidth: '68px', objectFit: 'contain' }}
                          />
                          <span style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: '1px' }}>
                            {new Date().toLocaleDateString('es-CL')}
                          </span>
                        </div>
                      </div>

                      {/* Franja Bicolor Oficial */}
                      <div style={{ display: 'flex', height: '3px', width: '100%', marginBottom: '0.45rem' }}>
                        <div style={{ flex: '0 0 65%', background: '#004b87' }}></div>
                        <div style={{ flex: '0 0 35%', background: '#e2211c' }}></div>
                      </div>

                      {/* FICHA DEL ESTUDIANTE */}
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '0.35rem 0.8rem', marginBottom: '0.45rem', display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.5rem', fontSize: '0.8rem' }}>
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 700, display: 'block' }}>ESTUDIANTE</span>
                          <strong style={{ fontSize: '0.88rem', color: '#0f172a', textTransform: 'uppercase' }}>{st.fullName}</strong>
                        </div>

                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 700, display: 'block' }}>RUN / RUT</span>
                          <strong style={{ fontSize: '0.85rem', color: '#0f172a' }}>{st.run || 'Sin Registro'}</strong>
                        </div>

                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 700, display: 'block' }}>NIVEL / CURSO</span>
                          <strong style={{ fontSize: '0.85rem', color: '#4f46e5' }}>{displayCourseName}</strong>
                        </div>
                      </div>

                      {/* TABLA DE NOTAS */}
                      {(() => {
                        const getConceptColor = (c: string) => {
                          if (c === 'B') return '#1d4ed8';
                          if (c === 'S') return '#b45309';
                          if (c === 'I') return '#dc2626';
                          return '#15803d'; // MB
                        };

                        const formatGradeCell = (val: any, isConceptual = false, variant: 'partial' | 'avg' | 'annual' = 'partial') => {
                          if (val === undefined || val === null || val === '' || val === 0 || val === '0' || val === '-') return '-';
                          const strVal = String(val).trim().toUpperCase();
                          const isConceptText = ['MB', 'B', 'S', 'I'].includes(strVal);

                          if (isConceptual || isConceptText) {
                            const concept = isConceptText ? strVal : numberToConcept(val);
                            if (concept === '-') return '-';
                            const color = getConceptColor(concept);
                            if (variant === 'partial') {
                              return <span style={{ color, fontWeight: 800 }}>{concept}</span>;
                            }
                            return (
                              <strong style={{ color, fontWeight: 900, fontSize: variant === 'annual' ? '0.9rem' : '0.85rem' }}>
                                {concept}
                              </strong>
                            );
                          }

                          const rounded = roundGrade(val);
                          if (rounded <= 0) return '-';
                          const formatted = formatGrade(rounded, gradeScaleMode, '-', '.');
                          const isRed = rounded < 4.0;
                          if (variant === 'partial') {
                            return (
                              <span style={{ color: isRed ? '#dc2626' : '#1d4ed8', fontWeight: isRed ? 800 : 700 }}>
                                {formatted}
                              </span>
                            );
                          }
                          if (variant === 'annual') {
                            return (
                              <strong style={{ color: isRed ? '#dc2626' : '#15803d', fontSize: '0.88rem', fontWeight: 900 }}>
                                {formatted}
                              </strong>
                            );
                          }
                          return (
                            <strong style={{ color: isRed ? '#dc2626' : '#1e40af', fontSize: '0.82rem', fontWeight: 900 }}>
                              {formatted}
                            </strong>
                          );
                        };

                        const renderGrade = (val: any, isConceptual = false) => formatGradeCell(val, isConceptual, 'partial');
                        const avgFormatted = (val: any, isConceptual = false) => formatGradeCell(val, isConceptual, 'avg');
                        const annualAvgFormatted = (val: any, isConceptual = false) => formatGradeCell(val, isConceptual, 'annual');

                        return (
                          <>
                            {period === 'Anual' ? (
                              /* TABLA CONSOLIDADA ANUAL (1ER Y 2DO SEMESTRE LADO A LADO) */
                              <div style={{ marginBottom: '0.45rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                                  <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#1e293b', textTransform: 'uppercase', letterSpacing: '0.3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#2563eb', display: 'inline-block' }}></span>
                                    EVOLUCIÓN ACADÉMICA SEMESTRAL Y PROMEDIO ANUAL FINAL
                                  </span>
                                  <span style={{ fontSize: '0.66rem', color: '#64748b', fontStyle: 'italic', fontWeight: 600 }}>
                                    Decreto 67/2018 MINEDUC
                                  </span>
                                </div>

                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem', border: '1px solid #cbd5e1' }}>
                                  <thead>
                                    <tr style={{ background: '#0f172a', color: '#ffffff', fontWeight: 800, textTransform: 'uppercase', fontSize: '0.7rem' }}>
                                      <th rowSpan={2} style={{ padding: '0.3rem 0.5rem', textAlign: 'left', border: '1px solid #334155', background: '#0f172a', color: '#ffffff', width: '25%', fontWeight: 900 }}>
                                        ASIGNATURA
                                      </th>
                                      <th colSpan={7} style={{ padding: '0.28rem', textAlign: 'center', border: '1px solid #1e3a8a', background: '#1e3a8a', color: '#ffffff', fontWeight: 800, letterSpacing: '0.4px' }}>
                                        1ER SEMESTRE (NOTAS PARCIALES & PROMEDIO)
                                      </th>
                                      <th colSpan={7} style={{ padding: '0.28rem', textAlign: 'center', border: '1px solid #312e81', background: '#312e81', color: '#ffffff', fontWeight: 800, letterSpacing: '0.4px' }}>
                                        2DO SEMESTRE (NOTAS PARCIALES & PROMEDIO)
                                      </th>
                                      <th rowSpan={2} style={{ padding: '0.3rem 0.35rem', textAlign: 'center', border: '1px solid #b45309', background: '#d97706', color: '#ffffff', width: '9.5%', fontWeight: 900, fontSize: '0.74rem' }}>
                                        PROM. ANUAL
                                      </th>
                                    </tr>
                                    <tr style={{ fontWeight: 800, textTransform: 'uppercase', fontSize: '0.68rem' }}>
                                      {/* 1er Semestre */}
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N1</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N2</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N3</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N4</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N5</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a8a', width: '4.2%' }}>N6</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #93c5fd', background: '#dbeafe', color: '#1e40af', width: '6.2%', fontWeight: 900 }}>PROM 1°</th>

                                      {/* 2do Semestre */}
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N1</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N2</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N3</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N4</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N5</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#312e81', width: '4.2%' }}>N6</th>
                                      <th style={{ padding: '0.22rem 0.15rem', textAlign: 'center', border: '1px solid #c4b5fd', background: '#ede9fe', color: '#5b21b6', width: '6.2%', fontWeight: 900 }}>PROM 2°</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {activeSubjectGrades.length > 0 ? (
                                      activeSubjectGrades.map((sub, subIdx) => {
                                        const isConceptual = isConceptualSubject(sub.name) || Boolean(sub.isConceptual);
                                        const sem1 = sub.sem1;
                                        const sem2 = sub.sem2;
                                        const annVal = sub.annualAverage || sub.average;
                                        return (
                                          <tr key={subIdx} style={{ background: subIdx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                            <td style={{ padding: '0.2rem 0.45rem', border: '1px solid #cbd5e1', fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>
                                              {sub.name}
                                              {isConceptual && (
                                                <span style={{ marginLeft: '5px', fontSize: '0.62rem', background: '#ede9fe', color: '#5b21b6', padding: '1px 5px', borderRadius: '4px', fontWeight: 800 }}>
                                                  Conceptual
                                                </span>
                                              )}
                                            </td>
                                            {/* Semestre 1 */}
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n1, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n2, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n3, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n4, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n5, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem1?.n6, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.15rem', textAlign: 'center', border: '1px solid #93c5fd', background: isConceptual ? '#f0fdf4' : '#eff6ff' }}>{avgFormatted(sem1?.average, isConceptual)}</td>

                                            {/* Semestre 2 */}
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n1, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n2, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n3, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n4, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n5, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.1rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sem2?.n6, isConceptual)}</td>
                                            <td style={{ padding: '0.18rem 0.15rem', textAlign: 'center', border: '1px solid #c4b5fd', background: isConceptual ? '#f0fdf4' : '#f5f3ff' }}>{avgFormatted(sem2?.average, isConceptual)}</td>

                                            {/* Promedio Anual Final */}
                                            <td style={{ padding: '0.18rem 0.15rem', textAlign: 'center', border: '1px solid #fcd34d', background: isConceptual ? '#f0fdf4' : '#fffbeb' }}>
                                              {annualAvgFormatted(annVal, isConceptual)}
                                            </td>
                                          </tr>
                                        );
                                      })
                                    ) : (
                                      <tr>
                                        <td colSpan={16} style={{ padding: '1rem', textAlign: 'center', color: '#64748b', fontStyle: 'italic', fontWeight: 600 }}>
                                          El estudiante no registra asignaturas con notas ingresadas para este período anual.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              /* TABLA ESTÁNDAR PARA PERÍODOS INDIVIDUALES (1ER O 2DO SEMESTRE) */
                              <div style={{ marginBottom: '0.45rem' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem', border: '1px solid #cbd5e1' }}>
                                  <thead>
                                    <tr style={{ background: '#e2e8f0', color: '#0f172a', fontWeight: 800, textTransform: 'uppercase' }}>
                                      <th style={{ padding: '0.32rem 0.4rem', textAlign: 'left', border: '1px solid #cbd5e1', width: '32%', fontSize: '0.72rem' }}>ASIGNATURA</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N1</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N2</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N3</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N4</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N5</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N6</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N7</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N8</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N9</th>
                                      <th style={{ padding: '0.32rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1', width: '5.5%' }}>N10</th>
                                      <th style={{ padding: '0.32rem 0.3rem', textAlign: 'center', border: '1px solid #94a3b8', background: '#dbeafe', color: '#1e40af', width: '13%', fontWeight: 900 }}>PROM</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {activeSubjectGrades.length > 0 ? (
                                      activeSubjectGrades.map((sub, subIdx) => {
                                        const isConceptual = isConceptualSubject(sub.name) || Boolean(sub.isConceptual);
                                        return (
                                          <tr key={subIdx} style={{ background: subIdx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                            <td style={{ padding: '0.22rem 0.45rem', border: '1px solid #cbd5e1', fontWeight: 700, color: '#334155' }}>
                                              {sub.name}
                                              {isConceptual && (
                                                <span style={{ marginLeft: '5px', fontSize: '0.62rem', background: '#ede9fe', color: '#5b21b6', padding: '1px 5px', borderRadius: '4px', fontWeight: 800 }}>
                                                  Conceptual
                                                </span>
                                              )}
                                            </td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n1, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n2, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n3, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n4, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n5, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n6, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n7, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n8, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n9, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.15rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>{renderGrade(sub.n10, isConceptual)}</td>
                                            <td style={{ padding: '0.2rem 0.25rem', textAlign: 'center', border: '1px solid #94a3b8', background: isConceptual ? '#f0fdf4' : '#eff6ff' }}>{avgFormatted(sub.average, isConceptual)}</td>
                                          </tr>
                                        );
                                      })
                                    ) : (
                                      <tr>
                                        <td colSpan={12} style={{ padding: '1rem', textAlign: 'center', color: '#64748b', fontStyle: 'italic', fontWeight: 600 }}>
                                          El estudiante no registra asignaturas con notas ingresadas para este período.
                                        </td>
                                      </tr>
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* CUADRO DE RESUMEN Y PROMEDIO GENERAL */}
                            {(() => {
                              const fmtSummaryAvg = (v: any) => {
                                if (v === undefined || v === null || v === '' || v === '-') return '-';
                                const r = roundGrade(v);
                                return r > 0 ? formatGrade(r, gradeScaleMode, '-', '.') : '-';
                              };
                              const sem1Display = fmtSummaryAvg(st.promedioSem1);
                              const sem2Display = fmtSummaryAvg(st.promedioSem2);
                              const generalDisplay = fmtSummaryAvg(st.promedioGeneral);

                              return period === 'Anual' ? (
                                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.4rem 0.85rem', marginBottom: '0.45rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                      <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                                        RESUMEN ANUAL DE RENDIMIENTO
                                      </div>
                                      <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.15rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                                        <span>Promedio 1° Sem: <strong style={{ color: '#1e40af' }}>{sem1Display}</strong></span>
                                        <span>•</span>
                                        <span>Promedio 2° Sem: <strong style={{ color: '#5b21b6' }}>{sem2Display}</strong></span>
                                        <span>•</span>
                                        <span>Notas Azules: <strong style={{ color: '#1d4ed8' }}>{st.azules}</strong> | Rojas: <strong style={{ color: '#dc2626' }}>{st.rojas}</strong></span>
                                        <span>•</span>
                                        <span>Situación: <span style={{ background: isApproved ? '#dcfce7' : '#fee2e2', color: isApproved ? '#166534' : '#991b1b', fontWeight: 800, padding: '1px 6px', borderRadius: '4px', fontSize: '0.72rem' }}>{isApproved ? 'PROMOVIDO(A)' : 'EN EVALUACIÓN'}</span></span>
                                      </div>
                                    </div>

                                    <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', lineHeight: 1.15 }}>
                                        PROMEDIO GENERAL<br />ANUAL:
                                      </div>
                                      <div style={{
                                        fontSize: '1.35rem',
                                        fontWeight: 900,
                                        color: isApproved ? '#15803d' : '#dc2626',
                                        background: '#ffffff',
                                        padding: '0.15rem 0.75rem',
                                        borderRadius: '6px',
                                        border: '2px solid #b45309',
                                        lineHeight: 1.2
                                      }}>
                                        {generalDisplay}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ fontSize: '0.64rem', color: '#64748b', marginTop: '0.28rem', paddingTop: '0.22rem', borderTop: '1px dashed #cbd5e1' }}>
                                    Cálculo oficial Decreto 67/2018 (aproximación estándar ≥ 0.05 sube): el Promedio Anual de cada asignatura promedia sus promedios semestrales, y el Promedio General Anual promedia dichos promedios anuales por asignatura.
                                  </div>
                                </div>
                              ) : (
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.4rem 0.85rem', marginBottom: '0.45rem' }}>
                                  <div>
                                    <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                                      RESUMEN DE CALIFICACIONES
                                    </div>
                                    <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.15rem', display: 'flex', gap: '0.75rem' }}>
                                      <span>Notas Azules (≥4.0): <strong style={{ color: '#1d4ed8' }}>{st.azules}</strong></span>
                                      <span>Notas Rojas (&lt;4.0): <strong style={{ color: '#dc2626' }}>{st.rojas}</strong></span>
                                    </div>
                                  </div>

                                  <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                    <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>
                                      PROMEDIO GENERAL:
                                    </div>
                                    <div style={{
                                      fontSize: '1.35rem',
                                      fontWeight: 900,
                                      color: isApproved ? '#1d4ed8' : '#dc2626',
                                      background: '#ffffff',
                                      padding: '0.15rem 0.75rem',
                                      borderRadius: '6px',
                                      border: '2px solid #94a3b8',
                                      lineHeight: 1.2
                                    }}>
                                      {generalDisplay}
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* LEYENDA OFICIAL DE EVALUACIÓN CONCEPTUAL (DECRETOS 67/2018 Y 924/1983 MINEDUC) */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.67rem', color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px', padding: '0.22rem 0.55rem', marginBottom: '0.5rem' }}>
                              <div>
                                <strong>Escala Conceptual (Orientación / Religión):</strong>{' '}
                                <span style={{ color: '#15803d', fontWeight: 800 }}>MB</span>: Muy Bueno (6.0 - 7.0) •{' '}
                                <span style={{ color: '#1d4ed8', fontWeight: 800 }}>B</span>: Bueno (5.0 - 5.9) •{' '}
                                <span style={{ color: '#b45309', fontWeight: 800 }}>S</span>: Suficiente (4.0 - 4.9) •{' '}
                                <span style={{ color: '#dc2626', fontWeight: 800 }}>I</span>: Insuficiente (1.0 - 3.9)
                              </div>
                              <div style={{ fontStyle: 'italic', fontSize: '0.64rem' }}>
                                * Decretos 67/2018 y 924/1983 MINEDUC (No inciden en promedio general de promoción)
                              </div>
                            </div>
                          </>
                        );
                      })()}

                      {/* FIRMAS INSTITUCIONALES */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2.5rem', marginTop: '1.25rem', textAlign: 'center', fontSize: '0.8rem', color: '#1e293b', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                        <div>
                          <div style={{ borderBottom: '1.5px solid #0f172a', marginBottom: '0.35rem', height: '32px' }}></div>
                          <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block' }}>
                            {teacherInput || st.homeroomTeacher || 'Profesor(a) Jefe'}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                            Profesor(a) Jefe - {displayCourseName}
                          </span>
                        </div>

                        <div>
                          <div style={{ borderBottom: '1.5px solid #0f172a', marginBottom: '0.35rem', height: '32px' }}></div>
                          <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block' }}>
                            {directorInput || 'Director(a) Establecimiento'}
                          </strong>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                            Director(a) Establecimiento Educacional
                          </span>
                        </div>
                      </div>

                      <div style={{ marginTop: '0.65rem', textAlign: 'center', fontSize: '0.65rem', color: '#94a3b8', borderTop: '1px dashed #cbd5e1', paddingTop: '0.3rem' }}>
                        Documento oficial emitido por la Plataforma Unificada LTP v2.0 • Auditoría Silent-Watch Verificada
                      </div>
                    </div>
                  )}

                  {/* =================================================================== */}
                  {/* PÁGINA 2: INFORME AL HOGAR / INFORME DE PERSONALIDAD (PK A 4°M)    */}
                  {/* =================================================================== */}
                  {(reportType === 'personality' || reportType === 'both') && (
                    <div
                      className="printable-report-page personality-report-page"
                      style={{
                        background: '#ffffff',
                        borderRadius: '8px',
                        padding: '1.25rem 1.5rem',
                        marginBottom: '1.5rem',
                        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.3)',
                        color: '#0f172a',
                        fontFamily: 'Arial, sans-serif',
                        zoom: printScale !== 100 ? `${printScale}%` : undefined
                      }}
                    >
                      {/* ENCABEZADO INSTITUCIONAL */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', paddingBottom: '0.5rem' }}>
                        <div style={{ width: '110px' }}>
                          <img
                            src="/images/logo_mineduc.jpg"
                            alt="Ministerio de Educación"
                            style={{ maxHeight: '46px', maxWidth: '110px', objectFit: 'contain' }}
                          />
                        </div>

                        <div style={{ flex: 1, textAlign: 'center' }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#004b87', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            REPÚBLICA DE CHILE • MINISTERIO DE EDUCACIÓN
                          </div>
                          <div style={{ fontSize: '0.98rem', fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>
                            LICEO TÉCNICO PROFESIONAL CAMPANARIO MARCOS DELUCCHI FONCK
                          </div>
                          <div style={{ fontSize: '0.92rem', fontWeight: 900, color: '#004b87', textTransform: 'uppercase', marginTop: '2px' }}>
                            {currentTemplate.reportTitle} — AÑO ESCOLAR {academicYear}
                          </div>
                          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569' }}>
                            {currentTemplate.levelLabel}
                          </div>
                        </div>

                        <div style={{ width: '110px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                          <img
                            src="/images/logo_liceo.png"
                            alt="Insignia LTP Campanario"
                            style={{ maxHeight: '50px', maxWidth: '72px', objectFit: 'contain' }}
                          />
                        </div>
                      </div>

                      {/* Franja Bicolor Oficial */}
                      <div style={{ display: 'flex', height: '3px', width: '100%', marginBottom: '0.9rem' }}>
                        <div style={{ flex: '0 0 65%', background: '#004b87' }}></div>
                        <div style={{ flex: '0 0 35%', background: '#e2211c' }}></div>
                      </div>

                      {/* FICHA DEL ESTUDIANTE */}
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.65rem 1rem', marginBottom: '0.85rem', display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.6rem', fontSize: '0.8rem' }}>
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.7rem', fontWeight: 700, display: 'block' }}>ESTUDIANTE</span>
                          <strong style={{ fontSize: '0.92rem', color: '#0f172a', textTransform: 'uppercase' }}>{st.fullName}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.7rem', fontWeight: 700, display: 'block' }}>RUN / RUT</span>
                          <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{st.run || 'Sin Registro'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b', fontSize: '0.7rem', fontWeight: 700, display: 'block' }}>NIVEL / CURSO</span>
                          <strong style={{ fontSize: '0.88rem', color: '#4f46e5' }}>{displayCourseName}</strong>
                        </div>
                      </div>

                      {/* ESCALA DE EVALUACIÓN */}
                      <div style={{ marginBottom: '0.85rem', padding: '0.45rem 0.8rem', background: '#f1f5f9', borderRadius: '6px', border: '1px solid #cbd5e1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.73rem' }}>
                        <strong style={{ color: '#0f172a', textTransform: 'uppercase' }}>Escala de Evaluación (Calificadores):</strong>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                          {currentTemplate.scale.map(sc => (
                            <span key={sc.code} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <strong style={{ background: sc.bgColor, color: sc.color, padding: '1px 6px', borderRadius: '4px', border: `1px solid ${sc.color}` }}>
                                {sc.code}
                              </strong>
                              <span style={{ color: '#334155', fontWeight: 600 }}>{sc.label}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* TABLAS DE ÁMBITOS, NÚCLEOS / DIMENSIONES E INDICADORES */}
                      {(() => {
                        const isComp = printConfig.density === 'compact';
                        const isComf = printConfig.density === 'comfortable';
                        const fSize = isComp ? '0.67rem' : isComf ? '0.76rem' : '0.72rem';
                        const cellPad = isComp ? '0.18rem 0.48rem' : isComf ? '0.35rem 0.65rem' : '0.26rem 0.55rem';
                        const secPad = isComp ? '0.22rem 0.5rem' : isComf ? '0.38rem 0.65rem' : '0.3rem 0.58rem';
                        const colW = isComp ? '58px' : isComf ? '80px' : '70px';

                        return currentTemplate.ambitos.map((ambito, ambIdx) => (
                          <div key={ambIdx} className="personality-ambito-block" style={{ marginBottom: isComp ? '0.45rem' : '0.8rem' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: fSize, tableLayout: 'fixed' }}>
                              <colgroup>
                                <col />
                                <col style={{ width: colW }} />
                                <col style={{ width: colW }} />
                              </colgroup>
                              <thead className="personality-ambito-thead">
                                {ambito.ambitoTitle && (
                                  <tr>
                                    <th
                                      colSpan={3}
                                      style={{
                                        background: '#1e1b4b',
                                        color: '#ffffff',
                                        padding: isComp ? '0.25rem 0.55rem' : '0.35rem 0.7rem',
                                        fontSize: isComp ? '0.7rem' : '0.75rem',
                                        fontWeight: 900,
                                        letterSpacing: '0.4px',
                                        textTransform: 'uppercase',
                                        textAlign: 'left',
                                        border: '1px solid #1e1b4b'
                                      }}
                                    >
                                      {ambito.ambitoTitle}
                                    </th>
                                  </tr>
                                )}
                                <tr style={{ background: '#004b87', color: '#ffffff' }}>
                                  <th style={{ padding: secPad, textAlign: 'left', border: '1px solid #cbd5e1' }}>
                                    {ambito.ambitoTitle ? 'Núcleo / Indicadores de Evaluación' : 'Área / Indicadores de Evaluación'}
                                  </th>
                                  <th style={{ padding: '0.25rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>1er Sem</th>
                                  <th style={{ padding: '0.25rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>2do Sem</th>
                                </tr>
                              </thead>
                              {ambito.sections.map((section, secIdx) => {
                                const keepTogether = printConfig.keepSectionsTogether && section.indicators.length <= 14;
                                return (
                                  <tbody
                                    key={secIdx}
                                    className={keepTogether ? 'personality-section-tbody keep-together' : 'personality-section-tbody'}
                                  >
                                    <tr style={{ background: '#e2e8f0' }} className="personality-section-header-row">
                                      <td colSpan={3} style={{ padding: secPad, fontWeight: 800, color: '#0f172a', border: '1px solid #cbd5e1', fontSize: isComp ? '0.7rem' : '0.74rem' }}>
                                        {section.title}
                                      </td>
                                    </tr>
                                    {section.indicators.map((ind, indIdx) => {
                                      const val1 = studentEval.sem1?.[ind.id] || currentTemplate.defaultQualifier;
                                      const val2 = studentEval.sem2?.[ind.id] || '-';
                                      const style1 = getQualifierStyle(val1, currentTemplate.category);
                                      const style2 = getQualifierStyle(val2, currentTemplate.category);

                                      return (
                                        <tr key={ind.id} style={{ background: indIdx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                          <td style={{ padding: cellPad, border: '1px solid #cbd5e1', lineHeight: isComp ? 1.24 : 1.32, color: '#1e293b' }}>
                                            {ind.oa && (
                                              <strong style={{ color: '#004b87', marginRight: '0.35rem', fontSize: isComp ? '0.65rem' : '0.7rem' }}>
                                                ({ind.oa})
                                              </strong>
                                            )}
                                            {ind.text}
                                          </td>
                                          <td style={{ padding: '0.14rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                            <div className="no-print">
                                              <select
                                                value={val1}
                                                onChange={e => handleUpdateIndicator(st, 'sem1', ind.id, e.target.value)}
                                                style={{
                                                  width: '100%',
                                                  textAlign: 'center',
                                                  fontWeight: 800,
                                                  fontSize: isComp ? '0.68rem' : '0.72rem',
                                                  padding: '1px 3px',
                                                  borderRadius: '4px',
                                                  border: '1px solid #cbd5e1',
                                                  background: style1.bgColor,
                                                  color: style1.color,
                                                  cursor: 'pointer'
                                                }}
                                              >
                                                {currentTemplate.scale.map(sc => (
                                                  <option key={sc.code} value={sc.code}>{sc.code}</option>
                                                ))}
                                                <option value="-">-</option>
                                              </select>
                                            </div>
                                            <div className="print-only" style={{ fontWeight: 800, fontSize: isComp ? '0.7rem' : '0.76rem', color: style1.color, background: style1.bgColor, padding: '1px 4px', borderRadius: '3px' }}>
                                              {val1}
                                            </div>
                                          </td>
                                          <td style={{ padding: '0.14rem 0.2rem', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                                            <div className="no-print">
                                              <select
                                                value={val2}
                                                onChange={e => handleUpdateIndicator(st, 'sem2', ind.id, e.target.value)}
                                                style={{
                                                  width: '100%',
                                                  textAlign: 'center',
                                                  fontWeight: 800,
                                                  fontSize: isComp ? '0.68rem' : '0.72rem',
                                                  padding: '1px 3px',
                                                  borderRadius: '4px',
                                                  border: '1px solid #cbd5e1',
                                                  background: style2.bgColor,
                                                  color: style2.color,
                                                  cursor: 'pointer'
                                                }}
                                              >
                                                <option value="-">-</option>
                                                {currentTemplate.scale.map(sc => (
                                                  <option key={sc.code} value={sc.code}>{sc.code}</option>
                                                ))}
                                              </select>
                                            </div>
                                            <div className="print-only" style={{ fontWeight: 800, fontSize: isComp ? '0.7rem' : '0.76rem', color: style2.color, background: style2.bgColor, padding: '1px 4px', borderRadius: '3px' }}>
                                              {val2}
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                );
                              })}
                            </table>
                          </div>
                        ));
                      })()}

                      {/* OBSERVACIONES Y FIRMAS AGRUPADAS */}
                      <div className="personality-footer-block" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                        {/* OBSERVACIONES */}
                        <div style={{ marginTop: '0.4rem', marginBottom: '0.8rem' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.2rem', textTransform: 'uppercase' }}>
                            Observaciones y Sugerencias al Hogar:
                          </div>
                          <div className="no-print">
                            <textarea
                              value={studentEval.observations || ''}
                              onChange={e => handleUpdateObservations(st, e.target.value)}
                              placeholder="Observaciones pedagógicas o formativas del semestre..."
                              rows={2}
                              style={{
                                width: '100%',
                                padding: '0.45rem',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                fontSize: '0.75rem',
                                fontFamily: 'inherit',
                                boxSizing: 'border-box'
                              }}
                            />
                          </div>
                          <div className="print-only" style={{ minHeight: '32px', padding: '0.35rem 0.5rem', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.73rem', color: '#0f172a', background: '#f8fafc' }}>
                            {studentEval.observations || 'Sin observaciones registradas.'}
                          </div>
                        </div>

                        {/* FIRMAS OFICIALES */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.5rem', marginTop: '1.1rem', textAlign: 'center', fontSize: '0.75rem', color: '#1e293b', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                          <div>
                            <div style={{ borderBottom: '1.5px solid #0f172a', marginBottom: '0.35rem', height: '26px' }}></div>
                            <strong style={{ display: 'block' }}>{teacherInput || st.homeroomTeacher || 'Profesor(a) Jefe'}</strong>
                            <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Educador(a) / Profesor(a) Jefe</span>
                          </div>
                          <div>
                            <div style={{ borderBottom: '1.5px solid #0f172a', marginBottom: '0.35rem', height: '26px' }}></div>
                            <strong style={{ display: 'block' }}>{directorInput || 'Director(a) Establecimiento'}</strong>
                            <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Dirección Académica</span>
                          </div>
                          <div>
                            <div style={{ borderBottom: '1.5px solid #0f172a', marginBottom: '0.35rem', height: '26px' }}></div>
                            <strong style={{ display: 'block' }}>Apoderado(a)</strong>
                            <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Toma de Conocimiento</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(modalContent, document.body);
};

export default PrintGradeReportModal;
