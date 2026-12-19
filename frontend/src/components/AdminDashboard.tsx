import React, { useState, useEffect, Suspense, lazy, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { Users, GraduationCap, FileText, ClipboardList, Shield, LogOut, MessageSquare, Award, FolderOpen, Briefcase, Settings, Monitor, TrendingUp, Printer, ArrowUpDown, Search, Bell, Activity, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Globe, Lock, Filter, KeyRound, BookOpen, UserCheck, UserX, Heart, User, Puzzle, Calendar, Clock, PenTool, ShieldAlert, FileCheck2, Compass, Eye, Palette, ArrowLeft, Home, Send, RefreshCw, X, PhoneCall, CalendarDays, Sparkles, Menu, CornerDownLeft, ArrowRight, Building2 } from 'lucide-react';
import Swal from 'sweetalert2';
import { InstitutionalPlatformsSection, WelcomeBanner } from './InstitutionalPlatformsSection';
import { ExecutiveOverviewSection } from './ExecutiveOverviewSection';
import { SubmitStatementModal, PendingStatementItem } from './SubmitStatementModal';
import { getStudentCourse, isStudentRetired, getStudentWithdrawalDate, sortCoursesList, sortStudentsList, getStudentYear } from '../utils/course';
import { AdminTabId, getAdminTabFromUrl, syncAdminUrl, AccessLevel, normalizeAccessLevel } from '../utils/urlRouter';
import { isUserDirective } from '../utils/roles';

const StudentWindow = lazy(() => import('./StudentWindow').then(m => ({ default: m.StudentWindow })));
const GradesSheet = lazy(() => import('./GradesSheet').then(m => ({ default: m.GradesSheet })));
const GradesOverview = lazy(() => import('./GradesOverview').then(m => ({ default: m.GradesOverview })));
const SchoolOverviewModule = lazy(() => import('./SchoolOverviewModule').then(m => ({ default: m.SchoolOverviewModule })));
const InterviewsModule = lazy(() => import('./InterviewsModule').then(m => ({ default: m.InterviewsModule })));
const ObservationsModule = lazy(() => import('./ObservationsModule').then(m => ({ default: m.ObservationsModule })));
const AdministrationModule = lazy(() => import('./AdministrationModule').then(m => ({ default: m.AdministrationModule })));
const StaffModule = lazy(() => import('./StaffModule').then(m => ({ default: m.StaffModule })));
const ConfigModule = lazy(() => import('./ConfigModule').then(m => ({ default: m.ConfigModule })));
const PermissionsMatrix = lazy(() => import('./PermissionsMatrix').then(m => ({ default: m.PermissionsMatrix })));
const OfficialEnrollmentForm = lazy(() => import('./OfficialEnrollmentForm').then(m => ({ default: m.OfficialEnrollmentForm })));
const ReorderStudentsModal = lazy(() => import('./ReorderStudentsModal').then(m => ({ default: m.ReorderStudentsModal })));
const UserProfileModal = lazy(() => import('./UserProfileModal').then(m => ({ default: m.UserProfileModal })));
const ApoderadoView = lazy(() => import('./ApoderadoView').then(m => ({ default: m.ApoderadoView })));
const LibraryCRAModule = lazy(() => import('./LibraryCRAModule').then(m => ({ default: m.LibraryCRAModule })));
const ComputerLabModule = lazy(() => import('./ComputerLabModule').then(m => ({ default: m.ComputerLabModule })));
const EvaluationsPieModule = lazy(() => import('./EvaluationsPieModule').then(m => ({ default: m.EvaluationsPieModule })));
const GuardiansListModule = lazy(() => import('./GuardiansListModule').then(m => ({ default: m.GuardiansListModule })));
const InspectorPassesModule = lazy(() => import('./InspectorPassesModule').then(m => ({ default: m.InspectorPassesModule })));
const MineducReportsModule = lazy(() => import('./MineducReportsModule').then(m => ({ default: m.MineducReportsModule })));
const PersonalityReportsModule = lazy(() => import('./PersonalityReportsModule').then(m => ({ default: m.PersonalityReportsModule })));
const CourseMessageModal = lazy(() => import('./CourseMessageModal').then(m => ({ default: m.CourseMessageModal })));
const PedagogicalTripsModule = lazy(() => import('./PedagogicalTripsModule').then(m => ({ default: m.PedagogicalTripsModule })));
const TeacherCoursesGrid = lazy(() => import('./TeacherCoursesGrid').then(m => ({ default: m.TeacherCoursesGrid })));
const CurriculumPlansModule = lazy(() => import('./CurriculumPlansModule').then(m => ({ default: m.CurriculumPlansModule })));
const ImpersonateUserModal = lazy(() => import('./ImpersonateUserModal').then(m => ({ default: m.ImpersonateUserModal })));
const StudentsModule = lazy(() => import('./StudentsModule').then(m => ({ default: m.StudentsModule })));
const ProfessionalInternshipsModule = lazy(() => import('./ProfessionalInternshipsModule').then(m => ({ default: m.ProfessionalInternshipsModule })));
import { ErrorBoundary } from './ui/ErrorBoundary';
import { DEFAULT_PERMISSIONS_MATRIX } from './PermissionsMatrix';

const ModuleLoader: React.FC = () => (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '3rem',
    color: '#475569',
    gap: '0.65rem',
    fontWeight: 600,
    fontSize: '0.9rem'
  }}>
    <div style={{
      width: '24px',
      height: '24px',
      border: '3px solid #e2e8f0',
      borderTopColor: '#4f46e5',
      borderRadius: '50%',
      animation: 'spin 0.65s linear infinite'
    }} />
    <span>Cargando módulo...</span>
  </div>
);

// DICCIONARIO DE TRADUCCIÓN DE ACCIONES DE AUDITORÍA A ESPAÑOL CLARO
export const AUDIT_ACTION_TRANSLATIONS: Record<string, string> = {
  ADD_COURSE_SUPPORT: 'Acompañamiento de Curso',
  CREATE_ASSIGNMENT: 'Asignar Asignatura / Docente',
  CREATE_CRA_LOAN: 'Préstamo CRA (Biblioteca)',
  CREATE_EVALUATION: 'Crear Evaluación',
  CREATE_GRADE_COLUMN: 'Crear Columna de Notas',
  CREATE_INTERVIEW: 'Registrar Entrevista',
  CREATE_OBSERVATION: 'Registrar Observación',
  CREATE_PEDAGOGICAL_TRIP: 'Registrar Salida Pedagógica',
  CREATE_STUDENT: 'Matricular / Crear Estudiante',
  CREATE_STUDENT_PASS: 'Emitir Pase de Salida',
  DELETE_ASSIGNMENT: 'Eliminar Asignación Docente',
  DELETE_GRADE: 'Eliminar Calificación',
  DELETE_PEDAGOGICAL_TRIP: 'Eliminar Salida Pedagógica',
  DELETE_STUDENT: 'Eliminar Ficha de Estudiante',
  DELETE_STUDENT_PASS: 'Anular Pase de Salida',
  JUSTIFY_STUDENT_PASS: 'Justificar Pase de Salida',
  LOGIN_SUCCESS: 'Inicio de Sesión Exitoso',
  PASSWORD_RESET_REQUEST: 'Solicitud Restablecer Contraseña',
  PASSWORD_RESET_SUCCESS: 'Contraseña Restablecida con Éxito',
  RENAME_GRADE_COLUMN: 'Renombrar Columna de Evaluación',
  REORDER_STUDENTS: 'Reordenar Lista de Estudiantes',
  RETURN_CRA_LOAN: 'Devolución Libro CRA',
  SAVE_CUMULATIVE_GRADES: 'Guardar Notas Acumulativas',
  SAVE_GRADE: 'Guardar Calificación',
  SAVE_GRADES_BATCH: 'Guardado Masivo de Calificaciones',
  SAVE_MINEDUC_REPORT: 'Guardar Informe MINEDUC',
  SEND_COURSE_MESSAGE: 'Enviar Mensaje Masivo a Curso',
  STUDENT_ENROLLMENT_CHECKLIST: 'Checklist de Matrícula',
  SWITCH_ROLE: 'Cambio de Rol / Vista',
  TEST_ACTION: 'Prueba del Sistema',
  UPDATE_ASSIGNMENT: 'Modificar Asignación Docente',
  UPDATE_CHECKLIST_TEMPLATES: 'Actualizar Plantilla Checklist',
  UPDATE_COURSE_HOMEROOM: 'Asignar Profesor Jefe de Curso',
  UPDATE_HOMEROOM_TEACHER: 'Actualizar Profesor Jefe',
  UPDATE_INSTITUTIONAL_CONFIG: 'Actualizar Configuración Institucional',
  UPDATE_PERMISSIONS_MATRIX: 'Modificar Matriz de Permisos',
  UPDATE_PIE_COURSE_PERMISSIONS: 'Permisos de Curso Programa PIE',
  UPDATE_PROFILE: 'Actualizar Perfil de Usuario',
  UPDATE_STUDENT: 'Actualizar Ficha de Estudiante',
  UPDATE_USER: 'Modificar Cuenta de Usuario'
};

export const formatAuditAction = (action: string): string => {
  if (!action) return 'Acción General';
  if (AUDIT_ACTION_TRANSLATIONS[action]) {
    return AUDIT_ACTION_TRANSLATIONS[action];
  }
  return action
    .toLowerCase()
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

export const AdminDashboard: React.FC = () => {
  const { user, token, logout, switchRole, restoreOriginalRole, isSuperAdmin, isImpersonating, canCustomizeProfile, revertImpersonation } = useAuth();
  const [showImpersonateModal, setShowImpersonateModal] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AdminTabId>(() => {
    if (user?.role === 'Apoderado' || user?.role === 'Estudiante') {
      return 'home';
    }
    const urlTab = getAdminTabFromUrl();
    if (urlTab) return urlTab;
    try {
      localStorage.removeItem('ltp_admin_tab');
      const saved = sessionStorage.getItem('ltp_admin_tab');
      if (saved && ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'interviews', 'observations', 'staff', 'admin_docs', 'library', 'permissions', 'config', 'audit', 'inspector_passes', 'pedagogical_trips'].includes(saved)) {
        return saved as AdminTabId;
      }
    } catch {}
    return 'home';
  });
  const [tabHistory, setTabHistory] = useState<AdminTabId[]>([]);

  const [gradesSubTab, setGradesSubTab] = useState<'courses' | 'sheet' | 'overview' | 'school_overview'>(() => {
    const uTab = getAdminTabFromUrl();
    if (uTab === 'school_overview') return 'school_overview';
    if (uTab === 'overview') return 'overview';
    return 'sheet';
  });
  const [overviewCourseFocus, setOverviewCourseFocus] = useState<string | undefined>(undefined);
  const [selectedCourseSubject, setSelectedCourseSubject] = useState<{
    courseName: string;
    subjectName: string;
    isHomeroom: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem('ltp_admin_tab', activeTab);
    } catch {}
    syncAdminUrl(activeTab);
    if (activeTab === 'school_overview' && gradesSubTab !== 'school_overview') {
      setGradesSubTab('school_overview');
    } else if (activeTab === 'overview' && gradesSubTab !== 'overview') {
      setGradesSubTab('overview');
    } else if (activeTab === 'grades' && (gradesSubTab === 'overview' || gradesSubTab === 'school_overview')) {
      setGradesSubTab('sheet');
    }
  }, [activeTab]);

  useEffect(() => {
    const handleNav = (e: any) => {
      if (e.detail && ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'interviews', 'observations', 'staff', 'admin_docs', 'library', 'permissions', 'config', 'audit', 'inspector_passes', 'pedagogical_trips', 'curriculum_plans', 'practicas_tp'].includes(e.detail)) {
        setActiveTab(prev => {
          if (prev !== e.detail) {
            setTabHistory(hist => [...hist.slice(-15), prev]);
          }
          return e.detail;
        });
      }
    };
    window.addEventListener('ltp_navigate_tab', handleNav);
    return () => window.removeEventListener('ltp_navigate_tab', handleNav);
  }, []);

  const [dynamicMatrix, setDynamicMatrix] = useState<any[]>(() =>
    DEFAULT_PERMISSIONS_MATRIX.map(r => ({ ...r }))
  );

  const TAB_TO_FUNCTION: Record<string, string> = {
    home: 'dashboard',
    students: 'enrollment',
    apoderados: 'apoderados',
    communications: 'communications',
    grades: 'grades',
    overview: 'overview',
    school_overview: 'overview',
    personality_reports: 'personality_reports',
    computer_lab: 'computer_lab',
    evaluations_pie: 'evaluations_pie',
    interviews: 'interviews',
    observations: 'observations',
    staff: 'hr_staff',
    admin_docs: 'admin_docs',
    library: 'library',
    permissions: 'permissions',
    config: 'config',
    audit: 'audit_logs',
    inspector_passes: 'inspector_passes',
    mineduc_reports: 'mineduc_reports',
    pedagogical_trips: 'pedagogical_trips',
    course_messaging: 'course_messaging',
    guardian_calls: 'guardian_calls',
    curriculum_plans: 'curriculum_plans',
    practicas_tp: 'practicas_tp'
  };

  const rolePermissions: Record<string, string[]> = {
    Admin: ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'staff', 'admin_docs', 'library', 'permissions', 'config', 'audit', 'inspector_passes', 'pedagogical_trips', 'course_messaging', 'guardian_calls'],
    Director: ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'staff', 'admin_docs', 'library', 'inspector_passes', 'pedagogical_trips', 'course_messaging', 'guardian_calls'],
    Docente: ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'inspector_passes', 'admin_docs', 'library', 'pedagogical_trips', 'course_messaging', 'guardian_calls'],
    Comunicaciones: ['home', 'communications', 'students', 'apoderados', 'computer_lab', 'pedagogical_trips', 'admin_docs', 'course_messaging', 'guardian_calls'],
    EncargadoCRA: ['home', 'students', 'apoderados', 'communications', 'library', 'inspector_passes', 'admin_docs', 'guardian_calls'],
    Bibliotecario: ['home', 'computer_lab', 'evaluations_pie', 'library', 'admin_docs'],
    Entrevistador: ['home', 'students', 'communications', 'computer_lab', 'evaluations_pie', 'interviews', 'observations', 'admin_docs', 'course_messaging', 'guardian_calls'],
    Administrativo: ['home', 'students', 'apoderados', 'communications', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'practicas_tp', 'admin_docs', 'library', 'inspector_passes', 'pedagogical_trips', 'guardian_calls'],
    Profesionales: ['home', 'students', 'apoderados', 'communications', 'grades', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'inspector_passes', 'admin_docs', 'library', 'pedagogical_trips', 'course_messaging', 'guardian_calls'],
    Asistente: ['home', 'students', 'apoderados', 'communications', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'admin_docs', 'library', 'inspector_passes', 'pedagogical_trips', 'guardian_calls'],
    'Asistente de la Educación': ['home', 'students', 'apoderados', 'communications', 'overview', 'school_overview', 'personality_reports', 'computer_lab', 'evaluations_pie', 'mineduc_reports', 'curriculum_plans', 'practicas_tp', 'interviews', 'observations', 'admin_docs', 'library', 'inspector_passes', 'pedagogical_trips', 'guardian_calls'],
    Apoderado: ['home', 'admin_docs'],
    Estudiante: ['home', 'admin_docs'],
    Visita: ['home', 'computer_lab', 'evaluations_pie', 'overview', 'school_overview', 'admin_docs']
  };

  const currentRole = user?.role || 'Admin';

  const mapRoleToCol = (roleName: string): string => {
    const raw = String(roleName || '').trim();
    if (['Admin', 'Administrador'].includes(raw)) return 'Admin';
    if (['Director', 'Directivo', 'UTP', 'Directivo / UTP', 'Inspectoría General', 'Inspector General', 'Orientador', 'Orientadora', 'Orientación', 'Convivencia', 'Convivencia Escolar', 'Planta Directiva', 'Planta Técnico-Pedagógica', 'Jefe UTP', 'Jefa UTP'].includes(raw)) return 'Director';
    if (['Docente', 'Profesor', 'Docente de Aula', 'Docente Jefatura'].includes(raw)) return 'Docente';
    if (['Administrativo', 'Inspector', 'Inspector/a', 'Secretario/a'].includes(raw)) return 'Administrativo';
    if (['EncargadoCRA', 'Encargado CRA', 'Bibliotecario'].includes(raw)) return 'EncargadoCRA';
    if (['Asistente', 'Asistente de la Educación', 'Asistente Ed.'].includes(raw)) return 'Asistente';
    if (['Profesionales', 'Convivencia Escolar', 'Entrevistador', 'Psicólogo', 'Profesional PIE', 'PIE'].includes(raw)) return 'Profesionales';
    if (['Comunicaciones', 'Encargado de Comunicaciones', 'Mensajería'].includes(raw)) return 'Comunicaciones';
    if (raw === 'Estudiante') return 'Estudiante';
    if (raw === 'Apoderado') return 'Apoderado';
    return raw;
  };

  const userRolesList = useMemo(() => {
    let list: string[] = [currentRole];
    if (Array.isArray(user?.roles)) {
      list = [...list, ...user.roles];
    } else if (typeof user?.roles === 'string' && (user.roles as string).trim()) {
      try {
        const parsed = JSON.parse(user.roles as string);
        if (Array.isArray(parsed)) list = [...list, ...parsed];
        else list = [...list, ...(user.roles as string).split(',')];
      } catch {
        list = [...list, ...(user.roles as string).split(',')];
      }
    }
    // Si el usuario es parte del Equipo Directivo (Dirección, UTP, Inspectoría General, Orientación, Convivencia Escolar), asegurar perfil Director
    if (isUserDirective(user)) {
      list.push('Director');
    }
    return Array.from(new Set(list.map(r => String(r || '').trim()).filter(Boolean)));
  }, [currentRole, user]);

  const getAccessLevel = (tab: string): AccessLevel => {
    // Si está simulando un rol específico (impersonating o superadmin cambiando perfil), evaluar solo ese rol
    const rolesToEvaluate = (isImpersonating || (isSuperAdmin && currentRole !== 'Admin'))
      ? [currentRole]
      : userRolesList;

    const calcLevelForRole = (r: string): AccessLevel => {
      // Protección vital: Todo usuario autenticado siempre tiene acceso a 'home' (Dashboard / Portal Apoderado / Portal Estudiante)
      if (tab === 'home') {
        return (['Apoderado', 'Estudiante', 'Visita'].includes(r)) ? 'view' : 'edit';
      }

      // Protección vital: El Administrador siempre tiene Edición en la Matriz de Permisos
      if (tab === 'permissions' && (['Admin', 'Administrador'].includes(r) || isSuperAdmin)) {
        return 'edit';
      }

      // Protección vital: Apoderado y Estudiante nunca pueden acceder a gestión de permisos, configuración ni auditoría
      if (['Apoderado', 'Estudiante'].includes(r) && ['permissions', 'config', 'audit'].includes(tab)) {
        return 'none';
      }

      if (dynamicMatrix && dynamicMatrix.length > 0) {
        const funcId = TAB_TO_FUNCTION[tab] || tab;
        const row = dynamicMatrix.find(item => item.functionId === funcId);
        if (row) {
          const roleCol = mapRoleToCol(r);
          if (row[roleCol] !== undefined) return normalizeAccessLevel(row[roleCol], 'none');
          if (row[r] !== undefined) return normalizeAccessLevel(row[r], 'none');
        }
      }

      const roleKey = mapRoleToCol(r);
      const fallbackList = rolePermissions[r] || rolePermissions[roleKey] || rolePermissions['Docente'] || [];
      if (!fallbackList.includes(tab)) return 'none';
      if (tab === 'students' && ['Asistente', 'Docente', 'Profesionales', 'Comunicaciones'].includes(roleKey)) {
        return 'view';
      }
      return 'edit';
    };

    let highestLevel: AccessLevel = 'none';
    for (const r of rolesToEvaluate) {
      const lvl = calcLevelForRole(r);
      if (lvl === 'edit') return 'edit';
      if (lvl === 'view') highestLevel = 'view';
    }
    return highestLevel;
  };

  const canAccess = (tab: string) => getAccessLevel(tab) !== 'none';
  const canEdit = (tab: string) => getAccessLevel(tab) === 'edit';

  const getFunctionName = (tab: string): string => {
    if (tab === 'personality_reports') return 'Informes al Hogar e Informes de Personalidad';
    const funcId = TAB_TO_FUNCTION[tab] || tab;
    const row = dynamicMatrix.find(r => r.functionId === funcId);
    if (row && row.functionName) return row.functionName;
    const defaultNames: Record<string, string> = {
      home: 'Dashboard General & KPIs',
      students: 'Matrícula Completa MINEDUC/FIDE',
      apoderados: 'Nómina & Registro Institucional de Apoderados',
      communications: 'Centro de Comunicaciones y Registro Oficial de Envíos',
      grades: 'Libro de Calificaciones Ponderadas',
      overview: 'Panorama de Notas & Reporte de Jefatura',
      school_overview: 'Panorama Completo del Establecimiento',
      personality_reports: 'Informes al Hogar e Informes de Personalidad',
      computer_lab: 'Reserva Sala de Computación & Horarios',
      evaluations_pie: 'Portal de Evaluaciones & Integración PIE',
      mineduc_reports: 'Informes PIE & Formularios Oficiales MINEDUC (Dec. 170)',
      curriculum_plans: 'Planificaciones Curriculares & Asistente IA',
      practicas_tp: 'Prácticas Profesionales TP (4° Medio)',
      interviews: 'Actas de Entrevistas & Compromisos',
      observations: 'Hoja de Vida & Anotaciones RICE',
      inspector_passes: 'Control de Atrasos & Pases de Inspectoría',
      staff: 'Recursos Humanos & Idoneidad',
      admin_docs: 'Documentos & Protocolos',
      library: 'Biblioteca CRA',
      permissions: 'Matriz de Permisos RBAC',
      config: 'Ajustes y Configuración del Sistema',
      audit: 'Auditoría Silent-Watch',
      pedagogical_trips: 'Salidas Pedagógicas & Autorizaciones',
      guardian_calls: 'Registro y Marcador de Llamadas a Apoderados',
      course_messaging: 'Comunicar a Curso'
    };
    return defaultNames[tab] || tab;
  };

  const navigateToTab = (tab: string, label?: string) => {
    let targetTab = tab;
    if (tab === 'grades' && !canAccess('grades') && canAccess('overview')) {
      targetTab = 'overview';
    }
    if (!canAccess(targetTab)) {
      const moduleName = label || getFunctionName(targetTab);
      Swal.fire({
        icon: 'error',
        title: 'Acceso Denegado',
        html: `
          <div style="text-align: center; padding: 0.5rem 0.2rem;">
            <div style="font-size: 2.5rem; margin-bottom: 0.6rem;">🚫</div>
            <p style="font-size: 1.05rem; font-weight: 800; color: #1e293b; margin-bottom: 0.5rem;">
              No tienes el permiso para abrir o ver este módulo.
            </p>
            <p style="font-size: 0.92rem; color: #475569; margin-bottom: 0.75rem; line-height: 1.5;">
              El acceso a <strong>"${moduleName}"</strong> se encuentra establecido como <span style="color: #ef4444; font-weight: 800; background: #fee2e2; padding: 2px 6px; border-radius: 4px;">DENEGADO</span> en la Matriz de Permisos para tu perfil actual (<strong>${user?.role || 'Usuario'}</strong>).
            </p>
            <p style="font-size: 0.8rem; color: #94a3b8;">
              Comunícate con el Administrador institucional si requieres habilitar este acceso en la Matriz Dinámica RBAC.
            </p>
          </div>
        `,
        confirmButtonColor: '#4f46e5',
        confirmButtonText: 'Entendido'
      });
      return;
    }
    setActiveTab(prev => {
      if (prev !== (targetTab as AdminTabId)) {
        setTabHistory(hist => [...hist.slice(-15), prev]);
      }
      return targetTab as AdminTabId;
    });
  };

  const handleGoBack = () => {
    if (selectedStudent) {
      setSelectedStudent(null);
      return;
    }
    if (printStudent) {
      setPrintStudent(null);
      return;
    }
    if (activeTab === 'grades' && gradesSubTab === 'sheet' && selectedCourseSubject) {
      setSelectedCourseSubject(null);
      setGradesSubTab('courses');
      return;
    }
    if (tabHistory.length > 0) {
      const nextHistory = [...tabHistory];
      const previousTab = nextHistory.pop() || 'home';
      setTabHistory(nextHistory);
      if (canAccess(previousTab)) {
        setActiveTab(previousTab);
        return;
      }
    }
    setActiveTab('home');
  };

  useEffect(() => {
    const handlePopState = () => {
      const urlTab = getAdminTabFromUrl() || 'home';
      if (canAccess(urlTab)) {
        setActiveTab(urlTab);
      } else {
        setActiveTab('home');
        syncAdminUrl('home', true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user?.role, dynamicMatrix]);

  useEffect(() => {
    const handleMatrixUpdate = (e: any) => {
      if (Array.isArray(e?.detail)) {
        setDynamicMatrix(e.detail);
      }
    };
    window.addEventListener('ltp_permissions_updated', handleMatrixUpdate);
    return () => window.removeEventListener('ltp_permissions_updated', handleMatrixUpdate);
  }, []);

  useEffect(() => {
    if (!token) return;
    fetch('/api/permissions', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setDynamicMatrix(data);
        }
      })
      .catch(() => {});
  }, [token, user?.role]);

  useEffect(() => {
    // Si la pestaña actual no tiene acceso tras recargar o cambiar de perfil, restaurar automáticamente a 'home'
    if (!canAccess(activeTab)) {
      if (activeTab === 'grades' && canAccess('overview')) {
        setActiveTab('overview');
      } else {
        setActiveTab('home');
        syncAdminUrl('home', true);
      }
    }
    if (typeof window !== 'undefined') {
      (window as any).__ltpCurrentModuleAccess = getAccessLevel(activeTab);
    }
  }, [activeTab, user?.role, userRolesList, dynamicMatrix]);
  const [students, setStudents] = useState<any[]>([]);
  const [dbDisconnected, setDbDisconnected] = useState<boolean>(false);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [observations, setObservations] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [printStudent, setPrintStudent] = useState<any | null>(null);
  const [showReorderModal, setShowReorderModal] = useState(false);
  const [showCourseMessageModal, setShowCourseMessageModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<'info' | 'customize'>('info');
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'all' | 'courses' | 'teachers' | 'admin'>('all');
  const [auditCourseFilter, setAuditCourseFilter] = useState<string>('Todos');
  const [auditTeacherFilter, setAuditTeacherFilter] = useState<string>('Todos');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('Todas');
  const [auditSearchTerm, setAuditSearchTerm] = useState<string>('');
  const [auditLimit, setAuditLimit] = useState<string>('all');
  const [auditLoading, setAuditLoading] = useState<boolean>(false);
  const [auditPage, setAuditPage] = useState<number>(1);
  const [auditPageSize, setAuditPageSize] = useState<number>(50);
  const [searchTerm, setSearchTerm] = useState('');
  const [courseFilter, setCourseFilter] = useState('Todos');
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ltp_selected_academic_year');
      return saved ? parseInt(saved, 10) : 2026;
    } catch (_) {
      return 2026;
    }
  });
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const [showReviewedNotifications, setShowReviewedNotifications] = useState(false);
  const [justOpenedUnreadIds, setJustOpenedUnreadIds] = useState<string[]>([]);
  const [pendingStatements, setPendingStatements] = useState<PendingStatementItem[]>([]);
  const [selectedStatementItem, setSelectedStatementItem] = useState<PendingStatementItem | null>(null);
  const headerDropdownRef = React.useRef<HTMLDivElement>(null);

  // ESTADO Y REFS PARA EL BUSCADOR MAESTRO (OMNISEARCH SPOTLIGHT)
  const [masterSearchOpen, setMasterSearchOpen] = useState(false);
  const [masterSelectedIndex, setMasterSelectedIndex] = useState(0);
  const [staffMembers, setStaffMembers] = useState<any[]>([]);
  const masterSearchRef = React.useRef<HTMLDivElement>(null);
  const masterSearchInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 1100) {
        setSidebarCollapsed(true);
      }
    };
    handleResize();

    const handleClickOutside = (event: MouseEvent) => {
      if (headerDropdownRef.current && !headerDropdownRef.current.contains(event.target as Node)) {
        setShowNotificationDropdown(false);
        setJustOpenedUnreadIds([]);
        setShowUserDropdown(false);
      }
      if (masterSearchRef.current && !masterSearchRef.current.contains(event.target as Node)) {
        setMasterSearchOpen(false);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMasterSearchOpen(prev => {
          const next = !prev;
          if (next) {
            setTimeout(() => masterSearchInputRef.current?.focus(), 60);
          }
          return next;
        });
      }
      if (e.key === 'Escape') {
        setMasterSearchOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const loadNotifications = () => {
    if (!token) return;
    fetch(`/api/notifications?role=${encodeURIComponent(user?.role || '')}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
          setUnreadCount(data.unreadCount || 0);
        }
      })
      .catch(err => console.error('Error cargando notificaciones:', err));
  };

  useEffect(() => {
    const handleRefreshNotifs = () => loadNotifications();
    window.addEventListener('ltp_refresh_notifications', handleRefreshNotifs);
    return () => window.removeEventListener('ltp_refresh_notifications', handleRefreshNotifs);
  }, [token, user?.role]);

  const loadPendingStatements = () => {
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

  const markNotificationsAsRead = (keepVisibleWhileOpen = false) => {
    if (!token) return;
    fetch(`/api/notifications/read-all?role=${encodeURIComponent(user?.role || '')}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ role: user?.role || '', run: user?.run || '' })
    })
      .then(() => {
        setUnreadCount(0);
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        if (!keepVisibleWhileOpen) {
          setJustOpenedUnreadIds([]);
        }
      })
      .catch(err => console.error(err));
  };

  const markSingleNotificationAsRead = (n: any) => {
    if (!token || !n) return;
    fetch(`/api/notifications/${encodeURIComponent(n.id)}/read`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        role: user?.role || '',
        run: user?.run || '',
        title: n.title || '',
        commId: n.comm_id || ''
      })
    })
      .then(() => {
        setNotifications(prev => {
          const updated = prev.map(item => (item.id === n.id ? { ...item, is_read: true } : item));
          const remainingUnread = updated.filter(item => !item.is_read).length;
          setUnreadCount(remainingUnread);
          return updated;
        });
        setJustOpenedUnreadIds(prev => prev.filter(id => id !== String(n.id)));
      })
      .catch(err => console.error(err));
  };

  const loadAllData = () => {
    fetch('/api/students', { headers: { Authorization: `Bearer ${token}` } })
      .then(async res => {
        if (!res.ok) {
          throw new Error('Base de datos desconectada');
        }
        return res.json();
      })
      .then(data => {
        if (Array.isArray(data)) {
          setStudents(data);
          setDbDisconnected(false);
        } else {
          setStudents([]);
        }
      })
      .catch(err => {
        console.error('Error cargando nómina de estudiantes (BD desconectada):', err);
        setStudents([]);
        setDbDisconnected(true);
      });

    fetch('/api/interviews', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setInterviews(Array.isArray(data) ? data : []))
      .catch(err => console.error(err));

    fetch('/api/observations', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setObservations(Array.isArray(data) ? data : []))
      .catch(err => console.error(err));

    fetch('/api/staff', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setStaffMembers(Array.isArray(data) ? data : []))
      .catch(err => console.error(err));

    if (activeTab === 'audit') {
      loadAuditLogs();
    }
    loadNotifications();
    loadPendingStatements();
  };

  const loadAuditLogs = (overrideLimit?: string) => {
    if (!token) return;
    setAuditLoading(true);
    const limitToUse = overrideLimit !== undefined ? overrideLimit : auditLimit;
    const url = `/api/audit?limit=${encodeURIComponent(limitToUse)}`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => setAuditLogs(Array.isArray(data) ? data : []))
      .catch(err => console.error('Error cargando auditoría:', err))
      .finally(() => setAuditLoading(false));
  };

  useEffect(() => {
    loadAllData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadNotifications();
      loadPendingStatements();
    }, 30000);
    return () => clearInterval(interval);
  }, [token, user?.role]);

  useEffect(() => {
    if (activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [activeTab]);

  const detectedYears = Array.from(new Set(students.map(getStudentYear))).filter(Boolean) as number[];
  const availableYears = Array.from(new Set([...detectedYears, 2026, 2027, 2028])).sort((a, b) => a - b);
  const yearStudents = students.filter(s => getStudentYear(s) === selectedYear);
  const availableCourses = sortCoursesList(Array.from(new Set(yearStudents.map(getStudentCourse))).filter(Boolean) as string[]);

  const filteredStudents = sortStudentsList(
    yearStudents.filter(s => {
      const rawTerm = searchTerm.toLowerCase().trim();
      const studentCourse = getStudentCourse(s);
      const matchCourse = courseFilter === 'Todos' || studentCourse === courseFilter;

      if (!rawTerm) return matchCourse;

      const cleanTermRun = rawTerm.replace(/[\.\-]/g, '');
      const sRun = String(s.run || s.RUT || '').toLowerCase();
      const cleanSRun = sRun.replace(/[\.\-]/g, '');
      const sName = String(s.full_name || s.Nombres || '').toLowerCase();

      const matchSearch =
        sName.includes(rawTerm) ||
        sRun.includes(rawTerm) ||
        cleanSRun.includes(cleanTermRun) ||
        studentCourse.toLowerCase().includes(rawTerm);

      return matchSearch && matchCourse;
    })
  );

  // Mapa para asociar estudiantes con sus cursos (priorizando selectedYear para llaves por RUT/Nombre)
  const studentCourseMap = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = [...students].sort((a, b) => {
      const aY = getStudentYear(a);
      const bY = getStudentYear(b);
      const aScore = aY === selectedYear ? 2 : aY === 2026 ? 1 : 0;
      const bScore = bY === selectedYear ? 2 : bY === 2026 ? 1 : 0;
      return aScore - bScore;
    });
    sorted.forEach(s => {
      const course = getStudentCourse(s);
      if (!course) return;
      if (s.id) map.set(s.id.toLowerCase(), course);
      if (s.run) map.set(s.run.toLowerCase().replace(/[^0-9k]/g, ''), course);
      if (s.full_name) map.set(s.full_name.toLowerCase().trim(), course);
    });
    return map;
  }, [students, selectedYear]);

  // Lista de docentes detectados en auditoría
  const auditTeachersList = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((a: any) => {
      if ((a.user_role || '').toLowerCase() === 'docente' && a.user_name) {
        set.add(a.user_name.trim());
      }
      const match = (a.details || '').match(/Usuario\s+([A-ZÁÉÍÓÚÑ\s]+)\s+\(Docente\)/i);
      if (match && match[1]) {
        set.add(match[1].trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [auditLogs]);

  // Lista de otros usuarios / admins
  const auditOtherUsersList = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((a: any) => {
      const name = (a.user_name || '').trim();
      if (name && !auditTeachersList.includes(name)) {
        set.add(name);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [auditLogs, auditTeachersList]);

  // Lista de acciones únicas ordenadas alfabéticamente en español
  const auditActionsList = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((a: any) => {
      if (a.action) set.add(a.action.trim());
    });
    return Array.from(set).sort((a, b) => formatAuditAction(a).localeCompare(formatAuditAction(b)));
  }, [auditLogs]);

  // Detector de Actividad de Curso
  const isItemCourseActivity = (a: any): boolean => {
    if (a.level_id) return true;
    const act = (a.action || '').toUpperCase();
    if (
      act.includes('GRADE') ||
      act.includes('STUDENT') ||
      act.includes('PASS') ||
      act.includes('TRIP') ||
      act.includes('CRA_LOAN') ||
      act.includes('COURSE') ||
      act.includes('HOMEROOM') ||
      act.includes('ATTENDANCE') ||
      act.includes('INTERVIEW') ||
      act.includes('OBSERVATION')
    ) {
      return true;
    }
    const det = (a.details || '').toLowerCase();
    return (
      det.includes('estudiante') ||
      det.includes('alumno') ||
      det.includes('curso') ||
      det.includes('calificación') ||
      det.includes('nota') ||
      det.includes('evaluación') ||
      det.includes('básico') ||
      det.includes('medio') ||
      det.includes('kínder')
    );
  };

  // Detector de Actividad de Docente
  const isItemTeacherActivity = (a: any): boolean => {
    if ((a.user_role || '').toLowerCase() === 'docente') return true;
    if ((a.details || '').toLowerCase().includes('(docente)')) return true;
    const name = (a.user_name || '').trim();
    if (auditTeachersList.includes(name)) return true;
    const act = (a.action || '').toUpperCase();
    return (
      act.includes('GRADE') ||
      act.includes('CUMULATIVE') ||
      act.includes('OBSERVATION') ||
      act.includes('INTERVIEW')
    );
  };

  // Obtener curso vinculado a un log de auditoría
  const getItemCourse = (a: any): string | null => {
    const det = a.details || '';
    for (const c of availableCourses) {
      if (det.toLowerCase().includes(c.toLowerCase())) return c;
    }
    const stuMatch = det.match(/STU-[\w-]+/i);
    if (stuMatch && studentCourseMap.has(stuMatch[0].toLowerCase())) {
      return studentCourseMap.get(stuMatch[0].toLowerCase()) || null;
    }
    const rutMatch = det.match(/\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b/);
    if (rutMatch) {
      const clean = rutMatch[0].toLowerCase().replace(/[^0-9k]/g, '');
      if (studentCourseMap.has(clean)) return studentCourseMap.get(clean) || null;
    }
    return null;
  };

  // Conteo de registros por categoría
  const auditCategoryCounts = useMemo(() => {
    let courses = 0;
    let teachers = 0;
    let admin = 0;
    auditLogs.forEach((a: any) => {
      const isCourse = isItemCourseActivity(a);
      const isTeacher = isItemTeacherActivity(a);
      if (isCourse) courses++;
      if (isTeacher) teachers++;
      if (!isCourse && !isTeacher) admin++;
    });
    return { all: auditLogs.length, courses, teachers, admin };
  }, [auditLogs, auditTeachersList]);

  // Filtrado final de auditoría
  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((a: any) => {
      // 1. Filtro por categoría principal
      if (auditCategoryFilter === 'courses' && !isItemCourseActivity(a)) return false;
      if (auditCategoryFilter === 'teachers' && !isItemTeacherActivity(a)) return false;
      if (auditCategoryFilter === 'admin' && (isItemCourseActivity(a) || isItemTeacherActivity(a))) return false;

      // 2. Filtro por curso
      if (auditCourseFilter !== 'Todos') {
        const itemCourse = getItemCourse(a);
        const matchesCourse = itemCourse === auditCourseFilter || (a.details || '').toLowerCase().includes(auditCourseFilter.toLowerCase());
        if (!matchesCourse) return false;
      }

      // 3. Filtro por docente / usuario
      if (auditTeacherFilter !== 'Todos') {
        const matchesUser =
          (a.user_name || '').toLowerCase() === auditTeacherFilter.toLowerCase() ||
          (a.details || '').toLowerCase().includes(auditTeacherFilter.toLowerCase());
        if (!matchesUser) return false;
      }

      // 4. Filtro por acción
      if (auditActionFilter !== 'Todas') {
        if (a.action !== auditActionFilter) return false;
      }

      // 5. Búsqueda de texto (utiliza auditSearchTerm si existe, o el término global searchTerm)
      const term = (auditSearchTerm || searchTerm).toLowerCase().trim();
      if (term) {
        const inUser = (a.user_name || '').toLowerCase().includes(term);
        const actionSpanish = formatAuditAction(a.action).toLowerCase();
        const inAction = (a.action || '').toLowerCase().includes(term) || actionSpanish.includes(term);
        const inDetails = (a.details || '').toLowerCase().includes(term);
        const inIp = (a.ip_address || '').toLowerCase().includes(term);
        const inRole = (a.user_role || '').toLowerCase().includes(term);
        if (!inUser && !inAction && !inDetails && !inIp && !inRole) return false;
      }

      return true;
    });
  }, [auditLogs, auditCategoryFilter, auditCourseFilter, auditTeacherFilter, auditActionFilter, auditSearchTerm, searchTerm, availableCourses, studentCourseMap, auditTeachersList]);

  // Paginación
  const totalAuditPages = auditPageSize === -1 ? 1 : Math.ceil(filteredAuditLogs.length / auditPageSize) || 1;
  const paginatedAuditLogs = useMemo(() => {
    if (auditPageSize === -1) return filteredAuditLogs;
    const start = (auditPage - 1) * auditPageSize;
    return filteredAuditLogs.slice(start, start + auditPageSize);
  }, [filteredAuditLogs, auditPage, auditPageSize]);

  const getActionBadgeStyle = (action: string) => {
    const act = (action || '').toUpperCase();
    if (act.includes('GRADE') || act.includes('CUMULATIVE')) {
      return { bg: '#dcfce7', color: '#15803d', border: '#86efac' };
    }
    if (act.includes('LOGIN') || act.includes('LOGOUT')) {
      return { bg: '#e0e7ff', color: '#3730a3', border: '#c7d2fe' };
    }
    if (act.includes('DELETE')) {
      return { bg: '#fee2e2', color: '#991b1b', border: '#fca5a5' };
    }
    if (act.includes('CREATE') || act.includes('PASS') || act.includes('LOAN') || act.includes('TRIP')) {
      return { bg: '#fef3c7', color: '#92400e', border: '#fde68a' };
    }
    if (act.includes('UPDATE') || act.includes('PROFILE') || act.includes('SWITCH')) {
      return { bg: '#f3e8ff', color: '#6b21a8', border: '#e9d5ff' };
    }
    return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  };

  // CATÁLOGO DE MÓDULOS DEL BUSCADOR MAESTRO
  const masterModules = useMemo(() => [
    { id: 'home', title: 'Dashboard General & Inicio', subtitle: 'Vista ejecutiva, KPIs y plataformas institucionales', category: 'General', keywords: ['inicio', 'home', 'kpi', 'resumen', 'principal', 'metricas', 'estadisticas', 'dashboard'], icon: Home },
    { id: 'students', title: 'Matrícula Completa y Expedientes', subtitle: 'Nómina oficial de alumnos, fichas MINEDUC/FIDE y certificados', category: 'Estudiantes & Familias', keywords: ['matricula', 'estudiantes', 'alumnos', 'rut', 'run', 'inscripcion', 'fide', 'mineduc', 'nomina', 'curso', 'ficha'], icon: Users },
    { id: 'apoderados', title: 'Nómina & Registro de Apoderados', subtitle: 'Directorio institucional de padres, madres y tutores', category: 'Estudiantes & Familias', keywords: ['apoderados', 'padres', 'madres', 'tutores', 'telefono', 'contacto', 'familias'], icon: UserCheck },
    { id: 'guardian_calls', title: 'Registro y Marcador de Llamadas a Apoderados', subtitle: 'Bitácora telefónica oficial con registro de compromisos', category: 'Estudiantes & Familias', keywords: ['llamadas', 'telefono', 'marcador', 'bitacora', 'apoderados', 'contacto', 'apoderado'], icon: PhoneCall },
    { id: 'personality_reports', title: 'Informes al Hogar & Personalidad', subtitle: 'Evaluaciones formativas y socioemocionales de PK a 4°M', category: 'Estudiantes & Familias', keywords: ['personalidad', 'informe al hogar', 'afectivo', 'desarrollo', 'informe familiar', 'conducta'], icon: Award },
    { id: 'communications', title: 'Centro de Comunicaciones & Registro de Envíos', subtitle: 'Mensajería institucional, circulares y bitácora de entrega', category: 'Comunicaciones', keywords: ['comunicaciones', 'mensajes', 'correos', 'envios', 'notificaciones', 'quien se envio', 'circulares'], icon: Send },
    { id: 'grades', title: 'Libro Digital de Calificaciones Ponderadas', subtitle: 'Calificaciones, promedios, ponderaciones y registro docente', category: 'Gestión Académica & Aula', keywords: ['notas', 'calificaciones', 'ponderaciones', 'promedios', 'libro de clases', 'evaluaciones', 'examenes', 'libro digital'], icon: ClipboardList },
    { id: 'overview', title: 'Panorama General de Notas & Jefatura', subtitle: 'Alertas tempranas, promedios por curso y reportes ejecutivos', category: 'Gestión Académica & Aula', keywords: ['panorama', 'jefatura', 'resumen de notas', 'alertas academicas', 'promedio curso', 'desempeño'], icon: TrendingUp },
    { id: 'school_overview', title: 'Panorama del Establecimiento (Liceo Completo)', subtitle: 'Vista global consolidada de promovidos, reprobados, retirados y asistencia', category: 'Gestión Académica & Aula', keywords: ['panorama establecimiento', 'establecimiento', 'liceo', 'promovidos', 'reprobados', 'retirados', 'decreto 67', 'resumen anual'], icon: Building2 },
    { id: 'curriculum_plans', title: 'Planificaciones Curriculares & Asistente IA', subtitle: 'Planificación anual, unidades, clases y asistente pedagógico IA', category: 'Gestión Académica & Aula', keywords: ['planificaciones', 'ia', 'inteligencia artificial', 'curriculo', 'oas', 'clase a clase', 'unidades', 'anual'], icon: CalendarDays },
    { id: 'practicas_tp', title: 'Matrículas de Práctica Profesional TP (4° Medio)', subtitle: 'Registro oficial de prácticas, empresas, maestros guías y seguro escolar D.S. 313', category: 'Gestión Académica & Aula', keywords: ['practicas', 'practica profesional', 'tecnico profesional', 'tp', '4 medio', 'cuarto medio', 'mecanica', 'parvulos', 'empresas', 'convenios', 'titulacion', 'seguro escolar'], icon: Briefcase },
    { id: 'curriculum_plans_schedules', title: 'Horarios Escolares & Distribución de Aulas', subtitle: 'Distribución horaria por curso, profesor y bloque pedagógico', category: 'Gestión Académica & Aula', keywords: ['horarios', 'bloques', 'salas', 'aulas', 'profesores', 'distribucion', 'asignaturas', 'horas'], icon: Clock },
    { id: 'evaluations_pie', title: 'Portal de Evaluaciones & Integración PIE', subtitle: 'Gestión del Programa de Integración Escolar y NEE', category: 'Gestión Académica & Aula', keywords: ['pie', 'evaluaciones', 'integracion', 'fep', 'fude', 'diagnostico', 'nee'], icon: Puzzle },
    { id: 'mineduc_reports', title: 'Informes Oficiales PIE (Dec. 170 / MINEDUC)', subtitle: 'Formularios Únicos de reevaluación e ingreso para subvención', category: 'Gestión Académica & Aula', keywords: ['mineduc', 'decreto 170', 'formulario unico', 'subvencion', 'informe oficial'], icon: FileCheck2 },
    { id: 'observations', title: 'Hoja de Vida & Anotaciones RICE', subtitle: 'Registro disciplinario, anotaciones positivas, negativas y medidas', category: 'Convivencia & Inspectoría', keywords: ['hoja de vida', 'anotaciones', 'rice', 'disciplina', 'positivas', 'negativas', 'conducta'], icon: Award },
    { id: 'interviews', title: 'Actas de Entrevistas & Compromisos', subtitle: 'Registro formal de reuniones con apoderados y acuerdos firmados', category: 'Convivencia & Inspectoría', keywords: ['entrevistas', 'actas', 'compromisos', 'reunion', 'apoderado', 'acuerdos'], icon: MessageSquare },
    { id: 'inspector_passes', title: 'Control de Atrasos & Pases de Inspectoría', subtitle: 'Emisión de pases de entrada, salida y registro de puntualidad', category: 'Convivencia & Inspectoría', keywords: ['atrasos', 'pases', 'inspectoria', 'salidas', 'entradas', 'justificativos'], icon: Clock },
    { id: 'pedagogical_trips', title: 'Salidas Pedagógicas & Autorizaciones', subtitle: 'Gestión de salidas a terreno, nóminas de alumnos y autorizaciones', category: 'Convivencia & Inspectoría', keywords: ['salidas pedagogicas', 'giras', 'visitas', 'autorizaciones', 'viajes', 'terreno'], icon: Compass },
    { id: 'library', title: 'Biblioteca CRA & Préstamos Literarios', subtitle: 'Catálogo bibliográfico, préstamos a sala y a domicilio', category: 'Recursos & Soporte', keywords: ['biblioteca', 'cra', 'libros', 'prestamos', 'catalogo', 'lectura'], icon: BookOpen },
    { id: 'computer_lab', title: 'Sala de Computación & Reserva de Laboratorio', subtitle: 'Calendario de reservas de computadores y recursos digitales', category: 'Recursos & Soporte', keywords: ['sala de computacion', 'laboratorio', 'computadores', 'reserva', 'enlaces', 'pcs'], icon: Monitor },
    { id: 'staff', title: 'Personal Institucional, Docentes & RRHH', subtitle: 'Nómina de profesores, asistentes de la educación e idoneidad docente', category: 'Recursos & Soporte', keywords: ['personal', 'profesores', 'docentes', 'asistentes', 'recursos humanos', 'idoneidad', 'funcionarios', 'contrato', 'staff'], icon: Briefcase },
    { id: 'admin_docs', title: 'Documentos Oficiales & Protocolos RICE', subtitle: 'Reglamentos institucionales, protocolos de actuación y circulares', category: 'Recursos & Soporte', keywords: ['documentos', 'protocolos', 'rice', 'reglamentos', 'manuales', 'archivos', 'circulares'], icon: FolderOpen },
    { id: 'permissions', title: 'Matriz de Permisos & Perfiles (RBAC)', subtitle: 'Configuración de accesos y facultades de edición por cada rol', category: 'Administración & Control', keywords: ['permisos', 'matriz', 'rbac', 'roles', 'accesos', 'seguridad', 'director', 'docente', 'asistente'], icon: Shield },
    { id: 'config', title: 'Ajustes y Configuración del Sistema (13 Módulos)', subtitle: 'Parámetros generales, periodos, ponderaciones, asignaturas y cursos', category: 'Administración & Control', keywords: ['configuracion', 'ajustes', 'parametros', 'periodos', 'cursos', 'semestres', 'ponderaciones', 'asignaturas'], icon: Settings },
    { id: 'audit', title: 'Auditoría Silent-Watch & Trazabilidad', subtitle: 'Registro forense de accesos, modificaciones e IPs de usuarios', category: 'Administración & Control', keywords: ['auditoria', 'silent-watch', 'logs', 'seguridad', 'ip', 'historial', 'quien modifico', 'registros', 'trazabilidad'], icon: Lock }
  ], []);

  // RESULTADOS REACTIVOS DEL BUSCADOR MAESTRO
  const masterSearchResults = useMemo(() => {
    const raw = searchTerm.toLowerCase().trim();

    // 1. Módulos
    const accessibleModules = masterModules.filter(m => {
      const targetId = m.id === 'curriculum_plans_schedules' ? 'curriculum_plans' : m.id;
      return canAccess(targetId);
    });

    const matchedModules = raw
      ? accessibleModules.filter(m =>
          m.title.toLowerCase().includes(raw) ||
          m.subtitle.toLowerCase().includes(raw) ||
          m.category.toLowerCase().includes(raw) ||
          m.keywords.some(k => k.includes(raw))
        )
      : accessibleModules.slice(0, 6);

    // 2. Estudiantes
    const matchedStudents = raw && canAccess('students')
      ? students.filter(s => {
          const fn = (s.first_name || '').toLowerCase();
          const ln = (s.last_name || '').toLowerCase();
          const fullName = `${fn} ${ln}`;
          const rut = (s.rut || s.run || '').toLowerCase().replace(/[.\-\s]/g, '');
          const cleanRaw = raw.replace(/[.\-\s]/g, '');
          const course = (s.course_name || getStudentCourse(s) || '').toLowerCase();
          return (
            fullName.includes(raw) ||
            (cleanRaw.length >= 2 && rut.includes(cleanRaw)) ||
            course.includes(raw)
          );
        }).slice(0, 5)
      : [];

    // 3. Docentes y Funcionarios
    const matchedStaff = raw && canAccess('staff')
      ? staffMembers.filter(st => {
          const name = (st.name || '').toLowerCase();
          const role = (st.role || st.staff_type || '').toLowerCase();
          const run = (st.run || '').toLowerCase().replace(/[.\-\s]/g, '');
          const cleanRaw = raw.replace(/[.\-\s]/g, '');
          const email = (st.email || '').toLowerCase();
          return (
            name.includes(raw) ||
            role.includes(raw) ||
            email.includes(raw) ||
            (cleanRaw.length >= 2 && run.includes(cleanRaw))
          );
        }).slice(0, 4)
      : [];

    // 4. Acciones Rápidas
    const matchedActions: Array<{
      id: string;
      title: string;
      description: string;
      icon: any;
      action: () => void;
    }> = [];

    if (canAccess('course_messaging') && (!raw || 'comunicar mensaje correo email circular curso'.includes(raw))) {
      matchedActions.push({
        id: 'action_course_message',
        title: 'Comunicar a Curso',
        description: 'Enviar mensaje o correo a los profesores de un curso',
        icon: MessageSquare,
        action: () => {
          setShowCourseMessageModal(true);
          setMasterSearchOpen(false);
          setSearchTerm('');
        }
      });
    }

    if (canAccess('guardian_calls') && (!raw || 'llamada telefono bitacora apoderado marcar'.includes(raw))) {
      matchedActions.push({
        id: 'action_guardian_call',
        title: 'Registrar Llamada a Apoderado',
        description: 'Abrir bitácora telefónica para asentar un contacto',
        icon: PhoneCall,
        action: () => {
          navigateToTab('guardian_calls', 'Llamadas a Apoderados');
          setMasterSearchOpen(false);
          setSearchTerm('');
        }
      });
    }

    // Lista plana para navegación por teclado
    const flat: Array<{
      type: 'module' | 'student' | 'staff' | 'action';
      key: string;
      onSelect: () => void;
    }> = [];

    matchedModules.forEach(m => {
      flat.push({
        type: 'module',
        key: `mod_${m.id}`,
        onSelect: () => {
          if (m.id === 'curriculum_plans_schedules') {
            navigateToTab('curriculum_plans', 'Planificaciones & Horarios');
          } else {
            navigateToTab(m.id, m.title);
          }
          setMasterSearchOpen(false);
          setSearchTerm('');
        }
      });
    });

    matchedStudents.forEach(s => {
      flat.push({
        type: 'student',
        key: `stu_${s.id || s.rut}`,
        onSelect: () => {
          navigateToTab('students', 'Matrícula Completa');
          setSelectedStudent(s);
          setMasterSearchOpen(false);
          setSearchTerm('');
        }
      });
    });

    matchedStaff.forEach(st => {
      flat.push({
        type: 'staff',
        key: `staff_${st.id || st.run}`,
        onSelect: () => {
          navigateToTab('staff', 'Recursos Humanos & Idoneidad');
          setMasterSearchOpen(false);
          setSearchTerm('');
        }
      });
    });

    matchedActions.forEach(a => {
      flat.push({
        type: 'action',
        key: `act_${a.id}`,
        onSelect: a.action
      });
    });

    return {
      modules: matchedModules,
      students: matchedStudents,
      staff: matchedStaff,
      actions: matchedActions,
      flat,
      hasResults: matchedModules.length > 0 || matchedStudents.length > 0 || matchedStaff.length > 0 || matchedActions.length > 0
    };
  }, [searchTerm, masterModules, students, staffMembers, dynamicMatrix]);

  const handleMasterSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!masterSearchOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setMasterSearchOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (masterSearchResults.flat.length > 0) {
        setMasterSelectedIndex(prev => (prev + 1) % masterSearchResults.flat.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (masterSearchResults.flat.length > 0) {
        setMasterSelectedIndex(prev => (prev - 1 + masterSearchResults.flat.length) % masterSearchResults.flat.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = masterSearchResults.flat[masterSelectedIndex];
      if (current) {
        current.onSelect();
      }
    } else if (e.key === 'Escape') {
      setMasterSearchOpen(false);
    }
  };

  const isDrawerExpanded = !sidebarCollapsed || mobileDrawerOpen;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', minHeight: '100vh', position: 'relative' }}>
      {/* BANNER SUPERIOR DE MODO MAESTRO / IMPERSONACIÓN */}
      {isImpersonating && (
        <div className="no-print" style={{
          width: '100%',
          zIndex: 99999,
          background: 'linear-gradient(90deg, #7c3aed 0%, #4338ca 100%)',
          color: '#ffffff',
          padding: '0.45rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
          fontSize: '0.82rem',
          flexShrink: 0,
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '1.15rem' }}>👁️</span>
            <div>
              <strong>MODO MAESTRO ACTIVO:</strong> Estás navegando la plataforma como <u>{user?.name}</u> ({user?.role})
              {user?.impersonatedBy ? (
                <span style={{ opacity: 0.9, marginLeft: '0.45rem', fontSize: '0.78rem' }}>
                  — Sesión original: <strong>{user.impersonatedBy.name}</strong>
                </span>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => revertImpersonation()}
            style={{
              background: '#ffffff',
              color: '#5b21b6',
              border: 'none',
              padding: '0.3rem 0.8rem',
              borderRadius: '6px',
              fontWeight: 800,
              fontSize: '0.75rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              boxShadow: '0 1px 3px rgba(0,0,0,0.15)'
            }}
          >
            🔙 Salir del Modo Maestro (Volver a mi cuenta)
          </button>
        </div>
      )}

      <div className="app-container" style={{ flex: 1 }}>
        {/* BARRA SUPERIOR STICKY PARA MÓVIL / TABLET */}
        <header className="mobile-top-bar no-print">
          <div className="mobile-top-bar-left">
            <button
              type="button"
              className="mobile-hamburger-btn"
              onClick={() => setMobileDrawerOpen(prev => !prev)}
              aria-label="Abrir menú"
              title="Abrir menú de navegación"
            >
              <Menu size={22} />
            </button>
            <div className="mobile-brand">
              <img
                src="/logo.png"
                alt="LTP Logo"
                className="mobile-brand-logo"
                style={{
                  height: '32px',
                  width: '32px',
                  maxHeight: '32px',
                  maxWidth: '32px',
                  objectFit: 'contain',
                  borderRadius: '6px',
                  background: '#ffffff',
                  padding: '2px',
                  flexShrink: 0
                }}
              />
              <span className="mobile-brand-title">LICEO PRO</span>
            </div>
          </div>

          <div className="mobile-top-bar-center">
            <span className="mobile-section-badge">
              {currentRole === 'Apoderado' && activeTab === 'home' ? 'Portal Apoderado' :
               currentRole === 'Estudiante' && activeTab === 'home' ? 'Portal Estudiante' :
               activeTab === 'home' ? 'Dashboard' :
               activeTab === 'grades' ? 'Calificaciones' :
               activeTab === 'overview' ? 'Panorama' :
               activeTab === 'school_overview' ? 'Panorama Liceo' :
               activeTab === 'evaluations_pie' ? 'Evaluaciones' :
               activeTab === 'curriculum_plans' ? 'Planificaciones' :
               activeTab === 'practicas_tp' ? 'Prácticas TP' :
               activeTab === 'students' ? 'Matrícula' :
               activeTab === 'guardian_calls' ? 'Llamadas' :
               activeTab === 'interviews' ? 'Entrevistas' :
               activeTab === 'observations' ? 'Hoja de Vida' :
               activeTab === 'config' ? 'Configuración' : getFunctionName(activeTab)}
            </span>
          </div>

          <div className="mobile-top-bar-right">
            <button
              type="button"
              className="mobile-icon-btn"
              onClick={() => {
                setShowNotificationDropdown(prev => !prev);
                if (unreadCount > 0) markNotificationsAsRead(true);
              }}
              aria-label="Notificaciones"
              title="Notificaciones"
            >
              <Bell size={20} color={unreadCount > 0 ? '#4f46e5' : '#475569'} />
              {unreadCount > 0 && (
                <span className="mobile-notif-dot">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <div
              className="mobile-avatar-circle"
              onClick={() => {
                setProfileModalTab(canCustomizeProfile ? 'customize' : 'info');
                setShowProfileModal(true);
              }}
              title={user?.name || 'Mi Perfil'}
            >
              {canCustomizeProfile && user?.avatar ? (
                <img src={user.avatar} alt="Perfil" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} />
              ) : (
                user?.name ? user.name.substring(0, 2).toUpperCase() : 'AD'
              )}
            </div>
          </div>
        </header>

        {/* TELÓN DE FONDO (BACKDROP) PARA CERRAR EL DRAWER EN TABLET / MÓVIL */}
        {mobileDrawerOpen && (
          <div
            className="mobile-drawer-backdrop"
            onClick={() => setMobileDrawerOpen(false)}
          />
        )}

        <Suspense fallback={null}>
        {/* Modal Ficha Completa de Estudiante */}
        {selectedStudent && (
          <StudentWindow
            student={selectedStudent}
            token={token || ''}
            readOnly={!canEdit('students')}
            onClose={() => setSelectedStudent(null)}
            onSave={() => loadAllData()}
            onPrint={(s) => setPrintStudent(s)}
          />
        )}

        {/* Modal Ficha Oficial de Impresión FIDE */}
        {printStudent && (
          <OfficialEnrollmentForm
            student={printStudent}
            onClose={() => setPrintStudent(null)}
          />
        )}

        {/* Modal Reordenar Lista A-Z / Manual */}
        {showReorderModal && (
          <ReorderStudentsModal
            students={yearStudents}
            token={token || ''}
            onClose={() => setShowReorderModal(false)}
            onSuccess={(updatedList) => {
              if (updatedList) {
                setStudents(updatedList);
              }
              loadAllData();
            }}
          />
        )}

        {/* VENTANA EMERGENTE DE PERFIL DE USUARIO */}
        {showProfileModal && (
          <UserProfileModal
            initialTab={profileModalTab}
            onClose={() => setShowProfileModal(false)}
          />
        )}

        {/* MODAL DE COMUNICACIÓN FOCALIZADA A DOCENTES DEL CURSO */}
        {showCourseMessageModal && (
          <CourseMessageModal
            isOpen={showCourseMessageModal}
            onClose={() => setShowCourseMessageModal(false)}
            onMessageSent={loadNotifications}
          />
        )}

        {/* MODAL MODO MAESTRO: INICIAR SESIÓN COMO CUALQUIER USUARIO */}
        {showImpersonateModal && token && (
          <ImpersonateUserModal
            isOpen={showImpersonateModal}
            onClose={() => setShowImpersonateModal(false)}
            token={token}
          />
        )}
      </Suspense>

      {/* MODAL REDACTAR Y FIRMAR RELATO DIGITAL DE ENTREVISTA */}
      {selectedStatementItem && (
        <SubmitStatementModal
          item={selectedStatementItem}
          token={token || ''}
          onClose={() => setSelectedStatementItem(null)}
          onSubmitted={() => {
            setSelectedStatementItem(null);
            loadPendingStatements();
            loadNotifications();
          }}
        />
      )}

      {/* Sidebar Estilo Intranet Behance Adaptativo con Drawer Off-Canvas */}
      <div className={`sidebar ${sidebarCollapsed && !mobileDrawerOpen ? 'collapsed' : ''} ${mobileDrawerOpen ? 'mobile-open' : ''}`} style={{ transition: 'all 0.25s ease' }}>
        <div className="sidebar-brand" style={{ gap: '0.5rem', padding: !isDrawerExpanded ? '1rem 0.5rem' : '1rem 1.25rem', justifyContent: !isDrawerExpanded ? 'center' : 'space-between', flexWrap: 'nowrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <img src="/logo.png" alt="LTP Logo" style={{ height: '36px', width: '36px', objectFit: 'contain', borderRadius: '4px', background: '#ffffff', padding: '2px', flexShrink: 0 }} />
            {isDrawerExpanded && (
              <span style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 800, fontSize: '1.1rem', color: '#ffffff', whiteSpace: 'nowrap' }}>LICEO PRO</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              className="mobile-close-btn"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Cerrar menú"
              title="Cerrar menú"
            >
              <X size={18} />
            </button>

            <button
              className="desktop-collapse-btn"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              title={sidebarCollapsed ? 'Expandir menú completo' : 'Colapsar menú (Solo ver íconos)'}
              style={{ background: 'rgba(255,255,255,0.12)', border: 'none', color: '#ffffff', borderRadius: '6px', padding: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>
          </div>
        </div>

        {/* BUSCADOR RÁPIDO DE MÓDULOS EN EL SIDEBAR */}
        {isDrawerExpanded && (
          <div style={{ padding: '0.5rem 0.75rem 0.35rem', flexShrink: 0 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', color: '#94a3b8', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Buscar módulo o función..."
                value={sidebarSearch}
                onChange={e => setSidebarSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.4rem 1.8rem 0.4rem 2rem',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  style={{
                    position: 'absolute',
                    right: '6px',
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '2px'
                  }}
                  title="Limpiar búsqueda"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        <nav className="nav-menu" style={{ padding: !isDrawerExpanded ? '0.5rem 0.35rem' : '0.4rem 0.6rem' }}>
          {[
            {
              category: 'General',
              items: [
                { 
                  id: 'home', 
                  label: currentRole === 'Apoderado' ? 'Portal Familia y Notas' : (currentRole === 'Estudiante' ? 'Portal Estudiante' : 'Dashboard General'), 
                  icon: currentRole === 'Apoderado' ? UserCheck : GraduationCap 
                }
              ]
            },
            {
              category: 'Gestión Académica & Aula',
              items: [
                { id: 'grades', label: 'Libro de Calificaciones', icon: ClipboardList },
                { id: 'overview', label: 'Panorama & Jefatura', icon: TrendingUp },
                { id: 'school_overview', label: 'Panorama Establecimiento', icon: Building2 },
                { id: 'evaluations_pie', label: 'Evaluaciones & PIE', icon: Puzzle },
                { id: 'mineduc_reports', label: 'Informes PIE (Dec. 170)', icon: FileCheck2 },
                { id: 'curriculum_plans', label: 'Planificaciones & Asistente IA', icon: CalendarDays },
                { id: 'practicas_tp', label: 'Prácticas TP (4° Medio)', icon: Briefcase }
              ]
            },
            {
              category: 'Estudiantes & Familias',
              items: [
                { id: 'students', label: 'Matrícula Completa', icon: Users },
                { id: 'apoderados', label: 'Nómina de Apoderados', icon: UserCheck },
                { id: 'personality_reports', label: 'Informes Hogar y Personalidad', icon: Award },
                { id: 'communications', label: 'Comunicaciones & Registro', icon: Send },
                { id: 'guardian_calls', label: 'Llamadas a Apoderados', icon: PhoneCall }
              ]
            },
            {
              category: 'Convivencia & Inspectoría',
              items: [
                { id: 'observations', label: 'Hoja de Vida', icon: Award },
                { id: 'interviews', label: 'Actas y Entrevistas', icon: MessageSquare },
                { id: 'inspector_passes', label: 'Pases & Atrasos', icon: Clock },
                { id: 'pedagogical_trips', label: 'Salidas Pedagógicas', icon: Compass }
              ]
            },
            {
              category: 'Recursos & Soporte',
              items: [
                { id: 'library', label: 'Biblioteca CRA', icon: BookOpen },
                { id: 'computer_lab', label: 'Sala de Computación', icon: Monitor },
                { id: 'staff', label: 'Recursos Humanos', icon: Briefcase },
                { id: 'admin_docs', label: 'Documentos & Protocolos', icon: FolderOpen }
              ]
            },
            {
              category: 'Administración & Control',
              items: [
                { id: 'permissions', label: 'Matriz de Permisos', icon: Shield },
                { id: 'config', label: 'Configuración', icon: Settings },
                { id: 'audit', label: 'Auditoría "Silent-Watch"', icon: Lock }
              ]
            }
          ].map((group, groupIdx) => {
            const accessibleItems = group.items.filter(item => {
              if (!canAccess(item.id)) return false;
              if (!sidebarSearch.trim()) return true;
              const q = sidebarSearch.toLowerCase();
              return item.label.toLowerCase().includes(q) || group.category.toLowerCase().includes(q);
            });

            if (accessibleItems.length === 0) return null;

            return (
              <div key={group.category || groupIdx} style={{ marginBottom: !isDrawerExpanded ? '0.35rem' : '0.45rem' }}>
                {isDrawerExpanded && !sidebarSearch && group.category !== 'General' && (
                  <div style={{
                    fontSize: '0.64rem',
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: '#64748b',
                    padding: '0.45rem 0.5rem 0.15rem',
                    userSelect: 'none'
                  }}>
                    {group.category}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.12rem' }}>
                  {accessibleItems.map(item => {
                    const isActive = activeTab === item.id;
                    const accessLevel = getAccessLevel(item.id);
                    const isViewOnly = accessLevel === 'view' && item.id !== 'home' && item.id !== 'audit';
                    return (
                      <div
                        key={item.id}
                        className={`nav-item ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          setMobileDrawerOpen(false);
                          navigateToTab(item.id, item.label);
                        }}
                        title={`${item.label}${isViewOnly ? ' (Solo Vista)' : ''}`}
                        style={{
                          justifyContent: isDrawerExpanded ? 'space-between' : 'center',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', overflow: 'hidden', flex: 1 }}>
                          <item.icon size={18} style={{ flexShrink: 0 }} />
                          {isDrawerExpanded && (
                            <span style={{
                              fontWeight: isActive ? 700 : 500,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontSize: '0.82rem'
                            }}>
                              {item.label}
                            </span>
                          )}
                        </div>
                        {isDrawerExpanded && isViewOnly && (
                          <span
                            title="Modo Solo Vista configurado en la Matriz de Permisos"
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 800,
                              background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(59, 130, 246, 0.22)',
                              color: isActive ? '#ffffff' : '#93c5fd',
                              padding: '1px 6px',
                              borderRadius: '9999px',
                              flexShrink: 0,
                              marginLeft: '4px',
                              letterSpacing: '0.2px'
                            }}
                          >
                            Vista
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* ACCESO RÁPIDO A MI PERFIL Y BOTÓN CERRAR SESIÓN EN LA PARTE INFERIOR DEL MENÚ SIDEBAR */}
        <div className="sidebar-footer" style={{ padding: isDrawerExpanded ? '0.75rem 0.65rem' : '0.75rem 0.35rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div
            className="nav-item"
            onClick={() => {
              setMobileDrawerOpen(false);
              setProfileModalTab(canCustomizeProfile ? 'customize' : 'info');
              setShowProfileModal(true);
            }}
            title={!isDrawerExpanded ? (canCustomizeProfile ? 'Mi perfil / Personalizar mi perfil' : 'Mi perfil') : undefined}
            style={{
              color: '#e2e8f0',
              fontWeight: 600,
              cursor: 'pointer',
              background: 'rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              justifyContent: isDrawerExpanded ? 'flex-start' : 'center',
              padding: '0.6rem 0.85rem'
            }}
          >
            {canCustomizeProfile ? <Palette size={18} color="#a5b4fc" style={{ flexShrink: 0 }} /> : <User size={18} color="#a5b4fc" style={{ flexShrink: 0 }} />}
            {isDrawerExpanded && (
              <span style={{ marginLeft: '0.2rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {canCustomizeProfile ? 'Personalizar mi perfil' : 'Mi perfil'}
              </span>
            )}
          </div>

          <div
            className="nav-item"
            onClick={() => {
              setMobileDrawerOpen(false);
              logout();
            }}
            title={!isDrawerExpanded ? 'Cerrar Sesión' : undefined}
            style={{
              color: '#f87171',
              fontWeight: 700,
              cursor: 'pointer',
              background: 'rgba(239, 68, 68, 0.12)',
              borderRadius: '8px',
              justifyContent: isDrawerExpanded ? 'flex-start' : 'center',
              padding: '0.65rem 0.85rem'
            }}
          >
            <LogOut size={19} color="#f87171" style={{ flexShrink: 0 }} />
            {isDrawerExpanded && <span style={{ marginLeft: '0.2rem' }}>Cerrar Sesión</span>}
          </div>
        </div>
      </div>

      {/* Área Principal con Top Bar Estilo Diagnostic Clinic */}
      <div 
        className={`main-content ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}
        style={{ 
          boxSizing: 'border-box',
          transition: 'margin-left 0.22s cubic-bezier(0.16, 1, 0.3, 1), width 0.22s cubic-bezier(0.16, 1, 0.3, 1)' 
        }}
      >
        <div className="top-bar no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1 }}>
            {(activeTab !== 'home' || selectedStudent || printStudent) && (
              <button
                type="button"
                onClick={handleGoBack}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.48rem 0.95rem',
                  borderRadius: '10px',
                  border: '1.5px solid #c7d2fe',
                  background: '#eef2ff',
                  color: '#312e81',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 5px rgba(79, 70, 229, 0.12)',
                  transition: 'transform 0.15s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.15s ease-out, border-color 0.15s ease-out, box-shadow 0.15s ease-out'
                }}
                title="Volver a la ventana o pantalla anterior"
              >
                <ArrowLeft size={16} /> Volver Atrás
              </button>
            )}
            {/* BUSCADOR MAESTRO UNIVERSAL CON SPOTLIGHT COMMAND PALETTE */}
            <div
              ref={masterSearchRef}
              className="search-bar"
              style={{
                flex: 1,
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                border: masterSearchOpen ? '1.5px solid #6366f1' : '1px solid #cbd5e1',
                boxShadow: masterSearchOpen ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'var(--shadow-sm)',
                transition: 'border-color 0.15s ease-out, box-shadow 0.15s ease-out',
                background: '#ffffff',
                borderRadius: '9999px',
                padding: '0.45rem 0.95rem'
              }}
            >
              <Search size={18} color={masterSearchOpen ? '#6366f1' : '#94a3b8'} style={{ flexShrink: 0 }} />
              <input
                ref={masterSearchInputRef}
                type="text"
                placeholder="Buscador Maestro: escribe un módulo, estudiante, RUT o profesor..."
                className="search-input"
                value={searchTerm}
                onFocus={() => setMasterSearchOpen(true)}
                onChange={e => {
                  setSearchTerm(e.target.value);
                  setMasterSelectedIndex(0);
                  if (!masterSearchOpen) setMasterSearchOpen(true);
                }}
                onKeyDown={handleMasterSearchKeyDown}
                style={{
                  border: 'none',
                  outline: 'none',
                  width: '100%',
                  fontSize: '0.86rem',
                  color: '#1e293b'
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    masterSearchInputRef.current?.focus();
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '2px',
                    cursor: 'pointer',
                    color: '#94a3b8',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title="Limpiar búsqueda"
                >
                  <X size={14} />
                </button>
              )}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px',
                  background: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '2px 6px',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: '#64748b',
                  userSelect: 'none',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <span>Ctrl</span>
                <span>K</span>
              </div>

              {/* SPOTLIGHT DROPDOWN DESPLEGABLE */}
              {masterSearchOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    left: 0,
                    width: '100%',
                    minWidth: '540px',
                    maxWidth: '720px',
                    background: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 20px 45px -10px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(15, 23, 42, 0.05)',
                    zIndex: 9999,
                    overflow: 'hidden'
                  }}
                >
                  <div style={{
                    padding: '0.65rem 1rem',
                    background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                    borderBottom: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Sparkles size={13} color="#6366f1" /> Buscador Maestro Inteligente • Liceo Pro
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                      {searchTerm ? `Coincidencias para "${searchTerm}"` : 'Sugerencias directas'}
                    </span>
                  </div>

                  <div style={{ maxHeight: '420px', overflowY: 'auto', padding: '0.5rem' }}>
                    {!masterSearchResults.hasResults ? (
                      <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#64748b' }}>
                        <p style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.35rem' }}>No se encontraron coincidencias para "{searchTerm}"</p>
                        <p style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Prueba buscando por nombre de módulo (ej. "configuración"), alumno, RUT o profesor.</p>
                      </div>
                    ) : (
                      <>
                        {/* Categoría: Módulos y Pantallas */}
                        {masterSearchResults.modules.length > 0 && (
                          <div style={{ marginBottom: '0.6rem' }}>
                            <div style={{ padding: '0.35rem 0.65rem', fontSize: '0.68rem', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                              Módulos y Pantallas ({masterSearchResults.modules.length})
                            </div>
                            {masterSearchResults.modules.map(mod => {
                              const flatIdx = masterSearchResults.flat.findIndex(f => f.key === `mod_${mod.id}`);
                              const isSelected = flatIdx === masterSelectedIndex;
                              const ModIcon = mod.icon;
                              return (
                                <div
                                  key={`mod_${mod.id}`}
                                  onClick={() => masterSearchResults.flat[flatIdx]?.onSelect()}
                                  onMouseEnter={() => setMasterSelectedIndex(flatIdx)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '10px',
                                    background: isSelected ? '#eef2ff' : 'transparent',
                                    cursor: 'pointer',
                                    transition: 'background-color 0.12s ease-out',
                                    marginBottom: '2px'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', overflow: 'hidden', flex: 1 }}>
                                    <div style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '8px',
                                      background: isSelected ? '#6366f1' : '#e0e7ff',
                                      color: isSelected ? '#ffffff' : '#4338ca',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0
                                    }}>
                                      <ModIcon size={16} />
                                    </div>
                                    <div style={{ overflow: 'hidden' }}>
                                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isSelected ? '#312e81' : '#1e293b' }}>
                                        {mod.title}
                                      </div>
                                      <div style={{ fontSize: '0.73rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {mod.subtitle}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                                    <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#94a3b8', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '4px', padding: '1px 6px' }}>
                                      {mod.category}
                                    </span>
                                    {isSelected && (
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '0.72rem', fontWeight: 700, color: '#6366f1', background: '#ffffff', borderRadius: '4px', padding: '2px 6px', border: '1px solid #c7d2fe' }}>
                                        <CornerDownLeft size={11} /> Ir
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Categoría: Estudiantes */}
                        {masterSearchResults.students.length > 0 && (
                          <div style={{ marginBottom: '0.6rem' }}>
                            <div style={{ padding: '0.35rem 0.65rem', fontSize: '0.68rem', fontWeight: 800, color: '#0d9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                              Estudiantes ({masterSearchResults.students.length})
                            </div>
                            {masterSearchResults.students.map(s => {
                              const flatIdx = masterSearchResults.flat.findIndex(f => f.key === `stu_${s.id || s.rut}`);
                              const isSelected = flatIdx === masterSelectedIndex;
                              const fullName = `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Alumno sin nombre';
                              const rut = s.rut || s.run || 'Sin RUT';
                              const course = s.course_name || getStudentCourse(s) || 'Sin curso asignado';
                              return (
                                <div
                                  key={`stu_${s.id || s.rut}`}
                                  onClick={() => masterSearchResults.flat[flatIdx]?.onSelect()}
                                  onMouseEnter={() => setMasterSelectedIndex(flatIdx)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '10px',
                                    background: isSelected ? '#f0fdfa' : 'transparent',
                                    cursor: 'pointer',
                                    transition: 'background-color 0.12s ease-out',
                                    marginBottom: '2px'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', overflow: 'hidden', flex: 1 }}>
                                    <div style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '8px',
                                      background: isSelected ? '#0d9488' : '#ccfbf1',
                                      color: isSelected ? '#ffffff' : '#0f766e',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0
                                    }}>
                                      <GraduationCap size={16} />
                                    </div>
                                    <div style={{ overflow: 'hidden' }}>
                                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isSelected ? '#134e4a' : '#1e293b' }}>
                                        {fullName}
                                      </div>
                                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                                        RUT: <strong style={{ color: '#0f766e' }}>{rut}</strong> • Curso: <strong>{course}</strong>
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                                    <span style={{ fontSize: '0.68rem', fontWeight: 600, color: s.is_retired ? '#ef4444' : '#059669', background: s.is_retired ? '#fef2f2' : '#ecfdf5', borderRadius: '4px', padding: '1px 6px' }}>
                                      {s.is_retired ? 'Retirado' : 'Vigente'}
                                    </span>
                                    {isSelected && (
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '0.72rem', fontWeight: 700, color: '#0d9488', background: '#ffffff', borderRadius: '4px', padding: '2px 6px', border: '1px solid #99f6e4' }}>
                                        <CornerDownLeft size={11} /> Abrir Ficha
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Categoría: Docentes y Funcionarios */}
                        {masterSearchResults.staff.length > 0 && (
                          <div style={{ marginBottom: '0.6rem' }}>
                            <div style={{ padding: '0.35rem 0.65rem', fontSize: '0.68rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                              Docentes y Funcionarios ({masterSearchResults.staff.length})
                            </div>
                            {masterSearchResults.staff.map(st => {
                              const flatIdx = masterSearchResults.flat.findIndex(f => f.key === `staff_${st.id || st.run}`);
                              const isSelected = flatIdx === masterSelectedIndex;
                              return (
                                <div
                                  key={`staff_${st.id || st.run}`}
                                  onClick={() => masterSearchResults.flat[flatIdx]?.onSelect()}
                                  onMouseEnter={() => setMasterSelectedIndex(flatIdx)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '10px',
                                    background: isSelected ? '#fffbeb' : 'transparent',
                                    cursor: 'pointer',
                                    transition: 'background-color 0.12s ease-out',
                                    marginBottom: '2px'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', overflow: 'hidden', flex: 1 }}>
                                    <div style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '8px',
                                      background: isSelected ? '#d97706' : '#fef3c7',
                                      color: isSelected ? '#ffffff' : '#92400e',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0
                                    }}>
                                      <Briefcase size={16} />
                                    </div>
                                    <div style={{ overflow: 'hidden' }}>
                                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isSelected ? '#78350f' : '#1e293b' }}>
                                        {st.name}
                                      </div>
                                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                                        Rol: <strong>{st.role || st.staff_type}</strong> {st.email ? `• ${st.email}` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                                    {isSelected && (
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '0.72rem', fontWeight: 700, color: '#d97706', background: '#ffffff', borderRadius: '4px', padding: '2px 6px', border: '1px solid #fde68a' }}>
                                        <CornerDownLeft size={11} /> Ver Perfil
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Categoría: Acciones Rápidas */}
                        {masterSearchResults.actions.length > 0 && (
                          <div style={{ marginBottom: '0.2rem' }}>
                            <div style={{ padding: '0.35rem 0.65rem', fontSize: '0.68rem', fontWeight: 800, color: '#db2777', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                              Acciones Rápidas ({masterSearchResults.actions.length})
                            </div>
                            {masterSearchResults.actions.map(act => {
                              const flatIdx = masterSearchResults.flat.findIndex(f => f.key === `act_${act.id}`);
                              const isSelected = flatIdx === masterSelectedIndex;
                              const ActIcon = act.icon;
                              return (
                                <div
                                  key={`act_${act.id}`}
                                  onClick={() => masterSearchResults.flat[flatIdx]?.onSelect()}
                                  onMouseEnter={() => setMasterSelectedIndex(flatIdx)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '10px',
                                    background: isSelected ? '#fdf2f8' : 'transparent',
                                    cursor: 'pointer',
                                    transition: 'background-color 0.12s ease-out',
                                    marginBottom: '2px'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', overflow: 'hidden', flex: 1 }}>
                                    <div style={{
                                      width: '32px',
                                      height: '32px',
                                      borderRadius: '8px',
                                      background: isSelected ? '#db2777' : '#fce7f3',
                                      color: isSelected ? '#ffffff' : '#be185d',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0
                                    }}>
                                      <ActIcon size={16} />
                                    </div>
                                    <div style={{ overflow: 'hidden' }}>
                                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isSelected ? '#831843' : '#1e293b' }}>
                                        {act.title}
                                      </div>
                                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                                        {act.description}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                                    {isSelected && (
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '2px', fontSize: '0.72rem', fontWeight: 700, color: '#db2777', background: '#ffffff', borderRadius: '4px', padding: '2px 6px', border: '1px solid #fbcfe8' }}>
                                        <CornerDownLeft size={11} /> Ejecutar
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div style={{
                    padding: '0.55rem 1rem',
                    background: '#f8fafc',
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.72rem',
                    color: '#64748b'
                  }}>
                    <span>Presiona <kbd style={{ padding: '1px 5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', fontWeight: 700 }}>↑</kbd> <kbd style={{ padding: '1px 5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', fontWeight: 700 }}>↓</kbd> para navegar • <kbd style={{ padding: '1px 5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', fontWeight: 700 }}>Enter</kbd> para ir</span>
                    <span><kbd style={{ padding: '1px 5px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px', fontWeight: 700 }}>Esc</kbd> para cerrar</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div ref={headerDropdownRef} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <div className="quick-actions-row" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              {canAccess('course_messaging') && (
                <button
                  onClick={() => setShowCourseMessageModal(true)}
                  className="btn"
                  style={{
                    background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
                    color: '#ffffff',
                    gap: '0.45rem',
                    borderRadius: '9999px',
                    padding: '0.5rem 1.15rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    cursor: 'pointer',
                    border: 'none',
                    boxShadow: '0 2px 8px rgba(79, 70, 229, 0.25)'
                  }}
                  title="Enviar mensaje o correo electrónico a todos los profesores asignados a un curso"
                >
                  <MessageSquare size={16} /> Comunicar a Curso
                </button>
              )}
            </div>

            {/* MENÚ DESPLEGABLE DE NOTIFICACIONES TI */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => {
                  const willOpen = !showNotificationDropdown;
                  if (willOpen) {
                    setShowUserDropdown(false);
                    setShowReviewedNotifications(false);
                    const currentUnreadIds = notifications.filter(n => !n.is_read).map(n => String(n.id));
                    setJustOpenedUnreadIds(currentUnreadIds);
                    if (unreadCount > 0) {
                      markNotificationsAsRead(true);
                    }
                  } else {
                    setJustOpenedUnreadIds([]);
                  }
                  setShowNotificationDropdown(willOpen);
                }}
                style={{
                  background: showNotificationDropdown ? '#e0e7ff' : 'transparent',
                  border: 'none',
                  borderRadius: '50%',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'background 0.2s ease'
                }}
                title="Notificaciones de Seguridad y TI"
              >
                <Bell size={20} color={unreadCount > 0 ? '#4f46e5' : '#64748b'} />
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: '2px',
                    right: '2px',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    borderRadius: '9999px',
                    padding: '1px 5px',
                    border: '2px solid #ffffff'
                  }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotificationDropdown && (() => {
                const activeAlerts = notifications.filter(
                  n => !n.is_read || justOpenedUnreadIds.includes(String(n.id))
                );
                const reviewedAlerts = notifications.filter(
                  n => n.is_read && !justOpenedUnreadIds.includes(String(n.id))
                );
                const displayedNotifications = showReviewedNotifications ? reviewedAlerts : activeAlerts;

                return (
                  <div style={{
                    position: 'absolute',
                    top: '100%',
                    right: 0,
                    marginTop: '0.5rem',
                    background: '#ffffff',
                    borderRadius: '16px',
                    boxShadow: '0 20px 30px -10px rgba(0,0,0,0.18)',
                    border: '1px solid #e2e8f0',
                    width: '380px',
                    maxHeight: '480px',
                    zIndex: 600,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      padding: '0.85rem 1rem',
                      background: '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}>
                      <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Bell size={16} color="#4f46e5" />
                        {showReviewedNotifications
                          ? `Revisadas (${reviewedAlerts.length})`
                          : `Alertas Activas (${activeAlerts.length})`}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {!showReviewedNotifications && activeAlerts.length > 0 && (
                          <button
                            onClick={() => markNotificationsAsRead(false)}
                            style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '2px 7px', color: '#4338ca', fontSize: '0.72rem', fontWeight: 800, cursor: 'pointer' }}
                            title="Descartar todas de las alertas activas"
                          >
                            ✓ Limpiar revisadas
                          </button>
                        )}
                        {reviewedAlerts.length > 0 && (
                          <button
                            onClick={() => setShowReviewedNotifications(prev => !prev)}
                            style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            {showReviewedNotifications ? 'Ver activas' : `Historial (${reviewedAlerts.length})`}
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ overflowY: 'auto', flex: 1 }}>
                      {displayedNotifications.length === 0 ? (
                        <div style={{ padding: '2.2rem 1.25rem', textAlign: 'center', color: '#64748b', fontSize: '0.84rem' }}>
                          <div style={{ fontSize: '1.5rem', marginBottom: '0.35rem' }}>✅</div>
                          <div style={{ fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>
                            {showReviewedNotifications ? 'No hay notificaciones revisadas.' : 'Todo al día — Sin alertas pendientes'}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                            {showReviewedNotifications
                              ? 'Aún no has revisado alertas anteriores.'
                              : 'Las notificaciones y comunicados ya revisados salen automáticamente de esta lista.'}
                          </div>
                        </div>
                      ) : (
                        displayedNotifications.map(n => (
                          <div
                            key={n.id}
                            style={{
                              padding: '0.85rem 1rem',
                              borderBottom: '1px solid #f1f5f9',
                              background: showReviewedNotifications ? '#ffffff' : '#f0f4ff',
                              transition: 'background 0.2s ease'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                              <div style={{
                                padding: '6px',
                                borderRadius: '8px',
                                background: n.type === 'utp_visa_pending' || n.type === 'photocopy_ready' ? '#cffafe' : n.type === 'COURSE_MESSAGE' || n.type === 'COURSE_MESSAGE_REPLY' ? '#e0e7ff' : n.type === 'INTERVIEW_STATEMENT_REQUEST' ? '#e0e7ff' : n.type === 'PASSWORD_RESET_SUCCESS' ? '#dcfce7' : n.type === 'PASSWORD_RESET_REQUEST' ? '#e0e7ff' : '#fef3c7',
                                color: n.type === 'utp_visa_pending' || n.type === 'photocopy_ready' ? '#0891b2' : n.type === 'COURSE_MESSAGE' || n.type === 'COURSE_MESSAGE_REPLY' ? '#4338ca' : n.type === 'INTERVIEW_STATEMENT_REQUEST' ? '#4338ca' : n.type === 'PASSWORD_RESET_SUCCESS' ? '#166534' : n.type === 'PASSWORD_RESET_REQUEST' ? '#3730a3' : '#92400e',
                                marginTop: '2px'
                              }}>
                                {n.type === 'utp_visa_pending' || n.type === 'photocopy_ready' ? <Printer size={16} /> : n.type === 'COURSE_MESSAGE' || n.type === 'COURSE_MESSAGE_REPLY' ? <MessageSquare size={16} /> : n.type === 'INTERVIEW_STATEMENT_REQUEST' ? <PenTool size={16} /> : <KeyRound size={16} />}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem', marginBottom: '0.2rem' }}>
                                  <div style={{ fontSize: '0.83rem', fontWeight: 800, color: '#0f172a' }}>
                                    {n.title}
                                  </div>
                                  {!showReviewedNotifications && (
                                    <button
                                      type="button"
                                      onClick={() => markSingleNotificationAsRead(n)}
                                      style={{
                                        background: '#e2e8f0',
                                        color: '#475569',
                                        border: 'none',
                                        borderRadius: '6px',
                                        padding: '2px 6px',
                                        fontSize: '0.68rem',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        flexShrink: 0
                                      }}
                                      title="Marcar como revisado y quitar de alertas"
                                    >
                                      ✓ Revisado
                                    </button>
                                  )}
                                </div>

                                {n.type === 'COURSE_MESSAGE' && (
                                  <div style={{ marginBottom: '0.3rem' }}>
                                    <span style={{
                                      display: 'inline-block',
                                      background: n.allow_replies ? '#dcfce7' : '#f1f5f9',
                                      color: n.allow_replies ? '#166534' : '#64748b',
                                      border: n.allow_replies ? '1px solid #86efac' : '1px solid #cbd5e1',
                                      fontSize: '0.68rem',
                                      fontWeight: 800,
                                      padding: '1px 7px',
                                      borderRadius: '999px'
                                    }}>
                                      {n.allow_replies ? '💬 Permite responder al profesor' : '🔒 Solo Informativo'}
                                    </span>
                                  </div>
                                )}

                                <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: '1.35', marginBottom: '0.35rem', whiteSpace: 'pre-line' }}>
                                  {n.message}
                                </div>
                                {n.type === 'COURSE_MESSAGE' && (
                                  <div style={{ marginBottom: '0.4rem' }}>
                                    <button
                                      onClick={async () => {
                                        markSingleNotificationAsRead(n);
                                        setShowNotificationDropdown(false);
                                        const canReplyHere = Boolean(n.allow_replies && n.comm_id);
                                        const result = await Swal.fire({
                                          title: n.title,
                                          html: `
                                            <div style="margin-bottom: 10px;">
                                              <span style="display: inline-block; background: ${n.allow_replies ? '#dcfce7' : '#f1f5f9'}; color: ${n.allow_replies ? '#166534' : '#64748b'}; border: 1px solid ${n.allow_replies ? '#86efac' : '#cbd5e1'}; font-size: 0.76rem; font-weight: 800; padding: 3px 10px; border-radius: 999px;">
                                                ${n.allow_replies ? '💬 Respuestas Habilitadas por el Profesor/Emisor' : '🔒 Comunicado Solo Informativo (Sin respuesta)'}
                                              </span>
                                            </div>
                                            <div style="text-align: left; font-size: 0.92rem; line-height: 1.6; white-space: pre-line; background: #f8fafc; padding: 14px; border-radius: 10px; border: 1px solid #e2e8f0; max-height: 300px; overflow-y: auto;">${n.message}</div>
                                          `,
                                          icon: 'info',
                                          input: canReplyHere ? 'textarea' : undefined,
                                          inputLabel: canReplyHere ? '💬 Escribir respuesta para el Profesor / Emisor (Opcional):' : undefined,
                                          inputPlaceholder: canReplyHere ? 'Escriba aquí su respuesta o confirmación...' : undefined,
                                          showCancelButton: canReplyHere,
                                          confirmButtonColor: canReplyHere ? '#16a34a' : '#4f46e5',
                                          confirmButtonText: canReplyHere ? '💬 Enviar Respuesta' : '✓ Entendido (Marcar Revisado)',
                                          cancelButtonText: 'Cerrar (Ya revisado)'
                                        });
                                        if (canReplyHere && result.isConfirmed && result.value && String(result.value).trim()) {
                                          try {
                                            const res = await fetch(`/api/communications/${encodeURIComponent(n.comm_id)}/reply`, {
                                              method: 'POST',
                                              headers: {
                                                Authorization: `Bearer ${token}`,
                                                'Content-Type': 'application/json'
                                              },
                                              body: JSON.stringify({
                                                replyText: String(result.value).trim(),
                                                guardianName: user?.name || 'Apoderado',
                                                guardianRun: user?.run || ''
                                              })
                                            });
                                            const data = await res.json();
                                            if (res.ok && data.success) {
                                              Swal.fire({
                                                title: '✅ Respuesta Enviada',
                                                text: 'Su respuesta fue registrada y enviada al profesor.',
                                                icon: 'success',
                                                timer: 2200,
                                                showConfirmButton: false
                                              });
                                            } else {
                                              Swal.fire('Aviso', data.error || 'No se pudo enviar la respuesta.', 'warning');
                                            }
                                          } catch (_) {
                                            Swal.fire('Error', 'Error de conexión al enviar la respuesta.', 'error');
                                          }
                                        }
                                      }}
                                      style={{
                                        background: '#4f46e5',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '6px',
                                        padding: '0.3rem 0.65rem',
                                        fontSize: '0.74rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem'
                                      }}
                                    >
                                      <MessageSquare size={12} /> {n.allow_replies ? 'Ver Comunicado / Responder' : 'Ver Comunicado Completo'}
                                    </button>
                                  </div>
                                )}
                                {n.type === 'utp_visa_pending' || n.type === 'photocopy_ready' || n.type === 'utp_approved_teacher' || n.type === 'photocopy_ready_teacher' ? (
                                  <div style={{ marginBottom: '0.4rem' }}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        markSingleNotificationAsRead(n);
                                        setShowNotificationDropdown(false);
                                        sessionStorage.setItem('ltp_evaluations_active_tab', 'visado_fotocopias');
                                        setActiveTab('evaluations_pie');
                                        window.dispatchEvent(new CustomEvent('ltp_evaluations_switch_tab', { detail: { tab: 'visado_fotocopias' } }));
                                      }}
                                      style={{
                                        background: '#0891b2',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '6px',
                                        padding: '0.35rem 0.75rem',
                                        fontSize: '0.75rem',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        boxShadow: '0 1px 3px rgba(8,145,178,0.2)'
                                      }}
                                    >
                                      <Printer size={13} /> 🔍 Ir a Visado y Fotocopias
                                    </button>
                                  </div>
                                ) : null}
                                {n.type === 'INTERVIEW_STATEMENT_REQUEST' && (
                                  <div style={{ marginBottom: '0.4rem' }}>
                                    <button
                                      onClick={() => {
                                        markSingleNotificationAsRead(n);
                                        setShowNotificationDropdown(false);
                                        fetch('/api/interviews/pending-statements', { credentials: 'omit', headers: { Authorization: `Bearer ${token}` } })
                                          .then(r => r.json())
                                          .then(list => {
                                            if (Array.isArray(list) && list.length > 0) {
                                              const found = list.find((item: any) => String(item.id) === String(n.reference_id)) || list[0];
                                              setSelectedStatementItem(found);
                                            }
                                          });
                                      }}
                                      style={{
                                        background: '#4f46e5',
                                        color: '#ffffff',
                                        border: 'none',
                                        borderRadius: '6px',
                                        padding: '0.3rem 0.65rem',
                                        fontSize: '0.74rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem'
                                      }}
                                    >
                                      <PenTool size={12} /> Redactar y Firmar Relato Digital
                                    </button>
                                  </div>
                                )}
                                <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 600 }}>
                                  {new Date(n.created_at).toLocaleString('es-CL')}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* BADGE DESTACADO DE PERFIL ACTIVO */}
            <div
              title="Perfil con el que estás trabajando actualmente en la plataforma"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.4rem 0.85rem',
                borderRadius: '10px',
                background: user?.role === 'Admin' ? '#f5f3ff' : user?.role === 'Director' ? '#eff6ff' : user?.role === 'Docente' ? '#f0fdf4' : '#fff7ed',
                border: `1.5px solid ${user?.role === 'Admin' ? '#c7d2fe' : user?.role === 'Director' ? '#bfdbfe' : user?.role === 'Docente' ? '#bbf7d0' : '#fed7aa'}`,
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                Perfil Activo:
              </span>
              <span style={{
                fontSize: '0.82rem',
                fontWeight: 900,
                color: user?.role === 'Admin' ? '#4338ca' : user?.role === 'Director' ? '#1d4ed8' : user?.role === 'Docente' ? '#15803d' : user?.role === 'Comunicaciones' ? '#0284c7' : '#c2410c'
              }}>
                {user?.role === 'Admin' ? '👑 Administrador' :
                 user?.role === 'Director' ? '🎓 Directivo' :
                 user?.role === 'Docente' ? '👨‍🏫 Docente' :
                 user?.role === 'Comunicaciones' ? '📢 Comunicaciones' :
                 user?.role === 'Asistente' ? '🤝 Asistente' :
                 user?.role === 'Administrativo' ? '📋 Administrativo' :
                 user?.role === 'Profesionales' ? '🧠 Profesional PIE' :
                 user?.role === 'Apoderado' ? '👨‍👩‍👧 Apoderado' :
                 user?.role === 'Estudiante' ? '🎓 Estudiante' : user?.role}
              </span>
            </div>

            {/* BOTÓN MODO MAESTRO / INICIAR COMO CUALQUIER FUNCIONARIO */}
            {(isSuperAdmin || user?.role === 'Admin' || user?.role === 'Director' || user?.run === '18803735-6' || isImpersonating) && (
              <button
                type="button"
                onClick={() => setShowImpersonateModal(true)}
                title="Modo Maestro: Iniciar sesión temporal como cualquier docente o funcionario para inspeccionar su portal"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.4rem 0.85rem',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(124, 58, 237, 0.35)',
                  transition: 'background-color 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out, box-shadow 0.12s ease-out'
                }}
              >
                <span>🎭</span>
                <span>Iniciar como...</span>
              </button>
            )}

            {/* BOTÓN CON MENÚ DESPLEGABLE PARA PERFIL Y CERRAR SESIÓN */}
            <div style={{ position: 'relative' }}>
              <div
                className="user-profile-badge"
                onClick={() => {
                  setShowUserDropdown(prev => {
                    const next = !prev;
                    if (next) setShowNotificationDropdown(false);
                    return next;
                  });
                }}
                style={{ cursor: 'pointer', padding: '0.3rem 0.6rem', borderRadius: '12px', transition: 'background 0.2s ease' }}
              >
                <div className="avatar-circle" style={{ overflow: 'visible' }}>
                  <div style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {canCustomizeProfile && user?.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name || 'Perfil'}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      user?.name ? user.name.substring(0, 2).toUpperCase() : 'AD'
                    )}
                  </div>
                  <div className="status-dot"></div>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    {user?.name || 'Administrador Principal'}
                    <ChevronDown size={14} color="#64748b" />
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500 }}>{user?.role}</div>
                </div>
              </div>

              {/* MENÚ DESPLEGABLE AL HACER CLIC EN EL PERFIL */}
              {showUserDropdown && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '0.5rem',
                  background: '#ffffff',
                  borderRadius: '12px',
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.15)',
                  border: '1px solid #e2e8f0',
                  width: '245px',
                  zIndex: 500,
                  overflow: 'hidden'
                }}>
                  {/* CAMBIADOR RÁPIDO DE PERFIL (SUPERADMIN O USUARIO CON MULTI-ROL) */}
                  {(isSuperAdmin || user?.run === '18803735-6' || userRolesList.length > 1) && (
                    <div style={{ padding: '0.65rem 0.85rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#4338ca', textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        🔀 {isSuperAdmin ? 'Cambiar Perfil (Simular):' : 'Mis Perfiles Asignados:'}
                      </div>
                      <select
                        value={user?.role}
                        onChange={e => {
                          switchRole(e.target.value as any);
                          setShowUserDropdown(false);
                        }}
                        style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontWeight: 700, background: '#ffffff', color: '#0f172a', cursor: 'pointer' }}
                      >
                        {isSuperAdmin ? (
                          <>
                            <option value="Admin">👑 Administrador (Control Total)</option>
                            <option value="Director">🎓 Directivo / UTP / Inspectoría</option>
                            <option value="Docente">👨‍🏫 Docente de Aula / Jefatura</option>
                            <option value="Comunicaciones">📢 Comunicaciones (Mensajería y Registro Oficial)</option>
                            <option value="EncargadoCRA">📚 Encargado CRA / Biblioteca</option>
                            <option value="Entrevistador">🗣️ Convivencia Escolar / Entrevistas</option>
                            <option value="Asistente">🤝 Asistente de la Educación / PIE</option>
                            <option value="Administrativo">📋 Administrativo / Matrícula</option>
                            <option value="Profesionales">🧠 Profesional PIE / Salud</option>
                            <option value="Apoderado">👨‍👩‍👧 Apoderado (Titular / Suplente)</option>
                            <option value="Estudiante">🎓 Estudiante (Portal Estudiantil)</option>
                            <option value="Visita">👁️ Visita (Solo Lectura)</option>
                          </>
                        ) : (
                          userRolesList.map(r => (
                            <option key={r} value={r}>
                              {r === 'Docente' ? '👨‍🏫 Docente de Aula / Jefatura' :
                               r === 'Director' ? '🎓 Directivo / UTP / Inspectoría' :
                               r === 'Comunicaciones' ? '📢 Comunicaciones (Mensajería y Registro Oficial)' :
                               r === 'EncargadoCRA' ? '📚 Encargado CRA / Biblioteca' :
                               r === 'Entrevistador' ? '🗣️ Convivencia Escolar / Entrevistas' :
                               r === 'Asistente' ? '🤝 Asistente de la Educación' :
                               r === 'Administrativo' ? '📋 Administrativo / Matrícula' :
                               r === 'Profesionales' ? '🧠 Profesional PIE / Salud' :
                               r === 'Apoderado' ? '👨‍👩‍👧 Portal Apoderado' :
                               r === 'Estudiante' ? '🎓 Portal Estudiantil' :
                               r === 'Visita' ? '👁️ Visita (Solo Lectura)' :
                               r === 'Admin' ? '👑 Administrador' : r}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  )}

                  {(isSuperAdmin || user?.role === 'Admin' || user?.role === 'Director' || user?.run === '18803735-6') && (
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        setShowImpersonateModal(true);
                      }}
                      style={{
                        width: '100%',
                        padding: '0.75rem 1rem',
                        border: 'none',
                        background: '#faf5ff',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        color: '#6b21a8',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        borderBottom: '1px solid #f1f5f9'
                      }}
                    >
                      <span>🎭</span> Iniciar como otro usuario...
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowUserDropdown(false);
                      setProfileModalTab('info');
                      setShowProfileModal(true);
                    }}
                    style={{ width: '100%', padding: '0.75rem 1rem', border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid #f1f5f9' }}
                  >
                    <User size={16} color="#4f46e5" /> Mi perfil (Información personal)
                  </button>

                  {canCustomizeProfile && (
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        setProfileModalTab('customize');
                        setShowProfileModal(true);
                      }}
                      style={{ width: '100%', padding: '0.75rem 1rem', border: 'none', background: '#f5f3ff', textAlign: 'left', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, color: '#4f46e5', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid #e2e8f0' }}
                    >
                      <Palette size={16} color="#4f46e5" /> Personalizar mi perfil
                    </button>
                  )}

                  <button
                    onClick={() => logout()}
                    style={{ width: '100%', padding: '0.75rem 1rem', border: 'none', background: '#fff1f2', textAlign: 'left', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, color: '#e11d48', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                  >
                    <LogOut size={16} color="#e11d48" /> Cerrar Sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BANNER DE ADVERTENCIA MODO SIMULACIÓN DE PERFIL */}
        {isImpersonating && (
          <div style={{
            background: 'linear-gradient(90deg, #d97706 0%, #b45309 100%)',
            color: '#ffffff',
            padding: '0.65rem 1.5rem',
            fontSize: '0.88rem',
            fontWeight: 700,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 4px 10px rgba(180, 83, 9, 0.25)',
            zIndex: 90,
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span style={{ fontSize: '1.2rem' }}>🔀</span>
              <span>
                <strong>Modo Vista Simulada:</strong> Estás explorando la plataforma con el perfil de <strong>&quot;{user?.role}&quot;</strong> ({user?.name}). Se adaptan permisos y vistas a este perfil.
              </span>
            </div>
            <button
              onClick={async () => {
                await restoreOriginalRole();
              }}
              style={{
                background: '#ffffff',
                color: '#92400e',
                border: 'none',
                padding: '0.45rem 1.1rem',
                borderRadius: '8px',
                fontWeight: 800,
                cursor: 'pointer',
                fontSize: '0.82rem',
                boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'transform 0.15s ease'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.03)')}
              onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
            >
              👑 Volver a Administrador
            </button>
          </div>
        )}

        {/* BANNER DE SOLICITUD DE RELATO DIGITAL PENDIENTE */}
        {pendingStatements.length > 0 && (
          <div style={{
            background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)',
            color: '#ffffff',
            padding: '0.85rem 1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 4px 14px rgba(49, 46, 129, 0.3)',
            zIndex: 100,
            borderBottom: '2px solid #818cf8',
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
                  <span>Tienes {pendingStatements.length} solicitud{pendingStatements.length > 1 ? 'es' : ''} de declaración / relato de entrevista pendiente{pendingStatements.length > 1 ? 's' : ''}</span>
                  <span style={{
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    fontWeight: 800,
                    letterSpacing: '0.3px',
                    textTransform: 'uppercase'
                  }}>
                    Plazo Activo
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#c7d2fe', marginTop: '2px' }}>
                  {pendingStatements[0]?.objective ? `"${pendingStatements[0].objective}" • ` : ''}
                  Tiempo restante aproximado: <strong style={{ color: '#fbbf24' }}>{Math.max(0, Math.floor((pendingStatements[0]?.secondsRemaining || 0) / 60))} min</strong>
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
                boxShadow: '0 2px 8px rgba(0,0,0,0.25)'
              }}
            >
              <PenTool size={16} /> Completar Relato y Firmar Ahora →
            </button>
          </div>
        )}

        {/* VISTA SEGÚN EL ROL SELECCIONADO (SI ES APODERADO O ESTUDIANTE SE MUESTRA EL PORTAL FAMILIAR/ESTUDIANTIL) */}
        <ErrorBoundary fallbackTitle="Inconveniente al cargar la sección seleccionada">
          <Suspense fallback={<ModuleLoader />}>
          {(user?.role === 'Apoderado' || user?.role === 'Estudiante') && activeTab === 'home' ? (
          <ApoderadoView token={token || ''} />
        ) : !canAccess(activeTab) ? (
          /* ACCESO DENEGADO POR MATRIZ DE PERMISOS */
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '60vh',
            padding: '2.5rem',
            textAlign: 'center',
            background: '#ffffff',
            borderRadius: '16px',
            margin: '1.5rem',
            boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
            border: '1px solid #fee2e2'
          }}>
            <div style={{
              background: '#fee2e2',
              color: '#dc2626',
              padding: '1.25rem',
              borderRadius: '50%',
              marginBottom: '1rem',
              boxShadow: '0 4px 14px rgba(239, 68, 68, 0.2)'
            }}>
              <ShieldAlert size={48} color="#dc2626" />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#1e293b', marginBottom: '0.5rem' }}>
              Acceso Restringido por Matriz de Permisos
            </h2>
            <p style={{ fontSize: '1rem', color: '#64748b', maxWidth: '540px', lineHeight: 1.6, marginBottom: '1.5rem' }}>
              No tienes el permiso para abrir o ver el módulo <strong>"{getFunctionName(activeTab)}"</strong>. En la Matriz Dinámica de Permisos este ítem se encuentra configurado como <strong style={{ color: '#ef4444' }}>DENEGADO</strong> para el perfil <strong>{user?.role}</strong>.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                onClick={() => setActiveTab('home')}
                className="btn"
                style={{ background: '#4f46e5', color: '#ffffff', fontWeight: 700, padding: '0.65rem 1.4rem', border: 'none', borderRadius: '8px', cursor: 'pointer' }}
              >
                🏠 Volver al Inicio
              </button>
              {(user?.role === 'Admin' || isSuperAdmin) && (
                <button
                  onClick={() => setActiveTab('permissions')}
                  className="btn"
                  style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontWeight: 700, padding: '0.65rem 1.4rem', borderRadius: '8px', cursor: 'pointer' }}
                >
                  🛡️ Configurar en Matriz de Permisos
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {activeTab !== 'home' && (
              <div
                className="no-print"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '0.6rem 1.1rem',
                  marginBottom: '1rem',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => navigateToTab('home')}
                    title="Ir a la pantalla principal"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.45rem 0.9rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Home size={15} color="#4f46e5" /> Ir al Inicio
                  </button>
                </div>

                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ color: '#94a3b8' }}>Ventana actual:</span>
                  <strong style={{ color: '#1e1b4b', background: '#f1f5f9', padding: '0.22rem 0.65rem', borderRadius: '6px' }}>
                    {getFunctionName(activeTab)}
                  </strong>
                </div>
              </div>
            )}

            {activeTab !== 'home' && activeTab !== 'audit' && !canEdit(activeTab) && (
              <div className="no-print" style={{
                background: 'linear-gradient(90deg, #eff6ff 0%, #dbeafe 100%)',
                border: '1.5px solid #93c5fd',
                color: '#1e3a8a',
                padding: '0.65rem 1.25rem',
                borderRadius: '12px',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
                boxShadow: '0 2px 6px rgba(37, 99, 235, 0.08)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.86rem' }}>
                  <span style={{ background: '#2563eb', color: '#ffffff', padding: '0.25rem 0.55rem', borderRadius: '6px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem' }}>
                    <Eye size={14} /> MODO SOLO VISTA
                  </span>
                  <span>
                    Tu perfil actual (<strong>{user?.role}</strong>) cuenta con permiso de <strong>consulta e impresión</strong> en <strong>{getFunctionName(activeTab)}</strong>. La creación, edición y eliminación están deshabilitadas.
                  </span>
                </div>
              </div>
            )}

        {/* VISTA 1: DASHBOARD GENERAL CON BANNER Y PLATAFORMAS DE INTERÉS */}
        {activeTab === 'home' && (
          <div>
            {/* BANNER DE BIENVENIDA INSTITUCIONAL — EXCLUSIVAMENTE AL INICIO DE LA PLATAFORMA */}
            <WelcomeBanner
              userName={user?.name}
              userRole={user?.role}
              customSubtitle={
                currentRole === 'Docente' ? 'Panel Docente • Liceo Pro / LTP v2.0' :
                currentRole === 'Director' ? 'Panel Directivo • Liceo Pro / LTP v2.0' :
                currentRole === 'Comunicaciones' ? 'Portal Oficial de Comunicaciones y Registro de Envíos • Liceo Pro / LTP v2.0' :
                currentRole === 'Asistente' ? 'Portal Asistentes de la Educación • Liceo Pro / LTP v2.0' :
                currentRole === 'Profesionales' ? 'Portal Profesionales PIE & Convivencia • Liceo Pro / LTP v2.0' :
                'Panel de Administración • Liceo Pro / LTP v2.0'
              }
            />

            {/* TARJETAS ESTADÍSTICAS KPI CON NAVEGACIÓN DIRECTA — INMEDIATAMENTE DEBAJO DEL BANNER DE BIENVENIDA */}
            <div className="card-grid" style={{ marginTop: '1.25rem', marginBottom: '1.5rem' }}>
              {canAccess('students') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('students', 'Matrícula Completa')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Ver Nómina de Matrícula Completa"
                >
                  <div className="stat-card-header">
                    <span>Matrícula Total Registrada</span>
                    <div className="stat-icon-wrapper">
                      <Users size={22} />
                    </div>
                  </div>
                  <div className="stat-value">{students.length} Alumnos</div>
                  <div className="stat-trend">
                    <CheckCircle2 size={14} /> {students.filter(s => !s.is_retired).length} Vigentes (Ver Nómina →)
                  </div>
                </div>
              )}

              {canAccess('communications') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('communications', 'Centro de Comunicaciones y Registro de Envíos')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Abrir Centro de Comunicaciones y Registro de a quién se envió cada mensaje"
                >
                  <div className="stat-card-header">
                    <span>Comunicaciones & Registro</span>
                    <div className="stat-icon-wrapper" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                      <Send size={22} />
                    </div>
                  </div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', color: '#3730a3' }}>Envíos y Bitácora</div>
                  <div className="stat-trend" style={{ color: '#4f46e5' }}>
                    Ver a quién se envió (Abrir →)
                  </div>
                </div>
              )}

              {canAccess('interviews') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('interviews', 'Actas de Entrevistas')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Ver Actas de Entrevistas"
                >
                  <div className="stat-card-header">
                    <span>Actas de Entrevistas</span>
                    <div className="stat-icon-wrapper" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                      <MessageSquare size={22} />
                    </div>
                  </div>
                  <div className="stat-value">{interviews.length} Actas</div>
                  <div className="stat-trend" style={{ color: '#4f46e5' }}>
                    Aportes Firmados (Ver Actas →)
                  </div>
                </div>
              )}

              {canAccess('observations') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('observations', 'Hoja de Vida y Anotaciones')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Ver Hoja de Vida y Anotaciones"
                >
                  <div className="stat-card-header">
                    <span>Anotaciones Hoja de Vida</span>
                    <div className="stat-icon-wrapper" style={{ background: '#ecfdf5', color: '#047857' }}>
                      <Award size={22} />
                    </div>
                  </div>
                  <div className="stat-value">{observations.length} Hojas RICE</div>
                  <div className="stat-trend">
                    Registro Disciplinario (Ver Hojas →)
                  </div>
                </div>
              )}

              {canAccess('curriculum_plans') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('curriculum_plans', 'Planificaciones Curriculares & Asistente IA')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Abrir Planificaciones Curriculares, Clase a Clase y Horarios"
                >
                  <div className="stat-card-header">
                    <span>Planificaciones & IA</span>
                    <div className="stat-icon-wrapper" style={{ background: '#fdf2f8', color: '#db2777' }}>
                      <CalendarDays size={22} />
                    </div>
                  </div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', color: '#9d174d' }}>Plan Curricular & OAs</div>
                  <div className="stat-trend" style={{ color: '#be185d' }}>
                    Clase a Clase y Horarios (Abrir →)
                  </div>
                </div>
              )}

              {canAccess('practicas_tp') && (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('practicas_tp', 'Prácticas Profesionales TP (4° Medio)')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Abrir Matrículas y Centros de Práctica Profesional TP"
                >
                  <div className="stat-card-header">
                    <span>Prácticas TP (4° Medio)</span>
                    <div className="stat-icon-wrapper" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                      <Briefcase size={22} />
                    </div>
                  </div>
                  <div className="stat-value" style={{ fontSize: '1.35rem', color: '#3730a3' }}>38 Alumnos TP</div>
                  <div className="stat-trend" style={{ color: '#4338ca' }}>
                    Mecánica & Párvulos 2026-2027 (Abrir →)
                  </div>
                </div>
              )}

              {canAccess('audit') ? (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('audit', 'Auditoría Silent-Watch')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Ver Auditoría Silent-Watch"
                >
                  <div className="stat-card-header">
                    <span>Auditoría "Silent-Watch"</span>
                    <div className="stat-icon-wrapper" style={{ background: '#fef3c7', color: '#b45309' }}>
                      <Shield size={22} />
                    </div>
                  </div>
                  <div className="stat-value" style={{ color: '#10b981' }}>{auditLogs.length} Registros</div>
                  <div className="stat-trend" style={{ color: '#64748b' }}>
                    Trazabilidad e IP (Ver Registro →)
                  </div>
                </div>
              ) : canAccess('evaluations_pie') ? (
                <div
                  className="stat-card"
                  onClick={() => navigateToTab('evaluations_pie', 'Evaluaciones & PIE')}
                  style={{ cursor: 'pointer', transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out' }}
                  title="Abrir Portal de Evaluaciones & Integración PIE"
                >
                  <div className="stat-card-header">
                    <span>Evaluaciones & PIE</span>
                    <div className="stat-icon-wrapper" style={{ background: '#f5f3ff', color: '#6d28d9' }}>
                      <Puzzle size={22} />
                    </div>
                  </div>
                  <div className="stat-value" style={{ color: '#4f46e5', fontSize: '1.35rem' }}>Calendario & Bóveda</div>
                  <div className="stat-trend" style={{ color: '#6d28d9' }}>
                    Instrumentos y Adecuaciones (Abrir →)
                  </div>
                </div>
              ) : null}
            </div>

            {/* PANORAMA INSTITUCIONAL EJECUTIVO & REGISTRO DE LLAMADAS (ADMIN / DIRECTOR) */}
            {(currentRole === 'Admin' || currentRole === 'Director') && (
              <ExecutiveOverviewSection
                token={token || ''}
                user={user}
                students={students}
                onNavigateTab={navigateToTab}
              />
            )}

            {/* PANEL DIRECTO DE COMUNICACIONES Y REGISTRO PARA EL PERFIL DE COMUNICACIONES */}
            {currentRole === 'Comunicaciones' && (
              <div style={{ marginTop: '1.75rem' }}>
                <CourseMessageModal
                  isOpen={true}
                  isEmbedded={true}
                  initialTab="history"
                  onClose={() => {}}
                  onMessageSent={loadNotifications}
                  readOnly={!canEdit('communications')}
                />
              </div>
            )}

            {/* SECCIÓN DE CURSOS Y ASIGNATURAS ASIGNADAS PARA EL PERFIL DOCENTE */}
            {['Docente', 'Profesor', 'Docente de Aula', 'Docente Jefatura'].includes(currentRole) && canAccess('grades') && (
              <div style={{ marginTop: '2rem' }}>
                <TeacherCoursesGrid
                  onSelectCourse={(courseName, subjectName, isHomeroom) => {
                    setSelectedCourseSubject({ courseName, subjectName, isHomeroom });
                    setGradesSubTab('sheet');
                    navigateToTab('grades', 'Libro de Calificaciones');
                  }}
                />
              </div>
            )}
            {/* SECCIÓN DE PLATAFORMAS INSTITUCIONALES (UBICADA MÁS ABAJO) */}
            <div style={{ marginTop: '2.5rem' }}>
              <InstitutionalPlatformsSection
                token={token || ''}
                userName={user?.name}
                userRole={user?.role}
                showBanner={false}
              />
            </div>
          </div>
        )}

        {/* VISTA 2: MATRÍCULA COMPLETA MINEDUC/FIDE */}
        {activeTab === 'students' && (
          <ErrorBoundary fallbackTitle="Error al cargar la nómina de estudiantes">
            <Suspense fallback={<ModuleLoader />}>
              <StudentsModule
                students={students}
                token={token || ''}
                canEdit={canEdit('students')}
                canAccessPedagogicalTrips={canAccess('pedagogical_trips')}
                onNavigateToTrips={() => setActiveTab('pedagogical_trips')}
                onDataReload={loadAllData}
                dbDisconnected={dbDisconnected}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* VISTA 3: APARTADO ÚNICO DE CALIFICACIONES Y REPORTES POR ASIGNATURA */}
        {(activeTab === 'grades' || activeTab === 'overview' || activeTab === 'school_overview') && (
          <div>
            <div className="sub-nav-tabs" style={{
              display: 'flex',
              gap: '0.6rem',
              marginBottom: '1.25rem',
              background: '#f1f5f9',
              padding: '0.35rem',
              borderRadius: '12px',
              maxWidth: '100%',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              flexWrap: 'nowrap'
            }}>
              {canAccess('grades') && ['Docente', 'Profesor', 'Docente de Aula', 'Docente Jefatura'].includes(currentRole) && (
                <button
                  onClick={() => {
                    setSelectedCourseSubject(null);
                    setGradesSubTab('courses');
                    navigateToTab('grades', 'Mis Cursos Asignados');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '9px',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: gradesSubTab === 'courses' ? '#ffffff' : 'transparent',
                    color: gradesSubTab === 'courses' ? '#4338ca' : '#64748b',
                    boxShadow: gradesSubTab === 'courses' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                    transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out'
                  }}
                >
                  <BookOpen size={17} /> Mis Cursos Asignados
                </button>
              )}
              {canAccess('grades') && (
                <button
                  onClick={() => {
                    setGradesSubTab('sheet');
                    navigateToTab('grades', 'Planilla de Calificaciones');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '9px',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: gradesSubTab === 'sheet' ? '#ffffff' : 'transparent',
                    color: gradesSubTab === 'sheet' ? '#4338ca' : '#64748b',
                    boxShadow: gradesSubTab === 'sheet' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                    transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out'
                  }}
                >
                  <ClipboardList size={17} /> Planilla de Calificaciones
                </button>
              )}
              {canAccess('overview') && (
                <button
                  onClick={() => {
                    setGradesSubTab('overview');
                    navigateToTab('overview', 'Panorama y Reporte por Asignatura');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '9px',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: gradesSubTab === 'overview' ? '#ffffff' : 'transparent',
                    color: gradesSubTab === 'overview' ? '#4338ca' : '#64748b',
                    boxShadow: gradesSubTab === 'overview' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                    transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out'
                  }}
                >
                  <TrendingUp size={17} /> Panorama y Reporte por Asignatura
                </button>
              )}
              {canAccess('overview') && (
                <button
                  onClick={() => {
                    setGradesSubTab('school_overview');
                    navigateToTab('school_overview', 'Panorama del Establecimiento');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '9px',
                    border: gradesSubTab === 'school_overview' ? '1px solid #bfdbfe' : '1px solid transparent',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: gradesSubTab === 'school_overview' ? '#ffffff' : 'transparent',
                    color: gradesSubTab === 'school_overview' ? '#1e3a8a' : '#64748b',
                    boxShadow: gradesSubTab === 'school_overview' ? '0 2px 6px rgba(30, 58, 138, 0.12)' : 'none',
                    transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out'
                  }}
                >
                  <Building2 size={17} /> Panorama del Establecimiento
                </button>
              )}
              {canAccess('personality_reports') && (
                <button
                  onClick={() => {
                    navigateToTab('personality_reports', 'Informes al Hogar y Personalidad');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.25rem',
                    borderRadius: '9px',
                    border: '1px solid #86efac',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: '#f0fdf4',
                    color: '#15803d',
                    transition: 'transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.18s ease-out, border-color 0.18s ease-out'
                  }}
                >
                  <Award size={17} /> 🌟 Informes al Hogar y Personalidad (PK a 4° Medio)
                </button>
              )}
            </div>

            {gradesSubTab === 'courses' && canAccess('grades') ? (
              <TeacherCoursesGrid
                onSelectCourse={(courseName, subjectName, isHomeroom) => {
                  setSelectedCourseSubject({ courseName, subjectName, isHomeroom });
                  setGradesSubTab('sheet');
                }}
              />
            ) : gradesSubTab === 'sheet' && canAccess('grades') ? (
              <GradesSheet
                token={token || ''}
                initialCourseName={selectedCourseSubject?.courseName}
                initialSubjectName={selectedCourseSubject?.subjectName}
                onBackToGrid={
                  ['Docente', 'Profesor', 'Docente de Aula', 'Docente Jefatura'].includes(currentRole)
                    ? () => {
                        setSelectedCourseSubject(null);
                        setGradesSubTab('courses');
                      }
                    : undefined
                }
              />
            ) : gradesSubTab === 'school_overview' && canAccess('overview') ? (
              <SchoolOverviewModule
                token={token || ''}
                onSelectCourseForDetail={(courseName) => {
                  setOverviewCourseFocus(courseName);
                  setGradesSubTab('overview');
                  navigateToTab('overview', 'Panorama y Reporte por Asignatura');
                }}
              />
            ) : (
              <GradesOverview token={token || ''} initialCourseName={overviewCourseFocus} />
            )}
          </div>
        )}

        {/* VISTA: INFORMES AL HOGAR E INFORMES DE PERSONALIDAD (PRE-KÍNDER A 4° MEDIO) */}
        {activeTab === 'personality_reports' && (
          <PersonalityReportsModule
            token={token || ''}
            selectedYear={selectedYear}
            onBack={handleGoBack}
          />
        )}

        {/* VISTA: SALA DE COMPUTACIÓN */}
        {activeTab === 'computer_lab' && <ComputerLabModule token={token || ''} user={user} />}

        {/* VISTA: EVALUACIONES & PIE */}
        {activeTab === 'evaluations_pie' && <EvaluationsPieModule token={token || ''} user={user} />}

        {/* VISTA: INFORMES & FORMULARIOS MINEDUC (DECRETO 170) */}
        {activeTab === 'mineduc_reports' && (
          <MineducReportsModule
            token={token || ''}
            user={user}
            selectedYear={selectedYear}
            onOpenStudentProfile={(s) => setSelectedStudent(s)}
          />
        )}

        {/* VISTA: PLANIFICACIONES CURRICULARES & ASISTENTE IA */}
        {activeTab === 'curriculum_plans' && (
          <CurriculumPlansModule token={token || ''} user={user} />
        )}

        {/* VISTA: PRÁCTICAS PROFESIONALES TP (4° MEDIO) */}
        {activeTab === 'practicas_tp' && (
          <ProfessionalInternshipsModule token={token || ''} currentUser={user} />
        )}

        {/* VISTA 5: ENTREVISTAS */}
        {activeTab === 'interviews' && <InterviewsModule token={token || ''} />}

        {/* VISTA: REGISTRO Y MARCADOR DE LLAMADAS A APODERADOS */}
        {activeTab === 'guardian_calls' && (
          <ExecutiveOverviewSection
            token={token || ''}
            user={user}
            students={students}
            onNavigateTab={navigateToTab}
          />
        )}

        {/* VISTA 6: HOJA DE VIDA */}
        {activeTab === 'observations' && <ObservationsModule token={token || ''} />}

        {/* VISTA 6.5: CONTROL DE ATRASOS & PASES DE ENTRADA (INSPECTORÍA) */}
        {activeTab === 'inspector_passes' && <InspectorPassesModule token={token || ''} user={user} />}

        {/* VISTA: SALIDAS PEDAGÓGICAS Y AUTORIZACIONES */}
        {activeTab === 'pedagogical_trips' && <PedagogicalTripsModule token={token || ''} currentUser={user} />}

        {/* VISTA 7: RECURSOS HUMANOS */}
        {activeTab === 'staff' && <StaffModule token={token || ''} />}

        {/* VISTA 8: DOCUMENTOS INSTITUCIONALES */}
        {activeTab === 'admin_docs' && <AdministrationModule token={token || ''} />}

        {/* VISTA 2.5: NÓMINA GENERAL DE APODERADOS */}
        {activeTab === 'apoderados' && <GuardiansListModule token={token || ''} />}

        {/* VISTA 2.6: CENTRO DE COMUNICACIONES Y REGISTRO DE ENVÍOS */}
        {activeTab === 'communications' && (
          <CourseMessageModal
            isOpen={true}
            isEmbedded={true}
            initialTab="history"
            onClose={() => navigateToTab('home')}
            onMessageSent={loadNotifications}
            readOnly={!canEdit('communications')}
          />
        )}

        {/* VISTA 8.5: BIBLIOTECA CRA */}
        {activeTab === 'library' && <LibraryCRAModule token={token || ''} user={user} />}

        {/* VISTA 9: MATRIZ DE PERMISOS POR ROL */}
        {activeTab === 'permissions' && <PermissionsMatrix token={token || ''} />}

        {/* VISTA 10: CONFIGURACIÓN */}
        {activeTab === 'config' && <ConfigModule token={token || ''} />}

        {/* VISTA 11: AUDITORÍA SILENT-WATCH */}
        {activeTab === 'audit' && (
          <div className="table-container" style={{ background: '#ffffff', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
            {/* Header y Control de Carga */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, color: '#1e293b', fontSize: '1.15rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Shield size={22} color="#4f46e5" /> Registro Inalterable de Auditoría "Silent-Watch"
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', color: '#64748b', fontSize: '0.84rem' }}>
                  Mostrando <strong>{filteredAuditLogs.length}</strong> de <strong>{auditLogs.length}</strong> eventos registrados en el sistema.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#f8fafc', padding: '0.3rem 0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 700 }}>Cargar:</span>
                  <select
                    value={auditLimit}
                    onChange={e => {
                      const val = e.target.value;
                      setAuditLimit(val);
                      setAuditPage(1);
                      loadAuditLogs(val);
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#4338ca',
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="all">Todos los registros ({auditLogs.length > 0 ? auditLogs.length : 'Total'})</option>
                    <option value="100">Últimos 100</option>
                    <option value="300">Últimos 300</option>
                    <option value="500">Últimos 500</option>
                    <option value="1000">Últimos 1.000</option>
                  </select>
                </div>

                <button
                  onClick={() => loadAuditLogs()}
                  disabled={auditLoading}
                  className="btn"
                  style={{
                    background: '#e0e7ff',
                    color: '#4338ca',
                    border: '1px solid #c7d2fe',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    opacity: auditLoading ? 0.7 : 1
                  }}
                  title="Recargar eventos desde la base de datos"
                >
                  <RefreshCw size={14} style={{ animation: auditLoading ? 'spin 1s linear infinite' : 'none' }} />
                  {auditLoading ? 'Actualizando...' : 'Actualizar Registro'}
                </button>
              </div>
            </div>

            {/* Pestañas de Filtro Rápido por Categoría */}
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
              <button
                onClick={() => { setAuditCategoryFilter('all'); setAuditPage(1); }}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: auditCategoryFilter === 'all' ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                  background: auditCategoryFilter === 'all' ? '#eef2ff' : '#ffffff',
                  color: auditCategoryFilter === 'all' ? '#4338ca' : '#475569',
                  fontWeight: auditCategoryFilter === 'all' ? 800 : 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: auditCategoryFilter === 'all' ? '0 1px 2px rgba(79, 70, 229, 0.15)' : 'none',
                  transition: 'background-color 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out, box-shadow 0.12s ease-out'
                }}
              >
                <Globe size={15} color={auditCategoryFilter === 'all' ? '#4f46e5' : '#64748b'} />
                Todos los Eventos ({auditCategoryCounts.all})
              </button>

              <button
                onClick={() => { setAuditCategoryFilter('courses'); setAuditPage(1); }}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: auditCategoryFilter === 'courses' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                  background: auditCategoryFilter === 'courses' ? '#eff6ff' : '#ffffff',
                  color: auditCategoryFilter === 'courses' ? '#1d4ed8' : '#475569',
                  fontWeight: auditCategoryFilter === 'courses' ? 800 : 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: auditCategoryFilter === 'courses' ? '0 1px 2px rgba(37, 99, 235, 0.15)' : 'none',
                  transition: 'background-color 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out, box-shadow 0.12s ease-out'
                }}
              >
                <GraduationCap size={15} color={auditCategoryFilter === 'courses' ? '#2563eb' : '#64748b'} />
                Actividades de Cursos ({auditCategoryCounts.courses})
              </button>

              <button
                onClick={() => { setAuditCategoryFilter('teachers'); setAuditPage(1); }}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: auditCategoryFilter === 'teachers' ? '1.5px solid #059669' : '1px solid #cbd5e1',
                  background: auditCategoryFilter === 'teachers' ? '#ecfdf5' : '#ffffff',
                  color: auditCategoryFilter === 'teachers' ? '#047857' : '#475569',
                  fontWeight: auditCategoryFilter === 'teachers' ? 800 : 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: auditCategoryFilter === 'teachers' ? '0 1px 2px rgba(5, 150, 105, 0.15)' : 'none',
                  transition: 'background-color 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out, box-shadow 0.12s ease-out'
                }}
              >
                <UserCheck size={15} color={auditCategoryFilter === 'teachers' ? '#059669' : '#64748b'} />
                Actividades de Docentes ({auditCategoryCounts.teachers})
              </button>

              <button
                onClick={() => { setAuditCategoryFilter('admin'); setAuditPage(1); }}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: auditCategoryFilter === 'admin' ? '1.5px solid #7c3aed' : '1px solid #cbd5e1',
                  background: auditCategoryFilter === 'admin' ? '#faf5ff' : '#ffffff',
                  color: auditCategoryFilter === 'admin' ? '#6d28d9' : '#475569',
                  fontWeight: auditCategoryFilter === 'admin' ? 800 : 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: auditCategoryFilter === 'admin' ? '0 1px 2px rgba(124, 58, 237, 0.15)' : 'none',
                  transition: 'background-color 0.12s ease-out, border-color 0.12s ease-out, color 0.12s ease-out, box-shadow 0.12s ease-out'
                }}
              >
                <Settings size={15} color={auditCategoryFilter === 'admin' ? '#7c3aed' : '#64748b'} />
                Sistema & Administración ({auditCategoryCounts.admin})
              </button>
            </div>

            {/* Barra de Filtros Detallados (Búsqueda + Curso + Docente + Acción) */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '0.85rem',
              marginBottom: '1rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.75rem',
              alignItems: 'center'
            }}>
              {/* Buscador de texto en vivo */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.45rem 0.75rem',
                flex: '1 1 240px',
                minWidth: '220px'
              }}>
                <Search size={16} color="#94a3b8" />
                <input
                  type="text"
                  value={auditSearchTerm}
                  onChange={e => { setAuditSearchTerm(e.target.value); setAuditPage(1); }}
                  placeholder="Buscar en auditoría (docente, alumno, RUT, IP, detalle)..."
                  style={{
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.84rem',
                    width: '100%',
                    color: '#1e293b'
                  }}
                />
                {auditSearchTerm && (
                  <button
                    onClick={() => { setAuditSearchTerm(''); setAuditPage(1); }}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                    title="Borrar búsqueda"
                  >
                    <X size={14} color="#94a3b8" />
                  </button>
                )}
              </div>

              {/* Selector de Curso */}
              <div style={{ flex: '1 1 180px', minWidth: '170px' }}>
                <select
                  value={auditCourseFilter}
                  onChange={e => { setAuditCourseFilter(e.target.value); setAuditPage(1); }}
                  style={{
                    width: '100%',
                    padding: '0.48rem 0.75rem',
                    borderRadius: '8px',
                    border: auditCourseFilter !== 'Todos' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                    background: auditCourseFilter !== 'Todos' ? '#eff6ff' : '#ffffff',
                    color: auditCourseFilter !== 'Todos' ? '#1d4ed8' : '#334155',
                    fontWeight: auditCourseFilter !== 'Todos' ? 800 : 500,
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  <option value="Todos">🎓 Todos los Cursos</option>
                  {availableCourses.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Selector de Docente / Usuario */}
              <div style={{ flex: '1 1 210px', minWidth: '200px' }}>
                <select
                  value={auditTeacherFilter}
                  onChange={e => { setAuditTeacherFilter(e.target.value); setAuditPage(1); }}
                  style={{
                    width: '100%',
                    padding: '0.48rem 0.75rem',
                    borderRadius: '8px',
                    border: auditTeacherFilter !== 'Todos' ? '1.5px solid #059669' : '1px solid #cbd5e1',
                    background: auditTeacherFilter !== 'Todos' ? '#ecfdf5' : '#ffffff',
                    color: auditTeacherFilter !== 'Todos' ? '#047857' : '#334155',
                    fontWeight: auditTeacherFilter !== 'Todos' ? 800 : 500,
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  <option value="Todos">👨‍🏫 Todos los Docentes / Usuarios</option>
                  {auditTeachersList.length > 0 && (
                    <optgroup label="Docentes del Establecimiento">
                      {auditTeachersList.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </optgroup>
                  )}
                  {auditOtherUsersList.length > 0 && (
                    <optgroup label="Otros Usuarios / Admins">
                      {auditOtherUsersList.map(u => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              {/* Selector de Acción Realizada */}
              <div style={{ flex: '1 1 180px', minWidth: '160px' }}>
                <select
                  value={auditActionFilter}
                  onChange={e => { setAuditActionFilter(e.target.value); setAuditPage(1); }}
                  style={{
                    width: '100%',
                    padding: '0.48rem 0.75rem',
                    borderRadius: '8px',
                    border: auditActionFilter !== 'Todas' ? '1.5px solid #7c3aed' : '1px solid #cbd5e1',
                    background: auditActionFilter !== 'Todas' ? '#faf5ff' : '#ffffff',
                    color: auditActionFilter !== 'Todas' ? '#6d28d9' : '#334155',
                    fontWeight: auditActionFilter !== 'Todas' ? 800 : 500,
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  <option value="Todas">⚡ Todas las Acciones ({auditActionsList.length})</option>
                  {auditActionsList.map(act => (
                    <option key={act} value={act}>{formatAuditAction(act)}</option>
                  ))}
                </select>
              </div>

              {/* Botón Limpiar Filtros */}
              {(auditCategoryFilter !== 'all' || auditCourseFilter !== 'Todos' || auditTeacherFilter !== 'Todos' || auditActionFilter !== 'Todas' || auditSearchTerm !== '') && (
                <button
                  onClick={() => {
                    setAuditCategoryFilter('all');
                    setAuditCourseFilter('Todos');
                    setAuditTeacherFilter('Todos');
                    setAuditActionFilter('Todas');
                    setAuditSearchTerm('');
                    setAuditPage(1);
                  }}
                  style={{
                    padding: '0.48rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #fca5a5',
                    background: '#fee2e2',
                    color: '#b91c1c',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                  title="Restablecer todos los filtros"
                >
                  <X size={14} /> Limpiar Filtros
                </button>
              )}
            </div>

            {/* Tabla de Registros o Estado Vacío */}
            {filteredAuditLogs.length === 0 ? (
              <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                <Shield size={48} color="#94a3b8" style={{ margin: '0 auto 1rem auto', opacity: 0.6 }} />
                <h4 style={{ fontWeight: 800, color: '#334155', margin: '0 0 0.5rem 0', fontSize: '1.05rem' }}>
                  No se encontraron registros de auditoría
                </h4>
                <p style={{ fontSize: '0.85rem', margin: '0 0 1rem 0' }}>
                  {auditSearchTerm || auditCourseFilter !== 'Todos' || auditTeacherFilter !== 'Todos' || auditActionFilter !== 'Todas' || auditCategoryFilter !== 'all'
                    ? 'No hay eventos que coincidan con la combinación de filtros seleccionada.'
                    : 'A medida que se realicen acciones en la plataforma, aparecerán aquí registradas automáticamente.'}
                </p>
                {(auditCategoryFilter !== 'all' || auditCourseFilter !== 'Todos' || auditTeacherFilter !== 'Todos' || auditActionFilter !== 'Todas' || auditSearchTerm !== '') && (
                  <button
                    onClick={() => {
                      setAuditCategoryFilter('all');
                      setAuditCourseFilter('Todos');
                      setAuditTeacherFilter('Todos');
                      setAuditActionFilter('Todas');
                      setAuditSearchTerm('');
                      setAuditPage(1);
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: '0.82rem', fontWeight: 700 }}
                  >
                    Restablecer Filtros
                  </button>
                )}
              </div>
            ) : (
              <>
                <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', whiteSpace: 'nowrap', width: '170px' }}>Fecha / Hora</th>
                        <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', minWidth: '190px' }}>Usuario</th>
                        <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', width: '210px' }}>Acción Realizada</th>
                        <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left' }}>Detalles del Registro</th>
                        <th style={{ padding: '0.75rem 0.85rem', textAlign: 'center', width: '130px' }}>Dirección IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedAuditLogs.map((a: any) => {
                        const badgeStyle = getActionBadgeStyle(a.action);
                        const itemCourse = getItemCourse(a);
                        return (
                          <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background-color 0.15s' }}>
                            <td style={{ fontSize: '0.82rem', color: '#64748b', whiteSpace: 'nowrap', padding: '0.7rem 0.85rem' }}>
                              {new Date(a.created_at).toLocaleString('es-CL')}
                            </td>
                            <td style={{ padding: '0.7rem 0.85rem' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <strong style={{ color: '#0f172a' }}>{a.user_name || 'Sistema'}</strong>
                                {a.user_role && (
                                  <span style={{
                                    fontSize: '0.7rem',
                                    background: a.user_role === 'Docente' ? '#dcfce7' : a.user_role === 'Admin' ? '#e0e7ff' : '#f1f5f9',
                                    color: a.user_role === 'Docente' ? '#15803d' : a.user_role === 'Admin' ? '#4338ca' : '#475569',
                                    padding: '0.12rem 0.45rem',
                                    borderRadius: '6px',
                                    fontWeight: 800
                                  }}>
                                    {a.user_role}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '0.7rem 0.85rem' }}>
                              <span style={{
                                display: 'inline-block',
                                fontWeight: 800,
                                fontSize: '0.75rem',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '6px',
                                background: badgeStyle.bg,
                                color: badgeStyle.color,
                                border: `1px solid ${badgeStyle.border}`
                              }}
                              title={`Acción técnica: ${a.action}`}
                              >
                                {formatAuditAction(a.action)}
                              </span>
                            </td>
                            <td style={{ fontSize: '0.86rem', color: '#334155', padding: '0.7rem 0.85rem', lineHeight: 1.45 }}>
                              {itemCourse && (
                                <span style={{
                                  display: 'inline-block',
                                  marginRight: '6px',
                                  padding: '0.12rem 0.45rem',
                                  borderRadius: '5px',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  fontWeight: 800,
                                  fontSize: '0.74rem'
                                }}>
                                  🎓 {itemCourse}
                                </span>
                              )}
                              {a.details}
                            </td>
                            <td style={{ color: '#64748b', fontSize: '0.8rem', fontFamily: 'monospace', textAlign: 'center', padding: '0.7rem 0.85rem' }}>
                              {a.ip_address || '127.0.0.1'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Controles de Paginación */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '1rem',
                  paddingTop: '0.85rem',
                  borderTop: '1px solid #e2e8f0',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.83rem', color: '#64748b', flexWrap: 'wrap' }}>
                    <span>
                      Página <strong>{auditPage}</strong> de <strong>{totalAuditPages}</strong> ({filteredAuditLogs.length} eventos filtrados)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>Mostrar por página:</span>
                      <select
                        value={auditPageSize}
                        onChange={e => { setAuditPageSize(Number(e.target.value)); setAuditPage(1); }}
                        style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}
                      >
                        <option value={50}>50 registros</option>
                        <option value={100}>100 registros</option>
                        <option value={200}>200 registros</option>
                        <option value={-1}>Ver todos sin paginar</option>
                      </select>
                    </div>
                  </div>

                  {totalAuditPages > 1 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <button
                        onClick={() => setAuditPage(1)}
                        disabled={auditPage === 1}
                        className="btn"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem', opacity: auditPage === 1 ? 0.4 : 1, cursor: auditPage === 1 ? 'not-allowed' : 'pointer' }}
                        title="Primera página"
                      >
                        «
                      </button>
                      <button
                        onClick={() => setAuditPage(prev => Math.max(prev - 1, 1))}
                        disabled={auditPage === 1}
                        className="btn"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', opacity: auditPage === 1 ? 0.4 : 1, cursor: auditPage === 1 ? 'not-allowed' : 'pointer' }}
                      >
                        <ChevronLeft size={14} /> Anterior
                      </button>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#4338ca', padding: '0 0.4rem' }}>
                        {auditPage} / {totalAuditPages}
                      </span>
                      <button
                        onClick={() => setAuditPage(prev => Math.min(prev + 1, totalAuditPages))}
                        disabled={auditPage === totalAuditPages}
                        className="btn"
                        style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', opacity: auditPage === totalAuditPages ? 0.4 : 1, cursor: auditPage === totalAuditPages ? 'not-allowed' : 'pointer' }}
                      >
                        Siguiente <ChevronRight size={14} />
                      </button>
                      <button
                        onClick={() => setAuditPage(totalAuditPages)}
                        disabled={auditPage === totalAuditPages}
                        className="btn"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem', opacity: auditPage === totalAuditPages ? 0.4 : 1, cursor: auditPage === totalAuditPages ? 'not-allowed' : 'pointer' }}
                        title="Última página"
                      >
                        »
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
        </>
        )}
        </Suspense>
        </ErrorBoundary>
      </div>
    </div>
    </div>
  );
};
