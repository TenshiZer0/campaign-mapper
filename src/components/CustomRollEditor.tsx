import React, { useMemo, useState } from 'react';
import type { CustomRoll } from '@/lib/types';
import { validateCustomRoll, type CustomRollValues, type RangeDraft } from '@/lib/dice/custom';
import RollReferencePicker from './RollReferencePicker';

interface CustomRollEditorProps {
  /** Roll being edited; omit to create a new one */
  initial?: CustomRoll;
  /** Formula to start from (for "save as") */
  initialFormula?: string;
  /** Other saved rolls of the map: names and {references} are checked against them */
  others: CustomRoll[];
  onSave: (values: CustomRollValues) => void;
  onCancel: () => void;
}

/** Name, formula and result bands for a saved dice roll */
const CustomRollEditor: React.FC<CustomRollEditorProps> = ({ initial, initialFormula, others, onSave, onCancel }) => {
  const [name, setName] = useState(initial?.name ?? '');
  const [formula, setFormula] = useState(initial?.formula ?? initialFormula ?? '');
  const [ranges, setRanges] = useState<RangeDraft[]>(
    () => (initial?.ranges ?? []).map(r => ({ min: String(r.min), max: String(r.max), text: r.text }))
  );

  const check = useMemo(
    () => validateCustomRoll(name, formula, ranges, others, initial?.id),
    [name, formula, ranges, others, initial]
  );
  // A roll cannot use itself, so it is left out of the picker
  const pickable = others.filter(r => r.id !== initial?.id);
  const canSave = check.errors.length === 0;

  const setRange = (index: number, changes: Partial<RangeDraft>) =>
    setRanges(list => list.map((r, i) => (i === index ? { ...r, ...changes } : r)));

  const save = () => {
    if (!canSave) return;
    onSave({
      name: name.trim(),
      formula: formula.trim(),
      ranges: ranges.map(r => ({ min: Number(r.min), max: Number(r.max), text: r.text.trim() })),
    });
  };

  return (
    <div className="marker-form custom-roll-editor">
      <div className="form-group">
        <label className="form-label" htmlFor="custom-roll-name">Nome</label>
        <input
          id="custom-roll-name"
          className="form-input"
          value={name}
          placeholder="ex.: Encontro na estrada"
          autoFocus
          onChange={e => setName(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="custom-roll-formula">Fórmula</label>
        <input
          id="custom-roll-formula"
          className="form-input"
          value={formula}
          placeholder="ex.: 2d6"
          onChange={e => setFormula(e.target.value)}
        />
        <RollReferencePicker
          rolls={pickable}
          onPick={picked => setFormula(f => `${f}{${picked}}`)}
        />
        {check.possible && (
          <p className="text-sm text-muted custom-roll-possible">
            Resultados possíveis: de {check.possible.min} a {check.possible.max}
          </p>
        )}
      </div>

      <div className="form-group">
        <span className="form-label">Faixas de resultado (opcional)</span>
        <div className="custom-roll-ranges">
          {ranges.map((range, index) => (
            <div key={index} className="custom-roll-range">
              <div className="custom-roll-range-bounds">
                <input
                  className="form-input"
                  inputMode="numeric"
                  placeholder="De"
                  aria-label={`Faixa ${index + 1}: De`}
                  value={range.min}
                  onChange={e => setRange(index, { min: e.target.value })}
                />
                <input
                  className="form-input"
                  inputMode="numeric"
                  placeholder="Até"
                  aria-label={`Faixa ${index + 1}: Até`}
                  value={range.max}
                  onChange={e => setRange(index, { max: e.target.value })}
                />
                <button
                  className="btn btn-ghost btn-sm"
                  title="Remover faixa"
                  onClick={() => setRanges(list => list.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
              <textarea
                className="form-textarea"
                rows={2}
                placeholder="O que acontece neste resultado"
                aria-label={`Faixa ${index + 1}: texto`}
                value={range.text}
                onChange={e => setRange(index, { text: e.target.value })}
              />
            </div>
          ))}
        </div>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setRanges(list => [...list, { min: '', max: '', text: '' }])}
        >
          + Faixa
        </button>
      </div>

      {check.errors.length > 0 && (
        <ul className="form-error custom-roll-messages">
          {check.errors.map(message => <li key={message}>{message}</li>)}
        </ul>
      )}
      {check.warnings.length > 0 && (
        <ul className="text-sm text-muted custom-roll-messages">
          {check.warnings.map(message => <li key={message}>{message}</li>)}
        </ul>
      )}

      <div className="marker-form-actions">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={!canSave}>Salvar</button>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
};

export default CustomRollEditor;
