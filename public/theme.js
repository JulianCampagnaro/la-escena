export const themeFonts = {
  display: ['Titular clásico', '"Arial Black", Arial, sans-serif'],
  system: ['Sans del sistema', 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'],
  arial: ['Arial', 'Arial, Helvetica, sans-serif'],
  verdana: ['Verdana', 'Verdana, Geneva, sans-serif'],
  georgia: ['Georgia', 'Georgia, "Times New Roman", serif'],
  times: ['Times New Roman', '"Times New Roman", Times, serif'],
  palatino: ['Palatino', 'Palatino, "Book Antiqua", Georgia, serif'],
  mono: ['Monoespaciada', '"Courier New", Courier, monospace']
};
export const themeLevels = {
  headline: 'Titulares principales',
  section: 'Títulos de sección',
  card: 'Títulos de tarjetas y destacadas secundarias',
  body: 'Texto general y cuerpo de las notas',
  nav: 'Menú y etiquetas'
};
export const themeColors = {
  accent: 'Acento, botones y barra superior',
  background: 'Fondo general',
  surface: 'Tarjetas y paneles',
  text: 'Texto principal',
  muted: 'Texto secundario',
  header: 'Fondo del encabezado',
  footer: 'Fondo del pie'
};
export const defaultTheme = {
  type: {
    headline: { font: 'display', size: 100, weight: 900 },
    section: { font: 'display', size: 100, weight: 900 },
    card: { font: 'system', size: 100, weight: 750 },
    body: { font: 'system', size: 100, weight: 400 },
    nav: { font: 'system', size: 100, weight: 750 }
  },
  colors: {
    accent: '#651cde', background: '#fcfafd', surface: '#ffffff', text: '#181221',
    muted: '#685e72', header: '#ffffff', footer: '#1a1224'
  }
};

export function normalizeTheme(value) {
  return {
    type: Object.fromEntries(Object.entries(defaultTheme.type).map(([key, fallback]) => {
      const style = value?.type?.[key];
      const size = Number(style?.size);
      const weight = Number(style?.weight);
      return [key, {
        font: typeof style?.font === 'string' && Object.hasOwn(themeFonts, style.font) ? style.font : fallback.font,
        size: Number.isInteger(size) && size >= 80 && size <= 135 ? size : fallback.size,
        weight: [400, 500, 600, 700, 750, 800, 900].includes(weight) ? weight : fallback.weight
      }];
    })),
    colors: Object.fromEntries(Object.entries(defaultTheme.colors).map(([key, fallback]) => {
      const color = value?.colors?.[key];
      return [key, typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback];
    }))
  };
}

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255).map(value =>
    value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  );
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + .05) / (values[1] + .05);
}
function readable(background, preferred) {
  if (preferred && contrast(background, preferred) >= 4.5) return preferred;
  return contrast(background, '#ffffff') >= contrast(background, '#000000') ? '#ffffff' : '#000000';
}

export function themeWarnings(theme) {
  const { colors } = normalizeTheme(theme);
  const combinations = [['text', 'background'], ['text', 'surface'], ['muted', 'background'], ['muted', 'surface']];
  return combinations.filter(([foreground, background]) => contrast(colors[foreground], colors[background]) < 4.5)
    .map(([foreground, background]) => themeColors[foreground] + ' sobre ' + themeColors[background].toLowerCase());
}

export function themeVariables(value) {
  const { colors, type } = normalizeTheme(value);
  const properties = {
    '--purple': colors.accent, '--purple-dark': readable(colors.background, colors.accent === defaultTheme.colors.accent ? '#4d13ad' : colors.accent),
    '--ink': colors.text, '--muted': colors.muted, '--paper': colors.background,
    '--site-surface': colors.surface, '--site-header': colors.header, '--site-footer': colors.footer,
    '--site-on-accent': readable(colors.accent, '#ffffff'), '--site-on-header': readable(colors.header, colors.text),
    '--site-on-footer': readable(colors.footer, '#ffffff'),
    '--site-link-on-surface': readable(colors.surface, colors.accent),
    '--site-link-on-header': readable(colors.header, colors.accent)
  };
  for (const [key, style] of Object.entries(type)) {
    properties['--font-' + key] = themeFonts[style.font][1];
    properties['--weight-' + key] = String(style.weight);
    properties['--scale-' + key] = String(style.size / 100);
  }
  return properties;
}
