import type { ChatMode } from '../types';

export interface SlashSkill {
  id: string;
  command: string;
  title: string;
  description: string;
  category: 'codigo' | 'debug' | 'ui_web' | 'arquitectura' | 'ayuda';
  recommendedMode: ChatMode;
  promptTemplate: string;
}

export const SLASH_SKILLS: SlashSkill[] = [
  {
    id: 'app-preview',
    command: '/app',
    title: 'Crear app con vista previa',
    description: 'Genera una app web HTML/CSS/JS interactiva autocontenida para ver en vivo.',
    category: 'ui_web',
    recommendedMode: 'agent',
    promptTemplate:
      'Crea una aplicación web interactiva completa en un solo bloque ```html (con CSS y JS integrados y diseño moderno) que resuelva: [describe tu app].',
  },
  {
    id: 'depurar-bug',
    command: '/bug',
    title: 'Encontrar y corregir bug',
    description: 'Analiza un error o stack trace, explica la causa raíz y entrega la solución lista.',
    category: 'debug',
    recommendedMode: 'agent',
    promptTemplate:
      'Ayúdame a depurar este error. Identifica la causa raíz, explica por qué ocurre y dame el código corregido:\n\nError:\n```\n[pega el error o stack trace]\n```\n\nCódigo:\n```\n[pega tu código]\n```',
  },
  {
    id: 'refactorizar',
    command: '/refactor',
    title: 'Refactorizar y limpiar código',
    description: 'Mejora legibilidad, tipado, rendimiento y seguridad sin cambiar el comportamiento.',
    category: 'codigo',
    recommendedMode: 'agent',
    promptTemplate:
      'Refactoriza este código para hacerlo más limpio, seguro, mantenible y bien tipado. Resume qué mejoraste:\n\n```\n[pega tu código aquí]\n```',
  },
  {
    id: 'explicar-codigo',
    command: '/explicar',
    title: 'Explicar paso a paso',
    description: 'Explica qué hace un fragmento de código o concepto técnico de forma clara.',
    category: 'ayuda',
    recommendedMode: 'chat',
    promptTemplate:
      'Explícame paso a paso y en español claro qué hace este código, qué conceptos clave usa y si ves algún riesgo o mejora posible:\n\n```\n[pega el código o pregunta aquí]\n```',
  },
  {
    id: 'crear-api',
    command: '/api',
    title: 'Diseñar endpoint o API REST',
    description: 'Genera rutas con validación de entradas, manejo de errores y tipos claros.',
    category: 'arquitectura',
    recommendedMode: 'agent',
    promptTemplate:
      'Diseña e implementa un endpoint REST en [Node/Express/FastAPI/etc.] con validación de datos, códigos HTTP correctos, manejo de errores y ejemplo de uso para: [describe el recurso].',
  },
  {
    id: 'crear-tests',
    command: '/test',
    title: 'Generar pruebas unitarias',
    description: 'Crea tests que cubran casos normales, bordes y errores.',
    category: 'codigo',
    recommendedMode: 'agent',
    promptTemplate:
      'Escribe pruebas unitarias completas (casos felices, bordes y manejo de errores) para este código:\n\n```\n[pega tu función o módulo]\n```',
  },
  {
    id: 'consulta-sql',
    command: '/sql',
    title: 'Escribir u optimizar SQL',
    description: 'Crea consultas seguras con parámetros y sugiere índices para mejorar velocidad.',
    category: 'arquitectura',
    recommendedMode: 'chat',
    promptTemplate:
      'Ayúdame a escribir u optimizar una consulta SQL parametrizada para [describe tablas y resultado esperado]. Incluye recomendaciones de índices.',
  },
  {
    id: 'componente-ui',
    command: '/ui',
    title: 'Crear componente de interfaz',
    description: 'Construye un componente React + Tailwind accesible y adaptable a móvil.',
    category: 'ui_web',
    recommendedMode: 'agent',
    promptTemplate:
      'Crea un componente en React + TypeScript + Tailwind CSS accesible, responsive y con estados de carga/vacío/error para: [describe el componente].',
  },
  {
    id: 'readme-doc',
    command: '/readme',
    title: 'Redactar README o guía técnica',
    description: 'Genera documentación clara de instalación, uso, arquitectura y ejemplos.',
    category: 'ayuda',
    recommendedMode: 'chat',
    promptTemplate:
      'Redacta un archivo README.md profesional en español con descripción, requisitos, instalación, uso, variables de entorno y estructura de carpetas para: [nombre y descripción del proyecto].',
  },
];

export interface QuickCategory {
  id: 'codigo' | 'debug' | 'ui_web' | 'arquitectura' | 'ayuda';
  label: string;
  prompts: string[];
}

export const QUICK_CATEGORIES: QuickCategory[] = [
  {
    id: 'codigo',
    label: 'Código',
    prompts: [
      'Crea una función en TypeScript con genéricos para hacer debounce y cancelar llamadas pendientes.',
      'Escribe un script en Python limpio para leer un archivo JSON, filtrar registros inválidos y generar un resumen.',
      'Muéstrame las mejores prácticas para manejar estados asíncronos y errores en React 19.',
    ],
  },
  {
    id: 'debug',
    label: 'Depurar',
    prompts: [
      'Ayúdame a encontrar por qué una petición fetch devuelve CORS error en desarrollo con Vite y Express.',
      '¿Cómo diagnostico y evito fugas de memoria en un useEffect de React con event listeners o timers?',
      'Explícame qué significa "Cannot read properties of undefined" y cómo blindar mi código con TypeScript.',
    ],
  },
  {
    id: 'ui_web',
    label: 'Apps & UI',
    prompts: [
      'Crea una app interactiva en un solo bloque ```html (CSS y JS integrados) de temporizador Pomodoro moderno con historial y tema oscuro.',
      'Genera una landing page minimalista y responsive en ```html para una herramienta de productividad de desarrolladores.',
      'Construye una calculadora visual de colores y contrastes WCAG AA en ```html lista para probar en vivo.',
    ],
  },
  {
    id: 'arquitectura',
    label: 'Arquitectura',
    prompts: [
      'Diseña la arquitectura de carpetas y capas para una app full-stack con React, Express y TypeScript.',
      'Explícame cuándo usar SQL vs NoSQL con ejemplos reales de esquemas y consultas.',
      'Propón una estrategia de autenticación segura con sesiones, validación de inputs y rate limiting.',
    ],
  },
  {
    id: 'ayuda',
    label: 'Ayuda',
    prompts: [
      'Explícame async/await y Promises en JavaScript desde cero con ejemplos cotidianos.',
      'Resume las diferencias clave entre git merge, git rebase y git cherry-pick y cuándo usar cada uno.',
      'Ayúdame a planificar un proyecto web desde la idea hasta el despliegue en 5 pasos claros.',
    ],
  },
];
