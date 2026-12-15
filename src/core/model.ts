export enum Kind {
  IR_NEC = 'IR_NEC',
  IR_SAMSUNG = 'IR_SAMSUNG',
  IR_SONY = 'IR_SONY',
  SONY_IRCC = 'SONY_IRCC',
  IR_PRONTO = 'IR_PRONTO',
  TCP_TEXT = 'TCP_TEXT',
  TCP_HEX = 'TCP_HEX',
  UDP_TEXT = 'UDP_TEXT',
  UDP_HEX = 'UDP_HEX',
  HTTP = 'HTTP',
  WOL = 'WOL',
  SAMSUNG_TV = 'SAMSUNG_TV',
  SAMSUNG_MDC = 'SAMSUNG_MDC',
  LG_WEBOS = 'LG_WEBOS',
  PJLINK = 'PJLINK',
  MAXHUB = 'MAXHUB',
}

export interface KindMeta {
  kind: Kind;
  title: string;
  hint: string;
}

export const KIND_LIST: KindMeta[] = [
  { kind: Kind.IR_NEC, title: 'IR NEC (LG y muchos otros)', hint: 'dirección,comando en hex. Ej: 04,08' },
  { kind: Kind.IR_SAMSUNG, title: 'IR Samsung', hint: 'dirección,comando en hex. Ej: 07,02' },
  { kind: Kind.IR_SONY, title: 'IR Sony', hint: 'dispositivo,comando en decimal. Ej: 1,18' },
  { kind: Kind.SONY_IRCC, title: 'Sony Bravia (red)', hint: 'dispositivo,comando en decimal (ej: 1,18) o código IRCC' },
  { kind: Kind.IR_PRONTO, title: 'IR Pronto Hex', hint: '0000 006D 0022 0002 ...' },
  { kind: Kind.TCP_TEXT, title: 'TCP texto', hint: 'Ej: ka 01 01\\r' },
  { kind: Kind.TCP_HEX, title: 'TCP hexadecimal', hint: 'Ej: AA BB CC 01 00 00 01 DD EE FF' },
  { kind: Kind.UDP_TEXT, title: 'UDP texto', hint: 'Texto a enviar (admite \\r \\n)' },
  { kind: Kind.UDP_HEX, title: 'UDP hexadecimal', hint: 'Ej: 01 02 0A' },
  { kind: Kind.HTTP, title: 'HTTP', hint: 'Línea 1: POST /ruta   Líneas siguientes: cuerpo' },
  { kind: Kind.WOL, title: 'Encender por red (Wake-on-LAN)', hint: 'Usa la MAC del equipo; dejar vacío' },
  { kind: Kind.SAMSUNG_TV, title: 'Samsung Smart TV (red)', hint: 'Tecla. Ej: KEY_VOLUP' },
  { kind: Kind.SAMSUNG_MDC, title: 'Samsung pantalla comercial (MDC)', hint: 'comando y datos en hex. Ej: 11 01' },
  { kind: Kind.LG_WEBOS, title: 'LG Smart TV webOS (red)', hint: 'button:UP  o  ssap://audio/volumeUp' },
  { kind: Kind.PJLINK, title: 'Proyector PJLink', hint: 'Ej: POWR 1' },
  { kind: Kind.MAXHUB, title: 'MAXHUB (red)', hint: 'OFF, SCREEN_ON, SCREEN_OFF, VOL+, VOL-, INPUT:2' },
];

export const KIND_MAP: Record<Kind, KindMeta> = Object.fromEntries(
  KIND_LIST.map((m) => [m.kind, m])
) as Record<Kind, KindMeta>;

export interface Command {
  id: string;
  label: string;
  kind: Kind;
  data: string;
}

export interface Device {
  id: string;
  name: string;
  host: string;
  port: number;
  mac: string;
  serial: string; // MAXHUB: número de serie
  secret: string; // MAXHUB: magic code / PJLink: contraseña / Sony: clave PSK
  setId: number;  // Samsung MDC: ID de pantalla
  token: string;  // llave de emparejamiento (se llena sola)
  cert: string;   // huella del certificado del equipo (se llena sola)
  commands: Command[];
}

export interface FoundDevice {
  ip: string;
  port: number;
  template: string;
}

export interface OpenPort {
  port: number;
  name: string;
}
