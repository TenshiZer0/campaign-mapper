import React, { useRef, useState } from 'react';
import {
  rollFormula,
  formatRollBreakdown,
  formatTermLabel,
  findRange,
  serializeCustomRolls,
  parseCustomRollsFile,
  type CustomRollValues,
  type RollResult,
  type RolledTerm,
  type RolledDie,
} from '@/lib/dice';
import type { CustomRoll, RollRange } from '@/lib/types';
import CustomRollEditor from './CustomRollEditor';
import { useDialogs } from './DialogProvider';

/** One past roll, kept for the session */
export interface RollRecord {
  id: string;
  formula: string;
  total: number;
  breakdown: string;
  at: string;
  /** Name of the saved roll, when the roll came from one */
  label?: string;
  /** Text of the result band the total fell in */
  text?: string;
}

interface DicePanelProps {
  history: RollRecord[];
  onRecord: (record: RollRecord) => void;
  onClearHistory: () => void;
  onClose: () => void;
  /** Saved rolls of the open map */
  customRolls: CustomRoll[];
  /** Saved rolls need a map open */
  hasMap: boolean;
  onSaveCustomRoll: (values: CustomRollValues, id?: string) => void;
  onDeleteCustomRoll: (id: string) => void;
  onImportCustomRolls: (rolls: CustomRollValues[]) => void;
}

const QUICK_DICE = ['d2', 'd4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100', 'd66'];
const MAX_HISTORY_SHOWN = 20;

/** Editor state: a new roll (optionally pre-filled) or an existing one */
type EditorState = { kind: 'new'; formula: string } | { kind: 'edit'; roll: CustomRoll } | null;

/** One die face. Percentile and d66 are shown as two dice: tens and units */
const DieFaces: React.FC<{ die: RolledDie; term: RolledTerm & { kind: 'dice' }; index: number }> = ({ die, term, index }) => {
  const dropped = die.dropped ? ' is-dropped' : '';
  const style = { '--i': index } as React.CSSProperties;

  if (die.parts && term.dieKind !== 'standard') {
    const [tens, units] = die.parts;
    return (
      <span className={`dice-pair${dropped}`} style={style} title={String(die.value)}>
        <span className="dice-die">{tens}</span>
        <span className="dice-die">{units}</span>
      </span>
    );
  }

  return <span className={`dice-die${dropped}`} style={style}>{die.value}</span>;
};

/** Sidebar view: roll formulas, save them with the map, and see result texts */
const DicePanel: React.FC<DicePanelProps> = ({
  history,
  onRecord,
  onClearHistory,
  onClose,
  customRolls,
  hasMap,
  onSaveCustomRoll,
  onDeleteCustomRoll,
  onImportCustomRolls,
}) => {
  const [input, setInput] = useState('2d6');
  const [result, setResult] = useState<RollResult | null>(null);
  const [shownLabel, setShownLabel] = useState<string | null>(null);
  const [shownText, setShownText] = useState<string | null>(null);
  const [noBand, setNoBand] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  // Changes on every roll so the faces replay their entrance animation
  const [rollKey, setRollKey] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const { confirm } = useDialogs();

  const roll = (formula: string, saved?: { label: string; ranges: RollRange[] }) => {
    const rolled = rollFormula(formula);
    if (!rolled.ok) {
      setError(rolled.error);
      return;
    }
    const band = saved && saved.ranges.length > 0 ? findRange(saved.ranges, rolled.result.total) : undefined;
    setError(null);
    setNotice(null);
    setResult(rolled.result);
    setShownLabel(saved?.label ?? null);
    setShownText(band?.text ?? null);
    setNoBand(!!saved && saved.ranges.length > 0 && !band);
    setRollKey(k => k + 1);
    onRecord({
      id: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      formula: rolled.result.source,
      total: rolled.result.total,
      breakdown: formatRollBreakdown(rolled.result),
      at: new Date().toISOString(),
      label: saved?.label,
      text: band?.text,
    });
  };

  const rollQuick = (die: string) => {
    setInput(die);
    roll(die);
  };

  const rollSaved = (item: CustomRoll) => {
    setInput(item.formula);
    roll(item.formula, { label: item.name, ranges: item.ranges });
  };

  const handleSave = (values: CustomRollValues) => {
    if (editor?.kind === 'edit') onSaveCustomRoll(values, editor.roll.id);
    else onSaveCustomRoll(values);
    setEditor(null);
  };

  const handleDelete = async (item: CustomRoll) => {
    const ok = await confirm({
      title: 'Excluir dado',
      message: `Excluir o dado "${item.name}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) {
      if (editor?.kind === 'edit' && editor.roll.id === item.id) setEditor(null);
      onDeleteCustomRoll(item.id);
    }
  };

  const handleExport = () => {
    const blob = new Blob([serializeCustomRolls(customRolls)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dados-personalizados.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    const parsed = parseCustomRollsFile(await file.text());
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onImportCustomRolls(parsed.rolls);
    setNotice(`${parsed.rolls.length} ${parsed.rolls.length === 1 ? 'dado importado' : 'dados importados'}.`);
  };

  const shownHistory = history.slice(0, MAX_HISTORY_SHOWN);

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Rolador de Dados</span>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>×</button>
      </div>

      <div className="panel-content">
        <form
          className="dice-form"
          onSubmit={e => {
            e.preventDefault();
            roll(input);
          }}
        >
          <input
            className="form-input"
            value={input}
            placeholder="ex.: 2d6+3, 2d20kh1, d%, 1d66"
            aria-label="Fórmula de dados"
            onChange={e => setInput(e.target.value)}
            autoFocus
          />
          <button className="btn btn-primary" type="submit">Rolar</button>
        </form>
        <button
          className="btn btn-ghost btn-sm dice-save-as"
          disabled={!hasMap || input.trim() === ''}
          title={hasMap ? 'Salvar esta fórmula como dado personalizado' : 'Abra um mapa para salvar dados'}
          onClick={() => setEditor({ kind: 'new', formula: input.trim() })}
        >
          Salvar fórmula como dado
        </button>

        {error && <p className="form-error">{error}</p>}
        {notice && <p className="text-sm text-muted">{notice}</p>}

        <div className="dice-quick" role="group" aria-label="Dados rápidos">
          {QUICK_DICE.map(die => (
            <button key={die} className="btn btn-secondary btn-sm" onClick={() => rollQuick(die)}>
              {die === 'd100' ? 'd%' : die}
            </button>
          ))}
        </div>

        {result && (
          <div className="dice-result">
            {shownLabel && <div className="dice-label">{shownLabel}</div>}
            <div className="dice-total" key={`total-${rollKey}`}>{result.total}</div>
            <div className="dice-breakdown text-sm text-muted">{formatRollBreakdown(result)}</div>
            {shownText && <div className="dice-band-text">{shownText}</div>}
            {noBand && <div className="dice-band-text is-missing">Sem resultado cadastrado para este valor</div>}
            <div className="dice-faces" key={`faces-${rollKey}`}>
              {result.terms.map((term, termIndex) => {
                if (term.kind === 'const') {
                  return (
                    <span key={`c${termIndex}`} className="dice-const">
                      {term.sign === -1 ? '−' : '+'}{term.value}
                    </span>
                  );
                }
                return (
                  <span key={`t${termIndex}`} className="dice-term" title={formatTermLabel(term)}>
                    {term.sign === -1 && <span className="dice-sign">−</span>}
                    {term.dice.map((die, dieIndex) => (
                      <DieFaces key={dieIndex} die={die} term={term} index={dieIndex} />
                    ))}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <section className="dice-custom">
          <div className="dice-history-header">
            <span className="form-label">Meus dados</span>
            <div className="dice-custom-tools">
              <button className="btn btn-ghost btn-sm" disabled={!hasMap || customRolls.length === 0} onClick={handleExport}>
                Exportar
              </button>
              <button className="btn btn-ghost btn-sm" disabled={!hasMap} onClick={() => fileInput.current?.click()}>
                Importar
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleImportFile(file);
                }}
              />
            </div>
          </div>

          {!hasMap && (
            <p className="text-sm text-muted">Abra um mapa para ver e guardar seus dados personalizados.</p>
          )}

          {hasMap && customRolls.length === 0 && editor === null && (
            <p className="text-sm text-muted">Nenhum dado salvo neste mapa ainda.</p>
          )}

          {hasMap && customRolls.length > 0 && (
            <ul className="dice-custom-list">
              {customRolls.map(item => (
                <li key={item.id} className="dice-custom-item">
                  <button className="dice-history-item" onClick={() => rollSaved(item)}>
                    <span className="dice-custom-name">{item.name}</span>
                    <span className="dice-history-formula">{item.formula}</span>
                  </button>
                  <button className="btn btn-ghost btn-sm" title="Editar" onClick={() => setEditor({ kind: 'edit', roll: item })}>✎</button>
                  <button className="btn btn-ghost btn-sm" title="Excluir" onClick={() => handleDelete(item)}>🗑</button>
                </li>
              ))}
            </ul>
          )}

          {hasMap && editor === null && (
            <button className="btn btn-secondary btn-sm" onClick={() => setEditor({ kind: 'new', formula: '' })}>
              + Novo dado
            </button>
          )}

          {editor && (
            <CustomRollEditor
              key={editor.kind === 'edit' ? editor.roll.id : 'new'}
              initial={editor.kind === 'edit' ? editor.roll : undefined}
              initialFormula={editor.kind === 'new' ? editor.formula : undefined}
              onSave={handleSave}
              onCancel={() => setEditor(null)}
            />
          )}
        </section>

        {shownHistory.length > 0 && (
          <section className="dice-history">
            <div className="dice-history-header">
              <span className="form-label">Histórico</span>
              <button className="btn btn-ghost btn-sm" onClick={onClearHistory}>Limpar</button>
            </div>
            <ul className="dice-history-list">
              {shownHistory.map(item => (
                <li key={item.id}>
                  <button className="dice-history-item" onClick={() => { setInput(item.formula); roll(item.formula); }}>
                    <span className="dice-history-formula">{item.label ? `${item.label} · ${item.formula}` : item.formula}</span>
                    <span className="dice-history-total">{item.total}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
};

export default DicePanel;
