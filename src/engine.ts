import {
  ACTIONS_PER_MINUTE,
  CACHES,
  CONTEXTS,
  DATABASES,
  MODELS,
  OUTPUT_TOKENS_PER_CALL,
  PEAK_RATIO,
  USD_BRL,
  WHATSAPP_NUMBER,
  type CacheKey,
  type ContextKey,
  type DbKey,
  type ModelKey,
  type ModelSpec,
} from "./config";

export interface Inputs {
  model: ModelKey;
  callsPerAction: number;
  /** True quando o usuário respondeu "não sei" e usamos a estimativa padrão. */
  callsUnknown?: boolean;
  context: ContextKey;
  cache: CacheKey;
  database: DbKey;
  usersPerDay: number;
  actionsPerUserPerDay: number;
}

export interface Bottleneck {
  title: string;
  explanation: string;
  points: number;
}

export interface Diagnosis {
  modelLabel: string;
  score: number;
  wasteBrlPerMonth: number;
  wasteUsdPerMonth: number;
  currentBrlPerMonth: number;
  auditedBrlPerMonth: number;
  survivalConcurrentUsers: number;
  apiConcurrentLimit: number;
  databaseConcurrentLimit: number;
  expectedPeakConcurrentUsers: number;
  bottlenecks: Bottleneck[];
}

function monthlyCostUsd(
  model: ModelSpec,
  callsPerAction: number,
  contextTokens: number,
  cacheHitRate: number,
  actionsPerMonth: number,
): number {
  // Cache evita a maior parte do custo de entrada da resposta reaproveitada.
  const inputTokens =
    actionsPerMonth * callsPerAction * contextTokens * (1 - cacheHitRate * 0.8);
  const outputTokens = actionsPerMonth * callsPerAction * OUTPUT_TOKENS_PER_CALL;
  return (
    (inputTokens / 1_000_000) * model.inputUsdPerMillion +
    (outputTokens / 1_000_000) * model.outputUsdPerMillion
  );
}

export function diagnose(inputs: Inputs): Diagnosis {
  const model = MODELS[inputs.model];
  const context = CONTEXTS[inputs.context];
  const cache = CACHES[inputs.cache];
  const database = DATABASES[inputs.database];
  const actionsPerMonth = inputs.usersPerDay * inputs.actionsPerUserPerDay * 30;

  const currentUsd = monthlyCostUsd(
    model, inputs.callsPerAction, context.tokens, cache.hitRate, actionsPerMonth,
  );
  // Cenário auditado: mesmo modelo, só arquitetura corrigida.
  const auditedUsd = monthlyCostUsd(
    model,
    Math.max(1, Math.ceil(inputs.callsPerAction / 2)),
    Math.min(context.tokens, 4_000),
    Math.max(cache.hitRate, 0.4),
    actionsPerMonth,
  );
  const wasteUsd = Math.max(0, currentUsd - auditedUsd);

  const apiConcurrentLimit = Math.floor(
    model.requestsPerMinute / (inputs.callsPerAction * ACTIONS_PER_MINUTE),
  );
  const databaseConcurrentLimit = Math.floor(
    database.concurrentUsers / (1 + (inputs.callsPerAction - 1) * 0.15),
  );

  const factors: Bottleneck[] = [
    {
      title: "Modelo caro para a tarefa",
      explanation: "O modelo mais caro pode estar respondendo até o que um menor resolveria.",
      points: model.riskPoints,
    },
    {
      title: "Chamadas encadeadas de IA",
      explanation: `${inputs.callsPerAction} chamadas por ação multiplicam custo e espera.`,
      points: Math.round(((inputs.callsPerAction - 1) / 9) * 23),
    },
    {
      title: "Texto demais enviado à IA",
      explanation: `São ~${context.tokens.toLocaleString("pt-BR")} tokens pagos a cada chamada.`,
      points: context.riskPoints,
    },
    {
      title: "Respostas repetidas pagas de novo",
      explanation: "Pergunta repetida deveria sair da resposta guardada, quase de graça.",
      points: cache.riskPoints,
    },
    {
      title: "Banco de dados sob pressão",
      explanation: "Do jeito que a tela busca os dados, todo mundo espera junto no pico.",
      points: database.riskPoints,
    },
  ];

  return {
    modelLabel: model.label,
    score: Math.min(100, factors.reduce((sum, f) => sum + f.points, 0)),
    wasteBrlPerMonth: wasteUsd * USD_BRL,
    wasteUsdPerMonth: wasteUsd,
    currentBrlPerMonth: currentUsd * USD_BRL,
    auditedBrlPerMonth: auditedUsd * USD_BRL,
    survivalConcurrentUsers: Math.max(
      1, Math.min(apiConcurrentLimit, databaseConcurrentLimit),
    ),
    apiConcurrentLimit,
    databaseConcurrentLimit,
    expectedPeakConcurrentUsers: Math.max(1, Math.round(inputs.usersPerDay * PEAK_RATIO)),
    bottlenecks: [...factors].sort((a, b) => b.points - a.points).slice(0, 3),
  };
}

export function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function buildWhatsAppLink(diagnosis: Diagnosis, inputs: Inputs): string {
  const message =
    `Olá! Fiz o diagnóstico no Simulador de Escala. Meu app usa ${diagnosis.modelLabel}, ` +
    `tem risco ${diagnosis.score}/100 e estimativa de desperdício de ` +
    `${formatBrl(diagnosis.wasteBrlPerMonth)}/mês com ` +
    `${inputs.usersPerDay.toLocaleString("pt-BR")} usuários/dia. ` +
    `Gargalo principal: ${diagnosis.bottlenecks[0]?.title ?? "a confirmar"}. ` +
    (inputs.callsUnknown
      ? "Não sei quantas vezes meu app chama a IA por ação. "
      : "") +
    `Gostaria de saber como funciona a auditoria técnica.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
