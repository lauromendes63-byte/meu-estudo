export const PALETTE_COLORS = [
  {
    key: 'navy',
    label: 'Azul Marinho',
    hue: 222,
    hex: '#162654',
    ring: '#3B82F6',
    text: '#162654',
    bg: '#ECEFF6',
    border: '#CFD7E6',
    track: '#E3E6EC'
  },
  {
    key: 'blue',
    label: 'Azul Cobalto',
    hue: 210,
    hex: '#1F6C9F',
    ring: '#3898E8',
    text: '#18547D',
    bg: '#E4F1FA',
    border: '#C5E0F3',
    track: '#DCE7F0'
  },
  {
    key: 'emerald',
    label: 'Verde Botânico',
    hue: 152,
    hex: '#2F683A',
    ring: '#2EB872',
    text: '#26542F',
    bg: '#EDF3EC',
    border: '#CFE0CD',
    track: '#DFEAE0'
  },
  {
    key: 'purple',
    label: 'Lavanda Escura',
    hue: 266,
    hex: '#644496',
    ring: '#9B75F3',
    text: '#50357A',
    bg: '#F3EEFA',
    border: '#DECFF2',
    track: '#E7E1F0'
  },
  {
    key: 'rose',
    label: 'Rosa Editorial',
    hue: 336,
    hex: '#A63252',
    ring: '#E85C8A',
    text: '#882641',
    bg: '#FCEEF2',
    border: '#F3CFD9',
    track: '#EFE0E5'
  },
  {
    key: 'crimson',
    label: 'Carmim Clínico',
    hue: 356,
    hex: '#9F2F2D',
    ring: '#E85A5A',
    text: '#842422',
    bg: '#FDEBEC',
    border: '#F2C9CB',
    track: '#EFE0E0'
  },
  {
    key: 'amber',
    label: 'Ocre Suave',
    hue: 40,
    hex: '#8C5B00',
    ring: '#E6A23C',
    text: '#724900',
    bg: '#FBF3DB',
    border: '#E9DBA9',
    track: '#ECE6D3'
  },
  {
    key: 'cyan',
    label: 'Azul Petróleo',
    hue: 186,
    hex: '#136D7D',
    ring: '#28B8C8',
    text: '#0F5663',
    bg: '#E3F4F6',
    border: '#BFE2E6',
    track: '#DAE9EB'
  },
  {
    key: 'orange',
    label: 'Terracota',
    hue: 24,
    hex: '#A24B18',
    ring: '#EA7A3D',
    text: '#863D12',
    bg: '#FCF0E6',
    border: '#F0D3BC',
    track: '#EFE4DA'
  },
  {
    key: 'teal',
    label: 'Verde Água',
    hue: 168,
    hex: '#1A6A62',
    ring: '#2CC5B2',
    text: '#14554E',
    bg: '#E6F4F1',
    border: '#C4E2DC',
    track: '#DCEAE7'
  },
  {
    key: 'indigo',
    label: 'Índigo Fosco',
    hue: 234,
    hex: '#3F4A9C',
    ring: '#6C7CF0',
    text: '#323B80',
    bg: '#ECEFFA',
    border: '#CFD6F2',
    track: '#E1E5F0'
  }
];

export function getColorConfig(colorKey) {
  return PALETTE_COLORS.find((c) => c.key === colorKey) || PALETTE_COLORS[0];
}

export function getIconSquircleStyle(colorObj) {
  const c = colorObj || PALETTE_COLORS[0];
  return `background-color: ${c.bg}; border-color: ${c.border}; color: ${c.hex};`;
}
