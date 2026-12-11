export type StudentSituation = 'PROMOVIDO' | 'REPROBADO' | 'RETIRADO' | 'SIN_EVALUACION';

export interface SchoolTotals {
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

export interface CicloSummary {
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

export interface CourseOverviewRow {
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

export interface SchoolStudentRow {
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

export interface SubjectAlertRow {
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

export interface SchoolOverviewPayload {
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
