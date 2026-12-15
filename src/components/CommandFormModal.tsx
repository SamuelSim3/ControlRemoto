import React, { useState } from 'react';
import { Command, Kind, KIND_LIST, KIND_MAP } from '../core/model';
import { Modal } from './Modal';

interface CommandFormModalProps {
  existing: Command | null;
  defaultKind: Kind;
  onSave: (command: Command) => void;
  onTest: (command: Command) => void;
  onDelete?: (command: Command) => void;
  onCancel: () => void;
}

function makeId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export const CommandFormModal: React.FC<CommandFormModalProps> = ({
  existing,
  defaultKind,
  onSave,
  onTest,
  onDelete,
  onCancel,
}) => {
  const [label, setLabel] = useState(existing?.label ?? '');
  const [kind, setKind] = useState<Kind>(existing?.kind ?? defaultKind);
  const [data, setData] = useState(existing?.data ?? '');

  const buildCurrent = (): Command => ({
    id: existing?.id ?? makeId(),
    label: label.trim() || 'Botón',
    kind,
    data,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(buildCurrent());
  };

  return (
    <Modal
      title={existing ? 'Editar botón' : 'Nuevo botón'}
      onClose={onCancel}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            {existing && onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(existing)}
                className="px-3 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors whitespace-nowrap"
              >
                Borrar
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-2 text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancelar
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTest(buildCurrent())}
              className="px-4 py-2 text-xs font-medium text-gray-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors whitespace-nowrap"
            >
              Probar
            </button>
            <button
              type="submit"
              form="command-form"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              Guardar
            </button>
          </div>
        </div>
      }
    >
      <form id="command-form" onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="cmd-label">
            Texto del botón
          </label>
          <input
            id="cmd-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Ej: Vol +"
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="cmd-kind">
            Tipo de comando
          </label>
          <select
            id="cmd-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind)}
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {KIND_LIST.map((item) => (
              <option key={item.kind} value={item.kind}>
                {item.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="cmd-data">
            Comando
          </label>
          <textarea
            id="cmd-data"
            rows={3}
            value={data}
            onChange={(e) => setData(e.target.value)}
            placeholder={KIND_MAP[kind].hint}
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
          />
          <p className="mt-1.5 text-xs text-gray-400">{KIND_MAP[kind].hint}</p>
        </div>
      </form>
    </Modal>
  );
};
