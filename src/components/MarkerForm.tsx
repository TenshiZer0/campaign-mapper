import React, { useState } from 'react';
import type { Marker } from '@/lib/types';
import { MARKER_ICONS, MARKER_ICON_KEYS, findLookAlike, getDefaultLook } from '@/lib/markerIcons';
import { MARKER_COLORS, getContrastText } from '@/lib/palette';
import { DEFAULT_TRAIL_OPTIONS, getTrailMoveCount, type TrailOptions } from '@/lib/mapFactory';

export interface MarkerFormValues {
  name: string;
  icon: string;
  color: string;
  trail: TrailOptions;
}

interface MarkerFormProps {
  /** All markers, for the look-alike warning and new-marker defaults */
  markers: Marker[];
  /** Marker being edited; omit to create a new one */
  editing?: Marker;
  onSave: (values: MarkerFormValues) => void;
  onCancel: () => void;
  /** Trail actions apply right away (edit mode only) */
  onUndoTrailStep?: () => void;
  onClearTrail?: () => void;
}

/** Inline form for creating or editing a marker's name, icon and color */
const MarkerForm: React.FC<MarkerFormProps> = ({
  markers,
  editing,
  onSave,
  onCancel,
  onUndoTrailStep,
  onClearTrail,
}) => {
  // Set once on open; later marker changes don't reset what's being typed
  const [values, setValues] = useState<MarkerFormValues>(() => {
    const trail: TrailOptions = editing?.trail
      ? {
        record: editing.trail.record,
        visible: editing.trail.visible,
        markExplored: editing.trail.markExplored,
      }
      : { ...DEFAULT_TRAIL_OPTIONS };
    return editing
      ? { name: editing.name, icon: editing.icon, color: editing.color, trail }
      : { name: '', ...getDefaultLook(markers), trail };
  });

  const setTrail = (changes: Partial<TrailOptions>) =>
    setValues(v => ({ ...v, trail: { ...v.trail, ...changes } }));

  // Live step count from the saved marker (undo/clear apply immediately)
  const stepCount = getTrailMoveCount(editing?.trail);

  const isCustomColor = !MARKER_COLORS.some(c => c.toLowerCase() === values.color.toLowerCase());
  const lookAlike = findLookAlike(markers, values.icon, values.color, editing?.id);
  const canSave = values.name.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    onSave({ ...values, name: values.name.trim() });
  };

  return (
    <div className="marker-form">
      <div className="form-group">
        <label className="form-label" htmlFor="marker-form-name">Nome</label>
        <input
          id="marker-form-name"
          className="form-input"
          value={values.name}
          placeholder="ex.: Grupo"
          autoFocus
          onChange={e => setValues(v => ({ ...v, name: e.target.value }))}
          onKeyDown={e => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') onCancel();
          }}
        />
      </div>

      <div className="form-group">
        <span className="form-label">Ícone</span>
        <div className="marker-icon-grid" role="radiogroup" aria-label="Ícone">
          {MARKER_ICON_KEYS.map(key => {
            const Icon = MARKER_ICONS[key];
            const selected = values.icon === key;
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={key}
                className={`marker-icon-option ${selected ? 'selected' : ''}`}
                style={selected ? { background: values.color, borderColor: values.color } : undefined}
                onClick={() => setValues(v => ({ ...v, icon: key }))}
              >
                <Icon size={18} color={selected ? getContrastText(values.color) : 'currentColor'} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="form-group">
        <span className="form-label">Cor</span>
        <div className="marker-color-row" role="radiogroup" aria-label="Cor">
          {MARKER_COLORS.map(color => {
            const selected = values.color.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={color}
                className={`marker-color-option ${selected ? 'selected' : ''}`}
                style={{ background: color }}
                onClick={() => setValues(v => ({ ...v, color }))}
              />
            );
          })}
          {/* Custom color: rainbow circle until a custom color is picked */}
          <label
            className={`marker-color-option marker-color-custom ${isCustomColor ? 'selected' : ''}`}
            style={isCustomColor ? { background: values.color } : undefined}
          >
            <input
              type="color"
              aria-label="Cor personalizada"
              value={values.color}
              onChange={e => setValues(v => ({ ...v, color: e.target.value }))}
            />
          </label>
        </div>
      </div>

      <div className="form-group">
        <span className="form-label">Trilha</span>
        <label className="marker-form-check">
          <input
            type="checkbox"
            checked={values.trail.record}
            onChange={e => setTrail({ record: e.target.checked })}
          />
          Gravar trilha
        </label>
        <label className="marker-form-check">
          <input
            type="checkbox"
            checked={values.trail.visible}
            onChange={e => setTrail({ visible: e.target.checked })}
          />
          Mostrar trilha no mapa
        </label>
        <label className={`marker-form-check ${values.trail.record ? '' : 'disabled'}`}>
          <input
            type="checkbox"
            checked={values.trail.markExplored}
            disabled={!values.trail.record}
            onChange={e => setTrail({ markExplored: e.target.checked })}
          />
          Marcar hexágonos como explorados ao mover para cá
        </label>
        {editing && stepCount > 0 && (
          <div className="marker-form-trail-steps">
            <span className="text-sm text-muted">
              {stepCount} {stepCount === 1 ? 'passo' : 'passos'}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onUndoTrailStep}>
              ↶ Desfazer passo
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearTrail}>
              Limpar trilha
            </button>
          </div>
        )}
      </div>

      {lookAlike && (
        <div className="marker-form-warning" role="status">
          ⚠ Parece igual a "{lookAlike.name}": mesmo ícone e cor.
        </div>
      )}

      <div className="marker-form-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!canSave}>
          Salvar
        </button>
      </div>
    </div>
  );
};

export default MarkerForm;
