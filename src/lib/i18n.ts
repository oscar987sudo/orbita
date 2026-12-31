import type { LocaleId, NavSection } from '../types';

export interface I18nDict {
  appName: string;
  nav: Record<NavSection, string>;
  common: {
    new: string;
    search: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    undo: string;
    close: string;
    confirm: string;
    export: string;
    import: string;
    copy: string;
    copied: string;
    empty: string;
    loading: string;
    offlineBanner: string;
    readOnlyNotice: string;
    installApp: string;
  };
  chat: {
    placeholder: string;
    stop: string;
    send: string;
    modeChat: string;
    modeAgent: string;
    webSearch: string;
    regenerate: string;
    speak: string;
    stopSpeaking: string;
    editMessage: string;
  };
}

const ES: I18nDict = {
  appName: 'Órbita',
  nav: {
    inicio: 'Inicio',
    chat: 'Chat',
    carpetas: 'Carpetas',
    prompts: 'Prompts',
    tareas: 'Tareas',
    notas: 'Notas',
    finanzas: 'Finanzas',
    documentos: 'Documentos',
    inventario: 'Inventario',
    automatizaciones: 'Automatizaciones',
    historial: 'Historial',
    precios: 'Precios',
    mi_plan: 'Mi plan',
    ajustes: 'Ajustes',
    ayuda: 'Ayuda',
    privacidad: 'Privacidad',
  },
  common: {
    new: 'Nuevo',
    search: 'Buscar',
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    edit: 'Editar',
    undo: 'Deshacer',
    close: 'Cerrar',
    confirm: 'Confirmar',
    export: 'Exportar',
    import: 'Importar',
    copy: 'Copiar',
    copied: 'Copiado',
    empty: 'Sin registros todavía.',
    loading: 'Cargando…',
    offlineBanner: 'Sin conexión — trabajando con datos locales guardados.',
    readOnlyNotice: 'Modo solo lectura activo: las modificaciones están deshabilitadas.',
    installApp: 'Instalar app',
  },
  chat: {
    placeholder: 'Pregunta cualquier cosa o escribe / para habilidades…',
    stop: 'Detener agente',
    send: 'Enviar',
    modeChat: 'Chat',
    modeAgent: 'Agente',
    webSearch: 'Buscar web',
    regenerate: 'Regenerar',
    speak: 'Escuchar',
    stopSpeaking: 'Detener lectura',
    editMessage: 'Editar',
  },
};

const EN: I18nDict = {
  appName: 'Órbita',
  nav: {
    inicio: 'Home',
    chat: 'Chat',
    carpetas: 'Folders',
    prompts: 'Prompts',
    tareas: 'Tasks',
    notas: 'Notes',
    finanzas: 'Finance',
    documentos: 'Documents',
    inventario: 'Inventory',
    automatizaciones: 'Automations',
    historial: 'History',
    precios: 'Pricing',
    mi_plan: 'My plan',
    ajustes: 'Settings',
    ayuda: 'Help',
    privacidad: 'Privacy',
  },
  common: {
    new: 'New',
    search: 'Search',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    undo: 'Undo',
    close: 'Close',
    confirm: 'Confirm',
    export: 'Export',
    import: 'Import',
    copy: 'Copy',
    copied: 'Copied',
    empty: 'No records yet.',
    loading: 'Loading…',
    offlineBanner: 'Offline — working with locally cached data.',
    readOnlyNotice: 'Read-only role active: edits are disabled.',
    installApp: 'Install app',
  },
  chat: {
    placeholder: 'Ask anything or type / for skills…',
    stop: 'Stop agent',
    send: 'Send',
    modeChat: 'Chat',
    modeAgent: 'Agent',
    webSearch: 'Web search',
    regenerate: 'Regenerate',
    speak: 'Read aloud',
    stopSpeaking: 'Stop reading',
    editMessage: 'Edit',
  },
};

export function getDict(locale: LocaleId): I18nDict {
  return locale === 'en' ? EN : ES;
}
