import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Radar, Tv, Loader2 } from 'lucide-react';
import { Device, FoundDevice } from './core/model';
import { createDeviceFromTemplate, TEMPLATE_TITLES } from './core/templates';
import { useDeviceStore } from './store/useDeviceStore';
import { ControlPanel } from './components/ControlPanel';
import { DeviceFormModal } from './components/DeviceFormModal';
import { Modal } from './components/Modal';

type ScanState =
  | null
  | { loading: true }
  | { loading: false; found: FoundDevice[]; error?: string };

export function App() {
  const {
    devices,
    toast,
    dismissToast,
    showToast,
    addDevice,
    updateDevice,
    deleteDevice,
    sendCommand,
  } = useDeviceStore();

  const [selectedId, setSelectedId] = useState<string | null>(() => devices[0]?.id ?? null);
  const [mobileView, setMobileView] = useState<'list' | 'control'>('list');
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [draftDevice, setDraftDevice] = useState<Device | null>(null);
  const [scanState, setScanState] = useState<ScanState>(null);

  useEffect(() => {
    if (selectedId && !devices.some((d) => d.id === selectedId)) {
      setSelectedId(devices[0]?.id ?? null);
      setMobileView('list');
    } else if (!selectedId && devices.length > 0) {
      setSelectedId(devices[0].id);
    }
  }, [devices, selectedId]);

  const selectedDevice = devices.find((d) => d.id === selectedId) ?? null;

  const handleSelectDevice = (id: string) => {
    setSelectedId(id);
    setMobileView('control');
  };

  const handlePickTemplate = (index: number) => {
    setShowTemplatePicker(false);
    setDraftDevice(createDeviceFromTemplate(index));
  };

  const handleScanNetwork = async () => {
    setScanState({ loading: true });
    try {
      const res = await fetch('/api/scan', { method: 'POST' });
      const body = (await res.json()) as { found?: FoundDevice[]; error?: string };
      if (!res.ok) {
        setScanState({ loading: false, found: [], error: body.error || 'No se pudo buscar' });
        return;
      }
      setScanState({ loading: false, found: body.found ?? [] });
    } catch {
      setScanState({ loading: false, found: [], error: 'No se pudo buscar en la red local' });
    }
  };

  const handleSelectFound = (item: FoundDevice) => {
    const idx = TEMPLATE_TITLES.indexOf(item.template);
    const device = createDeviceFromTemplate(idx >= 0 ? idx : TEMPLATE_TITLES.length - 1);
    device.host = item.ip;
    // En Sony el puerto detectado no es el de control (80).
    if (!item.template.startsWith('Sony')) {
      device.port = item.port;
    }
    setScanState(null);
    setDraftDevice(device);
  };

  const handleSaveDraft = (created: Device) => {
    addDevice(created);
    setSelectedId(created.id);
    setMobileView('control');
    setDraftDevice(null);
  };

  return (
    <div className="min-h-screen bg-[#0f1115] text-gray-100 flex flex-col">
      <header className="sticky top-0 z-30 h-14 border-b border-white/10 bg-[#14171d]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {mobileView === 'control' && selectedDevice ? (
            <div className="flex items-center gap-2 min-w-0 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileView('list')}
                className="min-h-[40px] px-2 -ml-2 flex items-center gap-1 text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Mis equipos</span>
              </button>
              <span className="text-gray-600 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-sm font-semibold text-gray-100 truncate">
                {selectedDevice.name}
              </span>
            </div>
          ) : null}

          <div
            className={`items-center gap-3 ${
              mobileView === 'control' && selectedDevice ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <span className="text-base font-bold tracking-tight text-gray-100 whitespace-nowrap shrink-0">
              Control Remoto
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowTemplatePicker(true)}
              className="min-h-[36px] px-3.5 py-1.5 flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar equipo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-8 items-start">
          <section
            aria-label="Mis equipos"
            className={`space-y-4 ${
              mobileView === 'control' && selectedDevice ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="flex items-center justify-between">
              <h1 className="text-sm font-semibold text-gray-300">Mis equipos</h1>
              <span className="text-xs text-gray-500 tabular-nums">{devices.length}</span>
            </div>

            {devices.length === 0 ? (
              <p className="py-6 px-4 rounded-xl bg-[#161920] border border-white/10 text-sm text-gray-400">
                Agrega tu primer equipo.
              </p>
            ) : (
              <div className="space-y-2">
                {devices.map((device) => {
                  const isActive = selectedDevice?.id === device.id;
                  return (
                    <button
                      key={device.id}
                      type="button"
                      onClick={() => handleSelectDevice(device.id)}
                      className={`w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-blue-600/15 border-blue-500/40 text-white'
                          : 'bg-[#161920] hover:bg-[#1c2029] border-white/10 text-gray-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{device.name}</div>
                        {device.host && (
                          <div className="mt-0.5 text-xs font-mono text-gray-400 truncate">
                            {device.host}
                          </div>
                        )}
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-blue-400' : 'text-gray-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleScanNetwork}
                className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-[#161920] hover:bg-[#1c2029] border border-white/10 text-sm font-medium text-gray-200 transition-colors whitespace-nowrap"
              >
                <Radar className="w-4 h-4 text-gray-400 shrink-0" />
                <span>Buscar en la red</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTemplatePicker(true)}
                className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-center gap-2 rounded-xl bg-[#161920] hover:bg-[#1c2029] border border-white/10 text-sm font-medium text-gray-200 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-gray-400 shrink-0" />
                <span>Agregar equipo</span>
              </button>
            </div>
          </section>

          <section
            aria-label="Control del equipo"
            className={`${
              mobileView === 'list' ? 'hidden lg:block' : 'block'
            }`}
          >
            {selectedDevice ? (
              <div className="p-5 sm:p-6 rounded-2xl bg-[#161920] border border-white/10">
                <ControlPanel
                  key={selectedDevice.id}
                  device={selectedDevice}
                  onSend={sendCommand}
                  onUpdateDevice={updateDevice}
                  onDeleteDevice={(id) => {
                    deleteDevice(id);
                    setMobileView('list');
                  }}
                  onShowToast={showToast}
                />
              </div>
            ) : (
              <div className="p-10 rounded-2xl bg-[#161920] border border-white/10 flex flex-col items-center justify-center text-center min-h-[320px]">
                <Tv className="w-8 h-8 text-gray-500 mb-3" />
                <p className="text-sm font-medium text-gray-300">
                  Ningún equipo seleccionado
                </p>
                <p className="mt-1 text-xs text-gray-400 max-w-xs">
                  Elige una plantilla con «Agregar equipo» o busca equipos encendidos en tu red local.
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      {showTemplatePicker && (
        <Modal
          title="Tipo de equipo"
          onClose={() => setShowTemplatePicker(false)}
          footer={
            <button
              type="button"
              onClick={() => setShowTemplatePicker(false)}
              className="px-4 py-2 text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            >
              Cancelar
            </button>
          }
        >
          <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-[#111318] overflow-hidden">
            {TEMPLATE_TITLES.map((title, index) => (
              <button
                key={title}
                type="button"
                onClick={() => handlePickTemplate(index)}
                className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-left text-sm text-gray-200 hover:bg-white/5 hover:text-white transition-colors"
              >
                <span>{title}</span>
                <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
              </button>
            ))}
          </div>
        </Modal>
      )}

      {draftDevice && (
        <DeviceFormModal
          device={draftDevice}
          isNew={true}
          onSave={handleSaveDraft}
          onCancel={() => setDraftDevice(null)}
        />
      )}

      {scanState && (
        <Modal
          title={
            scanState.loading
              ? undefined
              : scanState.error
                ? 'Buscar en la red'
                : scanState.found.length > 0
                  ? 'Equipos encontrados'
                  : 'Buscar en la red'
          }
          onClose={scanState.loading ? undefined : () => setScanState(null)}
          footer={
            scanState.loading ? undefined : (
              <button
                type="button"
                onClick={() => setScanState(null)}
                className="px-4 py-2 text-xs font-medium text-gray-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors"
              >
                {scanState.found.length > 0 ? 'Cerrar' : 'Aceptar'}
              </button>
            )
          }
        >
          {scanState.loading ? (
            <div className="flex items-center gap-3 py-2">
              <Loader2 className="w-5 h-5 text-blue-400 animate-spin shrink-0" />
              <span>Buscando equipos encendidos…</span>
            </div>
          ) : scanState.error ? (
            <p className="text-red-300">{scanState.error}</p>
          ) : scanState.found.length === 0 ? (
            <p className="leading-relaxed">
              No encontré equipos. Revisa que estén encendidos y en la misma red.
            </p>
          ) : (
            <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-[#111318] overflow-hidden">
              {scanState.found.map((item) => (
                <button
                  key={`${item.ip}:${item.port}`}
                  type="button"
                  onClick={() => handleSelectFound(item)}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/5 transition-colors"
                >
                  <div>
                    <div className="text-sm font-mono text-gray-100">{item.ip}</div>
                    <div className="text-xs text-gray-400">{item.template}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          onClick={dismissToast}
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl border shadow-xl text-xs leading-relaxed cursor-pointer transition-opacity ${
            toast.tone === 'error'
              ? 'bg-[#261619] border-red-500/30 text-red-200'
              : 'bg-[#1c222d] border-white/15 text-gray-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;
