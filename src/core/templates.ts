import { Command, Device, Kind } from './model';

function makeId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cmd(label: string, kind: Kind, data: string): Command {
  return { id: makeId(), label, kind, data };
}

function list(kind: Kind, items: [string, string][]): Command[] {
  return items.map(([label, data]) => cmd(label, kind, data));
}

function powerCommand(): Command {
  return cmd('Encender (red)', Kind.WOL, '');
}

function sony(kind: Kind, first: [string, string]): Command[] {
  return list(kind, [
    first,
    ['Fuente', '1,37'],
    ['Silencio', '1,20'],
    ['Vol +', '1,18'],
    ['Arriba', '1,116'],
    ['Canal +', '1,16'],
    ['Izquierda', '1,52'],
    ['OK', '1,101'],
    ['Derecha', '1,51'],
    ['Vol -', '1,19'],
    ['Abajo', '1,117'],
    ['Canal -', '1,17'],
    ['Regresar', '151,35'],
    ['Inicio', '1,96'],
    ['HDMI 1', '26,90'],
    ['HDMI 2', '26,91'],
  ]);
}

function maxhubCmaFrame(commandChar: string, value: string): string {
  const raw = `:01S${commandChar}${value}\r`;
  return Array.from(raw)
    .map((ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

export interface DeviceTemplate {
  title: string;
  port: number;
  build: () => Command[];
}

export const TEMPLATES: DeviceTemplate[] = [
  {
    title: 'Samsung TV (red)',
    port: 8002,
    build: () => [
      powerCommand(),
      ...list(Kind.SAMSUNG_TV, [
        ['Apagar', 'KEY_POWER'],
        ['Fuente', 'KEY_SOURCE'],
        ['Vol +', 'KEY_VOLUP'],
        ['Arriba', 'KEY_UP'],
        ['Canal +', 'KEY_CHUP'],
        ['Izquierda', 'KEY_LEFT'],
        ['OK', 'KEY_ENTER'],
        ['Derecha', 'KEY_RIGHT'],
        ['Vol -', 'KEY_VOLDOWN'],
        ['Abajo', 'KEY_DOWN'],
        ['Canal -', 'KEY_CHDOWN'],
        ['Regresar', 'KEY_RETURN'],
        ['Inicio', 'KEY_HOME'],
        ['Menú', 'KEY_MENU'],
        ['Silencio', 'KEY_MUTE'],
      ]),
    ],
  },
  {
    title: 'Samsung TV (IR)',
    port: 0,
    build: () =>
      list(Kind.IR_SAMSUNG, [
        ['Apagar/Encender', '07,02'],
        ['Fuente', '07,01'],
        ['Silencio', '07,0F'],
        ['Vol +', '07,07'],
        ['Arriba', '07,60'],
        ['Canal +', '07,12'],
        ['Izquierda', '07,65'],
        ['OK', '07,68'],
        ['Derecha', '07,62'],
        ['Vol -', '07,0B'],
        ['Abajo', '07,61'],
        ['Canal -', '07,10'],
        ['Regresar', '07,58'],
        ['Inicio', '07,79'],
        ['Menú', '07,1A'],
      ]),
  },
  {
    title: 'Samsung pantalla comercial (MDC)',
    port: 1515,
    build: () =>
      list(Kind.SAMSUNG_MDC, [
        ['Encender', '11 01'],
        ['Apagar', '11 00'],
        ['Silencio', '13 01'],
        ['Vol +', 'B0 07'],
        ['Arriba', 'B0 60'],
        ['HDMI 1', '14 21'],
        ['Izquierda', 'B0 65'],
        ['OK', 'B0 68'],
        ['Derecha', 'B0 62'],
        ['Vol -', 'B0 0B'],
        ['Abajo', 'B0 61'],
        ['HDMI 2', '14 23'],
        ['Menú', 'B0 1A'],
        ['Sonido', '13 00'],
      ]),
  },
  {
    title: 'LG TV webOS (red)',
    port: 3001,
    build: () => [
      powerCommand(),
      ...list(Kind.LG_WEBOS, [
        ['Apagar', 'ssap://system/turnOff'],
        ['Silencio', 'button:MUTE'],
        ['Vol +', 'ssap://audio/volumeUp'],
        ['Arriba', 'button:UP'],
        ['HDMI 1', 'ssap://tv/switchInput {"inputId":"HDMI_1"}'],
        ['Izquierda', 'button:LEFT'],
        ['OK', 'button:ENTER'],
        ['Derecha', 'button:RIGHT'],
        ['Vol -', 'ssap://audio/volumeDown'],
        ['Abajo', 'button:DOWN'],
        ['HDMI 2', 'ssap://tv/switchInput {"inputId":"HDMI_2"}'],
        ['Regresar', 'button:BACK'],
        ['Inicio', 'button:HOME'],
        ['Menú', 'button:MENU'],
      ]),
    ],
  },
  {
    title: 'LG TV (IR)',
    port: 0,
    build: () =>
      list(Kind.IR_NEC, [
        ['Apagar/Encender', '04,08'],
        ['Fuente', '04,0B'],
        ['Silencio', '04,09'],
        ['Vol +', '04,02'],
        ['Arriba', '04,40'],
        ['Canal +', '04,00'],
        ['Izquierda', '04,07'],
        ['OK', '04,44'],
        ['Derecha', '04,06'],
        ['Vol -', '04,03'],
        ['Abajo', '04,41'],
        ['Canal -', '04,01'],
        ['Regresar', '04,28'],
        ['Inicio', '04,7C'],
        ['Menú', '04,43'],
      ]),
  },
  {
    title: 'LG pantalla comercial (red)',
    port: 9761,
    build: () =>
      list(Kind.TCP_TEXT, [
        ['Encender', 'ka 01 01\\r'],
        ['Apagar', 'ka 01 00\\r'],
        ['Silencio', 'ke 01 00\\r'],
        ['Vol +', 'mc 01 02\\r'],
        ['Arriba', 'mc 01 40\\r'],
        ['HDMI 1', 'xb 01 90\\r'],
        ['Izquierda', 'mc 01 07\\r'],
        ['OK', 'mc 01 44\\r'],
        ['Derecha', 'mc 01 06\\r'],
        ['Vol -', 'mc 01 03\\r'],
        ['Abajo', 'mc 01 41\\r'],
        ['HDMI 2', 'xb 01 91\\r'],
        ['Menú', 'mc 01 43\\r'],
        ['Sonido', 'ke 01 01\\r'],
      ]),
  },
  {
    title: 'MAXHUB (red, API HTTP)',
    port: 10090,
    build: () =>
      list(Kind.MAXHUB, [
        ['Encender', 'ON'],
        ['Apagar', 'OFF'],
        ['Pantalla sí', 'SCREEN_ON'],
        ['Pantalla no', 'SCREEN_OFF'],
        ['Vol +', 'VOL+'],
        ['Vol -', 'VOL-'],
        ['HDMI 1', 'INPUT:2'],
        ['HDMI 2', 'INPUT:3'],
        ['Inicio', 'INPUT:0'],
      ]),
  },
  {
    title: 'MAXHUB (RS-232 con convertidor IP)',
    port: 4999,
    build: () =>
      list(Kind.TCP_HEX, [
        ['Encender', 'AA BB CC 01 00 00 01 DD EE FF'],
        ['Apagar', 'AA BB CC 01 01 00 02 DD EE FF'],
        ['Silencio', 'AA BB CC 03 01 00 04 DD EE FF'],
        ['Sonido', 'AA BB CC 03 01 01 05 DD EE FF'],
        ['HDMI 1', 'AA BB CC 02 06 00 08 DD EE FF'],
        ['HDMI 2', 'AA BB CC 02 07 00 09 DD EE FF'],
        ['PC', 'AA BB CC 02 08 00 0A DD EE FF'],
        ['Android', 'AA BB CC 02 0A 00 0C DD EE FF'],
      ]),
  },
  {
    title: 'MAXHUB serie CMA (por confirmar)',
    port: 4664,
    build: () =>
      list(Kind.TCP_HEX, [
        ['Encender', maxhubCmaFrame('0', '003')],
        ['Apagar', maxhubCmaFrame('0', '002')],
        ['Silencio', maxhubCmaFrame('9', '001')],
        ['Pantalla sí', maxhubCmaFrame('0', '001')],
        ['Pantalla no', maxhubCmaFrame('0', '000')],
        ['Sonido', maxhubCmaFrame('9', '000')],
        ['Vol 20', maxhubCmaFrame('8', '020')],
        ['Vol 40', maxhubCmaFrame('8', '040')],
        ['Vol 60', maxhubCmaFrame('8', '060')],
        ['HDMI 1', maxhubCmaFrame(':', '001')],
      ]),
  },
  {
    title: 'Sony Bravia (red)',
    port: 80,
    build: () => [powerCommand(), ...sony(Kind.SONY_IRCC, ['Apagar', '1,47'])],
  },
  {
    title: 'Sony Bravia (IR)',
    port: 0,
    build: () => sony(Kind.IR_SONY, ['Apagar/Encender', '1,21']),
  },
  {
    title: 'Proyector PJLink',
    port: 4352,
    build: () =>
      list(Kind.PJLINK, [
        ['Encender', 'POWR 1'],
        ['Apagar', 'POWR 0'],
        ['Entrada digital 1', 'INPT 31'],
        ['Entrada digital 2', 'INPT 32'],
        ['Ocultar imagen', 'AVMT 31'],
        ['Mostrar imagen', 'AVMT 30'],
      ]),
  },
  {
    title: 'Otro equipo (vacío)',
    port: 0,
    build: () => [],
  },
];

export const TEMPLATE_TITLES: string[] = TEMPLATES.map((t) => t.title);

export function createDeviceFromTemplate(index: number): Device {
  const tpl = TEMPLATES[index] ?? TEMPLATES[TEMPLATES.length - 1];
  return {
    id: makeId(),
    name: tpl.title,
    host: '',
    port: tpl.port,
    mac: '',
    serial: '',
    secret: '',
    setId: 1,
    token: '',
    cert: '',
    commands: tpl.build().map((c) => ({ ...c })),
  };
}
