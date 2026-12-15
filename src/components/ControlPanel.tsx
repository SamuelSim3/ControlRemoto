import React, { useRef, useState } from 'react';
import { Pencil, Plus, Settings, Activity, Trash2, Loader2 } from 'lucide-react';
import { Command, Device, Kind, OpenPort } from '../core/model';
import { CommandFormModal } from './CommandFormModal';
import { DeviceFormModal } from './DeviceFormModal';
import { Modal } from './Modal';

interface ControlPanelProps {
  device: Device;
  onSend: (device: Device, command: Command) => Promise<void>;
  onUpdateDevice: (device: Device) => void;
  onDeleteDevice: (deviceId: string) => void;
  onShowToast: (text: string, tone?: 'info' | 'error') => void;
}

type DiagnoseState =
  | null
  | { loading: true }
  | { loading: false; open: OpenPort[]; error?: string };

export const ControlPanel: React.FC<ControlPanelProps> = ({
  device,
  onSend,
  onUpdateDevice,
  onDeleteDevice,
  onShowToast,
}) => {
  // undefined = closed, null = creating new, Command = editing existing
  const [editingCommand, setEditingCommand] = useState<Command | null | undefined>(undefined);
  const [editingDevice, setEditingDevice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [diagnoseState, setDiagnoseState] = useState<DiagnoseState>(null);

  const longPressTimer = useRef<number | null>(null);
  const longPressTriggered = useRef(false);

  const clearLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handlePointerDown = (command: Command) => {
    clearLongPress();
    longPressTriggered.current = false;
    longPressTimer.current = window.setTimeout(() => {
      longPressTriggered.current = true;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(15);
      }
      setEditingCommand(command);
    }, 500);
  };

  const handleButtonClick = (command: Command) => {
    if (longPressTriggered.current) {
      longPressTriggered.current = false;
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(8);
    }
    void onSend(device, command);
  };

  const handleSaveCommand = (cmd: Command) => {
    const exists = device.commands.some((c) => c.id === cmd.id);
    const nextCommands = exists
      ? device.commands.map((c) => (c.id === cmd.id ? cmd : c))
      : [...device.commands, cmd];
    onUpdateDevice({ ...device, commands: nextCommands });
    setEditingCommand(undefined);
  };

  const handleDeleteCommand = (cmd: Command) => {
    const nextCommands = device.commands.filter((c) => c.id !== cmd.id);
    onUpdateDevice({ ...device, commands: nextCommands });
    setEditingCommand(undefined);
  };

  const handleDiagnose = async () => {
    if (!device.host.trim()) {
      onShowToast('Falta la IP del equipo', 'error');
      return;
    }
    setDiagnoseState({ loading: true });
    try {
      const res = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: device.host }),
      });
      const body = (await res.json()) as { open?: OpenPort[]; error?: string };
      if (!res.ok) {
        setDiagnoseState({ loading: false, open: [], error: body.error || 'No se pudo probar la conexión' });
        return;
      }
      setDiagnoseState({ loading: false, open: body.open ?? [] });
    } catch {
      setDiagnoseState({ loading: false, open: [], error: 'No se pudo comunicar con el servidor local' });
    }
  };

  const defaultKind =
    device.commands.length > 0 ? device.commands[device.commands.length - 1].kind : Kind.IR_NEC;

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/10">
        <h2 className="text-xl font-semibold text-gray-100 truncate">{device.name}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400">
          {device.host ? (
            <>
              <span className="font-mono">{device.host}</span>
              {device.port > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Puerto {device.port}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          <span className="tabular-nums">
            {device.commands.length} {device.commands.length === 1 ? 'botón' : 'botones'}
          </span>
        </div>
      </div>

      {device.commands.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-xl border border-dashed border-white/10 bg-[#14171d] text-sm text-gray-400">
          Este equipo aún no tiene botones. Usa «+ Agregar botón» para crear el primero.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {device.commands.map((command) => (
            <div key={command.id} className="relative group">
              <button
                type="button"
                onPointerDown={() => handlePointerDown(command)}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerLeave={clearLongPress}
                onClick={() => handleButtonClick(command)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearLongPress();
                  setEditingCommand(command);
                }}
                title="Clic para enviar · Mantén presionado o clic derecho para editar"
                className="w-full min-h-[64px] px-2.5 py-2 flex items-center justify-center text-center rounded-xl bg-[#1c2029] hover:bg-[#252a36] active:scale-[0.97] border border-white/10 text-sm font-medium text-gray-100 transition-all duration-100 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              >
                <span className="line-clamp-2 leading-tight">{command.label}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingCommand(command)}
                aria-label={`Editar ${command.label}`}
                className="absolute top-1 right-1 p-1 rounded-md text-gray-400 hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-gray-400">
        Mantén presionado un botón para editarlo.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => setEditingCommand(null)}
          className="min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Agregar botón</span>
        </button>

        <button
          type="button"
          onClick={() => setEditingDevice(true)}
          className="min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-[#1c2029] hover:bg-[#252a36] border border-white/10 text-sm font-medium text-gray-200 transition-colors whitespace-nowrap"
        >
          <Settings className="w-4 h-4 shrink-0 text-gray-400" />
          <span>Datos del equipo</span>
        </button>

        <button
          type="button"
          onClick={handleDiagnose}
          className="min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-[#1c2029] hover:bg-[#252a36] border border-white/10 text-sm font-medium text-gray-200 transition-colors whitespace-nowrap"
        >
          <Activity className="w-4 h-4 shrink-0 text-gray-400" />
          <span>Probar conexión</span>
        </button>

        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-[#1c2029] hover:bg-red-500/15 border border-white/10 hover:border-red-500/30 text-sm font-medium text-red-400 transition-colors whitespace-nowrap"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Eliminar equipo</span>
        </button>
      </div>

      {editingCommand !== undefined && (
        <CommandFormModal
          existing={editingCommand}
          defaultKind={defaultKind}
          onSave={handleSaveCommand}
          onTest={(cmd) => {
            void onSend(device, cmd);
          }}
          onDelete={editingCommand ? handleDeleteCommand : undefined}
          onCancel={() => setEditingCommand(undefined)}
        />
      )}

      {editingDevice && (
        <DeviceFormModal
          device={device}
          isNew={false}
          onSave={(updated) => {
            onUpdateDevice(updated);
            setEditingDevice(false);
          }}
          onForgetPairing={(updated) => {
            onUpdateDevice(updated);
            setEditingDevice(false);
            onShowToast('Emparejamiento olvidado', 'info');
          }}
          onCancel={() => setEditingDevice(false)}
        />
      )}

      {confirmDelete && (
        <Modal
          title="Eliminar equipo"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onDeleteDevice(device.id);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-500 rounded-lg transition-colors"
              >
                Eliminar
              </button>
            </>
          }
        >
          <p>¿Eliminar {device.name} y sus botones?</p>
        </Modal>
      )}

      {diagnoseState && (
        <Modal
          title={diagnoseState.loading ? undefined : 'Resultado'}
          onClose={diagnoseState.loading ? undefined : () => setDiagnoseState(null)}
          footer={
            diagnoseState.loading ? undefined : (
              <button
                type="button"
                onClick={() => setDiagnoseState(null)}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
              >
                Aceptar
              </button>
            )
          }
        >
          {diagnoseState.loading ? (
            <div className="flex items-center gap-3 py-2">
              <Loader2 className="w-5 h-5 text-blue-400 animate-spin shrink-0" />
              <span>Probando {device.host}…</span>
            </div>
          ) : diagnoseState.error ? (
            <p className="text-red-300">{diagnoseState.error}</p>
          ) : diagnoseState.open.length === 0 ? (
            <p className="leading-relaxed">
              No respondió ningún puerto común en <span className="font-mono">{device.host}</span>.
              Revisa que el equipo esté encendido, que la IP sea la correcta y que esté en la misma red.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-gray-300">
                Puertos abiertos en <span className="font-mono text-white">{device.host}</span>:
              </p>
              <ul className="divide-y divide-white/5 rounded-lg bg-[#111318] border border-white/10">
                {diagnoseState.open.map((item) => (
                  <li key={item.port} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="font-mono text-blue-400 tabular-nums">{item.port}</span>
                    <span className="text-gray-200">{item.name}</span>
                  </li>
                ))}
              </ul>
              {device.port > 0 && (
                <p className="text-xs leading-relaxed text-gray-300">
                  {diagnoseState.open.some((item) => item.port === device.port)
                    ? `El puerto configurado (${device.port}) sí responde.`
                    : `El puerto configurado (${device.port}) NO responde. Edita el equipo o crea uno nuevo con el puerto que corresponda a tu pantalla.`}
                </p>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
