import React, { useMemo, useState } from 'react';
import type { GridConfig, HexCoord, JournalEntry } from '@/lib/types';
import { getDisplayCoord } from '@/lib/hexUtils';
import { sortJournal } from '@/lib/mapFactory';
import { useDialogs } from './DialogProvider';

export interface JournalFormValues {
  day: number;
  dateLabel?: string;
  title: string;
  text: string;
  hexes: HexCoord[];
}

interface JournalPanelProps {
  entries: JournalEntry[];
  gridConfig: GridConfig;
  /** Hexes being picked on the map right now, or null when not picking */
  picking: HexCoord[] | null;
  onStartPick: (current: HexCoord[]) => void;
  onStopPick: () => void;
  onAdd: (values: JournalFormValues) => void;
  onUpdate: (id: string, values: JournalFormValues) => void;
  onDelete: (id: string) => void;
  onGoTo: (coord: HexCoord) => void;
  onClose: () => void;
}

/** 'new', an entry id being edited, or null */
type FormTarget = 'new' | string | null;

function nextDay(entries: JournalEntry[]): number {
  return entries.length === 0 ? 1 : Math.max(...entries.map(e => e.day));
}

/** Sidebar view for the campaign diary: entries grouped by campaign day */
const JournalPanel: React.FC<JournalPanelProps> = ({
  entries,
  gridConfig,
  picking,
  onStartPick,
  onStopPick,
  onAdd,
  onUpdate,
  onDelete,
  onGoTo,
  onClose,
}) => {
  const [formFor, setFormFor] = useState<FormTarget>(null);
  const [search, setSearch] = useState('');
  const { confirm } = useDialogs();

  const sorted = useMemo(() => sortJournal(entries), [entries]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(e =>
      e.title.toLowerCase().includes(q) ||
      e.text.toLowerCase().includes(q) ||
      (e.dateLabel ?? '').toLowerCase().includes(q)
    );
  }, [sorted, search]);

  // Group consecutive entries by campaign day
  const groups = useMemo(() => {
    const result: { day: number; items: JournalEntry[] }[] = [];
    for (const entry of visible) {
      const last = result[result.length - 1];
      if (last && last.day === entry.day) {
        last.items.push(entry);
      } else {
        result.push({ day: entry.day, items: [entry] });
      }
    }
    return result;
  }, [visible]);

  const openForm = (target: FormTarget) => {
    if (picking) onStopPick();
    setFormFor(target);
  };

  const closeForm = () => {
    if (picking) onStopPick();
    setFormFor(null);
  };

  const handleDelete = async (entry: JournalEntry) => {
    const ok = await confirm({
      title: 'Excluir registro',
      message: `Excluir o registro "${entry.title}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) {
      if (formFor === entry.id) closeForm();
      onDelete(entry.id);
    }
  };

  const editing = formFor && formFor !== 'new' ? entries.find(e => e.id === formFor) : undefined;

  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Diário da Campanha</span>
        <div className="flex items-center gap-2">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => openForm('new')}
            disabled={formFor === 'new'}
          >
            + Registro
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => { closeForm(); onClose(); }}>×</button>
        </div>
      </div>

      <div className="panel-content">
        {formFor === 'new' && (
          <JournalForm
            key="new"
            defaultDay={nextDay(entries)}
            picking={picking}
            onStartPick={onStartPick}
            onStopPick={onStopPick}
            gridConfig={gridConfig}
            onSave={values => {
              onAdd(values);
              closeForm();
            }}
            onCancel={closeForm}
          />
        )}

        {editing && (
          <JournalForm
            key={editing.id}
            initial={editing}
            defaultDay={editing.day}
            picking={picking}
            onStartPick={onStartPick}
            onStopPick={onStopPick}
            gridConfig={gridConfig}
            onSave={values => {
              onUpdate(editing.id, values);
              closeForm();
            }}
            onCancel={closeForm}
          />
        )}

        {entries.length === 0 && formFor === null && (
          <p className="text-sm text-muted">
            Registre o que acontece na campanha por dia, sem precisar procurar hexágono por hexágono.
            Cada registro pode ser vinculado aos hexágonos onde aconteceu; clique neles para ir até o local.
          </p>
        )}

        {entries.length > 0 && (
          <input
            className="form-input journal-search"
            placeholder="Buscar no diário..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        )}

        {entries.length > 0 && visible.length === 0 && (
          <p className="text-sm text-muted">Nenhum registro encontrado.</p>
        )}

        {groups.map(group => (
          <section key={group.day} className="journal-day">
            <h3 className="journal-day-heading">Dia {group.day}</h3>
            <div className="marker-list">
              {group.items.map(entry => {
                if (formFor === entry.id) return null;
                return (
                  <article key={entry.id} className="marker-list-row journal-entry">
                    <div className="journal-entry-header">
                      <span className="journal-entry-title">{entry.title}</span>
                      {entry.dateLabel && (
                        <span className="journal-entry-date text-sm text-muted">{entry.dateLabel}</span>
                      )}
                    </div>
                    {entry.text && <p className="journal-entry-text">{entry.text}</p>}
                    {entry.hexes.length > 0 && (
                      <div className="journal-entry-hexes">
                        {entry.hexes.map(coord => (
                          <button
                            key={`${coord.q},${coord.r}`}
                            className="journal-hex-chip"
                            onClick={() => onGoTo(coord)}
                            title="Ir até o hexágono"
                          >
                            {getDisplayCoord(coord, gridConfig)}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="marker-list-actions">
                      <button className="btn btn-ghost btn-sm" onClick={() => openForm(entry.id)}>Editar</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(entry)}>Excluir</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

interface JournalFormProps {
  initial?: JournalEntry;
  defaultDay: number;
  picking: HexCoord[] | null;
  onStartPick: (current: HexCoord[]) => void;
  onStopPick: () => void;
  gridConfig: GridConfig;
  onSave: (values: JournalFormValues) => void;
  onCancel: () => void;
}

const JournalForm: React.FC<JournalFormProps> = ({
  initial,
  defaultDay,
  picking,
  onStartPick,
  onStopPick,
  gridConfig,
  onSave,
  onCancel,
}) => {
  const [dayText, setDayText] = useState(String(defaultDay));
  const [dateLabel, setDateLabel] = useState(initial?.dateLabel ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.text ?? '');
  // Hexes chosen before the last pick; while picking, the map's picks are shown instead
  const [savedHexes, setSavedHexes] = useState<HexCoord[]>(initial?.hexes ?? []);

  const day = Number(dayText);
  const validDay = dayText.trim() !== '' && Number.isInteger(day);
  const hexes = picking ?? savedHexes;
  const canSave = validDay && title.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    if (picking) onStopPick();
    onSave({
      day,
      dateLabel: dateLabel.trim() || undefined,
      title: title.trim(),
      text: text.trim(),
      hexes,
    });
  };

  const finishPick = () => {
    if (picking) setSavedHexes(picking);
    onStopPick();
  };

  const cancel = () => {
    if (picking) onStopPick();
    onCancel();
  };

  return (
    <div className="marker-form journal-form">
      <div className="form-row">
        <div className="form-group">
          <label className="form-label" htmlFor="journal-day">Dia</label>
          <input
            id="journal-day"
            className="form-input"
            type="number"
            step={1}
            value={dayText}
            onChange={e => setDayText(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="journal-date">Data no mundo</label>
          <input
            id="journal-date"
            className="form-input"
            value={dateLabel}
            placeholder="opcional"
            onChange={e => setDateLabel(e.target.value)}
          />
        </div>
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="journal-title">Título</label>
        <input
          id="journal-title"
          className="form-input"
          value={title}
          placeholder="ex.: Emboscada na ponte"
          autoFocus={!initial}
          onChange={e => setTitle(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') cancel();
          }}
        />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="journal-text">O que aconteceu</label>
        <textarea
          id="journal-text"
          className="form-textarea"
          value={text}
          rows={5}
          onChange={e => setText(e.target.value)}
        />
      </div>

      <div className="form-group">
        <span className="form-label">Hexágonos</span>
        <div className="journal-entry-hexes">
          {hexes.length === 0 && (
            <span className="text-sm text-muted">Nenhum hexágono vinculado</span>
          )}
          {hexes.map(coord => (
            <span key={`${coord.q},${coord.r}`} className="journal-hex-chip">
              {getDisplayCoord(coord, gridConfig)}
            </span>
          ))}
        </div>
        {picking ? (
          <p className="text-sm text-muted journal-pick-hint">
            Clique nos hexágonos no mapa para adicionar ou remover. Clique de novo para tirar.
          </p>
        ) : null}
        <div className="marker-list-actions">
          {picking ? (
            <>
              <button className="btn btn-primary btn-sm" onClick={finishPick}>Concluir seleção</button>
              <button className="btn btn-ghost btn-sm" onClick={onStopPick}>Cancelar seleção</button>
            </>
          ) : (
            <button className="btn btn-secondary btn-sm" onClick={() => onStartPick(savedHexes)}>
              Escolher no mapa
            </button>
          )}
        </div>
      </div>

      <div className="marker-form-actions">
        <button className="btn btn-primary btn-sm" onClick={save} disabled={!canSave}>
          Salvar
        </button>
        <button className="btn btn-ghost btn-sm" onClick={cancel}>Cancelar</button>
      </div>
    </div>
  );
};

export default JournalPanel;
