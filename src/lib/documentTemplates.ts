import type { BusinessProfile, DocumentTemplateKind } from '../types';

export interface DocTemplateDef {
  id: DocumentTemplateKind;
  name: string;
  category: string;
  requiresReviewNotice?: boolean;
  buildContent: (profile: BusinessProfile, today: string) => string;
}

export const DOCUMENT_TEMPLATES: DocTemplateDef[] = [
  {
    id: 'cotizacion',
    name: 'Cotización comercial',
    category: 'Cotización',
    buildContent: (p, today) => `# Cotización comercial

**Emisor:** ${p.name || 'Mi Negocio'}  
**NIT/ID:** ${p.nit || 'Pendiente'} · **Correo:** ${p.email || 'contacto@negocio.com'}  
**Fecha:** ${today} · **Vigencia:** 15 días calendario

## Cliente
- **Nombre / Empresa:** [Nombre del cliente]
- **Correo / Teléfono:** [Contacto]

## Detalle de productos o servicios

| Descripción | Cantidad | Valor unitario (COP) | Subtotal (COP) |
| --- | :---: | :---: | :---: |
| Producto / Servicio 1 | 1 | $0 | $0 |
| Producto / Servicio 2 | 1 | $0 | $0 |

- **Subtotal:** $0 COP
- **IVA (19%):** $0 COP
- **Total estimado:** **$0 COP**

## Condiciones
- Tiempo de entrega: [3–5 días hábiles]
- Forma de pago: [50% anticipo / 50% entrega]`,
  },
  {
    id: 'factura_no_fiscal',
    name: 'Factura no fiscal',
    category: 'Factura',
    requiresReviewNotice: true,
    buildContent: (p, today) => `# Cuenta de cobro / Factura no fiscal

> **Aviso legal:** Este borrador NO constituye factura electrónica válida ante la autoridad tributaria. Requiere revisión y emisión mediante sistema autorizado por un profesional contable.

**Emisor:** ${p.name || 'Mi Negocio'}  
**Documento / NIT:** ${p.nit || 'Pendiente'}  
**Fecha:** ${today}

## Datos del adquiriente
- **Cliente:** [Nombre completo o razón social]
- **Identificación:** [CC / NIT]

## Concepto

| Ítem | Cant. | Valor unitario | Total |
| --- | :---: | :---: | :---: |
| Servicio / Producto | 1 | $0 | $0 |

**Total a pagar:** $0 COP

## Datos de pago
- Banco / Cuenta: [Tipo y número de cuenta]`,
  },
  {
    id: 'orden_compra',
    name: 'Orden de compra',
    category: 'Orden de compra',
    buildContent: (p, today) => `# Orden de compra

**Comprador:** ${p.name || 'Mi Negocio'}  
**Fecha:** ${today} · **N.º OC:** OC-001

## Proveedor
- **Empresa:** [Nombre del proveedor]
- **Correo / Teléfono:** [Contacto]

## Productos solicitados

| SKU | Producto | Cantidad | Costo unitario (COP) | Total (COP) |
| --- | --- | :---: | :---: | :---: |
| SKU-001 | Producto ejemplo | 10 | $0 | $0 |

**Dirección de entrega:** ${p.address || '[Dirección de bodega/oficina]'}`,
  },
  {
    id: 'contrato',
    name: 'Contrato (borrador)',
    category: 'Contrato',
    requiresReviewNotice: true,
    buildContent: (p, today) => `# Borrador de contrato de prestación de servicios

> **Aviso legal:** Este documento es un borrador informativo y debe ser revisado por un abogado antes de firmarse.

En la fecha **${today}**, celebran el presente acuerdo:
- **El Contratante:** [Nombre o empresa]
- **El Contratista:** ${p.name || 'Mi Negocio'} (NIT/ID: ${p.nit || 'Pendiente'})

## 1. Objeto
El contratista se obliga a prestar los servicios de [describir alcance].

## 2. Valor y forma de pago
El valor total asciende a **$[Monto] COP**, pagaderos así: [hitos].

## 3. Plazo
La duración del presente contrato será de [plazo].

## 4. Confidencialidad y propiedad
Ambas partes mantendrán reserva sobre la información intercambiada.`,
  },
  {
    id: 'propuesta',
    name: 'Propuesta ejecutiva',
    category: 'Propuesta',
    buildContent: (p, today) => `# Propuesta ejecutiva

**Preparada por:** ${p.name || 'Mi Negocio'}  
**Fecha:** ${today}

## Resumen
Presentamos una solución diseñada para resolver [necesidad principal del cliente] con resultados medibles.

## Alcance incluido
1. Diagnóstico inicial y levantamiento de requisitos.
2. Implementación y configuración.
3. Entrega, capacitación y acompañamiento.

## Inversión y cronograma
- **Duración estimada:** [4 semanas]
- **Inversión:** $[Monto] COP + IVA (si aplica)`,
  },
  {
    id: 'informe',
    name: 'Informe ejecutivo',
    category: 'Informe',
    buildContent: (p, today) => `# Informe ejecutivo

**Organización:** ${p.name || 'Mi Negocio'} · **Fecha:** ${today}

## 1. Hallazgos clave
- Indicador principal: [Valor]
- Variación frente al periodo anterior: [%]

## 2. Análisis
Describe el contexto, causas principales y riesgos detectados.

## 3. Próximos pasos recomendados
- [ ] Acción 1 — Responsable / Fecha
- [ ] Acción 2 — Responsable / Fecha`,
  },
  {
    id: 'carta',
    name: 'Carta formal',
    category: 'Carta',
    buildContent: (p, today) => `${p.name || 'Mi Negocio'}  
${p.address || 'Ciudad, Colombia'}  
${today}

**Señores:**  
[Nombre del destinatario / Empresa]

**Asunto:** [Asunto claro y conciso]

Cordial saludo,

Por medio de la presente, nos permitimos informar que [cuerpo del mensaje].

Agradecemos su atención y quedamos atentos a cualquier inquietud.

Atentamente,

**[Tu nombre]**  
${p.name || 'Mi Negocio'}  
${p.email || ''} ${p.phone ? `· ${p.phone}` : ''}`,
  },
  {
    id: 'hoja_vida',
    name: 'Hoja de vida',
    category: 'Hoja de vida',
    buildContent: (_p, _today) => `# [Nombre Completo]
**Cargo o perfil profesional**  
Ciudad · correo@ejemplo.com · +57 300 000 0000

## Perfil profesional
Breve resumen de experiencia, fortalezas y resultados clave.

## Experiencia laboral
### [Cargo] — [Empresa] (2024 – Actualidad)
- Logro medible 1.
- Logro medible 2.

## Educación
- [Título o programa] — [Institución]

## Habilidades
- Habilidad técnica 1 · Habilidad 2 · Idiomas`,
  },
];
