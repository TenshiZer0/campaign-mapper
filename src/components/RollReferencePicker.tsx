import React from 'react';

interface RollReferencePickerProps {
  /** Saved rolls that can be used in a formula */
  rolls: { id: string; name: string }[];
  /** Called with the name to put into the formula, as {Name} */
  onPick: (name: string) => void;
}

/** Dropdown that inserts a saved roll into a formula as {Name} */
const RollReferencePicker: React.FC<RollReferencePickerProps> = ({ rolls, onPick }) => {
  if (rolls.length === 0) return null;
  return (
    <select
      className="form-select roll-reference-picker"
      aria-label="Inserir dado salvo na fórmula"
      value=""
      onChange={e => {
        if (e.target.value) onPick(e.target.value);
      }}
    >
      <option value="">Inserir dado salvo…</option>
      {rolls.map(roll => (
        <option key={roll.id} value={roll.name}>{roll.name}</option>
      ))}
    </select>
  );
};

export default RollReferencePicker;
