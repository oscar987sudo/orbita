import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  checkToolConfirmation,
  evaluateMathExpression,
  executeTool,
  normalizeMathNumberStrings,
} from '../server/tools.ts';
import {
  calcBreakEven,
  calcCompoundInterest,
  calcDiscount,
  calcIva,
  calcLoan,
  calcPriceMargin,
  calcRoi,
  simulateScenario,
} from '../src/lib/finance.ts';
import { parseNaturalTask } from '../src/lib/nlpTask.ts';
import { escapeCsvCell } from '../src/lib/utils.ts';
import {
  PLANS_CONFIG,
  PREMIUM_OPEN_MODELS,
  checkQuotaBeforeRun,
  deleteAccountRecord,
  evaluateModelPlanGate,
  getActiveModelPricing,
  listAccounts,
  recordServerUsage,
  resetAccountUsage,
  updateAccountAdmin,
} from '../server/plans.ts';
import { computeLineDiff } from '../src/lib/highlight.ts';
import { AVAILABLE_MODELS, isModelLockedForPlan, isOpenModel } from '../src/lib/models.ts';
import {
  OPEN_MODEL_SPECS,
  OpenProviderError,
  buildLongContextMessages,
  buildOpenTarget,
  createCodeProjectState,
  estimateOpenMessagesTokens,
  executeProjectTool,
  extractContentText,
  formatOpenProviderError,
  getFallbackOpenSpecs,
  getOpenModelSpec,
  getProjectToolDefinitions,
  getVisibleProjectFiles,
  inferLanguageFromPath,
  normalizeProjectPath,
  parseOpenProviderError,
  streamOpenChatCompletion,
  type OpenChatTarget,
} from '../server/openAgent.ts';
import type { CodeFileItem, WorkspaceState } from '../src/types.ts';

function makeEmptyWorkspace(): WorkspaceState {
  return {
    tasks: [
      {
        id: 'tsk-exact-1',
        title: 'Revisar proveedor',
        description: '',
        priority: 'alta',
        category: 'Inventario',
        completed: false,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    notes: [],
    inventory: [
      {
        id: 'prd-1',
        sku: 'SKU-01',
        name: 'Monitor 4K',
        category: 'Hardware',
        cost: 800000,
        price: 1200000,
        stock: 2,
        minStock: 5,
        supplier: 'TechCorp',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    documents: [],
    transactions: [],
    budgets: [],
    movements: [],
    memories: [],
    automations: [],
    automationLogs: [],
    auditLogs: [],
    usageRecords: [],
    folders: [],
    codeFiles: [],
    prompts: [],
    sharedLinks: [],
    paymentHistory: [],
  };
}

test('normalizeMathNumberStrings y evaluateMathExpression soportan coma decimal y miles', () => {
  assert.equal(normalizeMathNumberStrings('10,5 * 2'), '10.5*2');
  assert.equal(evaluateMathExpression('10,5 * 2'), 21);
  assert.equal(evaluateMathExpression('1,200 + 300'), 1500);
  assert.equal(evaluateMathExpression('(100 + 50) * 1.19'), 178.5);
});

test('evaluateMathExpression protege contra división por cero, exponentes y código malicioso', () => {
  assert.throws(() => evaluateMathExpression('10 / 0'));
  assert.throws(() => evaluateMathExpression('2 ^ 500'));
  assert.throws(() => evaluateMathExpression('process.exit(1)'));
});

test('calculadoras financieras deterministas devuelven valores exactos', () => {
  const margin = calcPriceMargin({ cost: 700, marginPercent: 30, taxPercent: 19, units: 2 });
  assert.equal('error' in margin, false);
  if (!('error' in margin)) {
    assert.equal(margin.priceBeforeTax, 1000);
    assert.equal(margin.taxAmount, 190);
    assert.equal(margin.finalPrice, 1190);
    assert.equal(margin.totalProfit, 600);
  }

  const be = calcBreakEven(1000000, 50000, 30000);
  assert.equal('error' in be, false);
  if (!('error' in be)) assert.equal(be.units, 50);

  const loan = calcLoan(1200000, 0, 12);
  assert.equal('error' in loan, false);
  if (!('error' in loan)) assert.equal(loan.monthlyPayment, 100000);

  const comp = calcCompoundInterest(1000, 0, 12, 12);
  assert.ok(comp.finalBalance > 1126 && comp.finalBalance < 1128);

  const roi = calcRoi(1000, 1500, 250);
  assert.equal('error' in roi, false);
  if (!('error' in roi)) {
    assert.equal(roi.roiPercent, 50);
    assert.equal(roi.paybackMonths, 4);
  }

  const disc = calcDiscount(200, 25, 10);
  assert.equal('error' in disc, false);
  if (!('error' in disc)) assert.equal(disc.finalPrice, 165);

  const ivaInc = calcIva(119000, 19, true);
  assert.equal('error' in ivaInc, false);
  if (!('error' in ivaInc)) {
    assert.equal(ivaInc.base, 100000);
    assert.equal(ivaInc.taxAmount, 19000);
  }

  const scen = simulateScenario({
    baseIncome: 1000,
    baseExpenses: 600,
    salesDeltaPct: -20,
    expenseDeltaPct: 0,
    priceDeltaPct: 0,
  });
  assert.equal(scen.projectedIncome, 800);
  assert.equal(scen.projectedNet, 200);
  assert.equal(scen.deltaNet, -200);
});

test('parseNaturalTask detecta día, hora, prioridad, categoría y repetición en español', () => {
  const fixedNow = new Date('2026-12-28T10:00:00'); // Monday
  const parsed = parseNaturalTask('llamar al proveedor el viernes a las 3 urgente semanal', fixedNow);
  assert.equal(parsed.priority, 'alta');
  assert.equal(parsed.category, 'Inventario');
  assert.equal(parsed.dueTime, '15:00');
  assert.equal(parsed.dueDate, '2027-01-01');
  assert.equal(parsed.recurrence, 'semanal');
});

test('escapeCsvCell neutraliza fórmulas peligrosas de hojas de cálculo', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(escapeCsvCell('+CMD|calc'), "'+CMD|calc");
  assert.equal(escapeCsvCell('Monitor "4K"'), '"Monitor ""4K"""');
});

test('executeTool valida con Zod, exige ID exacto al eliminar y usa COP por defecto', () => {
  const ws = makeEmptyWorkspace();

  const badCalc = executeTool('financial_calculator', { operation: 'margin_price', cost: -10 }, ws, 'COP');
  assert.ok('error' in badCalc.output);

  const partialDelete = executeTool('task_manager', { action: 'delete_task', id: 'tsk' }, ws, 'COP');
  assert.ok('error' in partialDelete.output);
  assert.equal(ws.tasks.length, 1);

  const okDelete = executeTool('task_manager', { action: 'delete_task', id: 'tsk-exact-1' }, ws, 'COP');
  assert.equal(okDelete.mutatedState, true);
  assert.equal(ws.tasks.length, 0);

  const okCalc = executeTool('financial_calculator', { operation: 'iva', amount: 100000, taxPercent: 19 }, ws, 'COP');
  assert.equal((okCalc.output as { currency?: string }).currency, 'COP');
});

test('checkToolConfirmation exige confirmación en borrados incluso en modo automático', () => {
  const delCheck = checkToolConfirmation('task_manager', { action: 'delete_task', id: 'tsk-1' }, 'auto');
  assert.equal(delCheck.needsConfirm, true);
  assert.equal(delCheck.isDestructive, true);

  const readCheck = checkToolConfirmation('inventory_manager', { action: 'list_products' }, 'ask_changes');
  assert.equal(readCheck.needsConfirm, false);

  const writeInAlways = checkToolConfirmation('task_manager', { action: 'create_task', title: 'X' }, 'always_ask');
  assert.equal(writeInAlways.needsConfirm, true);
});

test('PLANS_CONFIG define exactamente Gratis ($0), Pro ($59.900) y Ultra ($149.900 COP)', () => {
  assert.equal(PLANS_CONFIG.gratis.priceCop, 0);
  assert.equal(PLANS_CONFIG.gratis.flashLiteLimit, 30);
  assert.equal(PLANS_CONFIG.gratis.foldersLimit, 3);

  assert.equal(PLANS_CONFIG.pro.priceCop, 59900);
  assert.equal(PLANS_CONFIG.pro.flashLimit, 400);
  assert.equal(PLANS_CONFIG.pro.foldersLimit, null);

  assert.equal(PLANS_CONFIG.ultra.priceCop, 149900);
  assert.equal(PLANS_CONFIG.ultra.flashLimit, 800);
  assert.equal(PLANS_CONFIG.ultra.carbonLimit, 150);
  assert.equal(PLANS_CONFIG.ultra.features.voiceFeatures, true);
});

test('getActiveModelPricing aplica cambio de tarifa de Gemini 3.8 Flash el 1 ene 2027', () => {
  const intro = getActiveModelPricing('gemini-3.8-flash', new Date('2026-12-30T12:00:00Z'));
  assert.equal(intro.inputPer1M, 0.75);
  assert.equal(intro.outputPer1M, 3.75);

  const std = getActiveModelPricing('gemini-3.8-flash', new Date('2027-01-01T00:00:00Z'));
  assert.equal(std.inputPer1M, 1.5);
  assert.equal(std.outputPer1M, 7.5);

  const carbon = getActiveModelPricing('gemini-4-carbon');
  assert.equal(carbon.requiresPaidKey, true);
});

test('checkQuotaBeforeRun advierte al 80% y bloquea al 100% en plan Gratis', () => {
  const testUser = `test_quota_${Date.now().toString(36)}`;
  for (let i = 0; i < 24; i++) {
    recordServerUsage(testUser, 'gemini-3.5-flash-lite', 100, 100);
  }
  const at80 = checkQuotaBeforeRun(testUser, 'gemini-3.5-flash-lite');
  assert.equal(at80.allowed, true);
  assert.equal(at80.warning80, true);

  for (let i = 0; i < 6; i++) {
    recordServerUsage(testUser, 'gemini-3.5-flash-lite', 100, 100);
  }
  const at100 = checkQuotaBeforeRun(testUser, 'gemini-3.5-flash-lite');
  assert.equal(at100.allowed, false);
  assert.equal(at100.snapshot.limitReached, true);
});

test('computeLineDiff detecta líneas agregadas y eliminadas correctamente', () => {
  const diff = computeLineDiff('linea 1\nlinea 2\nlinea 3', 'linea 1\nlinea DOS\nlinea 3\nlinea 4');
  assert.ok(diff.some((d) => d.type === 'removed' && d.text === 'linea 2'));
  assert.ok(diff.some((d) => d.type === 'added' && d.text === 'linea DOS'));
  assert.ok(diff.some((d) => d.type === 'added' && d.text === 'linea 4'));
});

/* -------------------------------------------------------------------------- */
/* Agentes abiertos: contexto largo, streaming y herramientas de archivos     */
/* -------------------------------------------------------------------------- */

test('buildLongContextMessages conserva todo el historial cuando cabe en el presupuesto largo', () => {
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (let i = 0; i < 40; i += 1) {
    history.push({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Turno ${i}: ${'contenido de prueba '.repeat(20)}`,
    });
  }
  const res = buildLongContextMessages({
    system: 'Eres un agente de código.',
    history,
    user: 'Pregunta final',
    maxInputTokens: 96_000,
  });
  assert.equal(res.messages[0]?.role, 'system');
  assert.equal(res.messages[0]?.content, 'Eres un agente de código.');
  assert.equal(res.stats.historyMessagesIncluded, history.length);
  assert.equal(res.stats.historyMessagesTotal, history.length);
  assert.equal(res.stats.compactedMessages, 0);
  assert.equal(res.stats.truncatedMessages, 0);
  const last = res.messages[res.messages.length - 1];
  assert.equal(last?.role, 'user');
  assert.equal(last?.content, 'Pregunta final');
  assert.deepEqual(
    res.messages.slice(1, -1).map((m) => m.role),
    history.map((m) => m.role)
  );
  assert.ok(res.stats.usedTokens <= 96_000);
});

test('buildLongContextMessages resume turnos antiguos y respeta el presupuesto pequeño', () => {
  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (let i = 0; i < 14; i += 1) {
    history.push({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Turno ${i} ${'x'.repeat(700)}`,
    });
  }
  const res = buildLongContextMessages({
    system: 'Sistema base',
    history,
    user: 'Nueva pregunta corta',
    maxInputTokens: 1_200,
  });
  assert.ok(res.stats.compactedMessages > 0, 'debe comprimir turnos antiguos');
  assert.ok(res.stats.historyMessagesIncluded > 0, 'debe conservar turnos recientes');
  assert.ok(res.stats.historyMessagesIncluded < history.length);
  assert.match(res.messages[0]?.content ?? '', /<resumen_historial_anterior>/);
  const last = res.messages[res.messages.length - 1];
  assert.equal(last?.role, 'user');
  assert.match(last?.content ?? '', /Nueva pregunta corta/);
  assert.ok(res.stats.usedTokens <= 1_200, `usados ${res.stats.usedTokens} <= 1200`);
});

test('buildLongContextMessages recorta sistema y usuario en modelos clásicos con tope de 15k caracteres', () => {
  const res = buildLongContextMessages({
    system: `INICIO_SISTEMA ${'S'.repeat(20_000)} FIN_SISTEMA`,
    history: [{ role: 'assistant', content: 'Respuesta previa' }],
    user: `INICIO_USUARIO ${'U'.repeat(20_000)} FIN_USUARIO`,
    maxInputTokens: 3_750,
  });
  assert.ok(res.stats.truncatedMessages >= 2);
  assert.ok((res.messages[0]?.content ?? '').length <= 6_500);
  assert.ok((res.messages[res.messages.length - 1]?.content ?? '').length <= 8_500);
  assert.match(res.messages[0]?.content ?? '', /contenido recortado/);
  assert.ok(res.stats.contextChars <= 15_000);
  assert.ok(res.stats.usedTokens <= 3_750);
});

test('buildLongContextMessages fusiona turnos consecutivos del mismo rol', () => {
  const res = buildLongContextMessages({
    system: 'Sistema',
    history: [
      { role: 'user', content: 'Primera pregunta' },
      { role: 'user', content: 'Segunda pregunta seguida' },
      { role: 'assistant', content: 'Respuesta' },
    ],
    user: 'Pregunta actual',
    maxInputTokens: 4_000,
  });
  const roles = res.messages.map((m) => m.role);
  assert.deepEqual(roles, ['system', 'user', 'assistant', 'user']);
  assert.match(res.messages[1]?.content ?? '', /Primera pregunta[\s\S]*Segunda pregunta seguida/);
});

test('estimateOpenMessagesTokens incluye contenido y argumentos de herramientas', () => {
  const msgs = [
    { role: 'system' as const, content: 'a'.repeat(400) },
    {
      role: 'assistant' as const,
      content: null,
      tool_calls: [
        {
          id: 'call_1',
          type: 'function' as const,
          function: { name: 'project_write_file', arguments: '{"path":"a.txt","content":"hola"}' },
        },
      ],
    },
    { role: 'tool' as const, tool_call_id: 'call_1', content: '{"ok":true}' },
  ];
  const tokens = estimateOpenMessagesTokens(msgs);
  assert.ok(tokens > 100);
  assert.ok(tokens < 300);
});

test('normalizeProjectPath normaliza rutas seguras y bloquea secretos o traversal', () => {
  assert.deepEqual(normalizeProjectPath('src\\components\\App.tsx'), {
    ok: true,
    path: 'src/components/App.tsx',
  });
  assert.deepEqual(normalizeProjectPath('./carpeta/archivo 1.ts'), {
    ok: true,
    path: 'carpeta/archivo 1.ts',
  });

  for (const bad of [
    '',
    '.env',
    'config/.env.local',
    '../secreto.ts',
    'src/../../fuera.ts',
    'src/./archivo.ts',
    '.git/config',
    'llaves/id_rsa',
    'certificados/clave.pem',
    'credentials.json',
    'carpeta/',
  ]) {
    const result = normalizeProjectPath(bad);
    assert.equal(result.ok, false, `debería rechazar "${bad}"`);
  }
  assert.equal(inferLanguageFromPath('src/App.tsx'), 'tsx');
  assert.equal(inferLanguageFromPath('Dockerfile'), 'dockerfile');
  assert.equal(inferLanguageFromPath('notas.md'), 'md');
});

test('executeProjectTool lista, lee, crea y actualiza archivos con control de escritura y versiones', () => {
  const defsRead = getProjectToolDefinitions({ allowWrite: false }).map((d) => d.function.name);
  const defsWrite = getProjectToolDefinitions({ allowWrite: true }).map((d) => d.function.name);
  assert.deepEqual(defsRead, ['project_list_files', 'project_read_file']);
  assert.deepEqual(defsWrite, [
    'project_list_files',
    'project_read_file',
    'project_write_file',
  ]);

  const now = () => '2026-12-31T00:00:00.000Z';
  const state = createCodeProjectState([], { folderId: 'fld-1', now });

  const blocked = executeProjectTool(
    'project_write_file',
    { path: 'src/app.ts', content: 'console.log(1)' },
    state,
    { allowWrite: false }
  );
  assert.equal(blocked.changed, false);
  assert.match(String(blocked.output.error), /desactivada/);
  assert.equal(state.files.length, 0);

  const created = executeProjectTool(
    'project_write_file',
    { path: 'src/app.ts', content: 'console.log(1)\n', summary: 'Versión inicial' },
    state,
    { allowWrite: true }
  );
  assert.equal(created.changed, true);
  assert.equal(created.output.action, 'created');
  assert.equal(state.files.length, 1);
  assert.equal(state.files[0]?.folderId, 'fld-1');
  assert.equal(state.files[0]?.language, 'ts');
  assert.equal(state.files[0]?.versions.length, 1);

  const unchanged = executeProjectTool(
    'project_write_file',
    { path: 'src/app.ts', content: 'console.log(1)\n' },
    state,
    { allowWrite: true }
  );
  assert.equal(unchanged.changed, false);
  assert.equal(unchanged.output.action, 'unchanged');

  const updated = executeProjectTool(
    'project_write_file',
    { path: 'src/app.ts', content: 'console.log(2)\n' },
    state,
    { allowWrite: true }
  );
  assert.equal(updated.changed, true);
  assert.equal(updated.output.action, 'updated');
  const file = state.files[0];
  assert.equal(file?.content, 'console.log(2)\n');
  assert.equal(file?.versions.length, 2);
  assert.equal(file?.versions[0]?.label, 'Versión inicial (agente)');
  assert.equal(file?.versions[1]?.content, 'console.log(1)\n');
  assert.equal(file?.versions[1]?.label, 'Antes del agente');
  assert.equal(file?.updatedAt, '2026-12-31T00:00:00.000Z');

  const listed = executeProjectTool('project_list_files', {}, state, { allowWrite: true });
  assert.equal(listed.output.total, 1);
  assert.equal(listed.output.scope, 'carpeta_activa');

  const read = executeProjectTool('project_read_file', { path: 'src/app.ts' }, state, {
    allowWrite: true,
  });
  assert.equal(read.output.content, 'console.log(2)\n');
  assert.equal(read.output.truncated, false);

  const missing = executeProjectTool('project_read_file', { path: 'no-existe.ts' }, state, {
    allowWrite: true,
  });
  assert.ok('error' in missing.output);
  assert.ok(Array.isArray(missing.output.available_files));

  const unsafe = executeProjectTool(
    'project_write_file',
    { path: '.env', content: 'SECRETO=1' },
    state,
    { allowWrite: true }
  );
  assert.equal(unsafe.changed, false);
  assert.ok('error' in unsafe.output);

  const empty = executeProjectTool(
    'project_write_file',
    { path: 'vacio.ts', content: '   ' },
    state,
    { allowWrite: true }
  );
  assert.equal(empty.changed, false);
  assert.equal(state.files.length, 1);
});

test('executeProjectTool respeta el alcance de carpeta, archivos borrados y límites', () => {
  const base: CodeFileItem = {
    id: 'cod-a',
    folderId: 'fld-A',
    name: 'index.html',
    language: 'html',
    content: '<h1>Hola</h1>',
    versions: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const otherFolder: CodeFileItem = {
    ...base,
    id: 'cod-b',
    folderId: 'fld-B',
    name: 'otro.ts',
    language: 'ts',
    content: 'export const b = 2;',
  };
  const deleted: CodeFileItem = {
    ...base,
    id: 'cod-del',
    folderId: 'fld-A',
    name: 'borrado.ts',
    language: 'ts',
    content: 'x',
    deletedAt: '2026-12-02T00:00:00.000Z',
  };
  const state = createCodeProjectState([base, otherFolder, deleted], { folderId: 'fld-A' });
  const visible = getVisibleProjectFiles(state).map((f) => f.id);
  assert.deepEqual(visible, ['cod-a']);

  const hiddenRead = executeProjectTool('project_read_file', { path: 'otro.ts' }, state, {
    allowWrite: true,
  });
  assert.ok('error' in hiddenRead.output);

  const deletedRead = executeProjectTool('project_read_file', { path: 'borrado.ts' }, state, {
    allowWrite: false,
  });
  assert.ok('error' in deletedRead.output);

  const bigContent = 'a'.repeat(15_000);
  const bigWrite = executeProjectTool(
    'project_write_file',
    { path: 'grande.txt', content: bigContent },
    state,
    { allowWrite: true }
  );
  assert.equal(bigWrite.changed, true);
  const bigRead = executeProjectTool('project_read_file', { path: 'grande.txt' }, state, {
    allowWrite: false,
  });
  assert.equal(bigRead.output.truncated, true);
  assert.equal(String(bigRead.output.content).length, 12_000);

  // Llena el cupo de 80 archivos visibles en la carpeta activa.
  const many: CodeFileItem[] = Array.from({ length: 80 }, (_, i) => ({
    ...base,
    id: `cod-${i}`,
    name: `archivo-${i}.txt`,
    content: `contenido ${i}`,
  }));
  const fullState = createCodeProjectState(many, { folderId: 'fld-A' });
  const overflow = executeProjectTool(
    'project_write_file',
    { path: 'nuevo.txt', content: 'hola' },
    fullState,
    { allowWrite: true }
  );
  assert.equal(overflow.changed, false);
  assert.match(String(overflow.output.error), /80 archivos/);
});

test('getFallbackOpenSpecs prioriza el modelo pedido y solo añade agentes configurados', () => {
  const withOpenRouter = getFallbackOpenSpecs('openrouter:z-ai/glm-5.3:free', {
    OPENROUTER_API_KEY: 'clave-de-prueba',
  }).map((s) => s.id);
  assert.equal(withOpenRouter[0], 'openrouter:z-ai/glm-5.3:free');
  assert.ok(withOpenRouter.includes('openrouter:nvidia/nemotron-3.5-lightning:free'));
  assert.ok(withOpenRouter.includes('openrouter:google/gemma-4-31b-it:free'));
  assert.ok(!withOpenRouter.includes('pollinations:deepseek/deepseek-v4.1-flash-1017'));
  assert.ok(withOpenRouter.includes('pollinations:openai-fast'));
  assert.equal(new Set(withOpenRouter).size, withOpenRouter.length);

  const withoutKeys = getFallbackOpenSpecs('pollinations:openai-fast', {}).map((s) => s.id);
  assert.deepEqual(withoutKeys, ['pollinations:openai-fast', 'pollinations:gpt-oss-20b']);

  const withPollinations = getFallbackOpenSpecs('pollinations:community/AkshayCoder48/qwen3-coder-480b', {
    POLLINATIONS_API_KEY: 'clave-de-prueba',
  }).map((s) => s.id);
  assert.equal(withPollinations[0], 'pollinations:community/AkshayCoder48/qwen3-coder-480b');
  assert.ok(withPollinations.includes('pollinations:z-ai/glm-5.3-flash'));
  assert.ok(!withPollinations.includes('openrouter:z-ai/glm-5.3:free'));
});

test('buildOpenTarget configura URLs, cabeceras y claves sin exponerlas en la URL', () => {
  const orTarget = buildOpenTarget(getOpenModelSpec('openrouter:z-ai/glm-5.3:free')!, {
    OPENROUTER_API_KEY: 'clave-or',
    APP_URL: 'https://orbita.example',
  });
  assert.equal(orTarget.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(orTarget.model, 'z-ai/glm-5.3:free');
  assert.equal(orTarget.headers.Authorization, 'Bearer clave-or');
  assert.equal(orTarget.headers['HTTP-Referer'], 'https://orbita.example');
  assert.ok(!orTarget.url.includes('clave-or'));

  const classic = buildOpenTarget(getOpenModelSpec('pollinations:openai-fast')!, {});
  assert.equal(classic.url, 'https://text.pollinations.ai/openai');
  assert.equal(classic.isClassic, true);
  assert.deepEqual(classic.headers, {});

  assert.throws(
    () => buildOpenTarget(getOpenModelSpec('openrouter:z-ai/glm-5.3:free')!, {}),
    (err: unknown) => err instanceof OpenProviderError && err.status === 500
  );
});

test('parseOpenProviderError y formatOpenProviderError producen mensajes claros en español', () => {
  assert.deepEqual(parseOpenProviderError('{"error":{"message":"x","code":"FREE_LIMIT"}}'), {
    message: 'x',
    code: 'FREE_LIMIT',
  });
  assert.equal(parseOpenProviderError('{"detail":"detalle"}').message, 'detalle');
  assert.equal(parseOpenProviderError('').message, '');

  const target = { displayName: 'GLM 5.3', providerLabel: 'OpenRouter' };
  assert.match(formatOpenProviderError(401, '{}', target), /clave de OpenRouter no es válida/);
  assert.match(
    formatOpenProviderError(402, '{"error":{"message":"FREE_LIMIT"}}', target, '12'),
    /límite gratuito de OpenRouter \(GLM 5\.3\) está agotado; reintenta en 12 s/
  );
  assert.match(formatOpenProviderError(429, '{}', target, '7'), /Reintenta en 7 s/);
  assert.match(formatOpenProviderError(404, '{}', target), /no está disponible/);
  assert.match(formatOpenProviderError(502, '', target), /saturado.*respaldo|intentará otro agente gratuito/i);
});

test('catálogo de modelos abiertos, especificaciones y planes permanecen sincronizados', () => {
  for (const opt of AVAILABLE_MODELS.filter((m) => isOpenModel(m))) {
    const spec = getOpenModelSpec(opt.id);
    assert.ok(spec, `Falta especificación para ${opt.id}`);
    assert.equal(opt.supportsTools, spec.supportsFileTools, `supportsTools desalineado en ${opt.id}`);
    if (spec.supportsFileTools) {
      assert.equal(spec.isClassic, false);
    }
  }
  const premiumIds = new Set<string>(PREMIUM_OPEN_MODELS);
  for (const id of Object.keys(OPEN_MODEL_SPECS)) {
    if (premiumIds.has(id)) {
      assert.ok(
        !PLANS_CONFIG.gratis.allowedModels.includes(id as never),
        `${id} es premium y no debe estar en el plan Gratis`
      );
      assert.ok(PLANS_CONFIG.pro.allowedModels.includes(id as never));
      assert.ok(PLANS_CONFIG.ultra.allowedModels.includes(id as never));
      const option = AVAILABLE_MODELS.find((m) => m.id === id);
      assert.equal(option?.requiredPlan, 'pro', `${id} debe marcar requiredPlan=pro en el cliente`);
      assert.equal(isModelLockedForPlan(id, 'gratis'), true);
      assert.equal(isModelLockedForPlan(id, 'pro'), false);
    } else {
      assert.ok(
        PLANS_CONFIG.gratis.allowedModels.includes(id as never),
        `${id} debe estar permitido en el plan Gratis`
      );
    }
  }
});

test('panel admin: el gate de GLM es premium y las cuentas se actualizan/reinician/eliminan', () => {
  const glm = 'openrouter:z-ai/glm-5.3:free';
  assert.equal(evaluateModelPlanGate('gratis', glm).allowed, false);
  assert.equal(evaluateModelPlanGate('gratis', glm).requiredPlan, 'pro');
  assert.equal(evaluateModelPlanGate('pro', glm).allowed, true);
  assert.equal(evaluateModelPlanGate('ultra', glm).allowed, true);

  const userId = `test_admin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    const updated = updateAccountAdmin(userId, {
      planId: 'ultra',
      status: 'suspendida',
      adminNote: 'Cuenta de prueba admin',
    });
    assert.equal(updated.planId, 'ultra');
    assert.equal(updated.status, 'suspendida');
    assert.equal(updated.adminNote, 'Cuenta de prueba admin');
    assert.ok(listAccounts().some((account) => account.userId === userId));

    recordServerUsage(userId, 'gemini-3.8-flash', 100, 50);
    const reset = resetAccountUsage(userId);
    assert.equal(reset.flashUsed, 0);
    assert.equal(reset.tokensIn, 0);
    assert.equal(reset.tokensOut, 0);
  } finally {
    assert.equal(deleteAccountRecord(userId), true);
  }
  assert.equal(listAccounts().some((account) => account.userId === userId), false);
});

test('extractContentText soporta texto plano, arreglos y objetos', () => {
  assert.equal(extractContentText('hola'), 'hola');
  assert.equal(
    extractContentText([
      { type: 'text', text: 'hola ' },
      'mundo',
      { type: 'output_text', content: '!' },
    ]),
    'hola mundo!'
  );
  assert.equal(extractContentText({ text: 'objeto' }), 'objeto');
  assert.equal(extractContentText(null), '');
});

test('streamOpenChatCompletion interpreta SSE con razonamiento, tool calls incrementales y uso', async () => {
  let receivedBody: Record<string, unknown> = {};
  let receivedAuth = '';
  const server = http.createServer((req, res) => {
    receivedAuth = String(req.headers.authorization ?? '');
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        receivedBody = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        receivedBody = {};
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
      const chunks: unknown[] = [
        { choices: [{ delta: { reasoning: 'Pienso ' } }] },
        { choices: [{ delta: { reasoning_content: 'un poco.' } }] },
        { choices: [{ delta: { content: 'Hola ' } }] },
        { choices: [{ delta: { content: 'mundo' } }] },
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_abc',
                    type: 'function',
                    function: { name: 'project_write_file', arguments: '' },
                  },
                ],
              },
            },
          ],
        },
        {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    function: {
                      arguments: '{"path":"hola.txt","content":"hola mundo"}',
                    },
                  },
                ],
              },
            },
          ],
        },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }] },
        {
          choices: [],
          usage: { prompt_tokens: 123, completion_tokens: 45, total_tokens: 168 },
        },
      ];
      for (const chunk of chunks) res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Sin puerto local');
    const target: OpenChatTarget = {
      url: `http://127.0.0.1:${address.port}/v1/chat/completions`,
      model: 'modelo-prueba',
      displayName: 'Modelo Prueba',
      provider: 'openrouter',
      providerLabel: 'OpenRouter',
      headers: { Authorization: 'Bearer test-token' },
      idleTimeoutMs: 5_000,
      totalTimeoutMs: 10_000,
      isClassic: false,
      includeUsage: true,
    };
    const deltas: string[] = [];
    const result = await streamOpenChatCompletion({
      target,
      messages: [{ role: 'user', content: 'Hola' }],
      tools: getProjectToolDefinitions({ allowWrite: true }),
      maxTokens: 1_024,
      reasoningEffort: 'medium',
      signal: new AbortController().signal,
      onDelta: (delta) => deltas.push(delta),
    });

    assert.equal(receivedAuth, 'Bearer test-token');
    assert.equal(receivedBody.model, 'modelo-prueba');
    assert.equal(receivedBody.stream, true);
    assert.equal(receivedBody.max_tokens, 1_024);
    assert.deepEqual(receivedBody.reasoning, { effort: 'medium' });
    assert.deepEqual(receivedBody.usage, { include: true });
    assert.equal((receivedBody.tools as unknown[]).length, 3);
    assert.equal(receivedBody.tool_choice, 'auto');

    assert.equal(result.content, 'Hola mundo');
    assert.equal(result.reasoning, 'Pienso un poco.');
    assert.equal(result.finishReason, 'tool_calls');
    assert.deepEqual(result.usage, { inputTokens: 123, outputTokens: 45 });
    assert.deepEqual(deltas, ['Hola ', 'mundo']);
    assert.equal(result.toolCalls.length, 1);
    assert.equal(result.toolCalls[0]?.id, 'call_abc');
    assert.equal(result.toolCalls[0]?.name, 'project_write_file');
    assert.deepEqual(JSON.parse(result.toolCalls[0]?.arguments ?? '{}'), {
      path: 'hola.txt',
      content: 'hola mundo',
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('streamOpenChatCompletion maneja errores HTTP con reintento sugerido y JSON plano', async () => {
  let mode: 'error' | 'json' = 'error';
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      if (mode === 'error') {
        res.writeHead(429, {
          'Content-Type': 'application/json',
          'Retry-After': '9',
        });
        res.end(JSON.stringify({ error: { message: 'Límite alcanzado' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: { content: 'Respuesta JSON', reasoning_content: 'Razonada' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        })
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Sin puerto local');
    const target: OpenChatTarget = {
      url: `http://127.0.0.1:${address.port}/v1/chat/completions`,
      model: 'modelo-prueba',
      displayName: 'Modelo Prueba',
      provider: 'openrouter',
      providerLabel: 'OpenRouter',
      headers: {},
      idleTimeoutMs: 5_000,
      totalTimeoutMs: 10_000,
      isClassic: false,
      includeUsage: true,
    };

    await assert.rejects(
      () =>
        streamOpenChatCompletion({
          target,
          messages: [{ role: 'user', content: 'Hola' }],
          signal: new AbortController().signal,
        }),
      (err: unknown) =>
        err instanceof OpenProviderError &&
        err.status === 429 &&
        /Reintenta en 9 s/.test(err.message)
    );

    mode = 'json';
    const result = await streamOpenChatCompletion({
      target,
      messages: [{ role: 'user', content: 'Hola' }],
      signal: new AbortController().signal,
    });
    assert.equal(result.content, 'Respuesta JSON');
    assert.equal(result.reasoning, 'Razonada');
    assert.equal(result.finishReason, 'stop');
    assert.deepEqual(result.usage, { inputTokens: 10, outputTokens: 5 });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

