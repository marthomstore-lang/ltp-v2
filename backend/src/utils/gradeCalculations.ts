/**
 * Utilidades Oficiales de Cálculo y Aproximación de Calificaciones — Backend (Decreto 67/2018 MINEDUC)
 * Aritmética entera escalada (base 10.000) para garantizar redondeo estricto half-up (>= .05 sube a décima superior).
 */

export const normalizeGradeBackend = (val: any): number | null => {
  if (val === null || val === undefined || val === '' || val === '-') return null;
  const num = typeof val === 'number' ? val : parseFloat(String(val).trim().replace(',', '.'));
  if (isNaN(num) || num <= 0) return null;
  if (num > 7.0 && num <= 70.0) {
    return Math.round(num * 1000) / 10000;
  }
  return num;
};

export const roundGradeBackend = (val: any): number => {
  const norm = normalizeGradeBackend(val);
  if (norm === null) return 0;
  const scaledTenThousandths = Math.round((norm + 1e-11) * 10000);
  return Math.floor((2 * scaledTenThousandths + 1000) / 2000) / 10;
};

export const calculateRawAverageBackend = (values: any[]): number | null => {
  const valid = values
    .map(normalizeGradeBackend)
    .filter((v): v is number => v !== null && v > 0);
  if (valid.length === 0) return null;
  const sumScaled = valid.reduce((acc, v) => acc + Math.round(v * 10000), 0);
  return Math.round((sumScaled / (valid.length * 10000)) * 10000) / 10000;
};

export const calculateAverageBackend = (values: any[]): number | null => {
  const valid = values
    .map(normalizeGradeBackend)
    .filter((v): v is number => v !== null && v > 0);
  if (valid.length === 0) return null;
  const n = valid.length;
  const sumScaled = valid.reduce((acc, v) => acc + Math.round(v * 10000), 0);
  return Math.floor((2 * sumScaled + n * 1000) / (2 * n * 1000)) / 10;
};

export const calculateWeightedAverageBackend = (
  items: { value: any; weight?: any }[]
): { rounded: number | null; raw: number | null } => {
  const valid = items
    .map(item => ({
      value: normalizeGradeBackend(item.value),
      weight: item.weight !== undefined && item.weight !== null ? Number(item.weight) : 0
    }))
    .filter((item): item is { value: number; weight: number } => item.value !== null && item.value > 0);

  if (valid.length === 0) return { rounded: null, raw: null };
  const scaledWeights = valid.map(i => (i.weight > 0 ? Math.round(i.weight * 1000) : 0));
  const totalWeight = scaledWeights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return {
      rounded: calculateAverageBackend(valid.map(i => i.value)),
      raw: calculateRawAverageBackend(valid.map(i => i.value))
    };
  }
  const weightedSum = valid.reduce((acc, i, idx) => acc + Math.round(i.value * 10000) * scaledWeights[idx], 0);
  const rawVal = weightedSum / (totalWeight * 10000);
  const rounded = Math.floor((2 * weightedSum + totalWeight * 1000) / (2 * totalWeight * 1000)) / 10;
  return {
    rounded,
    raw: Math.round(rawVal * 10000) / 10000
  };
};

export const isConceptualSubjectBackend = (name: any): boolean => {
  const norm = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return norm.includes('religion') || norm.includes('orientacion');
};

/**
 * Identifica exclusivamente la columna especial de promedio manual conceptual ("Promedio" o ID "...FINAL..."),
 * evitando excluir evaluaciones reales cuyo nombre contenga la palabra "promedio"
 * (ej. "Promedio de Controles...", "PROMEDIO TEST GEOMETRIA").
 */
export const isFinalManualColumnBackend = (colTitle: any, gradeColumnId: any): boolean => {
  const titleNorm = String(colTitle || '').trim().toLowerCase();
  const idStr = String(gradeColumnId || '').trim().toUpperCase();
  return titleNorm === 'promedio' || idStr.includes('FINAL');
};

export const numberToConceptBackend = (val: number | string | null | undefined): string => {
  if (val === undefined || val === null || val === '' || val === '-' || val === 0 || val === '0') return '-';
  const strVal = String(val).trim().toUpperCase();
  if (['MB', 'B', 'S', 'I'].includes(strVal)) return strVal;
  const rounded = roundGradeBackend(val);
  if (rounded <= 0) return '-';
  if (rounded >= 6.0) return 'MB';
  if (rounded >= 5.0) return 'B';
  if (rounded >= 4.0) return 'S';
  return 'I';
};
