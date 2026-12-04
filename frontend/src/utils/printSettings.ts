import { useState, useCallback } from 'react';

export type PaperSize = 'letter' | 'A4' | 'legal';
export type PaperOrientation = 'portrait' | 'landscape';
export type MarginPreset = 'narrow' | 'normal' | 'wide';
export type DensityMode = 'compact' | 'normal' | 'comfortable';

export interface PrintPageConfig {
  paperSize: PaperSize;
  orientation: PaperOrientation;
  marginPreset: MarginPreset;
  scalePercent: number;
  density: DensityMode;
  keepSectionsTogether: boolean;
  showOuterBorder: boolean;
  repeatStudentHeader?: boolean;
}

export const PAPER_OPTIONS: { value: PaperSize; label: string; portraitMm: [number, number] }[] = [
  { value: 'letter', label: 'Carta (21,6 × 27,9 cm)', portraitMm: [215.9, 279.4] },
  { value: 'A4', label: 'A4 (21,0 × 29,7 cm)', portraitMm: [210, 297] },
  { value: 'legal', label: 'Oficio (21,6 × 33,0 cm)', portraitMm: [216, 330] }
];

export const MARGIN_OPTIONS: { value: MarginPreset; label: string; cssMargin: string }[] = [
  { value: 'narrow', label: 'Estrecho (5-6 mm)', cssMargin: '5mm 6mm 6mm 6mm' },
  { value: 'normal', label: 'Normal (10-12 mm)', cssMargin: '10mm 12mm 11mm 12mm' },
  { value: 'wide', label: 'Amplio (15-18 mm)', cssMargin: '15mm 18mm 16mm 18mm' }
];

export const DENSITY_OPTIONS: { value: DensityMode; label: string }[] = [
  { value: 'compact', label: 'Compacta (Ahorra hojas)' },
  { value: 'normal', label: 'Normal (Recomendada)' },
  { value: 'comfortable', label: 'Amplia (Lectura cómoda)' }
];

export const DEFAULT_PRINT_CONFIG: PrintPageConfig = {
  paperSize: 'letter',
  orientation: 'portrait',
  marginPreset: 'normal',
  scalePercent: 100,
  density: 'compact',
  keepSectionsTogether: true,
  showOuterBorder: false,
  repeatStudentHeader: false
};

const STORAGE_PREFIX = 'ltp_print_config_v1_';

export const getPaperDimensionsCss = (
  paperSize: PaperSize,
  orientation: PaperOrientation
): { cssSize: string; widthMm: number; heightMm: number; label: string } => {
  const opt = PAPER_OPTIONS.find(p => p.value === paperSize) || PAPER_OPTIONS[0];
  const [w, h] = opt.portraitMm;
  const isLand = orientation === 'landscape';
  const widthMm = isLand ? h : w;
  const heightMm = isLand ? w : h;
  // CSS `legal` estándar corresponde a US Legal (35,6 cm); para Oficio chileno (33,0 cm)
  // emitimos las dimensiones exactas en milímetros (`216mm 330mm` o `330mm 216mm`).
  const cssSize =
    opt.value === 'legal'
      ? `${widthMm}mm ${heightMm}mm`
      : `${opt.value} ${orientation}`;
  return {
    cssSize,
    widthMm,
    heightMm,
    label: opt.label
  };
};

export const getMarginCss = (marginPreset: MarginPreset): string => {
  const found = MARGIN_OPTIONS.find(m => m.value === marginPreset);
  return found ? found.cssMargin : '10mm 12mm 11mm 12mm';
};

export const usePrintConfig = (
  reportKey: string,
  overrides: Partial<PrintPageConfig> = {}
): [PrintPageConfig, (patch: Partial<PrintPageConfig>) => void, () => void] => {
  const defaults: PrintPageConfig = { ...DEFAULT_PRINT_CONFIG, ...overrides };

  const [config, setConfig] = useState<PrintPageConfig>(() => {
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${reportKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...defaults, ...parsed };
        }
      }
    } catch {
      // Fallback limpio cuando localStorage no está disponible
    }
    return defaults;
  });

  const updateConfig = useCallback(
    (patch: Partial<PrintPageConfig>) => {
      setConfig(prev => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem(`${STORAGE_PREFIX}${reportKey}`, JSON.stringify(next));
        } catch {
          // Ignorar errores de cuota de almacenamiento
        }
        return next;
      });
    },
    [reportKey]
  );

  const resetConfig = useCallback(() => {
    setConfig(defaults);
    try {
      localStorage.removeItem(`${STORAGE_PREFIX}${reportKey}`);
    } catch {
      // Ignorar
    }
  }, [reportKey]);

  return [config, updateConfig, resetConfig];
};
