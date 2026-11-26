import React, { useState } from 'react';
import { ALL_BANKS, DIGITAL_BANKS, INSTITUTIONAL_BANKS } from '../src/utils/banks';

interface BankSelectProps {
  value: string;
  onChange: (value: string) => void;
  selectClassName?: string;
  inputClassName?: string;
}

export const BankSelect: React.FC<BankSelectProps> = ({
  value,
  onChange,
  selectClassName = '',
  inputClassName = '',
}) => {
  const isCustomExisting = Boolean(value && !ALL_BANKS.includes(value) && value !== 'Outro');
  const [manualOther, setManualOther] = useState(value === 'Outro' || isCustomExisting);

  const showOtherInput = manualOther || value === 'Outro' || isCustomExisting;
  const selectValue = showOtherInput ? 'Outro' : value;

  return (
    <div className="space-y-2">
      <select
        value={selectValue}
        onChange={e => {
          const next = e.target.value;
          if (next === 'Outro') {
            setManualOther(true);
            if (ALL_BANKS.includes(value) || !value) {
              onChange('');
            }
          } else {
            setManualOther(false);
            onChange(next);
          }
        }}
        className={selectClassName}
      >
        <option value="">Selecione o banco...</option>
        <optgroup label="Bancos Digitais">
          {DIGITAL_BANKS.map(b => <option key={b} value={b}>{b}</option>)}
        </optgroup>
        <optgroup label="Bancos Institucionais">
          {INSTITUTIONAL_BANKS.map(b => <option key={b} value={b}>{b}</option>)}
        </optgroup>
        <option value="Outro">Outro</option>
      </select>

      {showOtherInput && (
        <input
          type="text"
          value={value === 'Outro' ? '' : value}
          onChange={e => onChange(e.target.value)}
          placeholder="Digite o nome ou código do banco..."
          className={inputClassName || selectClassName}
          autoFocus
        />
      )}
    </div>
  );
};
