import React, { useState } from 'react';
import { User, Shield, Heart, FileText, CheckCircle, X, Users, Search, ClipboardList, Printer, ArrowRight, Sparkles, RefreshCw } from 'lucide-react';
import { formatRut } from '../utils/rut';
import { formatPhone } from '../utils/phone';
import {
  getStudentCourse,
  getStudentYear,
  isStudentRetired,
  sortCoursesList,
  OFFICIAL_SCHOOL_COURSES,
  parseCourseMetadata,
  getNextEnrollmentNumberForYear,
  getTodayIsoDate,
  prepareStudentForYearEnrollment,
  resolveHomeroomTeacherForCourseYear
} from '../utils/course';
import { useAuth } from '../context/AuthContext';
import Swal from 'sweetalert2';
import { StudentDocumentChecklistModal } from './StudentDocumentChecklistModal';
import { EnrollmentSelectorModal } from './EnrollmentSelectorModal';
import { OfficialEnrollmentForm } from './OfficialEnrollmentForm';
import { getModuleSubTabFromUrl, syncModuleSubUrl } from '../utils/urlRouter';

interface StudentWindowProps {
  student: any;
  onClose: () => void;
  onSave: (updatedStudent: any) => void;
  onPrint?: (student: any) => void;
  token: string;
  readOnly?: boolean;
  batchInfo?: {
    current: number;
    total: number;
    nextStudentName?: string;
    onNextStudent?: () => void;
  };
}

function formatDateForInput(dateVal: any): string {
  if (!dateVal) return '';
  const str = String(dateVal).trim();
  if (str.includes('T')) {
    return str.split('T')[0];
  }
  if (str.length >= 10 && str.match(/^\d{4}-\d{2}-\d{2}/)) {
    return str.slice(0, 10);
  }
  if (str.includes('/')) {
    const parts = str.split('/');
    if (parts.length === 3) {
      const day = parts[0].padStart(2, '0');
      const month = parts[1].padStart(2, '0');
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
  }
  return str;
}

const cleanEnrollmentVal = (val: any) => {
  if (!val) return '';
  const s = String(val).trim();
  if (s === 'null' || s === 'undefined') return '';
  return s;
};

export function calculateExactAge(birthDateString: string | null): string {
  if (!birthDateString) return 'Sin fecha de nacimiento';
  const str = String(birthDateString).trim();
  let parts;
  if (str.includes('T')) {
    parts = str.split('T')[0].split('-');
  } else if (str.includes('/')) {
    const p = str.split('/');
    if (p.length === 3) parts = [p[2], p[1], p[0]];
  } else {
    parts = str.split('-');
  }
  
  if (!parts || parts.length !== 3) return 'Fecha inválida';
  
  const birthDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  if (isNaN(birthDate.getTime())) return 'Fecha inválida';
  
  const today = new Date();
  let years = today.getFullYear() - birthDate.getFullYear();
  let months = today.getMonth() - birthDate.getMonth();
  let days = today.getDate() - birthDate.getDate();

  if (days < 0) {
    months--;
    const previousMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    days += previousMonth.getDate();
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  return `${years} años, ${months} meses y ${days} días`;
}


const resolveReligionChoice = (val: any): 'Ninguna' | 'Católica' | 'Evangélica' | 'Otro' => {
  const clean = String(val || '').trim();
  if (!clean) return 'Ninguna';
  const norm = clean.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (norm === 'ninguna' || norm === 'ninguno' || norm === 'no profesa' || norm === 'sin religion') return 'Ninguna';
  if (norm === 'catolica' || norm === 'catolico') return 'Católica';
  if (norm === 'evangelica' || norm === 'evangelico') return 'Evangélica';
  return 'Otro';
};

const normalizeReligionValue = (val: any): string => {
  const choice = resolveReligionChoice(val);
  if (choice === 'Otro') {
    const clean = String(val || '').trim();
    return clean.toLowerCase() === 'otro' || clean.toLowerCase() === 'otra' ? '' : clean;
  }
  return choice;
};

const buildInitialFormState = (student: any, user: any) => {
  const targetYear = student?.id
    ? getStudentYear(student)
    : (Number(student?.anno || student?.academic_year || student?.entry_year || 2027) || 2027);
  const todayIso = getTodayIsoDate();
  const normalizedReligion = normalizeReligionValue(student?.religion);
  return {
    ...student,
    _originalRecordId: student?.id || undefined,
    _originalRecordYear: student?.id ? targetYear : undefined,
    has_complementary_insurance: student?.has_complementary_insurance ? 1 : 0,
    complementary_insurance_name: student?.complementary_insurance_name || '',
    complementary_insurance_coverage: student?.complementary_insurance_coverage || '',
    authorize_image_use: student?.authorize_image_use !== undefined ? (student?.authorize_image_use ? 1 : 0) : 1,
    image_auth_scope: student?.image_auth_scope || (student?.authorize_image_use === 0 ? 'ninguna' : 'personal_y_grupal'),
    enrollment_number: cleanEnrollmentVal(student?.enrollment_number || student?.numero_matricula),
    is_retired: isStudentRetired(student),
    anno: targetYear,
    academic_year: student?.academic_year || targetYear,
    region: student?.region || 'Región de Ñuble',
    commune: student?.commune || 'Yungay',
    religion: normalizedReligion,
    has_religion: normalizedReligion && normalizedReligion !== 'Ninguna' ? 1 : 0,
    family_members: student?.family_members ?? student?.family_count ?? 4,
    allergies_detail: student?.allergies_detail || student?.allergies || '',
    is_priority: student?.is_priority ?? student?.sep_priority ?? 0,
    enrollment_date: formatDateForInput(student?.enrollment_date) || todayIso,
    incorporation_date: formatDateForInput(student?.incorporation_date) || todayIso,
    enrolled_by_name: student?.enrolled_by_name || user?.name || '',
    enrolled_by_run: student?.enrolled_by_run || user?.run || '',
    enrolled_by_role: student?.enrolled_by_role || user?.role || 'Encargado de Matrícula'
  };
};

export const StudentWindow: React.FC<StudentWindowProps> = ({ student, onClose, onSave, onPrint, token, readOnly = false, batchInfo }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'personal' | 'guardian_main' | 'guardian_secondary' | 'parents_family' | 'health_sep'>(() =>
    getModuleSubTabFromUrl('students', 'personal') as any
  );

  React.useEffect(() => {
    syncModuleSubUrl('students', activeTab);
  }, [activeTab]);

  React.useEffect(() => {
    const handlePop = () => {
      const sub = getModuleSubTabFromUrl('students', 'personal') as any;
      setActiveTab(sub);
    };
    window.addEventListener('popstate', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      syncModuleSubUrl('students', null, true);
    };
  }, []);
  const [formData, setFormData] = useState<any>(() => buildInitialFormState(student, user));

  const [coursesList, setCoursesList] = useState<string[]>(() => sortCoursesList(OFFICIAL_SCHOOL_COURSES));
  const [yearCoursesMeta, setYearCoursesMeta] = useState<any[]>([]);
  const [yearCoursesLoaded, setYearCoursesLoaded] = useState<boolean>(false);
  const [levelNamesMeta, setLevelNamesMeta] = useState<string[]>([]);
  const [teachersList, setTeachersList] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [showSiblingModal, setShowSiblingModal] = useState(false);
  const [siblingSearch, setSiblingSearch] = useState('');
  const [siblingCourseFilter, setSiblingCourseFilter] = useState('Todos');

  const [showGuardianSearchModal, setShowGuardianSearchModal] = useState(false);
  const [targetGuardianType, setTargetGuardianType] = useState<'guardian' | 'guardian_sec' | 'mother' | 'father'>('guardian');
  const [guardianSearchQuery, setGuardianSearchQuery] = useState('');
  const [registeredGuardiansList, setRegisteredGuardiansList] = useState<any[]>([]);
  const [loadingGuardians, setLoadingGuardians] = useState(false);
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [checklistMode, setChecklistMode] = useState<'retiro' | 'matricula'>('retiro');
  const [showPreviousSelector, setShowPreviousSelector] = useState(false);
  const [internalPrintStudent, setInternalPrintStudent] = useState<any | null>(null);
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(Boolean(student?.id));
  const [manualEnrollmentEdited, setManualEnrollmentEdited] = useState<boolean>(Boolean(student?.id));
  const [saving, setSaving] = useState<boolean>(false);
  const [religionChoice, setReligionChoice] = useState<'Ninguna' | 'Católica' | 'Evangélica' | 'Otro'>(() =>
    resolveReligionChoice(student?.religion)
  );

  // Sincronizar estado cuando cambia el estudiante seleccionado (ej. al avanzar en cola 2027)
  React.useEffect(() => {
    setFormData(buildInitialFormState(student, user));
    setReligionChoice(resolveReligionChoice(student?.religion));
    setHasSavedSession(Boolean(student?.id));
    setManualEnrollmentEdited(Boolean(student?.id));
    setActiveTab('personal');
  }, [student]);

  React.useEffect(() => {
    if (!yearCoursesLoaded) return;
    const targetYear = Number(formData.anno || formData.academic_year || 2026) || 2026;
    const currentCourse = getStudentCourse(formData);
    if (currentCourse && currentCourse !== 'Sin Curso' && (!formData.profesor_jefe || formData.profesor_jefe === 'Sin Asignar')) {
      const assigned = resolveHomeroomTeacherForCourseYear(currentCourse, targetYear, yearCoursesMeta, allStudents);
      if (assigned) {
        setFormData((prev: any) => ({ ...prev, profesor_jefe: assigned }));
      }
    }
  }, [allStudents, yearCoursesMeta, yearCoursesLoaded, formData.level_name, formData.desc_grado, formData.anno]);

  // Auto-asignar Número de Matrícula único por año lectivo (ej: 2027-001 desde el 1 en adelante)
  React.useEffect(() => {
    if (formData.id || manualEnrollmentEdited) return;
    const targetYear = parseInt(String(formData.anno || formData.academic_year || 2027), 10) || 2027;
    const computed = getNextEnrollmentNumberForYear(allStudents, targetYear);
    setFormData((prev: any) => {
      if (prev.id || prev.enrollment_number === computed) return prev;
      return {
        ...prev,
        enrollment_number: computed,
        numero_matricula: computed
      };
    });
  }, [allStudents, formData.anno, formData.id, manualEnrollmentEdited]);

  // Soporte para cerrar la ventana con la tecla Escape (ESC)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (internalPrintStudent) {
          return;
        } else if (showPreviousSelector) {
          setShowPreviousSelector(false);
        } else if (showChecklistModal) {
          setShowChecklistModal(false);
        } else if (showGuardianSearchModal) {
          setShowGuardianSearchModal(false);
        } else if (showSiblingModal) {
          setShowSiblingModal(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, internalPrintStudent, showPreviousSelector, showChecklistModal, showGuardianSearchModal, showSiblingModal]);

  // Recalcular N° de Lista correlativo exacto dentro del año lectivo y curso asignado
  const currentYearForList = parseInt(String(formData.anno || formData.academic_year || 2027), 10) || 2027;
  const currentCourseForList = getStudentCourse(formData);
  const courseStudentsForList = allStudents
    .filter((s: any) => getStudentYear(s) === currentYearForList && getStudentCourse(s) === currentCourseForList)
    .sort((a: any, b: any) => {
      const numA = typeof a.list_number === 'number' ? a.list_number : 9999;
      const numB = typeof b.list_number === 'number' ? b.list_number : 9999;
      if (numA !== numB) return numA - numB;
      return String(a.full_name || '').localeCompare(String(b.full_name || ''));
    });

  const studentCourseIndex = formData.id
    ? courseStudentsForList.findIndex((s: any) => s.id === formData.id)
    : -1;

  const maxCourseListNumber = courseStudentsForList.reduce((max: number, s: any) => {
    const n = Number(s.list_number || 0);
    return !isNaN(n) && n > max ? n : max;
  }, 0);

  const calculatedListNumber = (formData.list_number && Number(formData.list_number) > 0)
    ? Number(formData.list_number)
    : (studentCourseIndex >= 0 ? studentCourseIndex + 1 : maxCourseListNumber + 1);

  const fetchStudentsRoster = React.useCallback(() => {
    fetch('/api/students', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setAllStudents(data);
        }
      })
      .catch(() => {});
  }, [token]);

  const activeTargetYear = Number(formData.anno || formData.academic_year || 2026) || 2026;

  React.useEffect(() => {
    // 1. Obtener Cursos y Estudiantes desde la base de datos
    fetchStudentsRoster();

    fetch('/api/levels', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(levels => {
        if (Array.isArray(levels) && levels.length > 0) {
          setLevelNamesMeta(levels.map((l: any) => l.name).filter(Boolean));
        }
      })
      .catch(() => {});

    // 2. Obtener Profesores / Funcionarios desde PostgreSQL
    fetch('/api/staff', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(staff => {
        if (Array.isArray(staff) && staff.length > 0) {
          setTeachersList(staff.map((s: any) => ({
            id: s.id || s.user_id,
            name: s.full_name || s.name,
            role: s.job_function || s.role || 'Docente'
          })));
        } else {
          fetch('/api/users', { headers: { Authorization: `Bearer ${token}` } })
            .then(r => r.json())
            .then(users => {
              if (Array.isArray(users)) {
                setTeachersList(users.map((u: any) => ({
                  id: u.id,
                  name: u.name,
                  role: u.role || 'Docente'
                })));
              }
            }).catch(() => {});
        }
      })
      .catch(() => {});
  }, [token]);

  // Cargar malla de cursos configurada para el año lectivo de la matrícula (2026, 2027, 2028...)
  React.useEffect(() => {
    let active = true;
    setYearCoursesLoaded(false);
    fetch(`/api/courses?year=${activeTargetYear}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.json())
      .then(data => {
        if (!active) return;
        if (data && Array.isArray(data.courses)) {
          setYearCoursesMeta(data.courses);
        } else {
          setYearCoursesMeta([]);
        }
      })
      .catch(() => {
        if (active) setYearCoursesMeta([]);
      })
      .finally(() => {
        if (active) setYearCoursesLoaded(true);
      });
    return () => { active = false; };
  }, [activeTargetYear, token]);

  // Reconstruir opciones del selector de Cursos combinando la configuración del año y matrículas vigentes
  React.useEffect(() => {
    const cleanCourseSet = new Set<string>();
    const addIfValid = (c: any) => {
      const s = String(c || '').trim();
      if (s && s !== 'Sin Curso' && s !== 'Sin Asignar' && !s.toLowerCase().includes('egresado')) {
        cleanCourseSet.add(s);
      }
    };

    if (yearCoursesMeta.length > 0) {
      yearCoursesMeta.forEach((c: any) => addIfValid(c?.name));
      allStudents
        .filter((s: any) => getStudentYear(s) === activeTargetYear)
        .forEach((s: any) => addIfValid(getStudentCourse(s)));
    } else {
      OFFICIAL_SCHOOL_COURSES.forEach(addIfValid);
      levelNamesMeta.forEach(addIfValid);
      allStudents.forEach((s: any) => addIfValid(getStudentCourse(s)));
    }

    const currentCourse = getStudentCourse(formData);
    addIfValid(currentCourse);

    setCoursesList(sortCoursesList(Array.from(cleanCourseSet)));
  }, [yearCoursesMeta, levelNamesMeta, allStudents, activeTargetYear, formData.desc_grado, formData.level_name, formData.letra_curso]);

  const populateGuardianFields = (data: { name?: string; phone?: string; email?: string; occupation?: string; relation?: string; education?: string }, targetType: 'guardian' | 'guardian_sec' | 'mother' | 'father') => {
    if (!data || !data.name) return;
    setFormData((prev: any) => {
      const next = { ...prev };
      if (targetType === 'guardian') {
        next.guardian_name = data.name;
        if (data.phone) next.guardian_phone = data.phone;
        if (data.email) next.guardian_email = data.email;
        if (data.occupation) next.guardian_occupation = data.occupation;
        if (data.relation) next.guardian_relation = data.relation;
      } else if (targetType === 'guardian_sec') {
        next.guardian_sec_name = data.name;
        if (data.phone) next.guardian_sec_phone = data.phone;
        if (data.email) next.guardian_sec_email = data.email;
        if (data.occupation) next.guardian_sec_occupation = data.occupation;
        if (data.relation) next.guardian_sec_relation = data.relation;
      } else if (targetType === 'mother') {
        next.mother_name = data.name;
        if (data.phone) next.mother_phone = data.phone;
        if (data.email) next.mother_email = data.email;
        if (data.occupation) next.mother_occupation = data.occupation;
        if (data.education) next.mother_education = data.education;
      } else if (targetType === 'father') {
        next.father_name = data.name;
        if (data.phone) next.father_phone = data.phone;
        if (data.email) next.father_email = data.email;
        if (data.occupation) next.father_occupation = data.occupation;
        if (data.education) next.father_education = data.education;
      }
      return next;
    });

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: `✨ Datos de "${data.name}" autocompletados por RUT`,
      showConfirmButton: false,
      timer: 2200
    });
  };

  const handleGuardianRutLookup = async (rut: string, targetType: 'guardian' | 'guardian_sec' | 'mother' | 'father') => {
    const cleanDigits = String(rut || '').replace(/[^0-9kK]/g, '').toLowerCase();
    if (cleanDigits.length <= 4) return;

    // 1. Buscar primero en nómina cargada en memoria
    const match = allStudents.find((s: any) => {
      const g1 = String(s.guardian_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const g2 = String(s.guardian_sec_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const m = String(s.mother_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const f = String(s.father_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const st = String(s.run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      return g1.includes(cleanDigits) || g2.includes(cleanDigits) || m.includes(cleanDigits) || f.includes(cleanDigits) || st.includes(cleanDigits);
    });

    if (match) {
      let gData: any = null;
      const g1 = String(match.guardian_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const g2 = String(match.guardian_sec_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const m = String(match.mother_run || '').replace(/[^0-9kK]/g, '').toLowerCase();
      const f = String(match.father_run || '').replace(/[^0-9kK]/g, '').toLowerCase();

      if (g1.includes(cleanDigits)) gData = { name: match.guardian_name, phone: match.guardian_phone, email: match.guardian_email, occupation: match.guardian_occupation, relation: match.guardian_relation };
      else if (g2.includes(cleanDigits)) gData = { name: match.guardian_sec_name, phone: match.guardian_sec_phone, email: match.guardian_sec_email, occupation: match.guardian_sec_occupation, relation: match.guardian_sec_relation };
      else if (m.includes(cleanDigits)) gData = { name: match.mother_name, phone: match.mother_phone, email: match.mother_email, occupation: match.mother_occupation, education: match.mother_education, relation: 'Madre' };
      else if (f.includes(cleanDigits)) gData = { name: match.father_name, phone: match.father_phone, email: match.father_email, occupation: match.father_occupation, education: match.father_education, relation: 'Padre' };

      if (gData && gData.name) {
        populateGuardianFields(gData, targetType);
        return;
      }
    }

    // 2. Consulta en tiempo real a la API backend
    try {
      const res = await fetch(`/api/apoderados/lookup?rut=${cleanDigits}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.match && data.match.name) {
          populateGuardianFields(data.match, targetType);
        }
      }
    } catch (_) {}
  };

  const openGuardianSearchModal = async (type: 'guardian' | 'guardian_sec' | 'mother' | 'father') => {
    setTargetGuardianType(type);
    setGuardianSearchQuery('');
    setShowGuardianSearchModal(true);
    setLoadingGuardians(true);

    try {
      const res = await fetch('/api/apoderados/list', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.guardians)) {
          setRegisteredGuardiansList(data.guardians);
        }
      }
    } catch (_) {
      const gMap = new Map<string, any>();
      allStudents.forEach((s: any) => {
        if (s.guardian_run) gMap.set(s.guardian_run, { run: s.guardian_run, name: s.guardian_name, phone: s.guardian_phone, email: s.guardian_email, occupation: s.guardian_occupation, relation: s.guardian_relation });
        if (s.guardian_sec_run) gMap.set(s.guardian_sec_run, { run: s.guardian_sec_run, name: s.guardian_sec_name, phone: s.guardian_sec_phone, email: s.guardian_sec_email, occupation: s.guardian_sec_occupation, relation: s.guardian_sec_relation });
        if (s.mother_run) gMap.set(s.mother_run, { run: s.mother_run, name: s.mother_name, phone: s.mother_phone, email: s.mother_email, occupation: s.mother_occupation, relation: 'Madre' });
        if (s.father_run) gMap.set(s.father_run, { run: s.father_run, name: s.father_name, phone: s.father_phone, email: s.father_email, occupation: s.father_occupation, relation: 'Padre' });
      });
      setRegisteredGuardiansList(Array.from(gMap.values()));
    } finally {
      setLoadingGuardians(false);
    }
  };

  const selectGuardianFromModal = (gData: any) => {
    populateGuardianFields(gData, targetGuardianType);
    setShowGuardianSearchModal(false);
  };

  const handleChange = (field: string, value: any) => {
    setFormData((prev: any) => {
      const updated = { ...prev, [field]: value };
      if (field === 'first_name' || field === 'paternal_surname' || field === 'maternal_surname') {
        const fn = field === 'first_name' ? value : (prev.first_name || '');
        const ps = field === 'paternal_surname' ? value : (prev.paternal_surname || '');
        const ms = field === 'maternal_surname' ? value : (prev.maternal_surname || '');
        const full = `${fn} ${ps} ${ms}`.trim();
        if (full) updated.full_name = full;
      }
      return updated;
    });

    if (field === 'guardian_run') handleGuardianRutLookup(value, 'guardian');
    if (field === 'guardian_sec_run') handleGuardianRutLookup(value, 'guardian_sec');
    if (field === 'mother_run') handleGuardianRutLookup(value, 'mother');
    if (field === 'father_run') handleGuardianRutLookup(value, 'father');
  };

  const handleSelectCourse = (newCourse: string) => {
    const meta = parseCourseMetadata(newCourse);
    const targetYear = Number(formData.anno || formData.academic_year || 2027);
    const assignedTeacher = resolveHomeroomTeacherForCourseYear(newCourse, targetYear, yearCoursesMeta, allStudents);

    const existingCourseStudents = allStudents.filter(
      (s: any) => getStudentYear(s) === targetYear && getStudentCourse(s) === newCourse
    );
    const nextList =
      existingCourseStudents.reduce((max: number, s: any) => {
        const n = Number(s.list_number || 0);
        return !isNaN(n) && n > max ? n : max;
      }, 0) + 1;

    setFormData((prev: any) => ({
      ...prev,
      level_name: meta.level_name || newCourse,
      desc_grado: meta.desc_grado || newCourse,
      letra_curso: meta.letra_curso || prev.letra_curso || 'A',
      cod_tipo_ensenanza: meta.cod_tipo_ensenanza ?? prev.cod_tipo_ensenanza,
      cod_grado: meta.cod_grado ?? prev.cod_grado,
      profesor_jefe: assignedTeacher || '',
      list_number: !prev.id ? nextList : prev.list_number
    }));
  };

  const handleLoadStudentFromPreviousYear = (sourceStudent: any, existingTarget?: any) => {
    if (existingTarget) {
      setFormData(buildInitialFormState(existingTarget, user));
      setReligionChoice(resolveReligionChoice(existingTarget?.religion));
      setHasSavedSession(true);
      setManualEnrollmentEdited(true);
      setShowPreviousSelector(false);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: `Cargada ficha existente ${formData.anno} de ${existingTarget.full_name}`,
        showConfirmButton: false,
        timer: 2400
      });
      return;
    }

    const targetYear = Number(formData.anno || formData.academic_year || 2027);
    const prepared = prepareStudentForYearEnrollment(sourceStudent, targetYear, allStudents, { targetYearCourses: yearCoursesMeta });
    setFormData(buildInitialFormState(prepared, user));
    setReligionChoice(resolveReligionChoice(prepared?.religion));
    setHasSavedSession(false);
    setManualEnrollmentEdited(false);
    setShowPreviousSelector(false);
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: `Datos ${sourceStudent.full_name} cargados para Matrícula ${targetYear} (${prepared.enrollment_number})`,
      showConfirmButton: false,
      timer: 2800
    });
  };

  const handleSave = async () => {
    if (readOnly) {
      Swal.fire('Solo Vista', 'Tu perfil solo tiene acceso de consulta e impresión en esta ficha.', 'info');
      return;
    }

    const targetYear = Number(formData.anno || formData.academic_year || 2027) || 2027;
    const resolvedFullName = (
      formData.full_name ||
      `${formData.paternal_surname || ''} ${formData.maternal_surname || ''} ${formData.first_name || ''}`
    ).trim();
    const resolvedRun = String(formData.run || '').trim();
    const cleanRunDigits = resolvedRun.replace(/[^0-9kK]/g, '');
    const selectedCourse = getStudentCourse(formData);

    const missingFields: string[] = [];
    if (!resolvedFullName || (!formData.first_name?.trim() && !formData.id)) {
      missingFields.push('Nombres y Apellidos del estudiante');
    }
    if (!cleanRunDigits || cleanRunDigits.length < 7) {
      missingFields.push('RUT / RUN válido del estudiante');
    }
    if (!selectedCourse || selectedCourse === 'Sin Curso') {
      missingFields.push(`Curso / Nivel para el año ${targetYear}`);
    }
    if (!cleanEnrollmentVal(formData.enrollment_number)) {
      missingFields.push(`N° de Matrícula (${targetYear}-XXX)`);
    }

    if (missingFields.length > 0) {
      setActiveTab('personal');
      Swal.fire({
        title: 'Complete la Información Requerida',
        html: `
          <div style="text-align:left; font-size:0.9rem; color:#334155;">
            <p style="margin-bottom:0.5rem;">Para guardar la matrícula ${targetYear}, complete los siguientes datos:</p>
            <ul style="margin:0; padding-left:1.25rem; color:#b91c1c; font-weight:600;">
              ${missingFields.map(f => `<li>${f}</li>`).join('')}
            </ul>
          </div>
        `,
        icon: 'warning',
        confirmButtonColor: '#4f46e5',
        confirmButtonText: 'Completar Datos'
      });
      return;
    }

    // Si es un estudiante nuevo sin apoderado titular, recordar completarlo antes de guardar
    if (!formData.id && !formData._isContinuityFromPreviousYear && (!formData.guardian_name?.trim() || !formData.guardian_run?.trim())) {
      const guardianPrompt = await Swal.fire({
        title: '¿Falta completar Apoderado Titular?',
        text: 'Es un estudiante nuevo y aún no tiene registrado Nombre o RUT del Apoderado Titular.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#4f46e5',
        cancelButtonColor: '#64748b',
        confirmButtonText: '🛡️ Completar Apoderado Titular',
        cancelButtonText: 'Guardar sin Apoderado'
      });
      if (guardianPrompt.isConfirmed) {
        setActiveTab('guardian_main');
        return;
      }
    }

    setSaving(true);
    try {
      const courseMeta = parseCourseMetadata(selectedCourse);
      const payload = {
        ...formData,
        anno: targetYear,
        academic_year: targetYear,
        full_name: resolvedFullName,
        desc_grado: courseMeta.desc_grado || formData.desc_grado || selectedCourse,
        level_name: courseMeta.level_name || selectedCourse,
        letra_curso: courseMeta.letra_curso || formData.letra_curso || 'A',
        cod_tipo_ensenanza: courseMeta.cod_tipo_ensenanza ?? formData.cod_tipo_ensenanza,
        cod_grado: courseMeta.cod_grado ?? formData.cod_grado,
        family_members: Number(formData.family_members ?? formData.family_count ?? 4),
        allergies_detail: formData.allergies_detail ?? formData.allergies ?? null,
        has_allergies: (formData.allergies_detail || formData.allergies) ? 1 : 0,
        is_priority: formData.is_priority ?? formData.sep_priority ?? 0,
        enrolled_by_name: formData.enrolled_by_name || user?.name || 'Administrador',
        enrolled_by_run: formData.enrolled_by_run || user?.run || '',
        enrolled_by_role: formData.enrolled_by_role || user?.role || 'Encargado de Matrícula',
        list_number: formData.list_number !== undefined && formData.list_number !== null && Number(formData.list_number) > 0
          ? Number(formData.list_number)
          : calculatedListNumber,
        enrollment_number: cleanEnrollmentVal(formData.enrollment_number),
        gender: formData.gender === 'OTRO' ? (formData.gender_custom || 'OTRO') : formData.gender,
        ethnicity: formData.ethnicity === 'Otro' ? (formData.ethnicity_custom || 'Otro') : formData.ethnicity,
        religion:
          religionChoice === 'Otro'
            ? (String(formData.religion || '').trim() || 'Otra')
            : religionChoice,
        has_religion:
          religionChoice === 'Ninguna'
            ? 0
            : (religionChoice === 'Otro' && !String(formData.religion || '').trim() ? 0 : 1)
      };

      const res = await fetch('/api/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al guardar');

      const savedStudent = { ...payload, ...(data.student || {}) };
      setFormData((prev: any) => ({
        ...prev,
        ...savedStudent,
        _originalRecordId: savedStudent.id || prev._originalRecordId,
        _originalRecordYear: targetYear
      }));
      setReligionChoice(resolveReligionChoice(savedStudent.religion));
      setHasSavedSession(true);
      setManualEnrollmentEdited(true);
      fetchStudentsRoster();
      onSave(savedStudent);

      const hasNextInQueue = Boolean(batchInfo?.onNextStudent);
      const result = await Swal.fire({
        title: '¡Matrícula Guardada con Éxito!',
        html: `
          <div style="text-align:center; font-size:0.92rem; color:#334155; line-height:1.55;">
            <p style="margin:0 0 0.5rem 0;">
              <strong>${savedStudent.full_name}</strong> quedó registrado en <strong>${getStudentCourse(savedStudent)}</strong> (Año ${targetYear}).
            </p>
            <div style="display:inline-block; background:#eef2ff; border:1px solid #c7d2fe; color:#3730a3; padding:0.35rem 0.85rem; border-radius:8px; font-weight:800; font-size:0.95rem; margin-bottom:0.65rem;">
              N° de Matrícula: ${savedStudent.enrollment_number} • N° Lista: #${savedStudent.list_number || calculatedListNumber}
            </div>
            <p style="margin:0.35rem 0 0 0; color:#475569;">
              Antes de cerrar, ¿desea imprimir la <strong>Ficha de Matrícula</strong> ahora?
            </p>
          </div>
        `,
        icon: 'success',
        showCancelButton: true,
        showDenyButton: hasNextInQueue,
        confirmButtonColor: '#4f46e5',
        denyButtonColor: '#059669',
        cancelButtonColor: '#64748b',
        confirmButtonText: '🖨️ Imprimir Ficha de Matrícula',
        denyButtonText: `➡️ Siguiente (${batchInfo ? batchInfo.current + 1 : 2}/${batchInfo?.total || ''})`,
        cancelButtonText: '✅ Cerrar Ventana'
      });

      if (result.isConfirmed) {
        setInternalPrintStudent(savedStudent);
      } else if (result.isDenied && batchInfo?.onNextStudent) {
        batchInfo.onNextStudent();
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        onClose();
      }
    } catch (err: any) {
      Swal.fire('Error', err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '1rem' }}>
      <div style={{ background: '#ffffff', borderRadius: '16px', width: '96vw', maxWidth: '1280px', maxHeight: '94vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
        
        {/* Encabezado de la Ventana Modal Distribuido */}
        <div style={{ background: '#4f46e5', color: '#ffffff', padding: '1.15rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                Ficha Institucional del Estudiante
              </h2>
              <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.65rem', borderRadius: '9999px', background: 'rgba(255,255,255,0.2)', color: '#ffffff', fontWeight: 800 }}>
                AÑO {formData.anno || 2027}
              </span>
              <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.65rem', borderRadius: '9999px', background: formData.is_retired ? '#ef4444' : '#10b981', color: '#ffffff', fontWeight: 700 }}>
                {formData.is_retired ? 'RETIRADO' : 'MATRICULADO / VIGENTE'}
              </span>
              {batchInfo && (
                <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.65rem', borderRadius: '9999px', background: '#fef3c7', color: '#92400e', fontWeight: 800 }}>
                  Cola: Estudiante {batchInfo.current} de {batchInfo.total}
                </span>
              )}
              {hasSavedSession && formData.enrollment_number && (
                <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.65rem', borderRadius: '9999px', background: '#dcfce7', color: '#166534', fontWeight: 800 }}>
                  ✅ Guardado ({formData.enrollment_number})
                </span>
              )}
              {readOnly && (
                <span style={{ fontSize: '0.75rem', padding: '0.2rem 0.65rem', borderRadius: '9999px', background: '#fef3c7', color: '#92400e', fontWeight: 800 }}>
                  👁️ MODO SOLO VISTA
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.9rem', fontWeight: 700, background: 'rgba(255,255,255,0.18)', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                👤 {formData.full_name || 'Nuevo Alumno'}
              </span>
              <span style={{ fontSize: '0.85rem', opacity: 0.95 }}>🆔 RUT: <strong>{formData.run || 'Sin registro'}</strong></span>
              <span style={{ fontSize: '0.85rem', opacity: 0.95 }}>🏫 Curso: <strong>{getStudentCourse(formData)}</strong></span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setChecklistMode(formData.is_retired ? 'retiro' : 'matricula');
                setShowChecklistModal(true);
              }}
              className="btn"
              style={{
                background: '#f8fafc',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: '0.35rem 0.75rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer'
              }}
              title="Abrir verificación documental de Retiro o Matrícula"
            >
              <ClipboardList size={13} color="#4f46e5" /> Checklist Documental
            </button>

            {!readOnly && (formData.is_retired ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setChecklistMode('retiro');
                    setShowChecklistModal(true);
                  }}
                  className="btn"
                  style={{ background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}
                  title="Ver o imprimir documentos entregados en el retiro"
                >
                  🚪 Doc. Retiro
                </button>
                <button
                  onClick={() => {
                    setFormData((prev: any) => ({ ...prev, is_retired: false }));
                    Swal.fire('Reincorporado', 'Estudiante reincorporado correctamente', 'success');
                  }}
                  className="btn"
                  style={{ background: '#dcfce7', color: '#15803d', border: 'none', padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}
                >
                  🔄 Reincorporar
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  Swal.fire({
                    title: '¿Retirar Estudiante?',
                    text: 'Ingrese motivo o fecha de retiro del alumno:',
                    input: 'text',
                    inputPlaceholder: 'Ej: Traslado a otro establecimiento / Retiro voluntario',
                    showCancelButton: true,
                    confirmButtonColor: '#ef4444',
                    confirmButtonText: 'Confirmar Retiro',
                    cancelButtonText: 'Cancelar'
                  }).then((res) => {
                    if (res.isConfirmed) {
                      setFormData((prev: any) => ({ ...prev, is_retired: true, retirement_reason: res.value }));
                      Swal.fire({
                        title: 'Estudiante Retirado',
                        text: '¿Deseas abrir el Checklist Oficial de Retiro para registrar los documentos que se lleva el apoderado?',
                        icon: 'question',
                        showCancelButton: true,
                        confirmButtonText: 'Sí, abrir Checklist',
                        cancelButtonText: 'Más tarde',
                        confirmButtonColor: '#4f46e5'
                      }).then(subRes => {
                        if (subRes.isConfirmed) {
                          setChecklistMode('retiro');
                          setShowChecklistModal(true);
                        }
                      });
                    }
                  });
                }}
                className="btn"
                style={{ background: '#fee2e2', color: '#be123c', border: 'none', padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}
              >
                ⚠️ Retirar Estudiante
              </button>
            ))}

            {!readOnly && (
              <button
                onClick={() => {
                  const courseOptions: Record<string, string> = {};
                  coursesList.forEach(c => {
                    courseOptions[c] = c;
                  });
                  Swal.fire({
                    title: 'Cambiar de Curso',
                    input: 'select',
                    inputOptions: courseOptions,
                    inputValue: getStudentCourse(formData),
                    showCancelButton: true,
                    confirmButtonText: 'Cambiar Curso',
                    cancelButtonText: 'Cancelar'
                  }).then((res) => {
                    if (res.isConfirmed && res.value) {
                      handleSelectCourse(res.value);
                      Swal.fire('Cambiado', `Curso cambiado a ${res.value}`, 'success');
                    }
                  });
                }}
                className="btn"
                style={{ background: '#e0e7ff', color: '#3730a3', border: 'none', padding: '0.35rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}
              >
                🔀 Cambiar de Curso
              </button>
            )}

            <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}>
              <X size={24} />
            </button>
          </div>
        </div>

        {/* Pestañas de Navegación FIDE/MINEDUC Alineadas en 1 Sola Fila Limpia */}
        <div style={{ display: 'flex', background: '#f1f5f9', borderBottom: '1px solid #cbd5e1', padding: '0.5rem 1.25rem 0 1.25rem', gap: '0.5rem', flexWrap: 'nowrap', overflowX: 'auto', whiteSpace: 'nowrap' }}>
          <button
            onClick={() => setActiveTab('personal')}
            style={{ padding: '0.65rem 1.1rem', border: 'none', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', background: activeTab === 'personal' ? '#ffffff' : 'transparent', color: activeTab === 'personal' ? '#4f46e5' : '#475569', boxShadow: activeTab === 'personal' ? '0 -2px 5px rgba(0,0,0,0.04)' : 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <User size={16} /> Datos Personales
          </button>
          <button
            onClick={() => setActiveTab('guardian_main')}
            style={{ padding: '0.65rem 1.1rem', border: 'none', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', background: activeTab === 'guardian_main' ? '#ffffff' : 'transparent', color: activeTab === 'guardian_main' ? '#4f46e5' : '#475569', boxShadow: activeTab === 'guardian_main' ? '0 -2px 5px rgba(0,0,0,0.04)' : 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Shield size={16} /> Apoderado Titular
          </button>
          <button
            onClick={() => setActiveTab('guardian_secondary')}
            style={{ padding: '0.65rem 1.1rem', border: 'none', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', background: activeTab === 'guardian_secondary' ? '#ffffff' : 'transparent', color: activeTab === 'guardian_secondary' ? '#4f46e5' : '#475569', boxShadow: activeTab === 'guardian_secondary' ? '0 -2px 5px rgba(0,0,0,0.04)' : 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Shield size={16} /> Apoderado Suplente
          </button>
          <button
            onClick={() => setActiveTab('parents_family')}
            style={{ padding: '0.65rem 1.1rem', border: 'none', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', background: activeTab === 'parents_family' ? '#ffffff' : 'transparent', color: activeTab === 'parents_family' ? '#4f46e5' : '#475569', boxShadow: activeTab === 'parents_family' ? '0 -2px 5px rgba(0,0,0,0.04)' : 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Users size={16} /> Padres y Familia
          </button>
          <button
            onClick={() => setActiveTab('health_sep')}
            style={{ padding: '0.65rem 1.1rem', border: 'none', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', background: activeTab === 'health_sep' ? '#ffffff' : 'transparent', color: activeTab === 'health_sep' ? '#4f46e5' : '#475569', boxShadow: activeTab === 'health_sep' ? '0 -2px 5px rgba(0,0,0,0.04)' : 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Heart size={16} /> Salud y PIE / SEP
          </button>
        </div>

        {/* Cuerpo del Formulario */}
        <div style={{ flex: 1, padding: '1.5rem', overflowY: 'auto' }}>
          <fieldset disabled={readOnly} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
          
          {/* SECCIÓN 1: DATOS PERSONALES DEL ESTUDIANTE */}
          {activeTab === 'personal' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

              {/* BANNER DE ORIGEN / SELECCIÓN PARA MATRÍCULA NUEVA O CONTINUIDAD */}
              {!readOnly && !formData.id && (
                formData._isContinuityFromPreviousYear ? (
                  <div style={{
                    background: 'linear-gradient(90deg, #eef2ff 0%, #f0fdf4 100%)',
                    border: '1.5px solid #818cf8',
                    borderRadius: '12px',
                    padding: '0.95rem 1.25rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.85rem'
                  }}>
                    <div>
                      <div style={{ fontWeight: 800, color: '#312e81', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        🔄 Continuidad Escolar {formData._previousYear} ➔ {formData.anno}
                        <span style={{ background: '#4f46e5', color: '#ffffff', fontSize: '0.73rem', padding: '0.15rem 0.55rem', borderRadius: '6px' }}>
                          Matrícula {formData.anno}: {formData.enrollment_number || '...'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '0.25rem' }}>
                        Datos cargados desde <strong>{formData._previousYear}</strong> (Curso anterior: <strong>{formData._previousCourse}</strong>). Actualiza domicilio, teléfonos, apoderados y confirma el curso {formData.anno} antes de guardar.
                      </div>
                      {formData._is2doMedioBranchChoice && (
                        <div style={{ fontSize: '0.78rem', color: '#b45309', fontWeight: 800, marginTop: '0.25rem' }}>
                          ⚠️ Viene de 2° Medio: verifica abajo si corresponde a 3° Medio Industrial (Mecánica) o 3° Medio Técnico Niños (Párvulos).
                        </div>
                      )}
                      {formData._isGraduatingPreviousYear && (
                        <div style={{ fontSize: '0.78rem', color: '#be123c', fontWeight: 800, marginTop: '0.25rem' }}>
                          🎓 El estudiante cursó 4° Medio el año {formData._previousYear}. Matricular en {formData.anno} únicamente si corresponde a repitencia.
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPreviousSelector(true)}
                      style={{
                        background: '#ffffff',
                        color: '#4338ca',
                        border: '1.5px solid #6366f1',
                        borderRadius: '8px',
                        padding: '0.5rem 0.9rem',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem'
                      }}
                    >
                      <Search size={15} /> Cambiar Alumno del {Number(formData.anno || 2027) - 1}
                    </button>
                  </div>
                ) : (
                  <div style={{
                    background: 'linear-gradient(90deg, #ecfdf5 0%, #eff6ff 100%)',
                    border: '1.5px solid #6ee7b7',
                    borderRadius: '12px',
                    padding: '0.95rem 1.25rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.85rem'
                  }}>
                    <div>
                      <div style={{ fontWeight: 800, color: '#065f46', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <Sparkles size={16} color="#059669" /> Matrícula {formData.anno || 2027} — Correlativo Inicial: {formData.enrollment_number || `${formData.anno || 2027}-001`}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '0.2rem' }}>
                        Si el estudiante estuvo matriculado en <strong>{Number(formData.anno || 2027) - 1}</strong>, puedes seleccionarlo de la lista para cargar y actualizar sus datos. Si es <strong>estudiante nuevo</strong>, completa los campos requeridos (*).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPreviousSelector(true)}
                      style={{
                        background: '#4f46e5',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '9px',
                        padding: '0.55rem 1rem',
                        fontWeight: 800,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        boxShadow: '0 4px 10px rgba(79, 70, 229, 0.2)'
                      }}
                    >
                      <Users size={16} /> Seleccionar Estudiante de Nómina {Number(formData.anno || 2027) - 1}
                    </button>
                  </div>
                )
              )}

              {/* TARJETA 1: IDENTIFICACIÓN Y NOMBRES DESGLOSADOS */}
              <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem', marginBottom: '1rem' }}>
                  <h4 style={{ color: '#4f46e5', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    👤 Nombres y Apellidos Desglosados del Estudiante
                  </h4>
                  <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                    Información oficial de filiación del alumno según Cédula de Identidad o Certificado de Nacimiento MINEDUC
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem 1.5rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Nombres del Alumno(a) <span style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      type="text"
                      value={formData.first_name || ''}
                      onChange={e => handleChange('first_name', e.target.value)}
                      placeholder="Ej: Juan Esteban"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Apellido Paterno <span style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      type="text"
                      value={formData.paternal_surname || ''}
                      onChange={e => handleChange('paternal_surname', e.target.value)}
                      placeholder="Ej: Pérez"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Apellido Materno</label>
                    <input
                      type="text"
                      value={formData.maternal_surname || ''}
                      onChange={e => handleChange('maternal_surname', e.target.value)}
                      placeholder="Ej: González"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#475569', marginBottom: '0.4rem' }}>Nombre Completo Unificado (Fide / Mineduc)</label>
                  <input
                    type="text"
                    value={formData.full_name || ''}
                    onChange={e => handleChange('full_name', e.target.value)}
                    style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, color: '#1e293b', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* TARJETA 2: CÉDULA & DATOS DEMOGRÁFICOS Y PUEBLOS ORIGINARIOS */}
              <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem', marginBottom: '1.25rem' }}>
                  <h4 style={{ color: '#0f172a', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🆔 Cédula, Demografía & Pueblo Originario
                  </h4>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.25rem 1.25rem', marginBottom: '1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>RUT Alumno <span style={{ color: '#dc2626' }}>*</span></label>
                    <input
                      type="text"
                      value={formData.run || ''}
                      onChange={e => handleChange('run', formatRut(e.target.value))}
                      placeholder="12.345.678-9"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#4f46e5', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#4338ca', margin: 0 }}>N° de Matrícula (Automático) <span style={{ color: '#dc2626' }}>*</span></label>
                      <span
                        title="Correlativo automático secuencial asignado por fecha y hora al guardar"
                        style={{
                          background: '#e0e7ff',
                          color: '#3730a3',
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          borderRadius: '5px',
                          padding: '1px 6px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}
                      >
                        {!readOnly && !formData.id && (
                          <RefreshCw
                            size={10}
                            onClick={() => {
                              const y = Number(formData.anno || formData.academic_year || 2027);
                              const autoNum = getNextEnrollmentNumberForYear(allStudents, y);
                              setManualEnrollmentEdited(false);
                              setFormData((prev: any) => ({ ...prev, enrollment_number: autoNum, numero_matricula: autoNum }));
                            }}
                            style={{ cursor: 'pointer' }}
                          />
                        )}
                        Automático
                      </span>
                    </div>
                    <input
                      type="text"
                      readOnly
                      value={formData.enrollment_number || ''}
                      placeholder={`${formData.anno || 2027}-001`}
                      title="Asignado automáticamente por orden cronológico de matrícula (solo lectura)"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '2px solid #818cf8', fontWeight: 800, color: '#312e81', fontSize: '0.85rem', background: '#eef2ff', boxSizing: 'border-box', cursor: 'not-allowed' }}
                    />
                    <div style={{ marginTop: '0.25rem', fontSize: '0.68rem', color: '#4f46e5', fontWeight: 600 }}>
                      {formData.id
                        ? 'Folio oficial bloqueado para mantener el correlativo histórico.'
                        : 'Se confirmará el correlativo definitivo por orden de llegada al guardar.'}
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>N° de Lista en Libro ({formData.anno || 2027})</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.list_number !== undefined && formData.list_number !== null && Number(formData.list_number) > 0 ? formData.list_number : calculatedListNumber}
                      onChange={e => handleChange('list_number', parseInt(e.target.value, 10) || 1)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0284c7', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Fecha de Nacimiento</label>
                    <input
                      type="date"
                      value={formatDateForInput(formData.birth_date)}
                      onChange={e => handleChange('birth_date', e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                    <div style={{ marginTop: '0.4rem', fontSize: '0.85rem', color: '#2563eb', fontWeight: 700 }}>
                      🎂 Edad: {calculateExactAge(formData.birth_date)}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1.5rem', marginBottom: '1.25rem' }}>
                  {/* SEXO / GÉNERO */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Sexo</label>
                    <select
                      value={String(formData.gender || 'M').toUpperCase() === 'FEMENINO' ? 'F' : (String(formData.gender || 'M').toUpperCase() === 'MASCULINO' ? 'M' : String(formData.gender || 'M').toUpperCase())}
                      onChange={e => handleChange('gender', e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    >
                      <option value="M">Masculino</option>
                      <option value="F">Femenino</option>
                      <option value="OTRO">Otro (Especificar)</option>
                    </select>
                    {formData.gender === 'OTRO' && (
                      <input
                        type="text"
                        value={formData.gender_custom || ''}
                        onChange={e => handleChange('gender_custom', e.target.value)}
                        placeholder="Ingresar género manualmente..."
                        style={{ width: '100%', marginTop: '0.4rem', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    )}
                  </div>

                  {/* ETNIA / PUEBLO ORIGINARIO */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Etnia / Pueblo Originario</label>
                    <select
                      value={formData.ethnicity || 'Ninguno'}
                      onChange={e => handleChange('ethnicity', e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    >
                      <option value="Ninguno">No pertenece a pueblo originario</option>
                      <option value="Mapuche">Mapuche</option>
                      <option value="Aymara">Aymara</option>
                      <option value="Rapa Nui">Rapa Nui (Pascuense)</option>
                      <option value="Atacameño">Atacameño (Likan Antai)</option>
                      <option value="Quechua">Quechua</option>
                      <option value="Colla">Colla</option>
                      <option value="Diaguita">Diaguita</option>
                      <option value="Kawésqar">Kawésqar</option>
                      <option value="Yagán">Yagán (Yámana)</option>
                      <option value="Chango">Chango</option>
                      <option value="Otro">Otro (Especificar)</option>
                    </select>
                    {formData.ethnicity === 'Otro' && (
                      <input
                        type="text"
                        value={formData.ethnicity_custom || ''}
                        onChange={e => handleChange('ethnicity_custom', e.target.value)}
                        placeholder="Ingresar pueblo originario..."
                        style={{ width: '100%', marginTop: '0.4rem', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    )}
                  </div>

                  {/* NACIONALIDAD */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Nacionalidad</label>
                    <input
                      type="text"
                      value={formData.nationality || 'Chilena'}
                      onChange={e => handleChange('nationality', e.target.value)}
                      placeholder="Chilena, Venezolana, etc."
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1.5rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Estado Civil</label>
                    <input
                      type="text"
                      value={formData.marital_status || 'Soltero/a'}
                      onChange={e => handleChange('marital_status', e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Religión / Creencia</label>
                    <select
                      value={religionChoice}
                      onChange={e => {
                        const chosen = e.target.value as 'Ninguna' | 'Católica' | 'Evangélica' | 'Otro';
                        setReligionChoice(chosen);
                        if (chosen === 'Otro') {
                          setFormData((prev: any) => ({
                            ...prev,
                            religion: resolveReligionChoice(prev.religion) === 'Otro' ? (prev.religion || '') : '',
                            has_religion: 1
                          }));
                        } else {
                          setFormData((prev: any) => ({
                            ...prev,
                            religion: chosen,
                            has_religion: chosen === 'Ninguna' ? 0 : 1
                          }));
                        }
                      }}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box' }}
                    >
                      <option value="Ninguna">Ninguna / No profesa</option>
                      <option value="Católica">Católica</option>
                      <option value="Evangélica">Evangélica</option>
                      <option value="Otro">Otro (Especificar religión)</option>
                    </select>
                    {religionChoice === 'Otro' && (
                      <input
                        type="text"
                        value={formData.religion || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setFormData((prev: any) => ({
                            ...prev,
                            religion: val,
                            has_religion: val.trim() ? 1 : 0
                          }));
                        }}
                        placeholder="Escriba la religión o creencia..."
                        autoFocus
                        style={{ width: '100%', marginTop: '0.4rem', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #6366f1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    )}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Previsión de Salud</label>
                    <select
                      value={formData.health_system || 'Fonasa A'}
                      onChange={e => handleChange('health_system', e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    >
                      <option value="Fonasa A">Fonasa A</option>
                      <option value="Fonasa B">Fonasa B</option>
                      <option value="Fonasa C">Fonasa C</option>
                      <option value="Fonasa D">Fonasa D</option>
                      <option value="Isapre">Isapre</option>
                      <option value="Ninguna">Ninguna / Particular</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* TARJETA: FUNCIONARIO RESPONSABLE DE MATRÍCULA & PERÍODO LECTIVO */}
              <div style={{ background: '#ffffff', border: '1.5px solid #c7d2fe', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(79, 70, 229, 0.05)' }}>
                <div style={{ borderBottom: '1px solid #e0e7ff', paddingBottom: '0.6rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h4 style={{ color: '#3730a3', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      ✍️ Funcionario que Matricula & Período Lectivo (Ficha Oficial)
                    </h4>
                    <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                      Datos del funcionario que realiza o registra la matrícula. Saldrán impresos en la Ficha Oficial FIDE para saber a quién consultar si falta documentación.
                    </p>
                  </div>
                  {user && (
                    <span style={{ fontSize: '0.74rem', background: '#e0e7ff', color: '#3730a3', padding: '0.25rem 0.65rem', borderRadius: '6px', fontWeight: 700 }}>
                      Sesión Activa: {user.name} ({user.role})
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.25rem 1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', marginBottom: '0.4rem' }}>Año Lectivo Matrícula</label>
                    <select
                      value={formData.anno || 2027}
                      onChange={e => {
                        const newYear = parseInt(e.target.value, 10) || 2027;
                        const origId = formData._originalRecordId;
                        const origYear = formData._originalRecordYear;
                        if (origId && origYear && (newYear !== origYear || formData.id !== origId)) {
                          const curRunKey = String(formData.run || '').replace(/[^0-9kK]/g, '').toLowerCase();
                          const existingTarget = curRunKey
                            ? allStudents.find((s: any) => String(s.run || '').replace(/[^0-9kK]/g, '').toLowerCase() === curRunKey && getStudentYear(s) === newYear)
                            : null;
                          if (existingTarget) {
                            const targetState = buildInitialFormState(existingTarget, user);
                            setFormData({
                              ...targetState,
                              _originalRecordId: origId,
                              _originalRecordYear: origYear,
                              _switchedFromYear: newYear !== origYear ? origYear : undefined
                            });
                            setReligionChoice(resolveReligionChoice(existingTarget.religion));
                            setManualEnrollmentEdited(Boolean(existingTarget.enrollment_number));
                            return;
                          }
                          if (newYear !== origYear) {
                            const prepared = prepareStudentForYearEnrollment(formData, newYear, allStudents, { targetYearCourses: [] });
                            setFormData({
                              ...prepared,
                              _originalRecordId: origId,
                              _originalRecordYear: origYear,
                              _switchedFromYear: origYear
                            });
                            setManualEnrollmentEdited(false);
                            return;
                          }
                        }
                        setFormData((prev: any) => {
                          const next: any = { ...prev, anno: newYear, academic_year: newYear };
                          if (!prev.id && !manualEnrollmentEdited) {
                            const autoNum = getNextEnrollmentNumberForYear(allStudents, newYear);
                            next.enrollment_number = autoNum;
                            next.numero_matricula = autoNum;
                          }
                          return next;
                        });
                      }}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '2px solid #6366f1', fontWeight: 800, color: '#312e81', fontSize: '0.85rem', background: '#f5f3ff', boxSizing: 'border-box' }}
                    >
                      <option value={2026}>Año Escolar 2026</option>
                      <option value={2027}>Año Escolar 2027 (Próximo Año)</option>
                      <option value={2028}>Año Escolar 2028</option>
                      <option value={2029}>Año Escolar 2029</option>
                      <option value={2030}>Año Escolar 2030</option>
                    </select>
                    {formData._switchedFromYear && formData._switchedFromYear !== (formData.anno || 2027) && (
                      <div style={{ marginTop: '0.35rem', fontSize: '0.7rem', fontWeight: 700, color: '#4338ca', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '0.25rem 0.45rem', lineHeight: 1.3 }}>
                        Matrícula independiente {formData.anno}: el registro histórico {formData._switchedFromYear} permanece intacto.
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Nombre y Apellidos Funcionario</label>
                    <input
                      type="text"
                      value={formData.enrolled_by_name || ''}
                      onChange={e => handleChange('enrolled_by_name', e.target.value)}
                      placeholder="Nombre y Apellidos del funcionario"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem', boxSizing: 'border-box', color: '#0f172a' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>RUT Funcionario</label>
                    <input
                      type="text"
                      value={formData.enrolled_by_run || ''}
                      onChange={e => handleChange('enrolled_by_run', formatRut(e.target.value))}
                      placeholder="12.345.678-9"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem', boxSizing: 'border-box', color: '#4f46e5' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Cargo / Función</label>
                    <input
                      type="text"
                      value={formData.enrolled_by_role || ''}
                      onChange={e => handleChange('enrolled_by_role', e.target.value)}
                      placeholder="Ej: Encargado de Matrícula / Administrativo"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.85rem', boxSizing: 'border-box', color: '#334155' }}
                    />
                  </div>
                </div>
              </div>

              {/* TARJETA 3: ASIGNACIÓN ACADÉMICA Y CONTACTO HOGAR */}
              <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem', marginBottom: '1.25rem' }}>
                  <h4 style={{ color: '#0f172a', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🏫 Asignación Escolar, Domicilio & Contacto del Estudiante
                  </h4>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1.5rem', marginBottom: '1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Curso / Nivel <span style={{ color: '#dc2626' }}>*</span></label>
                    <select
                      value={getStudentCourse(formData) === 'Sin Curso' ? '' : getStudentCourse(formData)}
                      onChange={e => handleSelectCourse(e.target.value)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem', boxSizing: 'border-box', background: '#ffffff', color: '#1e1b4b' }}
                    >
                      <option value="">-- Seleccionar Curso --</option>
                      {coursesList.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Profesor Jefe Asignado</label>
                    {(() => {
                      const resolvedPj =
                        (formData.profesor_jefe && formData.profesor_jefe !== 'Sin Asignar' ? formData.profesor_jefe : '') ||
                        resolveHomeroomTeacherForCourseYear(getStudentCourse(formData), activeTargetYear, yearCoursesMeta, allStudents);
                      return (
                        <select
                          value={resolvedPj}
                          onChange={e => handleChange('profesor_jefe', e.target.value)}
                          style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box', background: '#ffffff', color: '#1e1b4b', fontWeight: 700 }}
                        >
                          <option value="">-- Seleccionar Profesor Jefe --</option>
                          {resolvedPj && !teachersList.some(t => t.name === resolvedPj) && (
                            <option key="fallback-pj" value={resolvedPj}>{resolvedPj}</option>
                          )}
                          {teachersList.map(t => (
                            <option key={t.id || t.name} value={t.name}>{t.name} ({t.role})</option>
                          ))}
                        </select>
                      );
                    })()}
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Fecha de Matrícula / Ingreso</label>
                    <input
                      type="date"
                      value={formatDateForInput(formData.incorporation_date || formData.enrollment_date)}
                      onChange={e => {
                        handleChange('incorporation_date', e.target.value);
                        handleChange('enrollment_date', e.target.value);
                      }}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '1.25rem 1.5rem', marginBottom: '1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Dirección / Domicilio</label>
                    <input
                      type="text"
                      value={formData.address || ''}
                      onChange={e => handleChange('address', e.target.value)}
                      placeholder="Ej: Campanario S/N, Parcela 4..."
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Comuna</label>
                    <input
                      type="text"
                      value={formData.commune || ''}
                      onChange={e => handleChange('commune', e.target.value)}
                      placeholder="Ej: Yungay"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Región</label>
                    <input
                      type="text"
                      value={formData.region || ''}
                      onChange={e => handleChange('region', e.target.value)}
                      placeholder="Región de Ñuble"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1.2fr 0.9fr', gap: '1.25rem 1.25rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Colegio / Jardín de Procedencia</label>
                    <input
                      type="text"
                      value={formData.previous_school || ''}
                      onChange={e => handleChange('previous_school', e.target.value)}
                      placeholder="Ej: Escuela Campanario / Mismo Liceo"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Teléfono Estudiante</label>
                    <input
                      type="text"
                      value={formData.phone || formData.mobile_phone || ''}
                      onFocus={e => { if (!e.target.value) handleChange('phone', '+56'); }}
                      onChange={e => {
                        const fmt = formatPhone(e.target.value);
                        handleChange('phone', fmt);
                        handleChange('mobile_phone', fmt);
                      }}
                      placeholder="+56912345678"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Correo Estudiante</label>
                    <input
                      type="email"
                      value={formData.email || ''}
                      onChange={e => handleChange('email', e.target.value)}
                      placeholder="estudiante@correo.cl"
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>Situación Escolar</label>
                    <select
                      value={formData.is_repeater ? '1' : '0'}
                      onChange={e => handleChange('is_repeater', e.target.value === '1' ? 1 : 0)}
                      style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem', boxSizing: 'border-box', color: formData.is_repeater ? '#b45309' : '#166534' }}
                    >
                      <option value="0">Regular / Promovido</option>
                      <option value="1">Repitente</option>
                    </select>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* SECCIÓN 2: APODERADO TITULAR */}
          {activeTab === 'guardian_main' && (
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
              <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem', marginBottom: '1.25rem' }}>
                <h4 style={{ color: '#4f46e5', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  🛡️ Información del Apoderado Titular (Primer Responsable)
                </h4>
                <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                  Persona responsable directa matriculante ante el establecimiento y firma de documentos oficiales
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem 1.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>RUT Apoderado Titular</label>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <input type="text" value={formData.guardian_run || ''} onChange={e => handleChange('guardian_run', formatRut(e.target.value))} placeholder="12.345.678-9" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#4f46e5', fontSize: '0.85rem' }} />
                    <button
                      type="button"
                      onClick={() => openGuardianSearchModal('guardian')}
                      title="Buscar y seleccionar apoderado registrado"
                      style={{ padding: '0.6rem 0.75rem', background: '#4f46e5', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Search size={16} />
                    </button>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nombre Completo Apoderado Titular</label>
                  <input type="text" value={formData.guardian_name || ''} onChange={e => handleChange('guardian_name', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Parentesco / Vínculo</label>
                  <input type="text" value={formData.guardian_relation || ''} onChange={e => handleChange('guardian_relation', e.target.value)} placeholder="Madre / Padre / Tutor Legal" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Teléfono Contacto Directo</label>
                  <input type="text" value={formData.guardian_phone || ''} onFocus={e => { if (!e.target.value) handleChange('guardian_phone', '+56'); }} onChange={e => handleChange('guardian_phone', formatPhone(e.target.value))} placeholder="+56912345678" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Correo Electrónico</label>
                  <input type="email" value={formData.guardian_email || ''} onChange={e => handleChange('guardian_email', e.target.value)} placeholder="apoderado@correo.cl" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Ocupación / Profesión</label>
                  <input type="text" value={formData.guardian_occupation || ''} onChange={e => handleChange('guardian_occupation', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', margin: 0 }}>Dirección Apoderado Titular</label>
                    {!readOnly && formData.address && (
                      <button
                        type="button"
                        onClick={() => handleChange('guardian_address', formData.address)}
                        style={{
                          border: 'none',
                          background: '#e0e7ff',
                          color: '#3730a3',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          borderRadius: '5px',
                          padding: '2px 7px',
                          cursor: 'pointer'
                        }}
                      >
                        📋 Copiar domicilio alumno
                      </button>
                    )}
                  </div>
                  <input type="text" value={formData.guardian_address || ''} onChange={e => handleChange('guardian_address', e.target.value)} placeholder="Misma del estudiante o especificar..." style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nivel Educacional Apoderado</label>
                  <input type="text" value={formData.guardian_education || ''} onChange={e => handleChange('guardian_education', e.target.value)} placeholder="Ej: Media Completa / Técnico / Superior" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN 3: APODERADO SUPLENTE */}
          {activeTab === 'guardian_secondary' && (
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
              <div style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '0.6rem', marginBottom: '1.25rem' }}>
                <h4 style={{ color: '#4f46e5', margin: 0, fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  🛡️ Registro de Apoderado Suplente (Segundo Responsable)
                </h4>
                <p style={{ color: '#64748b', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                  Persona autorizada institucionalmente en caso de emergencia o ausencia del apoderado titular
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem 1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>RUT Apoderado Suplente</label>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <input type="text" value={formData.guardian_sec_run || ''} onChange={e => handleChange('guardian_sec_run', formatRut(e.target.value))} placeholder="12.345.678-9" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#4f46e5', fontSize: '0.85rem' }} />
                    <button
                      type="button"
                      onClick={() => openGuardianSearchModal('guardian_sec')}
                      title="Buscar y seleccionar apoderado registrado"
                      style={{ padding: '0.6rem 0.75rem', background: '#4f46e5', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Search size={16} />
                    </button>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nombre Completo Apoderado Suplente</label>
                  <input type="text" value={formData.guardian_sec_name || ''} onChange={e => handleChange('guardian_sec_name', e.target.value)} placeholder="Nombre y Apellidos" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Parentesco / Vínculo</label>
                  <select value={formData.guardian_sec_relation || 'Abuelo/a'} onChange={e => handleChange('guardian_sec_relation', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '0.85rem' }}>
                    <option value="Abuelo/a">Abuelo / Abuela</option>
                    <option value="Tío/a">Tío / Tía</option>
                    <option value="Hermano/a">Hermano / Hermana Mayor</option>
                    <option value="Padre/Madre">Padre / Madre</option>
                    <option value="Tutor Legal">Tutor Legal</option>
                    <option value="Otro">Otro Familiar</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Teléfono de Contacto Directo</label>
                  <input type="text" value={formData.guardian_sec_phone || ''} onFocus={e => { if (!e.target.value) handleChange('guardian_sec_phone', '+56'); }} onChange={e => handleChange('guardian_sec_phone', formatPhone(e.target.value))} placeholder="+56912345678" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Correo Electrónico</label>
                  <input type="email" value={formData.guardian_sec_email || ''} onChange={e => handleChange('guardian_sec_email', e.target.value)} placeholder="suplente@correo.cl" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Ocupación / Profesión</label>
                  <input type="text" value={formData.guardian_sec_occupation || ''} onChange={e => handleChange('guardian_sec_occupation', e.target.value)} placeholder="Ej: Comerciante / Técnico" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN 4: PADRES Y FAMILIA (PADRE, MADRE U OTRO TUTOR) */}
          {activeTab === 'parents_family' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* SUB-SECCIÓN MADRE */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#0f172a', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  👩 Datos Biológicos o Legales de la Madre
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nombre Completo Madre</label>
                    <input type="text" value={formData.mother_name || ''} onChange={e => handleChange('mother_name', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>RUT Madre</label>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <input type="text" value={formData.mother_run || ''} onChange={e => handleChange('mother_run', formatRut(e.target.value))} placeholder="12.345.678-9" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem' }} />
                      <button
                        type="button"
                        onClick={() => openGuardianSearchModal('mother')}
                        title="Buscar y seleccionar apoderada (madre) registrada"
                        style={{ padding: '0.6rem 0.75rem', background: '#4f46e5', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Search size={16} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Teléfono Madre</label>
                    <input type="text" value={formData.mother_phone || ''} onFocus={e => { if (!e.target.value) handleChange('mother_phone', '+56'); }} onChange={e => handleChange('mother_phone', formatPhone(e.target.value))} placeholder="+56912345678" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Email Madre</label>
                    <input type="email" value={formData.mother_email || ''} onChange={e => handleChange('mother_email', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nivel Educacional</label>
                    <input type="text" value={formData.mother_education || ''} onChange={e => handleChange('mother_education', e.target.value)} placeholder="Ej: Media Completa / Superior" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Ocupación / Empleo</label>
                    <input type="text" value={formData.mother_occupation || ''} onChange={e => handleChange('mother_occupation', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                </div>
              </div>

              {/* SUB-SECCIÓN PADRE */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#0f172a', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  👨 Datos Biológicos o Legales del Padre
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nombre Completo Padre</label>
                    <input type="text" value={formData.father_name || ''} onChange={e => handleChange('father_name', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>RUT Padre</label>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      <input type="text" value={formData.father_run || ''} onChange={e => handleChange('father_run', formatRut(e.target.value))} placeholder="12.345.678-9" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem' }} />
                      <button
                        type="button"
                        onClick={() => openGuardianSearchModal('father')}
                        title="Buscar y seleccionar apoderado (padre) registrado"
                        style={{ padding: '0.6rem 0.75rem', background: '#4f46e5', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Search size={16} />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Teléfono Padre</label>
                    <input type="text" value={formData.father_phone || ''} onFocus={e => { if (!e.target.value) handleChange('father_phone', '+56'); }} onChange={e => handleChange('father_phone', formatPhone(e.target.value))} placeholder="+56912345678" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Email Padre</label>
                    <input type="email" value={formData.father_email || ''} onChange={e => handleChange('father_email', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Nivel Educacional</label>
                    <input type="text" value={formData.father_education || ''} onChange={e => handleChange('father_education', e.target.value)} placeholder="Ej: Media Completa / Universitario" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Ocupación / Empleo</label>
                    <input type="text" value={formData.father_occupation || ''} onChange={e => handleChange('father_occupation', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }} />
                  </div>
                </div>
              </div>

              {/* SUB-SECCIÓN INFORMACIÓN DEL HOGAR Y OTROS TUTORES */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#3730a3', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  🏠 Convivencia Familiar & Tutores Legales
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', marginBottom: '0.35rem' }}>Alumno Vive Con</label>
                    <select value={formData.lives_with || 'Ambos Padres'} onChange={e => handleChange('lives_with', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '0.85rem' }}>
                      <option value="Ambos Padres">Ambos Padres</option>
                      <option value="Solo Madre">Solo Madre</option>
                      <option value="Solo Padre">Solo Padre</option>
                      <option value="Abuelos">Abuelos / Abuelas</option>
                      <option value="Tutor Legal">Tutor Legal</option>
                      <option value="Otro">Otro Familiar</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', marginBottom: '0.35rem' }}>N° Integrantes Grupo Familiar</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.family_members ?? formData.family_count ?? 4}
                      onChange={e => {
                        const val = parseInt(e.target.value, 10) || 1;
                        handleChange('family_members', val);
                        handleChange('family_count', val);
                      }}
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#3730a3', marginBottom: '0.35rem' }}>Tutor u Otro Familiar Responsable</label>
                    <input type="text" value={formData.other_tutor_name || ''} onChange={e => handleChange('other_tutor_name', e.target.value)} placeholder="Nombre de Tutor Adicional" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.25rem 1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Total Hermanos</label>
                    <input type="number" min={0} value={formData.total_siblings ?? 0} onChange={e => handleChange('total_siblings', parseInt(e.target.value, 10) || 0)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Hermanos Escolares</label>
                    <input type="number" min={0} value={formData.school_siblings ?? 0} onChange={e => handleChange('school_siblings', parseInt(e.target.value, 10) || 0)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Hermanos en este Liceo</label>
                    <input type="number" min={0} value={formData.liceo_siblings ?? 0} onChange={e => handleChange('liceo_siblings', parseInt(e.target.value, 10) || 0)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Lugar entre Hermanos</label>
                    <input type="number" min={1} value={formData.sibling_position ?? 1} onChange={e => handleChange('sibling_position', parseInt(e.target.value, 10) || 1)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                </div>
              </div>

              {/* SUB-SECCIÓN HERMANOS EN EL ESTABLECIMIENTO */}
              <div style={{ background: '#f0fdf4', padding: '1.25rem', borderRadius: '12px', border: '1px solid #bbf7d0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div>
                    <h4 style={{ color: '#166534', fontSize: '0.95rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      🧒 Hermanos Estudiando en el Establecimiento Liceo Pro
                    </h4>
                    <p style={{ color: '#15803d', fontSize: '0.78rem', margin: '0.2rem 0 0 0' }}>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => setShowSiblingModal(true)}
                          className="btn btn-secondary"
                          style={{ background: '#0284c7', color: '#ffffff', borderColor: '#0284c7', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          🔍 Buscar / Seleccionar Hermano(a) del Liceo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const currentSiblings = formData.siblings || [];
                            setFormData((prev: any) => ({
                              ...prev,
                              siblings: [...currentSiblings, { name: '', run: '', level: '1° Medio A', relation: 'Hermano/a' }]
                            }));
                          }}
                          className="btn btn-primary"
                          style={{ background: '#16a34a', borderColor: '#16a34a', padding: '0.4rem 0.85rem', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          + Agregar Hermano(a) Manual
                        </button>
                      </div>
                    </p>
                  </div>
                </div>

                {(!formData.siblings || formData.siblings.length === 0) ? (
                  <p style={{ fontSize: '0.85rem', color: '#15803d', fontStyle: 'italic', margin: 0 }}>
                    No se han registrado hermanos estudiando en el establecimiento. Presione "🔍 Buscar / Seleccionar Hermano(a) del Liceo" o "+ Agregar Hermano(a) Manual".
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {formData.siblings.map((sib: any, idx: number) => (
                      <div key={idx} style={{ background: '#ffffff', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid #cbd5e1', display: 'grid', gridTemplateColumns: '2fr 1.2fr 1.2fr 1fr auto', gap: '0.75rem', alignItems: 'center' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>Nombre del Hermano(a)</label>
                          <input
                            type="text"
                            value={sib.name || ''}
                            onChange={e => {
                              const updated = [...formData.siblings];
                              updated[idx].name = e.target.value;
                              setFormData((prev: any) => ({ ...prev, siblings: updated }));
                            }}
                            placeholder="Nombre y Apellidos"
                            style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>RUT Hermano(a)</label>
                          <input
                            type="text"
                            value={sib.run || ''}
                            onChange={e => {
                              const updated = [...formData.siblings];
                              updated[idx].run = formatRut(e.target.value);
                              setFormData((prev: any) => ({ ...prev, siblings: updated }));
                            }}
                            placeholder="12.345.678-9"
                            style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.82rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>Curso en LTP</label>
                          <input
                            type="text"
                            value={sib.level || ''}
                            onChange={e => {
                              const updated = [...formData.siblings];
                              updated[idx].level = e.target.value;
                              setFormData((prev: any) => ({ ...prev, siblings: updated }));
                            }}
                            placeholder="Ej: 7° Básico A"
                            style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>Vínculo</label>
                          <select
                            value={sib.relation || 'Hermano/a Consanguíneo'}
                            onChange={e => {
                              const updated = [...formData.siblings];
                              updated[idx].relation = e.target.value;
                              setFormData((prev: any) => ({ ...prev, siblings: updated }));
                            }}
                            style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                          >
                            <option value="Hermano/a Consanguíneo">Hermano/a Consanguíneo</option>
                            <option value="Medio Hermano/a">Medio Hermano/a</option>
                            <option value="Hermano/a Crianza">Hermano/a Crianza</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = formData.siblings.filter((_: any, i: number) => i !== idx);
                            setFormData((prev: any) => ({ ...prev, siblings: updated }));
                          }}
                          style={{ background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3', padding: '0.45rem 0.6rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', marginTop: '1.2rem' }}
                        >
                          ✕ Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 5: SALUD Y PIE / SEP */}
          {activeTab === 'health_sep' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* SALUD Y ALERGIAS */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#0f172a', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  🏥 Ficha Médica, Previsión & Salud
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Sistema de Previsión de Salud</label>
                    <select value={formData.health_system || 'Fonasa A'} onChange={e => handleChange('health_system', e.target.value)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}>
                      <option value="Fonasa A">Fonasa Tramo A</option>
                      <option value="Fonasa B">Fonasa Tramo B</option>
                      <option value="Fonasa C">Fonasa Tramo C</option>
                      <option value="Fonasa D">Fonasa Tramo D</option>
                      <option value="Isapre">Isapre</option>
                      <option value="Ninguna">Particular / Sin Previsión</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Grupo Sanguíneo</label>
                    <input type="text" value={formData.blood_type || ''} onChange={e => handleChange('blood_type', e.target.value)} placeholder="Ej: ORH+" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Alergias o Contraindicaciones</label>
                    <input
                      type="text"
                      value={formData.allergies_detail ?? formData.allergies ?? ''}
                      onChange={e => {
                        handleChange('allergies_detail', e.target.value);
                        handleChange('allergies', e.target.value);
                      }}
                      placeholder="Ej: Penicilina / Polen / Ninguna"
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Enfermedades Crónicas / Tratamiento</label>
                    <input
                      type="text"
                      value={formData.chronic_disease_detail || ''}
                      onChange={e => handleChange('chronic_disease_detail', e.target.value)}
                      placeholder="Ej: Asma / Ninguna"
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Contacto de Emergencia</label>
                    <input
                      type="text"
                      value={formData.emergency_contact_name || ''}
                      onChange={e => handleChange('emergency_contact_name', e.target.value)}
                      placeholder="Nombre contacto adicional"
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Teléfono Emergencia</label>
                    <input
                      type="text"
                      value={formData.emergency_contact_phone || ''}
                      onFocus={e => { if (!e.target.value) handleChange('emergency_contact_phone', '+56'); }}
                      onChange={e => handleChange('emergency_contact_phone', formatPhone(e.target.value))}
                      placeholder="+56912345678"
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Observaciones Generales / Salud</label>
                  <input
                    type="text"
                    value={formData.health_observations ?? formData.observaciones ?? ''}
                    onChange={e => handleChange('health_observations', e.target.value)}
                    placeholder="Observaciones relevantes para matrícula y ficha de salud..."
                    style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              {/* PROGRAMA DE INTEGRACIÓN ESCOLAR (PIE) */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#4f46e5', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  🌟 Programa de Integración Escolar (PIE) & Prioridad SEP
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Pertenece a Programa PIE</label>
                    <select value={formData.pie_program ? 'Sí' : 'No'} onChange={e => handleChange('pie_program', e.target.value === 'Sí' ? 1 : 0)} style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, color: formData.pie_program ? '#16a34a' : '#64748b', fontSize: '0.85rem' }}>
                      <option value="No">No pertenece a PIE</option>
                      <option value="Sí">Sí pertenece a PIE</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Diagnóstico PIE Registrado</label>
                    <input type="text" value={formData.pie_diagnosis || ''} onChange={e => handleChange('pie_diagnosis', e.target.value)} placeholder="Ej: TEL Mixto / DEA / TDAH" style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>Prioridad SEP / Alumno Prioritario</label>
                    <select
                      value={(formData.is_priority || formData.sep_priority) ? 'Sí' : 'No'}
                      onChange={e => {
                        const val = e.target.value === 'Sí' ? 1 : 0;
                        handleChange('is_priority', val);
                        handleChange('sep_priority', Boolean(val));
                      }}
                      style={{ width: '100%', padding: '0.6rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, color: (formData.is_priority || formData.sep_priority) ? '#d97706' : '#64748b', fontSize: '0.85rem' }}
                    >
                      <option value="No">No Prioritario</option>
                      <option value="Sí">Sí Prioritario SEP</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginTop: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f0f9ff', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid #bae6fd', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#0369a1', fontWeight: 600 }}>
                    <FileText size={16} /> Formularios Únicos de Reevaluación Integral (Decreto 170 / MINEDUC)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      sessionStorage.setItem('ltp_admin_tab', 'mineduc_reports');
                      window.dispatchEvent(new CustomEvent('ltp_navigate_tab', { detail: 'mineduc_reports' }));
                    }}
                    style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '0.4rem 0.85rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Gestionar en Informes MINEDUC →
                  </button>
                </div>
              </div>

              {/* SEGURO DE SALUD COMPLEMENTARIO */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#0284c7', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  🛡️ Seguro de Salud Complementario
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.25rem 1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                      ¿Posee Seguro Complementario?
                    </label>
                    <select
                      value={formData.has_complementary_insurance ? 'Sí' : 'No'}
                      onChange={e => handleChange('has_complementary_insurance', e.target.value === 'Sí' ? 1 : 0)}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontWeight: 700,
                        color: formData.has_complementary_insurance ? '#0284c7' : '#64748b',
                        fontSize: '0.85rem'
                      }}
                    >
                      <option value="No">No posee seguro complementario</option>
                      <option value="Sí">Sí posee seguro complementario</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                      Nombre de la Compañía / Aseguradora
                    </label>
                    <input
                      type="text"
                      disabled={!formData.has_complementary_insurance}
                      value={formData.complementary_insurance_name || ''}
                      onChange={e => handleChange('complementary_insurance_name', e.target.value)}
                      placeholder={formData.has_complementary_insurance ? 'Ej: MetLife / BiceVida / Clínica...' : 'No aplica'}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                        background: formData.has_complementary_insurance ? '#ffffff' : '#f1f5f9'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                      Detalle de Cobertura
                    </label>
                    <input
                      type="text"
                      disabled={!formData.has_complementary_insurance}
                      value={formData.complementary_insurance_coverage || ''}
                      onChange={e => handleChange('complementary_insurance_coverage', e.target.value)}
                      placeholder={formData.has_complementary_insurance ? 'Ej: Accidentes, hospitalización, cirugías...' : 'No aplica'}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                        background: formData.has_complementary_insurance ? '#ffffff' : '#f1f5f9'
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* AUTORIZACIÓN DE USO DE IMAGEN DEL ESTUDIANTE */}
              <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #cbd5e1', boxShadow: '0 2px 4px rgba(0,0,0,0.03)' }}>
                <h4 style={{ color: '#0f172a', fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                  📸 Autorización de Uso de Imagen Institucional
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '1.5rem', alignItems: 'start' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                      Modalidad de Autorización de Imagen:
                    </label>
                    <select
                      value={formData.image_auth_scope || (formData.authorize_image_use ? 'personal_y_grupal' : 'ninguna')}
                      onChange={e => {
                        const val = e.target.value;
                        setFormData((prev: any) => ({
                          ...prev,
                          image_auth_scope: val,
                          authorize_image_use: val === 'ninguna' ? 0 : 1
                        }));
                      }}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontWeight: 800,
                        color: formData.authorize_image_use ? '#16a34a' : '#dc2626',
                        fontSize: '0.85rem'
                      }}
                    >
                      <option value="personal_y_grupal">✅ Sí, Autorizo uso Personal y Grupal</option>
                      <option value="grupal">👥 Sí, Solo uso Grupal (Actos y Salidas)</option>
                      <option value="personal">👤 Sí, Solo uso Personal / Individual</option>
                      <option value="ninguna">⛔ No Autorizo uso de imagen</option>
                    </select>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem', color: '#475569', lineHeight: 1.45 }}>
                    <strong style={{ color: '#1e293b', display: 'block', marginBottom: '0.2rem' }}>
                      Consentimiento Informado Institucional:
                    </strong>
                    {(!formData.authorize_image_use || formData.image_auth_scope === 'ninguna') ? (
                      <span>El apoderado <strong>NO autoriza</strong> la captación, registro ni difusión de imágenes o videos del estudiante en ninguna modalidad (ni personal ni grupal).</span>
                    ) : formData.image_auth_scope === 'grupal' ? (
                      <span>El apoderado autoriza la captación y difusión <strong>exclusivamente de forma GRUPAL</strong> en actividades de curso, talleres, salidas a terreno y eventos institucionales en medios y redes oficiales del establecimiento, no autorizando registros individuales o en primer plano.</span>
                    ) : formData.image_auth_scope === 'personal' ? (
                      <span>El apoderado autoriza la captación de imágenes <strong>únicamente de forma PERSONAL / INDIVIDUAL</strong> para fines pedagógicos internos, credenciales y registro institucional del estudiante.</span>
                    ) : (
                      <span>El apoderado autoriza la captación, edición y difusión de imágenes y videos del estudiante <strong>tanto de forma personal (individual) como grupal</strong> en actividades curriculares, pedagógicas, salidas a terreno, talleres y eventos institucionales en medios y redes oficiales del Liceo Técnico Profesional Campanario Marcos Delucchi Fonck.</span>
                    )}
                  </div>
                </div>
              </div>

            </div>
          )}
          </fieldset>
        </div>

        {/* MODAL SELECTOR DE HERMANOS DEL LICEO DESDE SUPABASE */}
        {showSiblingModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15,23,42,0.8)', zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '1.5rem' }}>
            <div style={{ background: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '750px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)' }}>
              <div style={{ background: '#166534', color: '#ffffff', padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  🧒 Seleccionar Hermano(a) Matriculado en el Liceo
                </h3>
                <button onClick={() => setShowSiblingModal(false)} style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer' }}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ padding: '1rem 1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={siblingSearch}
                  onChange={e => setSiblingSearch(e.target.value)}
                  placeholder="🔍 Buscar por nombre o RUT del hermano(a)..."
                  style={{ flex: 1, minWidth: '220px', padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', outline: 'none' }}
                />
                <select
                  value={siblingCourseFilter}
                  onChange={e => setSiblingCourseFilter(e.target.value)}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.85rem', outline: 'none' }}
                >
                  <option value="Todos">🏫 Todos los Cursos</option>
                  {coursesList.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.5rem' }}>
                {allStudents
                  .filter(s => s.id !== formData.id)
                  .filter(s => {
                    const term = siblingSearch.toLowerCase();
                    const course = getStudentCourse(s);
                    const matchQuery = (s.full_name || '').toLowerCase().includes(term) || (s.run || '').toLowerCase().includes(term);
                    const matchCourse = siblingCourseFilter === 'Todos' || course === siblingCourseFilter;
                    return matchQuery && matchCourse;
                  })
                  .slice(0, 50)
                  .map(st => (
                    <div key={st.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '0.5rem', background: '#ffffff', transition: 'all 0.15s ease' }}>
                      <div>
                        <strong style={{ color: '#0f172a', fontSize: '0.9rem', display: 'block' }}>{st.full_name}</strong>
                        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>RUT: {st.run} | Curso: <strong style={{ color: '#15803d' }}>{getStudentCourse(st)}</strong></span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const currentSiblings = formData.siblings || [];
                          const newSibling = {
                            name: st.full_name,
                            run: st.run,
                            level: getStudentCourse(st),
                            relation: 'Hermano/a'
                          };
                          setFormData((prev: any) => ({
                            ...prev,
                            siblings: [...currentSiblings, newSibling]
                          }));
                          setShowSiblingModal(false);
                          Swal.fire({
                            toast: true,
                            position: 'top-end',
                            icon: 'success',
                            title: `Hermano(a) ${st.full_name} agregado(a)`,
                            showConfirmButton: false,
                            timer: 2000
                          });
                        }}
                        className="btn btn-primary"
                        style={{ background: '#16a34a', borderColor: '#16a34a', padding: '0.35rem 0.75rem', fontSize: '0.78rem', fontWeight: 700 }}
                      >
                        ➕ Seleccionar Hermano(a)
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE SELECCIÓN DE APODERADOS Y TUTORES REGISTRADOS */}
        {showGuardianSearchModal && (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(15, 23, 42, 0.75)',
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            zIndex: 3000, padding: '1rem'
          }}>
            <div style={{
              background: '#ffffff',
              borderRadius: '16px',
              padding: '1.5rem',
              width: '100%',
              maxWidth: '780px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
              boxSizing: 'border-box'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f172a', fontWeight: 800, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🔍 Registro Institucional de Apoderados
                  </h3>
                  <p style={{ margin: '0.2rem 0 0 0', color: '#64748b', fontSize: '0.78rem' }}>
                    Selecciona un apoderado registrado para autocompletar sus datos en la sección: <strong style={{ color: '#4f46e5' }}>{targetGuardianType === 'guardian' ? 'Apoderado Titular' : targetGuardianType === 'guardian_sec' ? 'Apoderado Suplente' : targetGuardianType === 'mother' ? 'Madre' : 'Padre'}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuardianSearchModal(false)}
                  style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>

              {/* BARRA DE BÚSQUEDA */}
              <div style={{ marginBottom: '1rem', position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={guardianSearchQuery}
                  onChange={e => setGuardianSearchQuery(e.target.value)}
                  placeholder="Filtrar por RUT, Nombre de Apoderado, Teléfono o Alumnos..."
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.85rem 0.65rem 2.2rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* TABLA DE APODERADOS */}
              <div style={{ flex: 1, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '10px' }}>
                {loadingGuardians ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b', fontWeight: 600 }}>
                    Cargando nómina de apoderados...
                  </div>
                ) : registeredGuardiansList.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    No se encontraron apoderados registrados.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: 800 }}>
                        <th style={{ padding: '0.75rem 1rem' }}>RUT APODERADO</th>
                        <th style={{ padding: '0.75rem 1rem' }}>NOMBRE COMPLETO</th>
                        <th style={{ padding: '0.75rem 1rem' }}>CONTACTO</th>
                        <th style={{ padding: '0.75rem 1rem' }}>PUPILOS ASOCIADOS</th>
                        <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>ACCIÓN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registeredGuardiansList
                        .filter(g => {
                          if (!guardianSearchQuery) return true;
                          const q = guardianSearchQuery.toLowerCase();
                          return String(g.run || '').toLowerCase().includes(q) ||
                                 String(g.name || '').toLowerCase().includes(q) ||
                                 String(g.phone || '').toLowerCase().includes(q) ||
                                 String(g.pupilsSummary || '').toLowerCase().includes(q);
                        })
                        .map((g, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#4f46e5' }}>{g.run || 'Sin RUT'}</td>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#0f172a' }}>{g.name}</td>
                            <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                              <div>📞 {g.phone || 'Sin Teléfono'}</div>
                              {g.email && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>✉️ {g.email}</div>}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', color: '#334155', fontSize: '0.78rem' }}>
                              {g.pupilsSummary || 'Sin datos'}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={() => selectGuardianFromModal(g)}
                                style={{
                                  background: '#10b981',
                                  color: '#ffffff',
                                  border: 'none',
                                  padding: '0.4rem 0.85rem',
                                  borderRadius: '6px',
                                  fontWeight: 800,
                                  fontSize: '0.78rem',
                                  cursor: 'pointer'
                                }}
                              >
                                Seleccionar ➔
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer con Botones */}
        <div style={{ padding: '1rem 1.5rem', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            {readOnly ? (
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#92400e', background: '#fef3c7', border: '1px solid #fde68a', padding: '0.35rem 0.75rem', borderRadius: '8px' }}>
                👁️ Perfil en Modo Solo Vista: puedes consultar todas las pestañas e imprimir documentos, pero no modificar la ficha.
              </span>
            ) : hasSavedSession ? (
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#166534', background: '#dcfce7', border: '1px solid #86efac', padding: '0.35rem 0.75rem', borderRadius: '8px' }}>
                ✅ Ficha guardada en Año {formData.anno} • Matrícula {formData.enrollment_number || 'S/N'} — Puedes imprimir la ficha antes de cerrar.
              </span>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button onClick={onClose} className="btn" style={{ background: '#cbd5e1', color: '#1e293b', fontWeight: 700 }}>
              {readOnly || hasSavedSession ? 'Cerrar Ficha' : 'Cancelar'}
            </button>
            {hasSavedSession && (
              <button
                type="button"
                onClick={() => setInternalPrintStudent(formData)}
                className="btn"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#059669', color: '#ffffff', fontWeight: 700 }}
              >
                <Printer size={16} /> Imprimir Ficha de Matrícula
              </button>
            )}
            {!readOnly && batchInfo?.onNextStudent && (
              <button
                type="button"
                onClick={batchInfo.onNextStudent}
                className="btn"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#0284c7', color: '#ffffff', fontWeight: 700 }}
                title={batchInfo.nextStudentName ? `Continuar con ${batchInfo.nextStudentName}` : 'Continuar con siguiente estudiante seleccionado'}
              >
                Siguiente ({batchInfo.current + 1}/{batchInfo.total}) <ArrowRight size={15} />
              </button>
            )}
            {readOnly ? (
              !hasSavedSession && onPrint && (
                <button onClick={() => onPrint(formData)} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#4f46e5' }}>
                  <Printer size={16} /> Imprimir Ficha Oficial
                </button>
              )
            ) : (
              <button
                onClick={handleSave}
                disabled={saving}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, opacity: saving ? 0.7 : 1 }}
              >
                <CheckCircle size={16} /> {saving ? 'Guardando...' : hasSavedSession ? 'Guardar Cambios' : 'Guardar Ficha Completa'}
              </button>
            )}
          </div>
        </div>

        {/* MODAL CHECKLIST DOCUMENTAL (RETIRO / MATRÍCULA) */}
        <StudentDocumentChecklistModal
          isOpen={showChecklistModal}
          onClose={() => setShowChecklistModal(false)}
          student={formData}
          initialMode={checklistMode}
        />

        {/* MODAL SELECTOR DE ESTUDIANTES DEL AÑO ANTERIOR DESDE DENTRO DE LA FICHA */}
        {showPreviousSelector && (
          <EnrollmentSelectorModal
            isOpen={showPreviousSelector}
            onClose={() => setShowPreviousSelector(false)}
            allStudents={allStudents}
            targetYear={Number(formData.anno || formData.academic_year || 2027)}
            onSelectSingleFromPrevious={handleLoadStudentFromPreviousYear}
            titleOverride={`Cargar Estudiante del ${Number(formData.anno || 2027) - 1} para Actualizar en ${formData.anno || 2027}`}
          />
        )}

        {/* MODAL IMPRESIÓN DIRECTA ANTES DE CERRAR */}
        {internalPrintStudent && (
          <OfficialEnrollmentForm
            student={internalPrintStudent}
            onClose={() => setInternalPrintStudent(null)}
          />
        )}
      </div>
    </div>
  );
};
