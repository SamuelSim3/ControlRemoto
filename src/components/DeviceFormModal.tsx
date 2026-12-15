import React, { useState } from 'react';
import { Device } from '../core/model';
import { Modal } from './Modal';

interface DeviceFormModalProps {
  device: Device;
  isNew: boolean;
  onSave: (updated: Device) => void;
  onForgetPairing?: (updated: Device) => void;
  onCancel: () => void;
}

export const DeviceFormModal: React.FC<DeviceFormModalProps> = ({
  device,
  isNew,
  onSave,
  onForgetPairing,
  onCancel,
}) => {
  const [name, setName] = useState(device.name);
  const [host, setHost] = useState(device.host);
  const [port, setPort] = useState(device.port === 0 ? '' : String(device.port));
  const [mac, setMac] = useState(device.mac);
  const [setId, setSetId] = useState(String(device.setId));
  const [serial, setSerial] = useState(device.serial);
  const [secret, setSecret] = useState(device.secret);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const newHost = host.trim();
    const hostChanged = newHost !== device.host;
    const parsedPort = parseInt(port.trim(), 10);
    const clampedPort = Number.isNaN(parsedPort) ? 0 : Math.min(65535, Math.max(0, parsedPort));
    const parsedSetId = parseInt(setId.trim(), 10);
    const clampedSetId = Number.isNaN(parsedSetId) ? 1 : Math.min(254, Math.max(0, parsedSetId));

    onSave({
      ...device,
      name: name.trim() || 'Equipo',
      host: newHost,
      port: clampedPort,
      mac: mac.trim(),
      setId: clampedSetId,
      serial: serial.trim(),
      secret,
      token: hostChanged ? '' : device.token,
      cert: hostChanged ? '' : device.cert,
    });
  };

  const handleForget = () => {
    if (!onForgetPairing) return;
    onForgetPairing({
      ...device,
      token: '',
      cert: '',
    });
  };

  return (
    <Modal
      title="Equipo"
      onClose={onCancel}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            {!isNew && onForgetPairing && (
              <button
                type="button"
                onClick={handleForget}
                className="px-3 py-2 text-xs font-medium text-gray-300 hover:text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
              >
                Olvidar emparejamiento
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium text-gray-300 hover:text-white bg-transparent hover:bg-white/5 rounded-lg transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="device-form"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              Guardar
            </button>
          </div>
        </div>
      }
    >
      <form id="device-form" onSubmit={handleSave} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-name">
            Nombre
          </label>
          <input
            id="dev-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-host">
              Dirección IP (no necesaria para IR)
            </label>
            <input
              id="dev-host"
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="192.168.1.50"
              className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-port">
              Puerto
            </label>
            <input
              id="dev-port"
              type="number"
              min={0}
              max={65535}
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-mac">
            MAC (para encender por red)
          </label>
          <input
            id="dev-mac"
            type="text"
            value={mac}
            onChange={(e) => setMac(e.target.value)}
            placeholder="AA:BB:CC:DD:EE:FF"
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-setid">
              ID de pantalla (Samsung MDC)
            </label>
            <input
              id="dev-setid"
              type="number"
              min={0}
              max={254}
              value={setId}
              onChange={(e) => setSetId(e.target.value)}
              className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-serial">
              Número de serie (MAXHUB API)
            </label>
            <input
              id="dev-serial"
              type="text"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
              className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1" htmlFor="dev-secret">
            Magic code (MAXHUB), contraseña (PJLink) o PSK (Sony)
          </label>
          <input
            id="dev-secret"
            type="text"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className="w-full px-3 py-2 bg-[#111318] border border-white/10 rounded-lg text-sm font-mono text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </form>
    </Modal>
  );
};
