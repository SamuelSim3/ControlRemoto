import { useCallback, useEffect, useState } from 'react';
import { Command, Device, Kind } from '../core/model';
import { buildIrSignal } from '../core/ir';

const STORAGE_KEY = 'control_remoto.devices';

function makeId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadDevices(): Device[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validKinds = new Set<string>(Object.values(Kind));
    return parsed.map((d) => {
      const commands: Command[] = Array.isArray(d.commands)
        ? d.commands
            .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
            .filter((c: Record<string, unknown>) => typeof c.kind === 'string' && validKinds.has(c.kind))
            .map((c: Record<string, unknown>) => ({
              id: typeof c.id === 'string' && c.id ? c.id : makeId(),
              label: typeof c.label === 'string' ? c.label : 'Botón',
              kind: c.kind as Kind,
              data: typeof c.data === 'string' ? c.data : '',
            }))
        : [];
      return {
        id: typeof d.id === 'string' && d.id ? d.id : makeId(),
        name: typeof d.name === 'string' ? d.name : 'Equipo',
        host: typeof d.host === 'string' ? d.host : '',
        port: typeof d.port === 'number' ? d.port : 0,
        mac: typeof d.mac === 'string' ? d.mac : '',
        serial: typeof d.serial === 'string' ? d.serial : '',
        secret: typeof d.secret === 'string' ? d.secret : '',
        setId: typeof d.setId === 'number' ? d.setId : 1,
        token: typeof d.token === 'string' ? d.token : '',
        cert: typeof d.cert === 'string' ? d.cert : '',
        commands,
      };
    });
  } catch {
    return [];
  }
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export function useDeviceStore() {
  const [devices, setDevices] = useState<Device[]>(() => loadDevices());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
    } catch {
      // ignore storage quota errors
    }
  }, [devices]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const addDevice = useCallback((device: Device) => {
    setDevices((prev) => [...prev, device]);
  }, []);

  const updateDevice = useCallback((updated: Device) => {
    setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  }, []);

  const deleteDevice = useCallback((deviceId: string) => {
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
  }, []);

  const sendCommand = useCallback(
    async (device: Device, command: Command) => {
      const isIr = command.kind.startsWith('IR_');
      if (isIr) {
        try {
          const signal = buildIrSignal(command.kind, command.data);
          showToast(
            `Este dispositivo no tiene emisor IR físico (señal lista: ${signal.frequency} Hz, ${signal.pattern.length} pulsos)`,
            'error'
          );
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Comando IR no válido', 'error');
        }
        return;
      }

      try {
        const res = await fetch('/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device, command }),
        });
        const body = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          token?: string;
          cert?: string;
          updatedPairing?: boolean;
        };
        if (!res.ok) {
          showToast(body.error || 'No se pudo enviar', 'error');
          return;
        }
        if (body.updatedPairing) {
          setDevices((prev) =>
            prev.map((d) =>
              d.id === device.id
                ? {
                    ...d,
                    token: body.token ?? d.token,
                    cert: body.cert ?? d.cert,
                  }
                : d
            )
          );
        }
        if (body.message) {
          showToast(body.message, 'info');
        }
      } catch {
        showToast('No se pudo comunicar con el servidor local', 'error');
      }
    },
    [showToast]
  );

  return {
    devices,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    addDevice,
    updateDevice,
    deleteDevice,
    sendCommand,
  };
}
