import type { LocaleDict } from '../../core';

/** Ajustes gerais e idioma. */
export const settingsEs: LocaleDict = {
  'settings.group.reading': 'Lectura',
  'settings.group.reading.hint': 'Recordatorios, diccionario y primeros pasos',
  'settings.group.account': 'Cuenta y servidor',
  'settings.group.account.hint': 'Sincronización, catálogo y administración',
  'settings.group.data': 'Datos y fuentes',
  'settings.group.data.hint': 'Copia, metadatos, OPDS, Audiobookshelf y colecciones automáticas',
  'settings.group.advanced': 'Avanzado',
  'settings.group.advanced.hint': 'Actualizaciones y diagnóstico de la biblioteca',
  'settings.title': 'Ajustes', 'settings.name': 'Tu nombre', 'settings.theme': 'Tema',
  'settings.mode.amoled.hint': 'Negro puro', 'settings.mode.dark': 'Oscuro', 'settings.mode.dark.hint': 'Gris oscuro',
  'settings.mode.light': 'Claro', 'settings.mode.light.hint': 'Crema', 'settings.mode.system': 'Sistema', 'settings.mode.system.hint': 'Según el dispositivo',
  'settings.accent': 'Color de acento', 'settings.accentColor': ({ color }) => `Color ${color}`,
  'settings.coverEffect': 'Efecto de portada', 'settings.coverEffect.none': 'Ninguno', 'settings.coverEffect.none.hint': 'Portada limpia',
  'settings.coverEffect.matte': 'Mate', 'settings.coverEffect.matte.hint': 'Brillo suave en los bordes',
  'settings.coverEffect.paper': 'Papel', 'settings.coverEffect.paper.hint': 'Grano y un pliegue suave',
  'settings.coverEffect.vhs': 'Cinta VHS', 'settings.coverEffect.vhs.hint': 'Rasguños, pliegues y desgaste',
  'settings.coverEffect.a11y': ({ name, hint }) => `Efecto ${name}: ${hint}`,
  'settings.coverEffect.note': ({ hint }) => `${hint}. Se aplica a la Biblioteca y a las Colecciones.`,
  'settings.goals': 'Metas', 'settings.goal.daily': 'Meta diaria', 'settings.goal.dailyUnit': 'min al día',
  'settings.goal.weekly': 'Meta semanal', 'settings.goal.weeklyUnit': 'min por semana',
  'settings.goal.yearly': 'Meta anual', 'settings.goal.yearlyUnit': 'libros al año',
  'settings.stepper.decrease': ({ label }) => `Reducir ${label}`, 'settings.stepper.increase': ({ label }) => `Aumentar ${label}`,
};
