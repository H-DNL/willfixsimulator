/**
 * Configuração editável do Simulador de Escala.
 * Confira preços e limites dos provedores antes de divulgar: eles mudam.
 */
export const WHATSAPP_NUMBER = "5551993997303";
export const USD_BRL = 5.4;
export const OUTPUT_TOKENS_PER_CALL = 400;
/** Pico simultâneo estimado: 8% dos usuários do dia ao mesmo tempo. */
export const PEAK_RATIO = 0.08;
/** Usuário ativo faz, em média, 1 ação a cada 2 minutos. */
export const ACTIONS_PER_MINUTE = 0.5;

export type ModelKey = "gpt4o" | "claude" | "gemini" | "mini" | "unknown";
export type ContextKey = "lean" | "history" | "rag" | "unknown";
export type CacheKey = "none" | "basic" | "semantic" | "unknown";
export type DbKey = "ok" | "nplus1" | "noindex" | "direct" | "unknown";

export interface ModelSpec {
  label: string;
  /** US$ por 1 milhão de tokens de entrada (referência). */
  inputUsdPerMillion: number;
  /** US$ por 1 milhão de tokens de saída (referência). */
  outputUsdPerMillion: number;
  /** Chamadas por minuto em conta inicial (referência; varia por plano). */
  requestsPerMinute: number;
  riskPoints: number;
}

export const MODELS: Record<ModelKey, ModelSpec> = {
  gpt4o:   { label: "GPT-4o",            inputUsdPerMillion: 2.5,  outputUsdPerMillion: 10,   requestsPerMinute: 500,  riskPoints: 9 },
  claude:  { label: "Claude Sonnet",     inputUsdPerMillion: 3,    outputUsdPerMillion: 15,   requestsPerMinute: 50,   riskPoints: 12 },
  gemini:  { label: "Gemini Flash",      inputUsdPerMillion: 0.3,  outputUsdPerMillion: 2.5,  requestsPerMinute: 1000, riskPoints: 4 },
  mini:    { label: "Modelo mini/flash", inputUsdPerMillion: 0.15, outputUsdPerMillion: 0.6,  requestsPerMinute: 500,  riskPoints: 2 },
  unknown: { label: "Não sei",           inputUsdPerMillion: 2,    outputUsdPerMillion: 8,    requestsPerMinute: 200,  riskPoints: 8 },
};

export const CONTEXTS: Record<ContextKey, { label: string; tokens: number; riskPoints: number }> = {
  lean:    { label: "Só o necessário",             tokens: 2_000,  riskPoints: 4 },
  history: { label: "O histórico inteiro, toda vez", tokens: 8_000,  riskPoints: 16 },
  rag:     { label: "Documentos sem limite",       tokens: 20_000, riskPoints: 25 },
  unknown: { label: "Não sei",                     tokens: 8_000,  riskPoints: 16 },
};

export const CACHES: Record<CacheKey, { label: string; hitRate: number; riskPoints: number }> = {
  none:     { label: "Não, paga de novo",        hitRate: 0,    riskPoints: 15 },
  basic:    { label: "Sim, se for idêntica",     hitRate: 0.2,  riskPoints: 7 },
  semantic: { label: "Sim, mesmo se for parecida", hitRate: 0.45, riskPoints: 0 },
  unknown:  { label: "Não sei",                  hitRate: 0,    riskPoints: 12 },
};

export const DATABASES: Record<DbKey, { label: string; concurrentUsers: number; riskPoints: number }> = {
  ok:      { label: "Busca tudo de uma vez",       concurrentUsers: 500, riskPoints: 0 },
  nplus1:  { label: "Uma consulta para cada item", concurrentUsers: 80,  riskPoints: 20 },
  noindex: { label: "Busca lenta, sem índice",     concurrentUsers: 150, riskPoints: 14 },
  direct:  { label: "A tela fala direto com o banco", concurrentUsers: 30, riskPoints: 25 },
  unknown: { label: "Não sei",                     concurrentUsers: 100, riskPoints: 16 },
};
