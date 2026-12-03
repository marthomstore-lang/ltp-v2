/**
 * Utilidades Oficiales de Cálculo y Aproximación de Calificaciones — Decreto 67/2018 MINEDUC
 *
 * Regla de Aproximación Oficial:
 * - Toda calificación o promedio se expresa con 1 decimal (escala 1,0 a 7,0) o escala entera (10 a 70).
 * - Cuando la centésima (segundo decimal) sea igual o superior a 5 (>= 0.05 en escala 1-7 o >= 0.5 en escala 10-70),
 *   se aproxima estrictamente a la DÉCIMA SUPERIOR (half-up).
 *   Ejemplos:
 *     4,44 (44,4) -> 4,4 (44)
 *     4,45 (44,5) -> 4,5 (45)
 *     3,95 (39,5) -> 4,0 (40 - Aprobado)
 *     6,85 (68,5) -> 6,9 (69)
 *
 * Implementado mediante aritmética entera escalada (base 10.000) para eliminar imprecisiones
 * binarias IEEE-754 de JavaScript (ej. 8.9 / 2 = 4.449999999999999 o (6.85).toFixed(1) = "6.8").
 */

export const normalizeGradeNumber = (val: number | string | null | undefined): number | null => {
  if (val === null || val === undefined || val === '' || val === '-') return null;
  const num = typeof val === 'number' ? val : parseFloat(String(val).trim().replace(',', '.'));
  if (isNaN(num) || num <= 0) return null;
  if (num > 7.0 && num <= 70.0) {
    return Math.round(num * 1000) / 10000;
  }
  return num;
};

export const roundGrade = (val: number | string | null | undefined): number => {
  const norm = normalizeGradeNumber(val);
  if (norm === null) return 0;
  const scaledTenThousandths = Math.round((norm + 1e-11) * 10000);
  return Math.floor((2 * scaledTenThousandths + 1000) / 2000) / 10;
};

export const calculateRawAverage = (values: (number | string | null | undefined)[]): number | null => {
  const valid = values
    .map(normalizeGradeNumber)
    .filter((v): v is number => v !== null && v > 0);
  if (valid.length === 0) return null;
  const sumScaled = valid.reduce((acc, v) => acc + Math.round(v * 10000), 0);
  return sumScaled / (valid.length * 10000);
};

export const calculateAverage = (values: (number | string | null | undefined)[]): number | null => {
  const valid = values
    .map(normalizeGradeNumber)
    .filter((v): v is number => v !== null && v > 0);
  if (valid.length === 0) return null;
  const n = valid.length;
  const sumScaled = valid.reduce((acc, v) => acc + Math.round(v * 10000), 0);
  return Math.floor((2 * sumScaled + n * 1000) / (2 * n * 1000)) / 10;
};

export const calculateWeightedAverage = (
  items: { value: number | string | null | undefined; weight?: number | string | null }[]
): number | null => {
  const valid = items
    .map(item => ({
      value: normalizeGradeNumber(item.value),
      weight: item.weight !== undefined && item.weight !== null ? Number(item.weight) : 0
    }))
    .filter((item): item is { value: number; weight: number } => item.value !== null && item.value > 0);

  if (valid.length === 0) return null;
  const scaledWeights = valid.map(i => (i.weight > 0 ? Math.round(i.weight * 1000) : 0));
  const totalWeight = scaledWeights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return calculateAverage(valid.map(i => i.value));
  }
  const weightedSum = valid.reduce((acc, i, idx) => acc + Math.round(i.value * 10000) * scaledWeights[idx], 0);
  return Math.floor((2 * weightedSum + totalWeight * 1000) / (2 * totalWeight * 1000)) / 10;
};

export const formatGrade = (
  val: number | string | null | undefined,
  scaleMode: 'decimal' | 'entera' = 'decimal',
  emptyPlaceholder: string = '—',
  decimalSeparator: ',' | '.' = ','
): string => {
  const norm = normalizeGradeNumber(val);
  if (norm === null) return emptyPlaceholder;

  const rounded = roundGrade(norm);
  if (scaleMode === 'entera') {
    return Math.round(rounded * 10).toString();
  }
  const fixed = rounded.toFixed(1);
  return decimalSeparator === ',' ? fixed.replace('.', ',') : fixed;
};

export const isConceptualSubject = (name: string): boolean => {
  const norm = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return norm.includes('religion') || norm.includes('orientacion');
};

export const numberToConcept = (val: number | string | null | undefined): string => {
  if (val === undefined || val === null || val === '' || val === '-' || val === 0 || val === '0') return '-';
  const strVal = String(val).trim().toUpperCase();
  if (['MB', 'B', 'S', 'I'].includes(strVal)) return strVal;
  const norm = normalizeGradeNumber(val);
  if (norm === null) return '-';
  const rounded = roundGrade(norm);
  if (rounded >= 6.0) return 'MB';
  if (rounded >= 5.0) return 'B';
  if (rounded >= 4.0) return 'S';
  return 'I';
};

export const isNearRoundingThreshold = (rawVal: number | null | undefined): boolean => {
  if (rawVal === null || rawVal === undefined || isNaN(rawVal) || rawVal <= 0) return false;
  const hundredths = Math.round(rawVal * 1000) % 100;
  return (hundredths >= 40 && hundredths <= 59) || (rawVal >= 3.9 && rawVal < 4.0);
};
