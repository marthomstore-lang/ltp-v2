import React, { useState } from 'react';
import { Settings, RotateCcw, Sliders, ChevronDown, ChevronUp } from 'lucide-react';
import {
  PrintPageConfig,
  PaperSize,
  PaperOrientation,
  MarginPreset,
  DensityMode,
  PAPER_OPTIONS,
  MARGIN_OPTIONS,
  DENSITY_OPTIONS
} from '../utils/printSettings';

interface PrintConfigToolbarProps {
  config: PrintPageConfig;
  onChange: (patch: Partial<PrintPageConfig>) => void;
  onReset: () => void;
  allowOrientationChange?: boolean;
  showDensity?: boolean;
  showSectionKeepToggle?: boolean;
  showBorderToggle?: boolean;
  theme?: 'light' | 'dark';
  defaultExpanded?: boolean;
  reportTitle?: string;
}

export const PrintConfigToolbar: React.FC<PrintConfigToolbarProps> = ({
  config,
  onChange,
  onReset,
  allowOrientationChange = true,
  showDensity = true,
  showSectionKeepToggle = false,
  showBorderToggle = false,
  theme = 'light',
  defaultExpanded = false,
  reportTitle = 'Configurar Hoja e Impresión'
}) => {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);

  const isDark = theme === 'dark';
  const bg = isDark ? '#1e293b' : '#f8fafc';
  const borderColor = isDark ? '#475569' : '#cbd5e1';
  const textColor = isDark ? '#f1f5f9' : '#1e293b';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';
  const inputBg = isDark ? '#0f172a' : '#ffffff';

  const paperLabel = PAPER_OPTIONS.find(p => p.value === config.paperSize)?.label.split(' ')[0] || 'Carta';
  const orientLabel = config.orientation === 'landscape' ? 'Horizontal' : 'Vertical';
  const marginLabel = MARGIN_OPTIONS.find(m => m.value === config.marginPreset)?.label.split(' ')[0] || 'Normal';

  return (
    <div
      className="no-print"
      style={{
        background: bg,
        border: `1px solid ${borderColor}`,
        borderRadius: '10px',
        padding: expanded ? '0.65rem 0.9rem' : '0.42rem 0.8rem',
        color: textColor,
        fontSize: '0.78rem'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'transparent',
            border: 'none',
            padding: 0,
            color: textColor,
            fontWeight: 800,
            fontSize: '0.78rem',
            cursor: 'pointer'
          }}
        >
          <Sliders size={15} color={isDark ? '#38bdf8' : '#4f46e5'} />
          <span>{reportTitle}</span>
          <span
            style={{
              background: isDark ? '#334155' : '#e0e7ff',
              color: isDark ? '#e2e8f0' : '#3730a3',
              padding: '2px 8px',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 700
            }}
          >
            {paperLabel} • {orientLabel} • Márgenes: {marginLabel} • Escala: {config.scalePercent}%
          </span>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        {/* Controles rápidos siempre visibles sin abrir panel */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <select
            value={config.paperSize}
            onChange={e => onChange({ paperSize: e.target.value as PaperSize })}
            aria-label="Tamaño de papel"
            style={{
              padding: '0.26rem 0.45rem',
              borderRadius: '6px',
              border: `1px solid ${borderColor}`,
              background: inputBg,
              color: textColor,
              fontSize: '0.74rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {PAPER_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          <select
            value={config.scalePercent}
            onChange={e => onChange({ scalePercent: Number(e.target.value) })}
            aria-label="Escala de impresión"
            style={{
              padding: '0.26rem 0.45rem',
              borderRadius: '6px',
              border: `1px solid ${borderColor}`,
              background: inputBg,
              color: textColor,
              fontSize: '0.74rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {[65, 70, 75, 80, 85, 90, 95, 100, 105].map(pct => (
              <option key={pct} value={pct}>Escala {pct}%</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.26rem 0.55rem',
              borderRadius: '6px',
              border: `1px solid ${borderColor}`,
              background: expanded ? (isDark ? '#3b82f6' : '#4f46e5') : inputBg,
              color: expanded ? '#ffffff' : textColor,
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Settings size={13} /> {expanded ? 'Ocultar ajustes' : 'Más ajustes'}
          </button>
        </div>
      </div>

      {expanded && (
        <div
          style={{
            marginTop: '0.65rem',
            paddingTop: '0.65rem',
            borderTop: `1px dashed ${borderColor}`,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '0.6rem',
            alignItems: 'end'
          }}
        >
          {allowOrientationChange && (
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 800, color: mutedColor, textTransform: 'uppercase', marginBottom: '2px' }}>
                Orientación
              </label>
              <select
                value={config.orientation}
                onChange={e => onChange({ orientation: e.target.value as PaperOrientation })}
                style={{ width: '100%', padding: '0.32rem 0.45rem', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: textColor, fontSize: '0.75rem', fontWeight: 700 }}
              >
                <option value="portrait">Vertical (Portrait)</option>
                <option value="landscape">Horizontal (Landscape)</option>
              </select>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 800, color: mutedColor, textTransform: 'uppercase', marginBottom: '2px' }}>
              Márgenes de Hoja
            </label>
            <select
              value={config.marginPreset}
              onChange={e => onChange({ marginPreset: e.target.value as MarginPreset })}
              style={{ width: '100%', padding: '0.32rem 0.45rem', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: textColor, fontSize: '0.75rem', fontWeight: 700 }}
            >
              {MARGIN_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {showDensity && (
            <div>
              <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 800, color: mutedColor, textTransform: 'uppercase', marginBottom: '2px' }}>
                Densidad de Filas y Texto
              </label>
              <select
                value={config.density}
                onChange={e => onChange({ density: e.target.value as DensityMode })}
                style={{ width: '100%', padding: '0.32rem 0.45rem', borderRadius: '6px', border: `1px solid ${borderColor}`, background: inputBg, color: textColor, fontSize: '0.75rem', fontWeight: 700 }}
              >
                {DENSITY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', gridColumn: showSectionKeepToggle || showBorderToggle ? 'span 2' : undefined }}>
            {showSectionKeepToggle && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.keepSectionsTogether}
                  onChange={e => onChange({ keepSectionsTogether: e.target.checked })}
                  style={{ accentColor: '#4f46e5', width: '15px', height: '15px' }}
                />
                No cortar Núcleos / Áreas entre páginas
              </label>
            )}
            {showBorderToggle && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.showOuterBorder}
                  onChange={e => onChange({ showOuterBorder: e.target.checked })}
                  style={{ accentColor: '#4f46e5', width: '15px', height: '15px' }}
                />
                Incluir marco exterior al imprimir
              </label>
            )}
            <button
              type="button"
              onClick={onReset}
              style={{
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.3rem 0.6rem',
                borderRadius: '6px',
                border: `1px solid ${borderColor}`,
                background: inputBg,
                color: mutedColor,
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
              title="Volver a la configuración de hoja predeterminada"
            >
              <RotateCcw size={12} /> Restaurar hoja por defecto
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
