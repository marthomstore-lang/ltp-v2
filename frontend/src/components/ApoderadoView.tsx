import React, { useState, useEffect } from 'react';
import { UserCheck, Award, BookOpen, MessageSquare, ChevronRight, ChevronDown, User, Search, Clock, PenTool, AlertTriangle, AlertCircle, ShieldAlert, FileText, Printer, CheckCircle2, CalendarDays, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserProfileModal } from './UserProfileModal';
import { SubmitStatementModal, PendingStatementItem } from './SubmitStatementModal';
import { ThermalReceiptPreviewModal, ThermalPassData } from './ThermalPassReceipt';
import { PERSONALITY_REPORT_TEMPLATES, detectReportTemplateKey, getQualifierStyle } from '../utils/personalityIndicators';
import { roundGrade, calculateAverage, isConceptualSubject, numberToConcept } from '../utils/gradeCalculations';
import { PrintConfigToolbar } from './PrintConfigToolbar';
import { usePrintConfig, getPaperDimensionsCss, getMarginCss } from '../utils/printSettings';

interface ApoderadoViewProps {
  token: string;
}

interface Grade {
  label: string;
  value: number;
  concept?: string;
  period?: string;
  semester?: number;
  columnIndex?: number;
  date?: string | null;
}

interface Subject {
  name: string;
  teacher: string;
  isConceptual?: boolean;
  conceptAverage?: string;
  sem1Average?: number;
  sem2Average?: number;
  average: number;
  status: string;
  grades: Grade[];
}

interface RedGradeDetail {
  subjectName: string;
  teacher: string;
  gradeLabel: string;
  gradeValue: number;
  date?: string | null;
}

interface Observation {
  date: string;
  created_at?: string;
  type: string;
  detail: string;
  author: string;
}

const formatDateTime24h = (dateStr?: string, createdAtStr?: string) => {
  const target = createdAtStr || dateStr;
  if (!target) return { date: '-', time: '' };
  try {
    const d = new Date(target);
    if (isNaN(d.getTime())) return { date: String(target), time: '' };
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const dateFormatted = `${day}/${month}/${year}`;
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const timeFormatted = `${hours}:${minutes} hrs`;
    const hasTime = Boolean(createdAtStr || (dateStr && dateStr.includes('T') && !dateStr.endsWith('T00:00:00.000Z') && !dateStr.endsWith('T04:00:00.000Z')));
    return { date: dateFormatted, time: (createdAtStr || hasTime) ? timeFormatted : '' };
  } catch (_) {
    return { date: String(target), time: '' };
  }
};

const safeFormatPassDate = (dateVal?: any): string => {
  if (!dateVal) return '-';
  try {
    const str = String(dateVal).trim();
    const datePart = str.split('T')[0];
    const parts = datePart.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day, 12, 0, 0);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('es-CL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
      }
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('es-CL', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    }
  } catch (_) {}
  return String(dateVal);
};

interface Interview {
  date: string;
  objective: string;
  status: string;
  agreement: string;
}

export const ApoderadoView: React.FC<ApoderadoViewProps> = ({ token }) => {
  const { user } = useAuth();
  const isStudentRole = user?.role === 'Estudiante';
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [pendingStatements, setPendingStatements] = useState<PendingStatementItem[]>([]);
  const [selectedStatementItem, setSelectedStatementItem] = useState<PendingStatementItem | null>(null);
  const [pupilos, setPupilos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPupiloId, setSelectedPupiloId] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<'grades' | 'personality' | 'observations' | 'interviews' | 'lates' | 'communications' | 'schedule'>('grades');
  const [selectedSemester, setSelectedSemester] = useState<'all' | 1 | 2>('all');
  const [previewPass, setPreviewPass] = useState<ThermalPassData | null>(null);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [searchRut, setSearchRut] = useState('');
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<Record<string, string>>({});

  // Estados de Horario Escolar del Pupilo
  const [courseSchedule, setCourseSchedule] = useState<any[]>([]);
  const [schoolPeriods, setSchoolPeriods] = useState<any[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  const [printConfig, updatePrintConfig, resetPrintConfig] = usePrintConfig('apoderado_portal', {
    paperSize: 'letter',
    orientation: 'portrait',
    marginPreset: 'normal',
    scalePercent: 100,
    density: 'normal',
    keepSectionsTogether: true,
    showOuterBorder: false
  });
  const apoderadoPaper = getPaperDimensionsCss(printConfig.paperSize, printConfig.orientation);
  const apoderadoMarginCss = getMarginCss(printConfig.marginPreset);

  const fetchPendingStatements = () => {
    if (!token) return;
    fetch('/api/interviews/pending-statements', { credentials: 'omit', headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setPendingStatements(data);
        }
      })
      .catch(err => console.error('Error cargando relatos pendientes:', err));
  };

  useEffect(() => {
    fetchPupilos();
    fetchPendingStatements();
    const interval = setInterval(fetchPendingStatements, 15000);
    return () => clearInterval(interval);
  }, [token]);

  useEffect(() => {
    if (activeSubTab === 'communications' && token) {
      fetch(`/api/notifications/read-all?role=${encodeURIComponent(user?.role || '')}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ role: user?.role || '', run: user?.run || '' })
      })
        .then(() => {
          window.dispatchEvent(new CustomEvent('ltp_refresh_notifications'));
        })
        .catch(() => {});
    }
  }, [activeSubTab, token, user?.role, user?.run]);

  const handleSendReply = async (comm: any) => {
    const commTargetId = comm.commId || comm.id;
    const text = (replyTexts[commTargetId] || '').trim();
    if (!text) return;

    setSendingReplyId(commTargetId);
    try {
      const res = await fetch(`/api/communications/${encodeURIComponent(commTargetId)}/reply`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          replyText: text,
          studentRun: currentPupilo?.run || '',
          studentName: currentPupilo?.fullName || '',
          courseName: currentPupilo?.levelName || '',
          guardianName: user?.name || currentPupilo?.guardianName || 'Apoderado',
          guardianRun: user?.run || ''
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReplyTexts(prev => ({ ...prev, [commTargetId]: '' }));
        setReplyFeedback(prev => ({ ...prev, [commTargetId]: '✅ Respuesta enviada exitosamente al docente/emisor.' }));
        await fetchPupilos();
        window.dispatchEvent(new CustomEvent('ltp_refresh_notifications'));
      } else {
        setReplyFeedback(prev => ({ ...prev, [commTargetId]: `⚠️ ${data.error || 'No se pudo enviar la respuesta.'}` }));
      }
    } catch (err) {
      setReplyFeedback(prev => ({ ...prev, [commTargetId]: '⚠️ Error de conexión al enviar la respuesta.' }));
    } finally {
      setSendingReplyId(null);
    }
  };

  const fetchPupilos = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/apoderado/pupilos', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.pupilos) && data.pupilos.length > 0) {
          setPupilos(data.pupilos);
          setSelectedPupiloId(data.pupilos[0].id);
        } else {
          setPupilos([]);
        }
      } else {
        setPupilos([]);
      }
    } catch (err) {
      console.error('Error al cargar pupilos:', err);
      setPupilos([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredPupilos = pupilos.filter(p => {
    if (!searchRut) return true;
    const cleanSearch = searchRut.replace(/\./g, '').trim().toLowerCase();
    const cleanRun = String(p.run || '').replace(/\./g, '').trim().toLowerCase();
    const nameMatch = String(p.fullName || '').toLowerCase().includes(cleanSearch);
    return cleanRun.includes(cleanSearch) || nameMatch;
  });

  const currentPupilo = pupilos.find(p => String(p.id) === String(selectedPupiloId)) || filteredPupilos[0] || pupilos[0] || null;

  const redGradesList: RedGradeDetail[] = React.useMemo(() => {
    if (!currentPupilo || !Array.isArray(currentPupilo.subjects)) return [];
    const list: RedGradeDetail[] = [];
    currentPupilo.subjects.forEach((sub: any) => {
      if (Array.isArray(sub.grades)) {
        sub.grades.forEach((g: any) => {
          const val = typeof g.value === 'number' ? g.value : parseFloat(g.value);
          if (!isNaN(val) && val > 0 && val < 4.0) {
            list.push({
              subjectName: sub.name,
              teacher: sub.teacher,
              gradeLabel: g.label || 'Evaluación Parcial',
              gradeValue: val,
              date: g.date || null
            });
          }
        });
      }
    });
    return list;
  }, [currentPupilo]);

  const uniquePasses = React.useMemo(() => {
    if (!currentPupilo || !Array.isArray(currentPupilo.passes)) return [];
    const map = new Map<string, any>();
    currentPupilo.passes.forEach((p: any) => {
      const key = String(p.id || p.folio);
      if (!map.has(key)) {
        map.set(key, p);
      }
    });
    return Array.from(map.values());
  }, [currentPupilo]);

  const totalLatesCount = React.useMemo(() => {
    return uniquePasses.filter((p: any) => String(p.pass_type || '').toLowerCase().includes('atraso')).length;
  }, [uniquePasses]);

  const unjustifiedLatesCount = React.useMemo(() => {
    return uniquePasses.filter((p: any) => String(p.pass_type || '').toLowerCase().includes('atraso') && String(p.status || '').toLowerCase().includes('injustificado')).length;
  }, [uniquePasses]);

  const justifiedLatesCount = React.useMemo(() => {
    return uniquePasses.filter((p: any) => String(p.pass_type || '').toLowerCase().includes('atraso') && String(p.status || '').toLowerCase().includes('justificado')).length;
  }, [uniquePasses]);

  const fetchPupiloSchedule = async (courseName: string) => {
    if (!token || !courseName) return;
    setLoadingSchedule(true);
    try {
      const [periodsRes, schedRes] = await Promise.all([
        fetch('/api/schedules/periods', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ({ periods: [] })),
        fetch(`/api/schedules?course_name=${encodeURIComponent(courseName)}&academic_year=2026`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).catch(() => ({ schedules: [] }))
      ]);
      setSchoolPeriods(periodsRes.periods || []);
      setCourseSchedule(schedRes.schedules || []);
    } catch (err) {
      console.error('Error al cargar horario del curso:', err);
    } finally {
      setLoadingSchedule(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'schedule' && currentPupilo?.levelName) {
      fetchPupiloSchedule(currentPupilo.levelName);
    }
  }, [activeSubTab, currentPupilo?.levelName, token]);

  const handlePrintCourseSchedule = () => {
    if (!currentPupilo) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const days = [
      { num: 1, name: 'Lunes' },
      { num: 2, name: 'Martes' },
      { num: 3, name: 'Miércoles' },
      { num: 4, name: 'Jueves' },
      { num: 5, name: 'Viernes' }
    ];

    const sortedPeriods = (schoolPeriods.length > 0 ? schoolPeriods : [
      { id: 'p1', period_number: 1, period_name: 'Bloque 1', start_time: '08:00', end_time: '09:30', is_break: false, sort_order: 1 },
      { id: 'r1', period_number: 0, period_name: 'Recreo Mañana', start_time: '09:30', end_time: '09:45', is_break: true, sort_order: 2 },
      { id: 'p2', period_number: 2, period_name: 'Bloque 2', start_time: '09:45', end_time: '11:15', is_break: false, sort_order: 3 },
      { id: 'r2', period_number: 0, period_name: 'Recreo', start_time: '11:15', end_time: '11:30', is_break: true, sort_order: 4 },
      { id: 'p3', period_number: 3, period_name: 'Bloque 3', start_time: '11:30', end_time: '13:00', is_break: false, sort_order: 5 },
      { id: 'al', period_number: 0, period_name: 'Almuerzo', start_time: '13:00', end_time: '13:45', is_break: true, sort_order: 6 },
      { id: 'p4', period_number: 4, period_name: 'Bloque 4', start_time: '13:45', end_time: '15:15', is_break: false, sort_order: 7 },
      { id: 'r3', period_number: 0, period_name: 'Recreo Tarde', start_time: '15:15', end_time: '15:25', is_break: true, sort_order: 8 },
      { id: 'p5', period_number: 5, period_name: 'Bloque 5', start_time: '15:25', end_time: '16:55', is_break: false, sort_order: 9 }
    ]).sort((a, b) => (a.sort_order || a.period_number) - (b.sort_order || b.period_number));

    let rowsHtml = '';
    sortedPeriods.forEach(p => {
      if (p.is_break) {
        rowsHtml += `
          <tr style="background: #f8fafc; font-style: italic;">
            <td style="border: 1px solid #000; padding: 5px; text-align: center; font-weight: bold; font-size: 10px;">
              ${p.period_name}<br><span style="font-size: 9px; font-weight: normal;">${p.start_time} - ${p.end_time}</span>
            </td>
            <td colspan="5" style="border: 1px solid #000; padding: 5px; text-align: center; font-size: 10px; color: #475569; letter-spacing: 0.5px;">
              ☕ ${p.period_name.toUpperCase()} (${p.start_time} - ${p.end_time})
            </td>
          </tr>
        `;
      } else {
        let cells = '';
        days.forEach(d => {
          const match = courseSchedule.find(s => s.day_of_week === d.num && (s.period_number === p.period_number || s.start_time === p.start_time));
          if (match && match.subject_name) {
            cells += `
              <td style="border: 1px solid #000; padding: 6px 8px; vertical-align: top;">
                <div style="font-weight: bold; font-size: 11px; color: #000; line-height: 1.25;">${match.subject_name}</div>
                <div style="font-size: 9.5px; color: #333; margin-top: 3px;">Prof: ${match.teacher_name || 'Sin asignar'}</div>
                ${match.classroom ? `<div style="font-size: 9px; color: #555; margin-top: 2px;">📍 ${match.classroom}</div>` : ''}
              </td>
            `;
          } else {
            cells += `<td style="border: 1px solid #000; padding: 6px; text-align: center; color: #94a3b8; font-size: 10px;">-</td>`;
          }
        });

        rowsHtml += `
          <tr>
            <td style="border: 1px solid #000; padding: 6px; text-align: center; font-weight: bold; font-size: 10.5px; background: #fafafa;">
              Bloque ${p.period_number}<br>
              <span style="font-size: 9px; font-weight: normal; color: #444;">${p.start_time} - ${p.end_time}</span>
            </td>
            ${cells}
          </tr>
        `;
      }
    });

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>HORARIO OFICIAL 2026 — ${currentPupilo.levelName} — ${currentPupilo.fullName}</title>
        <style>
          @page { size: landscape; margin: 12mm; }
          body { font-family: 'Arial', sans-serif; font-size: 11px; color: #000; margin: 0; padding: 10px; }
          .header { text-align: center; margin-bottom: 12px; border-bottom: 2px solid #000; padding-bottom: 8px; }
          .header h2 { margin: 0; font-size: 16px; font-weight: bold; text-transform: uppercase; }
          .header p { margin: 3px 0 0; font-size: 11px; color: #333; }
          table.info { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          table.info td { border: 1px solid #000; padding: 5px 8px; font-size: 10.5px; }
          table.info td.lbl { font-weight: bold; background: #f4f4f4; width: 140px; }
          table.schedule { width: 100%; border-collapse: collapse; margin-top: 5px; }
          table.schedule th { border: 1.5px solid #000; background: #e2e8f0; padding: 6px; font-size: 11px; text-transform: uppercase; text-align: center; }
          .footer-signatures { display: flex; justify-content: space-between; margin-top: 35px; page-break-inside: avoid; }
          .sig-box { width: 28%; text-align: center; border-top: 1px solid #000; padding-top: 5px; font-size: 10px; }
          @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>LICEO TÉCNICO PROFESIONAL CAMPANARIO</h2>
          <p>HORARIO OFICIAL DE CLASES Y DISTRIBUCIÓN HORARIA — AÑO ACADÉMICO 2026</p>
        </div>

        <table class="info">
          <tr>
            <td class="lbl">Curso:</td>
            <td><strong>${currentPupilo.levelName}</strong></td>
            <td class="lbl">Estudiante:</td>
            <td><strong>${currentPupilo.fullName}</strong> (RUN: ${currentPupilo.run})</td>
          </tr>
          <tr>
            <td class="lbl">Profesor(a) Jefe:</td>
            <td>${currentPupilo.profesorJefe || 'No asignado'}</td>
            <td class="lbl">Apoderado:</td>
            <td>${currentPupilo.relacion} — ${user?.name || ''}</td>
          </tr>
        </table>

        <table class="schedule">
          <thead>
            <tr>
              <th style="width: 110px;">Período / Hora</th>
              <th style="width: 18%;">Lunes</th>
              <th style="width: 18%;">Martes</th>
              <th style="width: 18%;">Miércoles</th>
              <th style="width: 18%;">Jueves</th>
              <th style="width: 18%;">Viernes</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="footer-signatures">
          <div class="sig-box">
            <strong>Dirección / UTP</strong><br>
            Liceo TP Campanario
          </div>
          <div class="sig-box">
            <strong>Profesor(a) Jefe</strong><br>
            ${currentPupilo.profesorJefe || 'Jefatura de Curso'}
          </div>
          <div class="sig-box">
            <strong>Firma Apoderado</strong><br>
            ${user?.name || 'Apoderado Titular'}
          </div>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 400);
  };

  const toggleSubject = (name: string) => {
    setExpandedSubjects(prev => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="apoderado-print-root" style={{ padding: '1.25rem', background: '#f8fafc', borderRadius: '16px', fontFamily: 'Inter, sans-serif' }}>
      <style>{`
        .apoderado-print-only { display: none; }
        @media print {
          @page {
            size: ${apoderadoPaper.cssSize};
            margin: ${apoderadoMarginCss};
          }
          .apoderado-print-root {
            padding: ${printConfig.showOuterBorder ? '5mm' : '0'} !important;
            background: #ffffff !important;
            border-radius: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            border: ${printConfig.showOuterBorder ? '1.5px solid #0f172a' : 'none'} !important;
            zoom: ${printConfig.scalePercent / 100} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .apoderado-print-card {
            border: none !important;
            border-radius: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
          }
          .apoderado-print-scroll {
            overflow: visible !important;
            border-radius: 0 !important;
          }
          .apoderado-print-only {
            display: block !important;
          }
          .apoderado-ambito-thead {
            display: table-header-group !important;
          }
          .apoderado-section-tbody {
            break-inside: ${printConfig.keepSectionsTogether ? 'avoid' : 'auto'} !important;
            page-break-inside: ${printConfig.keepSectionsTogether ? 'avoid' : 'auto'} !important;
          }
          .apoderado-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .apoderado-ambito-card {
            border-radius: 0 !important;
            overflow: visible !important;
          }
        }
      `}</style>
      
      {/* BANNER DE SOLICITUD DE RELATO DIGITAL PENDIENTE */}
      {pendingStatements.length > 0 && (
        <div className="no-print" style={{
          background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)',
          color: '#ffffff',
          padding: '0.85rem 1.25rem',
          borderRadius: '14px',
          marginBottom: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 4px 14px rgba(49, 46, 129, 0.25)',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              background: 'rgba(255,255,255,0.15)',
              padding: '8px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Clock size={22} color="#fbbf24" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span>Estimado Apoderado: Tiene {pendingStatements.length} solicitud de declaración / relato pendiente</span>
                <span style={{
                  background: '#ef4444',
                  color: '#ffffff',
                  fontSize: '0.68rem',
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  fontWeight: 800,
                  textTransform: 'uppercase'
                }}>
                  Plazo Activo
                </span>
              </div>
              <div style={{ fontSize: '0.8rem', color: '#c7d2fe', marginTop: '2px' }}>
                {pendingStatements[0]?.objective ? `"${pendingStatements[0].objective}" • ` : ''}
                Tiempo restante para guardar relato: <strong style={{ color: '#fbbf24' }}>{Math.max(0, Math.floor((pendingStatements[0]?.secondsRemaining || 0) / 60))} min</strong>
              </div>
            </div>
          </div>
          <button
            onClick={() => setSelectedStatementItem(pendingStatements[0])}
            style={{
              background: '#fbbf24',
              color: '#1e1b4b',
              border: 'none',
              padding: '0.55rem 1.15rem',
              borderRadius: '8px',
              fontWeight: 800,
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
            }}
          >
            <PenTool size={16} /> Entregar Declaración y Firmar →
          </button>
        </div>
      )}

      {/* HEADER DE BIENVENIDA APODERADO / ESTUDIANTE */}
      <div className="no-print" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', padding: '1.5rem', borderRadius: '16px', color: '#ffffff', marginBottom: '1.5rem', boxShadow: '0 4px 12px rgba(49, 46, 129, 0.15)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem' }}>
              <img src="/logo.png" alt="LTP Logo" style={{ height: '40px', width: 'auto', borderRadius: '6px', background: '#ffffff', padding: '3px' }} />
              <span style={{ background: 'rgba(255,255,255,0.15)', padding: '0.35rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {isStudentRole ? 'LICEO PRO — Portal Oficial de Estudiantes' : 'LICEO PRO — Portal Oficial de Apoderados'}
              </span>
            </div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0.4rem 0 0.2rem 0' }}>
              {isStudentRole ? 'Portal de Consulta Estudiantil y Notas' : 'Portal de Consulta Familiar y Notas'}
            </h1>
            <p style={{ fontSize: '0.875rem', opacity: 0.85, margin: '0 0 0.5rem 0' }}>
              {isStudentRole
                ? 'Acceso a tus calificaciones, informe al hogar / personalidad, hoja de vida, atrasos y comunicados oficiales.'
                : 'Acceso a calificaciones, informe al hogar / personalidad, hoja de vida, citaciones y actas de tus pupilos asignados.'}
            </p>
            <button
              onClick={() => setShowProfileModal(true)}
              style={{
                background: 'rgba(255,255,255,0.2)',
                color: '#ffffff',
                border: '1px solid rgba(255,255,255,0.4)',
                padding: '0.4rem 0.85rem',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <User size={15} /> Editar Mis Datos Personales
            </button>
          </div>

          {/* SELECTOR DE PUPILO CON BÚSQUEDA POR RUT */}
          {pupilos.length > 0 && (
            <div style={{ background: 'rgba(255,255,255,0.1)', padding: '0.75rem 1rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)', minWidth: '290px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {isStudentRole ? 'Ficha Estudiantil Activa:' : 'Seleccionar Pupil@ (Hijo/a):'}
              </label>
              <select
                value={selectedPupiloId}
                onChange={e => setSelectedPupiloId(e.target.value)}
                style={{ width: '100%', padding: '0.45rem 0.75rem', borderRadius: '8px', border: 'none', background: '#ffffff', color: '#0f172a', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', marginBottom: '0.4rem' }}
              >
                {filteredPupilos.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} — {p.levelName} ({p.relacion}) [RUT: {p.run}]
                  </option>
                ))}
              </select>

              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Buscar / Filtrar por RUT..."
                  value={searchRut}
                  onChange={e => setSearchRut(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.35rem 0.5rem 0.35rem 1.6rem',
                    borderRadius: '6px',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    background: 'rgba(255,255,255,0.95)',
                    color: '#0f172a',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '3rem', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
          Cargando información del estudiante desde la base de datos...
        </div>
      ) : !currentPupilo ? (
        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '3rem 1.5rem', textAlign: 'center' }}>
          <UserCheck size={48} color="#94a3b8" style={{ marginBottom: '1rem' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.5rem 0' }}>
            Sin Pupilos ni Calificaciones en la Base de Datos
          </h3>
          <p style={{ fontSize: '0.9rem', color: '#64748b', margin: 0 }}>
            No se encontraron estudiantes matriculados ni calificaciones registradas en el servidor para este perfil.
          </p>
        </div>
      ) : (
        <>
          {/* BANNER / TARJETA DESTACADA DE ALERTA ACADÉMICA ROJA (NOTAS ROJAS 1.0 A 3.9) */}
          {redGradesList.length > 0 && (
            <div className="no-print" style={{
              background: 'linear-gradient(135deg, #fff1f2 0%, #fee2e2 100%)',
              border: '2px solid #ef4444',
              borderRadius: '16px',
              padding: '1.25rem 1.5rem',
              marginBottom: '1.5rem',
              boxShadow: '0 10px 25px -5px rgba(239, 68, 68, 0.2)',
              position: 'relative',
              overflow: 'hidden'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{
                    background: '#dc2626',
                    color: '#ffffff',
                    borderRadius: '12px',
                    width: '38px',
                    height: '38px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 10px rgba(220, 38, 38, 0.35)'
                  }}>
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, color: '#991b1b', fontSize: '1.05rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      Alerta Académica: Calificaciones Insuficientes ({redGradesList.length})
                    </h3>
                    <p style={{ margin: '0.2rem 0 0 0', color: '#b91c1c', fontSize: '0.82rem', fontWeight: 600 }}>
                      Se han registrado evaluaciones con notas rojas (escala 1.0 a 3.9) para {currentPupilo.fullName}:
                    </p>
                  </div>
                </div>
                <span style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  padding: '0.35rem 0.85rem',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 900,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  boxShadow: '0 2px 6px rgba(220, 38, 38, 0.3)'
                }}>
                  Reforzamiento Urgente
                </span>
              </div>

              {/* LISTADO DE NOTAS ROJAS DETALLADAS */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
                {redGradesList.map((rg, idx) => (
                  <div key={idx} style={{
                    background: '#ffffff',
                    border: '1.5px solid #fca5a5',
                    borderRadius: '12px',
                    padding: '0.75rem 1rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    boxShadow: '0 2px 5px rgba(0,0,0,0.04)'
                  }}>
                    <div style={{ flex: 1, marginRight: '0.75rem' }}>
                      <strong style={{ color: '#0f172a', fontSize: '0.88rem', display: 'block' }}>
                        {rg.subjectName}
                      </strong>
                      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.15rem' }}>
                        <span style={{ fontWeight: 600, color: '#475569' }}>{rg.gradeLabel}</span>
                        {rg.date ? ` • ${formatDateTime24h(rg.date).date}` : ''}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                        Docente: {rg.teacher}
                      </div>
                    </div>
                    <div style={{
                      background: '#fee2e2',
                      color: '#dc2626',
                      border: '1.5px solid #f87171',
                      borderRadius: '10px',
                      padding: '0.35rem 0.75rem',
                      fontWeight: 900,
                      fontSize: '1.25rem',
                      minWidth: '52px',
                      textAlign: 'center',
                      boxShadow: '0 2px 4px rgba(220, 38, 38, 0.1)'
                    }}>
                      {roundGrade(rg.gradeValue).toFixed(1)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TARJETA DE RESUMEN DEL PUPILO SELECCIONADO */}
          <div className="no-print" style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.25rem', marginBottom: '1.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Estudiante</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>{currentPupilo.fullName}</div>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>RUN: {currentPupilo.run} | {currentPupilo.levelName}</div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Tu Vinculación</div>
              <div style={{ display: 'inline-block', background: '#e0e7ff', color: '#3730a3', padding: '0.25rem 0.65rem', borderRadius: '9999px', fontSize: '0.8rem', fontWeight: 800 }}>
                {currentPupilo.relacion}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.2rem' }}>Prof. Jefe: {currentPupilo.profesorJefe}</div>
            </div>

            {(() => {
              const displayedOverall = selectedSemester === 1
                ? (currentPupilo.sem1PromedioGeneral ?? currentPupilo.promedioGeneral ?? 0)
                : selectedSemester === 2
                  ? (currentPupilo.sem2PromedioGeneral ?? currentPupilo.promedioGeneral ?? 0)
                  : (currentPupilo.promedioGeneral ?? 0);
              const avgLabel = selectedSemester === 1
                ? 'Promedio 1° Semestre'
                : selectedSemester === 2
                  ? 'Promedio 2° Semestre'
                  : 'Promedio General Anual';
              const roundedOverall = displayedOverall > 0 ? roundGrade(displayedOverall) : 0;
              return (
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>{avgLabel}</div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: roundedOverall >= 5.5 ? '#16a34a' : (roundedOverall >= 4.0 ? '#2563eb' : (roundedOverall > 0 ? '#dc2626' : '#64748b')) }}>
                    {roundedOverall > 0 ? roundedOverall.toFixed(1) : '-'}
                  </div>
                </div>
              );
            })()}

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Asistencia Acumulada</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: (typeof currentPupilo.asistencia === 'number' && currentPupilo.asistencia > 0) ? '#059669' : '#64748b' }}>
                {(typeof currentPupilo.asistencia === 'number' && currentPupilo.asistencia > 0) ? `${currentPupilo.asistencia}%` : '-'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Atrasos Inspectoría</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: unjustifiedLatesCount >= 3 ? '#dc2626' : totalLatesCount > 0 ? '#d97706' : '#16a34a' }}>
                {totalLatesCount}
              </div>
              <div style={{ fontSize: '0.72rem', color: unjustifiedLatesCount >= 3 ? '#dc2626' : '#64748b', fontWeight: 700 }}>
                {unjustifiedLatesCount >= 3 ? '⚠️ Alerta Reincidencia' : `${justifiedLatesCount} justif. / ${unjustifiedLatesCount} inj.`}
              </div>
            </div>
          </div>

          {/* PESTAÑAS DE NAVEGACIÓN DEL APODERADO / ESTUDIANTE */}
          <div className="apoderado-print-card" style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
            <div className="no-print" style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
              <button
                onClick={() => setActiveSubTab('grades')}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.1rem', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', background: activeSubTab === 'grades' ? '#4f46e5' : '#f1f5f9', color: activeSubTab === 'grades' ? '#ffffff' : '#64748b' }}
              >
                <BookOpen size={16} /> Libreta de Calificaciones
              </button>
              <button
                onClick={() => setActiveSubTab('personality')}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.1rem', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', background: activeSubTab === 'personality' ? '#4f46e5' : '#f1f5f9', color: activeSubTab === 'personality' ? '#ffffff' : '#64748b' }}
              >
                <FileText size={16} /> Informe Hogar y Personalidad
              </button>
              <button
                onClick={() => setActiveSubTab('observations')}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.1rem', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', background: activeSubTab === 'observations' ? '#4f46e5' : '#f1f5f9', color: activeSubTab === 'observations' ? '#ffffff' : '#64748b' }}
              >
                <Award size={16} /> Hoja de Vida & Anotaciones ({(currentPupilo.observations || []).length})
              </button>
              <button
                onClick={() => setActiveSubTab('interviews')}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.1rem', borderRadius: '8px', border: 'none', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', background: activeSubTab === 'interviews' ? '#4f46e5' : '#f1f5f9', color: activeSubTab === 'interviews' ? '#ffffff' : '#64748b' }}
              >
                <MessageSquare size={16} /> Actas y Citaciones ({(currentPupilo.interviews || []).length})
              </button>
              <button
                onClick={() => setActiveSubTab('lates')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.6rem 1.1rem',
                  borderRadius: '8px',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  background: activeSubTab === 'lates' ? '#4f46e5' : '#f1f5f9',
                  color: activeSubTab === 'lates' ? '#ffffff' : '#64748b'
                }}
              >
                <Clock size={16} /> Pases & Atrasos ({uniquePasses.length})
                {unjustifiedLatesCount >= 3 && (
                  <span style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.65rem',
                    padding: '1px 6px',
                    borderRadius: '9999px',
                    fontWeight: 800,
                    textTransform: 'uppercase'
                  }}>
                    Alerta
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveSubTab('communications')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.6rem 1.1rem',
                  borderRadius: '8px',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  background: activeSubTab === 'communications' ? '#4f46e5' : '#f1f5f9',
                  color: activeSubTab === 'communications' ? '#ffffff' : '#64748b'
                }}
              >
                📢 Comunicados Oficiales ({(currentPupilo.communications || []).length})
              </button>
              <button
                onClick={() => setActiveSubTab('schedule')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.6rem 1.1rem',
                  borderRadius: '8px',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  background: activeSubTab === 'schedule' ? '#4f46e5' : '#f1f5f9',
                  color: activeSubTab === 'schedule' ? '#ffffff' : '#64748b'
                }}
              >
                <CalendarDays size={16} /> Horario de Clases
              </button>
            </div>

            {/* MEMBRETE OFICIAL SOLO VISÍBLE EN IMPRESIÓN */}
            <div className="apoderado-print-only" style={{ marginBottom: '1rem', borderBottom: '2px solid #1e3a8a', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <img src="/logo.png" alt="Logo LTP" style={{ height: '42px', objectFit: 'contain' }} />
                <div style={{ textAlign: 'center', flex: 1 }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                    REPÚBLICA DE CHILE • MINISTERIO DE EDUCACIÓN
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase' }}>
                    LICEO TÉCNICO PROFESIONAL CAMPANARIO MARCOS DELUCCHI FONCK
                  </div>
                  <div style={{ fontSize: '10px', color: '#475569' }}>
                    RBD: 3941-1 • Yungay, Región de Ñuble • Año Escolar 2026
                  </div>
                </div>
                <div style={{ fontSize: '9px', color: '#64748b', textAlign: 'right' }}>
                  Emisión: {new Date().toLocaleDateString('es-CL')}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.2fr', gap: '0.75rem', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.5rem 0.75rem', fontSize: '10px' }}>
                <div>
                  <span style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '8px', textTransform: 'uppercase' }}>Estudiante</span>
                  <strong style={{ color: '#0f172a', fontSize: '11px' }}>{currentPupilo.fullName}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '8px', textTransform: 'uppercase' }}>RUN / RUT</span>
                  <strong style={{ color: '#0f172a' }}>{currentPupilo.run}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b', fontWeight: 700, display: 'block', fontSize: '8px', textTransform: 'uppercase' }}>Curso • Prof. Jefe</span>
                  <strong style={{ color: '#1e3a8a' }}>{currentPupilo.levelName}</strong>
                  <span style={{ display: 'block', fontSize: '9px', color: '#475569' }}>{currentPupilo.profesorJefe || 'Sin asignar'}</span>
                </div>
              </div>
            </div>

            {/* CONTENIDO TAB 1: LIBRETA DE CALIFICACIONES DEL PUPILO */}
            {activeSubTab === 'grades' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    Detalle de Calificaciones por Asignatura — {selectedSemester === 'all' ? 'Año Académico 2026 (1° y 2° Semestre)' : selectedSemester === 1 ? '1er Semestre 2026' : '2do Semestre 2026'}
                  </h3>

                  <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '0.25rem', borderRadius: '10px', gap: '0.25rem' }}>
                      {[
                        { id: 'all' as const, label: 'Anual (1° y 2° Sem)' },
                        { id: 1 as const, label: '1er Semestre' },
                        { id: 2 as const, label: '2do Semestre' }
                      ].map(semTab => {
                        const active = selectedSemester === semTab.id;
                        return (
                          <button
                            key={String(semTab.id)}
                            type="button"
                            onClick={() => setSelectedSemester(semTab.id)}
                            style={{
                              border: 'none',
                              borderRadius: '8px',
                              padding: '0.4rem 0.85rem',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              background: active ? '#4f46e5' : 'transparent',
                              color: active ? '#ffffff' : '#475569',
                              boxShadow: active ? '0 2px 6px rgba(79, 70, 229, 0.25)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {semTab.label}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      style={{
                        background: '#4f46e5',
                        color: '#ffffff',
                        border: 'none',
                        padding: '0.48rem 0.9rem',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <Printer size={14} /> Imprimir Libreta
                    </button>
                  </div>
                </div>

                <div className="no-print" style={{ marginBottom: '0.85rem' }}>
                  <PrintConfigToolbar
                    config={printConfig}
                    onChange={updatePrintConfig}
                    onReset={resetPrintConfig}
                    theme="light"
                    showDensity={false}
                    showSectionKeepToggle={false}
                    reportTitle="Formato de Hoja — Impresión Portal Apoderado / Estudiante"
                  />
                </div>

                {redGradesList.length > 0 ? (
                  <div className="no-print" style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    borderRadius: '10px',
                    padding: '0.75rem 1rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem',
                    color: '#991b1b',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}>
                    <AlertTriangle size={18} color="#dc2626" style={{ flexShrink: 0 }} />
                    <span>
                      Atención: El estudiante registra <strong>{redGradesList.length} calificación(es) insuficiente(s)</strong> (notas bajo 4.0) en las evaluaciones parciales. Se sugiere coordinar apoyo pedagógico con los docentes correspondientes.
                    </span>
                  </div>
                ) : (
                  <div className="no-print" style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: '10px',
                    padding: '0.75rem 1rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem',
                    color: '#166534',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}>
                    <ShieldAlert size={18} color="#16a34a" style={{ flexShrink: 0 }} />
                    <span>
                      Excelente: El estudiante no registra calificaciones insuficientes (todas sus evaluaciones parciales registradas son iguales o superiores a 4.0).
                    </span>
                  </div>
                )}

                {(!currentPupilo.subjects || currentPupilo.subjects.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b', background: '#f8fafc', borderRadius: '8px', fontWeight: 600 }}>
                    Sin asignaturas ni calificaciones ingresadas en la base de datos.
                  </div>
                ) : (
                  <div className="apoderado-print-scroll" style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>ASIGNATURA</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>DOCENTE RESPONSABLE</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>CALIFICACIONES PARCIALES</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>PROMEDIO</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>ESTADO</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentPupilo.subjects.map((sub: Subject, idx: number) => {
                          const isExpanded = !!expandedSubjects[sub.name];
                          const visibleGrades = (sub.grades || []).filter((gr: Grade) =>
                            selectedSemester === 'all' ? true : (gr.semester || 1) === selectedSemester
                          );
                          const displayAvg = selectedSemester === 1
                            ? (sub.sem1Average ?? (visibleGrades.length > 0 ? (calculateAverage(visibleGrades.map(g => g.value)) ?? 0) : 0))
                            : selectedSemester === 2
                              ? (sub.sem2Average ?? (visibleGrades.length > 0 ? (calculateAverage(visibleGrades.map(g => g.value)) ?? 0) : 0))
                              : sub.average;
                          const displayStatus = visibleGrades.length === 0 && displayAvg <= 0
                            ? 'SIN NOTAS'
                            : sub.isConceptual
                              ? (displayAvg < 4.0 ? 'REPROBADO' : 'APROBADO')
                              : (displayAvg >= 4.0 ? 'APROBADO' : 'REPROBADO');
                          const isRed = displayStatus === 'REPROBADO';

                          return (
                            <React.Fragment key={idx}>
                              <tr
                                onClick={() => toggleSubject(sub.name)}
                                style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer', background: isExpanded ? '#f8fafc' : '#ffffff' }}
                              >
                                <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  {isExpanded ? <ChevronDown size={16} color="#4f46e5" /> : <ChevronRight size={16} color="#94a3b8" />}
                                  <span>{sub.name}</span>
                                  {sub.isConceptual && (
                                    <span style={{ fontSize: '0.65rem', background: '#ede9fe', color: '#5b21b6', padding: '1px 6px', borderRadius: '9999px', fontWeight: 800 }}>
                                      Conceptual
                                    </span>
                                  )}
                                </td>
                                <td style={{ padding: '0.8rem 1rem', color: '#64748b', fontSize: '0.8rem' }}>{sub.teacher}</td>
                                <td style={{ padding: '0.6rem 1rem' }}>
                                  {visibleGrades.length === 0 ? (
                                    <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic' }}>Sin notas registradas</span>
                                  ) : (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                      {visibleGrades.map((gr: Grade, gIdx: number) => {
                                        const isGradeRed = gr.value < 4.0;
                                        return (
                                          <span
                                            key={gIdx}
                                            title={`${gr.period || (gr.semester === 2 ? '2do Semestre' : '1er Semestre')} • ${gr.label}: ${gr.value.toFixed(1)}${gr.concept ? ` (${gr.concept})` : ''}`}
                                            style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '0.25rem',
                                              padding: '0.2rem 0.5rem',
                                              borderRadius: '6px',
                                              fontSize: '0.78rem',
                                              fontWeight: 800,
                                              background: isGradeRed ? '#fee2e2' : '#eff6ff',
                                              color: isGradeRed ? '#dc2626' : '#1d4ed8',
                                              border: `1px solid ${isGradeRed ? '#fca5a5' : '#bfdbfe'}`
                                            }}
                                          >
                                            <span style={{ fontSize: '0.64rem', color: isGradeRed ? '#991b1b' : '#64748b', fontWeight: 700 }}>
                                              {selectedSemester === 'all' ? `${gr.semester === 2 ? '2°S' : '1°S'} ` : ''}{gr.label}:
                                            </span>
                                            <span>{(sub.isConceptual || isConceptualSubject(sub.name)) ? (gr.concept || numberToConcept(gr.value)) : gr.value.toFixed(1)}</span>
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: '0.8rem 1rem', textAlign: 'center', fontWeight: 800, fontSize: '1.05rem', color: isRed ? '#dc2626' : (displayAvg > 0 ? '#16a34a' : '#64748b') }}>
                                  {displayAvg > 0
                                    ? ((sub.isConceptual || isConceptualSubject(sub.name))
                                        ? (selectedSemester === 'all' ? (sub.conceptAverage || numberToConcept(displayAvg)) : numberToConcept(displayAvg))
                                        : roundGrade(displayAvg).toFixed(1))
                                    : '-'}
                                </td>
                                <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                  <span style={{ background: isRed ? '#fee2e2' : (displayStatus === 'APROBADO' ? '#dcfce7' : '#f1f5f9'), color: isRed ? '#991b1b' : (displayStatus === 'APROBADO' ? '#15803d' : '#64748b'), padding: '0.2rem 0.6rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 800 }}>
                                    {displayStatus}
                                  </span>
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                  <td colSpan={5} style={{ padding: '0.75rem 1.25rem' }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                                      Detalle de Evaluaciones Parciales ({sub.name}):
                                    </div>
                                    {visibleGrades.length === 0 ? (
                                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>Sin calificaciones parciales en este período.</div>
                                    ) : (
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                                        {visibleGrades.map((gr: Grade, gIdx: number) => (
                                          <div key={gIdx} style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.45rem 0.8rem', textAlign: 'center', minWidth: '95px' }}>
                                            <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase' }}>
                                              {gr.period || (gr.semester === 2 ? '2do Semestre' : '1er Semestre')}
                                            </div>
                                            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', marginTop: '1px' }}>{gr.label}</div>
                                            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: gr.value >= 4.0 ? '#2563eb' : '#dc2626', marginTop: '2px' }}>
                                              {(sub.isConceptual || isConceptualSubject(sub.name)) ? (gr.concept || numberToConcept(gr.value)) : gr.value.toFixed(1)}
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO TAB PERSONALIDAD / INFORME AL HOGAR */}
            {activeSubTab === 'personality' && (() => {
              const levelKey = detectReportTemplateKey(currentPupilo.levelName || '');
              const tpl = PERSONALITY_REPORT_TEMPLATES[levelKey];
              const savedReport = currentPupilo.personalityReport || { sem1: {}, sem2: {}, observations: '' };
              const sem1 = savedReport.sem1 || {};
              const sem2 = savedReport.sem2 || {};
              const denseCellPad = printConfig.density === 'compact' ? '0.32rem 0.65rem' : printConfig.density === 'comfortable' ? '0.72rem 0.9rem' : '0.52rem 0.8rem';
              const denseFontSize = printConfig.density === 'compact' ? '0.76rem' : printConfig.density === 'comfortable' ? '0.88rem' : '0.82rem';
              return (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.2rem 0' }}>
                        {tpl.reportTitle} — {tpl.levelLabel}
                      </h3>
                      <p className="no-print" style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                        Pauta oficial de evaluación formativa para <strong>{currentPupilo.fullName}</strong> ({currentPupilo.levelName}).
                      </p>
                    </div>
                    <button
                      type="button"
                      className="no-print"
                      onClick={() => window.print()}
                      style={{
                        background: '#4f46e5',
                        color: '#ffffff',
                        border: 'none',
                        padding: '0.5rem 1rem',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem'
                      }}
                    >
                      <Printer size={15} /> Imprimir Informe
                    </button>
                  </div>

                  <div className="no-print" style={{ marginBottom: '1rem' }}>
                    <PrintConfigToolbar
                      config={printConfig}
                      onChange={updatePrintConfig}
                      onReset={resetPrintConfig}
                      theme="light"
                      reportTitle="Formato de Hoja — Informe al Hogar / Personalidad"
                    />
                  </div>

                  {/* Escala de Evaluación */}
                  <div className="apoderado-avoid-break" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem', background: '#f8fafc', padding: '0.65rem 0.9rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#334155', marginRight: '0.5rem', alignSelf: 'center' }}>
                      Escala de Calificadores:
                    </span>
                    {tpl.scale.map(sc => (
                      <span
                        key={sc.code}
                        style={{
                          background: sc.bgColor,
                          color: sc.color,
                          padding: '0.2rem 0.6rem',
                          borderRadius: '999px',
                          fontSize: '0.73rem',
                          fontWeight: 800,
                          border: `1px solid ${sc.color}33`
                        }}
                      >
                        {sc.code}: {sc.label}
                      </span>
                    ))}
                  </div>

                  {/* Ámbitos y Núcleos / Áreas */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {tpl.ambitos.map(amb => (
                      <div key={amb.id} className="apoderado-ambito-card" style={{ border: '1px solid #cbd5e1', borderRadius: '10px', overflow: 'hidden' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: denseFontSize, tableLayout: 'fixed' }}>
                          <colgroup>
                            <col style={{ width: '74%' }} />
                            <col style={{ width: '13%' }} />
                            <col style={{ width: '13%' }} />
                          </colgroup>
                          <thead className="apoderado-ambito-thead">
                            {amb.ambitoTitle && (
                              <tr>
                                <th colSpan={3} style={{ background: '#1e1b4b', color: '#ffffff', padding: '0.55rem 0.85rem', fontWeight: 800, fontSize: '0.84rem', letterSpacing: '0.4px', textAlign: 'left' }}>
                                  {amb.ambitoTitle}
                                </th>
                              </tr>
                            )}
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1', color: '#475569', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                              <th style={{ padding: '0.45rem 0.85rem', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>Núcleo / Indicadores de Evaluación</th>
                              <th style={{ padding: '0.45rem 0.5rem', textAlign: 'center', borderBottom: '1px solid #cbd5e1', borderLeft: '1px solid #e2e8f0' }}>1° Sem</th>
                              <th style={{ padding: '0.45rem 0.5rem', textAlign: 'center', borderBottom: '1px solid #cbd5e1', borderLeft: '1px solid #e2e8f0' }}>2° Sem</th>
                            </tr>
                          </thead>
                          {amb.sections.map(sec => (
                            <tbody
                              key={sec.id}
                              className={printConfig.keepSectionsTogether && sec.indicators.length <= 14 ? 'apoderado-section-tbody' : ''}
                            >
                              <tr>
                                <th colSpan={3} style={{ background: '#eef2ff', color: '#312e81', padding: '0.48rem 0.85rem', fontWeight: 800, fontSize: '0.8rem', borderTop: '1px solid #cbd5e1', borderBottom: '1px solid #c7d2fe', textAlign: 'left' }}>
                                  {sec.title}
                                </th>
                              </tr>
                              {sec.indicators.map((ind, idx) => {
                                const v1 = sem1[ind.id] || '-';
                                const v2 = sem2[ind.id] || '-';
                                const st1 = v1 !== '-' ? getQualifierStyle(v1, tpl.category) : { color: '#94a3b8', bgColor: '#f1f5f9' };
                                const st2 = v2 !== '-' ? getQualifierStyle(v2, tpl.category) : { color: '#94a3b8', bgColor: '#f1f5f9' };
                                return (
                                  <tr key={ind.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#fafafa', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                                    <td style={{ padding: denseCellPad, color: '#1e293b', lineHeight: 1.35, verticalAlign: 'middle' }}>
                                      {ind.oa && (
                                        <span style={{ fontWeight: 800, color: '#4f46e5', marginRight: '0.35rem' }}>
                                          ({ind.oa})
                                        </span>
                                      )}
                                      {ind.text}
                                    </td>
                                    <td style={{ padding: denseCellPad, textAlign: 'center', verticalAlign: 'middle', borderLeft: '1px solid #f1f5f9' }}>
                                      <span style={{ display: 'inline-block', minWidth: '40px', padding: '2px 7px', borderRadius: '5px', fontWeight: 800, fontSize: '0.75rem', background: st1.bgColor, color: st1.color }}>
                                        {v1}
                                      </span>
                                    </td>
                                    <td style={{ padding: denseCellPad, textAlign: 'center', verticalAlign: 'middle', borderLeft: '1px solid #f1f5f9' }}>
                                      <span style={{ display: 'inline-block', minWidth: '40px', padding: '2px 7px', borderRadius: '5px', fontWeight: 800, fontSize: '0.75rem', background: st2.bgColor, color: st2.color }}>
                                        {v2}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          ))}
                        </table>
                      </div>
                    ))}
                  </div>

                  {savedReport.observations && (
                    <div className="apoderado-avoid-break" style={{ marginTop: '1.1rem', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '0.9rem' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                        Observaciones Generales del Profesor(a) Jefe / Educador(a):
                      </div>
                      <div style={{ fontSize: '0.86rem', color: '#334155', whiteSpace: 'pre-line', lineHeight: 1.45 }}>
                        {savedReport.observations}
                      </div>
                    </div>
                  )}

                  <div className="apoderado-print-only apoderado-avoid-break" style={{ marginTop: '2.2rem', paddingTop: '0.5rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '2.5rem', textAlign: 'center', fontSize: '10px', color: '#334155' }}>
                      <div>
                        <div style={{ borderTop: '1px solid #0f172a', width: '75%', margin: '0 auto', paddingTop: '4px', fontWeight: 700 }}>
                          {currentPupilo.profesorJefe || 'Profesor(a) Jefe / Educador(a)'}
                        </div>
                        <div style={{ fontSize: '9px', color: '#64748b' }}>Profesor(a) Jefe / Educador(a) de Párvulos</div>
                      </div>
                      <div>
                        <div style={{ borderTop: '1px solid #0f172a', width: '75%', margin: '0 auto', paddingTop: '4px', fontWeight: 700 }}>
                          Dirección / Unidad Técnico Pedagógica
                        </div>
                        <div style={{ fontSize: '9px', color: '#64748b' }}>Liceo Técnico Profesional Campanario</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* CONTENIDO TAB 2: HOJA DE VIDA Y ANOTACIONES */}
            {activeSubTab === 'observations' && (
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem' }}>
                  Anotaciones de Convivencia y Conducta
                </h3>
                {(!currentPupilo.observations || currentPupilo.observations.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    El estudiante no registra observaciones en la hoja de vida.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {currentPupilo.observations.map((obs: Observation, idx: number) => {
                      const dt = formatDateTime24h(obs.date, obs.created_at);
                      return (
                        <div key={idx} style={{ background: obs.type === 'Positiva' ? '#f0fdf4' : '#fef2f2', border: `1px solid ${obs.type === 'Positiva' ? '#bbf7d0' : '#fecaca'}`, borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <span style={{ fontWeight: 800, fontSize: '0.85rem', color: obs.type === 'Positiva' ? '#166534' : '#991b1b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              Anotación {obs.type} — {dt.date} {dt.time && <span style={{ fontSize: '0.75rem', fontWeight: 600, opacity: 0.85 }}>({dt.time})</span>}
                            </span>
                            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Registrado por: {obs.author}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.875rem', color: '#334155' }}>{obs.detail}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO TAB 3: ACTAS Y REUNIONES */}
            {activeSubTab === 'interviews' && (
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem' }}>
                  Actas de Entrevistas y Compromisos Familiares
                </h3>
                {(!currentPupilo.interviews || currentPupilo.interviews.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    No existen citaciones o entrevistas registradas previamente.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {currentPupilo.interviews.map((it: Interview, idx: number) => {
                      const dt = formatDateTime24h(it.date);
                      return (
                        <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                              {it.objective}
                            </div>
                            <span style={{ fontSize: '0.78rem', color: '#4338ca', background: '#e0e7ff', padding: '2px 8px', borderRadius: '6px', fontWeight: 700 }}>
                              🗓️ {dt.date} {dt.time ? `• ⏰ ${dt.time}` : ''}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: '0.3rem' }}>
                            <strong>Acuerdo Institucional:</strong> {it.agreement}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO TAB 4: ATRASOS Y PASES DE INSPECTORÍA DEL PUPILO */}
            {activeSubTab === 'lates' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.25rem 0' }}>
                      Registro Oficial de Atrasos y Pases de Inspectoría — Período 2026
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                      Control oficial de ingreso a la jornada y entrega de pases impresos para {currentPupilo.fullName}.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.78rem', color: '#475569', background: '#f1f5f9', padding: '0.35rem 0.75rem', borderRadius: '8px', fontWeight: 700 }}>
                      🏛️ Inspectoría General
                    </span>
                  </div>
                </div>

                {/* KPI CARDS RESUMEN ATRASOS */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Total Atrasos</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: totalLatesCount > 0 ? '#1e293b' : '#16a34a', marginTop: '0.2rem' }}>
                      {totalLatesCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>Registrados en el año</div>
                  </div>

                  <div style={{ background: unjustifiedLatesCount >= 3 ? '#fff1f2' : '#f8fafc', border: `1px solid ${unjustifiedLatesCount >= 3 ? '#fca5a5' : '#e2e8f0'}`, borderRadius: '12px', padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: unjustifiedLatesCount >= 3 ? '#dc2626' : '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Injustificados</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: unjustifiedLatesCount >= 3 ? '#dc2626' : '#d97706', marginTop: '0.2rem' }}>
                      {unjustifiedLatesCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: unjustifiedLatesCount >= 3 ? '#dc2626' : '#64748b', fontWeight: 700, marginTop: '0.2rem' }}>
                      {unjustifiedLatesCount >= 3 ? '⚠️ Umbral de citación superado' : 'Sin citación requerida'}
                    </div>
                  </div>

                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 700, textTransform: 'uppercase' }}>Justificados</div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#16a34a', marginTop: '0.2rem' }}>
                      {justifiedLatesCount}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#166534', marginTop: '0.2rem' }}>Con respaldo formal</div>
                  </div>
                </div>

                {/* BANNER DE ALERTA FORMATIVA POR REINCIDENCIA (>= 3 ATRASOS INJUSTIFICADOS) */}
                {unjustifiedLatesCount >= 3 && (
                  <div style={{
                    background: 'linear-gradient(135deg, #fff1f2 0%, #fee2e2 100%)',
                    border: '2px solid #ef4444',
                    borderRadius: '12px',
                    padding: '1rem 1.25rem',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)'
                  }}>
                    <AlertTriangle size={24} color="#dc2626" style={{ flexShrink: 0 }} />
                    <div style={{ fontSize: '0.85rem', color: '#991b1b', lineHeight: '1.4' }}>
                      <strong style={{ display: 'block', fontSize: '0.92rem', marginBottom: '0.2rem' }}>
                        Alerta de Reincidencia en Atrasos ({unjustifiedLatesCount} eventos injustificados)
                      </strong>
                      Estimado apoderado: Su pupilo acumula 3 o más atrasos no justificados en el presente período lectivo. Conforme al Reglamento Interno y de Convivencia Escolar (RICE), la reiteración de atrasos requiere entrevista con el apoderado para establecer un plan de compromiso de puntualidad.
                    </div>
                  </div>
                )}

                {/* TABLA DE PASES REGISTRADOS */}
                {uniquePasses.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1.5rem', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                    <CheckCircle2 size={42} color="#16a34a" style={{ margin: '0 auto 0.75rem auto' }} />
                    <h4 style={{ margin: '0 0 0.35rem 0', fontWeight: 800, color: '#0f172a', fontSize: '1rem' }}>
                      Sin Atrasos Registrados
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                      El estudiante no registra ingresos atrasados ni pases emitidos por Inspectoría. ¡Felicitaciones por la puntualidad!
                    </p>
                  </div>
                ) : (
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>FOLIO / TIPO</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>FECHA Y HORA</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>MOTIVO REGISTRADO</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>CONDICIÓN</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'left' }}>INSPECTORÍA</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>VOUCHER OFICIAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uniquePasses.map((p: any, idx: number) => {
                          const isJustified = String(p.status || '').toLowerCase() === 'justificado';
                          return (
                            <tr key={p.id || idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#ffffff' : '#fafafa' }}>
                              <td style={{ padding: '0.75rem 1rem' }}>
                                <div style={{ fontWeight: 800, color: '#4338ca', fontSize: '0.85rem' }}>
                                  #{String(p.folio || p.id).padStart(5, '0')}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                                  {p.pass_type || 'ATRASO'}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                  {safeFormatPassDate(p.pass_date)}
                                </div>
                                <div style={{ fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '2px' }}>
                                  <Clock size={12} color="#94a3b8" /> {String(p.pass_time || '08:15').slice(0, 5)} hrs
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem 1rem' }}>
                                <div style={{ fontWeight: 700, color: '#1e293b' }}>
                                  {p.reason || 'Sin motivo detallado'}
                                </div>
                                {p.justification_detail && (
                                  <div style={{ fontSize: '0.74rem', color: '#475569', fontStyle: 'italic', marginTop: '2px' }}>
                                    Nota: {p.justification_detail}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '0.25rem 0.65rem',
                                  borderRadius: '9999px',
                                  fontSize: '0.74rem',
                                  fontWeight: 800,
                                  background: isJustified ? '#dcfce7' : '#fee2e2',
                                  color: isJustified ? '#15803d' : '#b91c1c',
                                  border: `1px solid ${isJustified ? '#86efac' : '#fca5a5'}`
                                }}>
                                  {isJustified ? '✓ Justificado' : '✗ Injustificado'}
                                </span>
                              </td>
                              <td style={{ padding: '0.75rem 1rem', color: '#475569', fontSize: '0.8rem' }}>
                                👤 {p.inspector_name || 'Inspector de Turno'}
                              </td>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                <button
                                  onClick={() => {
                                    const previewData: ThermalPassData = {
                                      id: String(p.id),
                                      folio: Number(p.folio || p.id || 1),
                                      student_id: String(p.student_id || currentPupilo.id || ''),
                                      student_name: p.student_name || currentPupilo.fullName,
                                      student_run: p.student_run || currentPupilo.run,
                                      course_name: p.course_name || currentPupilo.levelName,
                                      pass_date: p.pass_date,
                                      pass_time: p.pass_time || '08:15',
                                      pass_type: p.pass_type || 'ATRASO',
                                      reason: p.reason,
                                      status: p.status || 'INJUSTIFICADO',
                                      inspector_name: p.inspector_name || 'Inspectoría General',
                                      monthlyLatesCount: totalLatesCount || 1,
                                      yearlyLatesCount: totalLatesCount || 1,
                                      justification_detail: p.justification_detail
                                    };
                                    setPreviewPass(previewData);
                                  }}
                                  style={{
                                    background: '#e0e7ff',
                                    color: '#4338ca',
                                    border: '1px solid #c7d2fe',
                                    borderRadius: '6px',
                                    padding: '0.35rem 0.65rem',
                                    fontWeight: 700,
                                    fontSize: '0.75rem',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem'
                                  }}
                                  title="Ver boucher térmico oficial Epson TM-T20II"
                                >
                                  <Printer size={13} /> Ver Voucher
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO TAB 5: COMUNICADOS OFICIALES DEL LICEO Y DEL CURSO */}
            {activeSubTab === 'communications' && (
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
                  📢 Comunicados Oficiales y Circulares — {currentPupilo.levelName} & Liceo
                </h3>
                <p style={{ fontSize: '0.84rem', color: '#64748b', marginTop: 0, marginBottom: '1.1rem' }}>
                  Aquí se muestran todas las comunicaciones oficiales enviadas por Dirección, UTP, Inspectoría o Jefatura de Curso tanto a nivel de <strong>{currentPupilo.levelName}</strong> como masivas a todo el establecimiento.
                </p>

                {(!currentPupilo.communications || currentPupilo.communications.length === 0) ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '2.5rem 1.5rem',
                    color: '#64748b',
                    background: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px dashed #cbd5e1',
                    fontWeight: 600
                  }}>
                    📭 No hay comunicados oficiales registrados para este curso en este momento.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {currentPupilo.communications.map((comm: any, idx: number) => {
                      const dt = formatDateTime24h(comm.created_at, comm.created_at);
                      const isUrgent = String(comm.title || '').includes('🚨') || String(comm.message || '').includes('URGENTE');
                      const isImportant = String(comm.title || '').includes('⚠️') || String(comm.message || '').includes('IMPORTANTE');
                      const commTargetId = comm.commId || comm.id;
                      const existingReplies = Array.isArray(comm.replies) ? comm.replies : [];

                      return (
                        <div
                          key={comm.id || idx}
                          style={{
                            background: isUrgent ? '#fef2f2' : isImportant ? '#fffbeb' : '#f8fafc',
                            border: `1px solid ${isUrgent ? '#fca5a5' : isImportant ? '#fde68a' : '#e2e8f0'}`,
                            borderLeft: `5px solid ${isUrgent ? '#dc2626' : isImportant ? '#d97706' : '#4f46e5'}`,
                            borderRadius: '12px',
                            padding: '1.1rem 1.25rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={{
                                background: comm.scope === 'Masivo Liceo' ? '#dbeafe' : '#e0e7ff',
                                color: comm.scope === 'Masivo Liceo' ? '#1e40af' : '#3730a3',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: '999px'
                              }}>
                                {comm.scope === 'Masivo Liceo' ? '🌐 Comunicado General Liceo' : `🏫 Curso ${comm.scope}`}
                              </span>
                              <span style={{
                                background: comm.allowReplies ? '#dcfce7' : '#f1f5f9',
                                color: comm.allowReplies ? '#166534' : '#64748b',
                                border: comm.allowReplies ? '1px solid #86efac' : '1px solid #cbd5e1',
                                fontSize: '0.71rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: '999px'
                              }}>
                                {comm.allowReplies ? '💬 Respuestas Habilitadas' : '🔒 Solo Informativo (Sin respuesta)'}
                              </span>
                              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                                {comm.title}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>
                              📅 {dt.date} {dt.time ? `• ${dt.time}` : ''}
                            </span>
                          </div>
                          <div style={{
                            fontSize: '0.86rem',
                            color: '#334155',
                            lineHeight: 1.6,
                            whiteSpace: 'pre-line',
                            background: '#ffffff',
                            padding: '0.85rem 1rem',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0'
                          }}>
                            {comm.message}
                          </div>

                          {/* Mostrar respuestas previas enviadas por el apoderado */}
                          {existingReplies.length > 0 && (
                            <div style={{
                              marginTop: '0.75rem',
                              background: '#ecfdf5',
                              border: '1px solid #a7f3d0',
                              borderRadius: '10px',
                              padding: '0.65rem 0.9rem'
                            }}>
                              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#065f46', marginBottom: '0.4rem' }}>
                                💬 Tu(s) respuesta(s) enviada(s) ({existingReplies.length}):
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                {existingReplies.map((rep: any, rIdx: number) => (
                                  <div
                                    key={rep.id || rIdx}
                                    style={{
                                      background: '#ffffff',
                                      border: '1px solid #d1fae5',
                                      borderRadius: '8px',
                                      padding: '0.45rem 0.7rem',
                                      fontSize: '0.8rem'
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: '#047857', fontWeight: 700, marginBottom: '0.15rem' }}>
                                      <span>👨‍👩‍👧 {rep.guardianName || 'Apoderado'}</span>
                                      <span>{new Date(rep.created_at || rep.createdAt).toLocaleString('es-CL')}</span>
                                    </div>
                                    <div style={{ color: '#1e293b', whiteSpace: 'pre-line' }}>
                                      {rep.message || rep.replyText}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Caja de respuesta si el docente/emisor habilitó respuestas */}
                          {comm.allowReplies && !isStudentRole && (
                            <div style={{
                              marginTop: '0.75rem',
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '10px',
                              padding: '0.75rem 0.95rem'
                            }}>
                              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#1e293b', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <MessageSquare size={14} color="#16a34a" /> Responder al Profesor / Emisor ({comm.senderName || 'Docente'}):
                              </div>
                              <textarea
                                rows={2}
                                value={replyTexts[commTargetId] || ''}
                                onChange={e => setReplyTexts(prev => ({ ...prev, [commTargetId]: e.target.value }))}
                                placeholder="Escriba aquí su respuesta o confirmación para el profesor..."
                                style={{
                                  width: '100%',
                                  padding: '0.55rem 0.75rem',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.83rem',
                                  fontFamily: 'inherit',
                                  resize: 'vertical',
                                  boxSizing: 'border-box',
                                  marginBottom: '0.45rem'
                                }}
                              />
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: replyFeedback[commTargetId]?.startsWith('✅') ? '#15803d' : '#b45309' }}>
                                  {replyFeedback[commTargetId] || 'Su respuesta quedará registrada directamente en el perfil del profesor.'}
                                </span>
                                <button
                                  type="button"
                                  disabled={sendingReplyId === commTargetId || !(replyTexts[commTargetId] || '').trim()}
                                  onClick={() => handleSendReply(comm)}
                                  style={{
                                    background: sendingReplyId === commTargetId || !(replyTexts[commTargetId] || '').trim() ? '#94a3b8' : '#16a34a',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: '8px',
                                    padding: '0.42rem 0.95rem',
                                    fontSize: '0.78rem',
                                    fontWeight: 800,
                                    cursor: sendingReplyId === commTargetId || !(replyTexts[commTargetId] || '').trim() ? 'not-allowed' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem'
                                  }}
                                >
                                  <MessageSquare size={13} />
                                  {sendingReplyId === commTargetId ? 'Enviando...' : 'Enviar Respuesta'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO TAB 7: HORARIO DE CLASES DEL CURSO */}
            {activeSubTab === 'schedule' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 900, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <CalendarDays size={20} color="#4f46e5" />
                      Horario de Clases 2026 — {currentPupilo.levelName}
                    </h3>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Estudiante: <strong>{currentPupilo.fullName}</strong> • Profesor(a) Jefe: <strong>{currentPupilo.profesorJefe || 'No asignado'}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handlePrintCourseSchedule}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      background: '#0f172a',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '0.55rem 1rem',
                      fontSize: '0.82rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(15, 23, 42, 0.2)'
                    }}
                  >
                    <Printer size={15} /> Imprimir Horario Oficial
                  </button>
                </div>

                {loadingSchedule ? (
                  <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b', fontSize: '0.88rem' }}>
                    <div style={{ width: '28px', height: '28px', border: '3px solid #e2e8f0', borderTopColor: '#4f46e5', borderRadius: '50%', margin: '0 auto 0.75rem', animation: 'spin 0.7s linear infinite' }} />
                    Cargando horario escolar de {currentPupilo.levelName}...
                  </div>
                ) : courseSchedule.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '3.5rem 1.5rem',
                    background: '#f8fafc',
                    borderRadius: '14px',
                    border: '1.5px dashed #cbd5e1'
                  }}>
                    <CalendarDays size={44} color="#94a3b8" style={{ marginBottom: '0.75rem' }} />
                    <h4 style={{ margin: '0 0 0.35rem', color: '#1e293b', fontSize: '1.05rem', fontWeight: 800 }}>
                      Horario de Clases en Preparación
                    </h4>
                    <p style={{ margin: '0 auto', color: '#64748b', fontSize: '0.85rem', maxWidth: '520px', lineHeight: 1.5 }}>
                      La distribución semanal de asignaturas y bloques para <strong>{currentPupilo.levelName}</strong> está siendo programada por el equipo directivo y UTP. Estará disponible aquí tan pronto sea publicada.
                    </p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      border: '1.5px solid #000000',
                      borderRadius: '8px',
                      overflow: 'hidden'
                    }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9' }}>
                          <th style={{ border: '1px solid #000000', padding: '10px 8px', fontSize: '0.82rem', fontWeight: 900, textTransform: 'uppercase', width: '130px', textAlign: 'center' }}>
                            Período / Hora
                          </th>
                          {[
                            { num: 1, name: 'Lunes' },
                            { num: 2, name: 'Martes' },
                            { num: 3, name: 'Miércoles' },
                            { num: 4, name: 'Jueves' },
                            { num: 5, name: 'Viernes' }
                          ].map(d => (
                            <th key={d.num} style={{ border: '1px solid #000000', padding: '10px 8px', fontSize: '0.85rem', fontWeight: 900, textTransform: 'uppercase', width: '17%', textAlign: 'center' }}>
                              {d.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(schoolPeriods.length > 0 ? schoolPeriods : [
                          { id: 'p1', period_number: 1, period_name: 'Bloque 1', start_time: '08:00', end_time: '09:30', is_break: false, sort_order: 1 },
                          { id: 'r1', period_number: 0, period_name: 'Recreo Mañana', start_time: '09:30', end_time: '09:45', is_break: true, sort_order: 2 },
                          { id: 'p2', period_number: 2, period_name: 'Bloque 2', start_time: '09:45', end_time: '11:15', is_break: false, sort_order: 3 },
                          { id: 'r2', period_number: 0, period_name: 'Recreo', start_time: '11:15', end_time: '11:30', is_break: true, sort_order: 4 },
                          { id: 'p3', period_number: 3, period_name: 'Bloque 3', start_time: '11:30', end_time: '13:00', is_break: false, sort_order: 5 },
                          { id: 'al', period_number: 0, period_name: 'Almuerzo', start_time: '13:00', end_time: '13:45', is_break: true, sort_order: 6 },
                          { id: 'p4', period_number: 4, period_name: 'Bloque 4', start_time: '13:45', end_time: '15:15', is_break: false, sort_order: 7 },
                          { id: 'r3', period_number: 0, period_name: 'Recreo Tarde', start_time: '15:15', end_time: '15:25', is_break: true, sort_order: 8 },
                          { id: 'p5', period_number: 5, period_name: 'Bloque 5', start_time: '15:25', end_time: '16:55', is_break: false, sort_order: 9 }
                        ]).sort((a, b) => (a.sort_order || a.period_number) - (b.sort_order || b.period_number)).map((period, pIdx) => {
                          if (period.is_break) {
                            return (
                              <tr key={period.id || pIdx} style={{ background: '#f8fafc' }}>
                                <td style={{ border: '1px solid #000000', padding: '6px', textAlign: 'center', fontWeight: 800, fontSize: '0.75rem', color: '#475569' }}>
                                  {period.period_name}
                                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b' }}>
                                    {period.start_time} - {period.end_time}
                                  </div>
                                </td>
                                <td colSpan={5} style={{ border: '1px solid #000000', padding: '6px', textAlign: 'center', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', letterSpacing: '0.5px' }}>
                                  ☕ {period.period_name.toUpperCase()} ({period.start_time} - {period.end_time})
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={period.id || pIdx}>
                              <td style={{ border: '1px solid #000000', padding: '8px', textAlign: 'center', fontWeight: 800, fontSize: '0.78rem', background: '#fafafa' }}>
                                Bloque {period.period_number}
                                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#475569' }}>
                                  {period.start_time} - {period.end_time}
                                </div>
                              </td>
                              {[1, 2, 3, 4, 5].map(dayNum => {
                                const slot = courseSchedule.find(s => s.day_of_week === dayNum && (s.period_number === period.period_number || s.start_time === period.start_time));
                                return (
                                  <td key={dayNum} style={{ border: '1px solid #000000', padding: '8px', verticalAlign: 'top', background: slot ? '#ffffff' : '#fcfcfc' }}>
                                    {slot ? (
                                      <div>
                                        <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#0f172a', lineHeight: 1.25 }}>
                                          {slot.subject_name}
                                        </div>
                                        <div style={{ fontSize: '0.72rem', color: '#475569', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                          <User size={11} color="#64748b" /> {slot.teacher_name || 'Profesor asignado'}
                                        </div>
                                        {slot.classroom && (
                                          <div style={{ fontSize: '0.7rem', color: '#0369a1', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: 700 }}>
                                            <MapPin size={10} color="#0284c7" /> {slot.classroom}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div style={{ textAlign: 'center', color: '#cbd5e1', fontSize: '0.85rem' }}>-</div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

          </div>
        </>
      )}

      {showProfileModal && (
        <UserProfileModal onClose={() => setShowProfileModal(false)} />
      )}

      {/* MODAL VISTA PREVIA / REIMPRESIÓN VOUCHER EPSON TM-T20II */}
      {previewPass && (
        <ThermalReceiptPreviewModal
          pass={previewPass}
          onClose={() => setPreviewPass(null)}
        />
      )}

      {/* MODAL REDACTAR Y FIRMAR RELATO DIGITAL */}
      {selectedStatementItem && (
        <SubmitStatementModal
          item={selectedStatementItem}
          token={token || ''}
          onClose={() => setSelectedStatementItem(null)}
          onSubmitted={() => {
            setSelectedStatementItem(null);
            fetchPendingStatements();
          }}
        />
      )}
    </div>
  );
};

export default ApoderadoView;
