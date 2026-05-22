/** Tokens compartidos para pantallas del repartidor (sin mapa). */
export const riderUi = {
  bg: '#f1f5f9',
  surface: '#ffffff',
  ink: '#0f172a',
  inkMuted: '#64748b',
  inkSoft: '#94a3b8',
  accent: '#4f46e5',
  accentSoft: '#eef2ff',
  accentBorder: '#c7d2fe',
  sidebar: '#0f172a',
  sidebarInk: '#e2e8f0',
  sidebarMuted: '#94a3b8',
  danger: '#dc2626',
  success: '#059669',
  radius: 16,
  radiusSm: 10,
  shadow: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  /** Padding horizontal del contenido dentro del sheet sobre el mapa */
  sheetPad: 16,
} as const;
