// src/config.ts
var WHATSAPP_NUMBER = "5551993997303";
var USD_BRL = 5.4;
var OUTPUT_TOKENS_PER_CALL = 400;
var PEAK_RATIO = 0.08;
var ACTIONS_PER_MINUTE = 0.5;
var MODELS = {
  gpt4o: { label: "GPT-4o", inputUsdPerMillion: 2.5, outputUsdPerMillion: 10, requestsPerMinute: 500, riskPoints: 9 },
  claude: { label: "Claude Sonnet", inputUsdPerMillion: 3, outputUsdPerMillion: 15, requestsPerMinute: 50, riskPoints: 12 },
  gemini: { label: "Gemini Flash", inputUsdPerMillion: 0.3, outputUsdPerMillion: 2.5, requestsPerMinute: 1000, riskPoints: 4 },
  mini: { label: "Modelo mini/flash", inputUsdPerMillion: 0.15, outputUsdPerMillion: 0.6, requestsPerMinute: 500, riskPoints: 2 },
  unknown: { label: "Não sei", inputUsdPerMillion: 2, outputUsdPerMillion: 8, requestsPerMinute: 200, riskPoints: 8 }
};
var CONTEXTS = {
  lean: { label: "Só o necessário", tokens: 2000, riskPoints: 4 },
  history: { label: "O histórico inteiro, toda vez", tokens: 8000, riskPoints: 16 },
  rag: { label: "Documentos sem limite", tokens: 20000, riskPoints: 25 },
  unknown: { label: "Não sei", tokens: 8000, riskPoints: 16 }
};
var CACHES = {
  none: { label: "Não, paga de novo", hitRate: 0, riskPoints: 15 },
  basic: { label: "Sim, se for idêntica", hitRate: 0.2, riskPoints: 7 },
  semantic: { label: "Sim, mesmo se for parecida", hitRate: 0.45, riskPoints: 0 },
  unknown: { label: "Não sei", hitRate: 0, riskPoints: 12 }
};
var DATABASES = {
  ok: { label: "Busca tudo de uma vez", concurrentUsers: 500, riskPoints: 0 },
  nplus1: { label: "Uma consulta para cada item", concurrentUsers: 80, riskPoints: 20 },
  noindex: { label: "Busca lenta, sem índice", concurrentUsers: 150, riskPoints: 14 },
  direct: { label: "A tela fala direto com o banco", concurrentUsers: 30, riskPoints: 25 },
  unknown: { label: "Não sei", concurrentUsers: 100, riskPoints: 16 }
};

// src/engine.ts
function monthlyCostUsd(model, callsPerAction, contextTokens, cacheHitRate, actionsPerMonth) {
  const inputTokens = actionsPerMonth * callsPerAction * contextTokens * (1 - cacheHitRate * 0.8);
  const outputTokens = actionsPerMonth * callsPerAction * OUTPUT_TOKENS_PER_CALL;
  return inputTokens / 1e6 * model.inputUsdPerMillion + outputTokens / 1e6 * model.outputUsdPerMillion;
}
function diagnose(inputs) {
  const model = MODELS[inputs.model];
  const context = CONTEXTS[inputs.context];
  const cache = CACHES[inputs.cache];
  const database = DATABASES[inputs.database];
  const actionsPerMonth = inputs.usersPerDay * inputs.actionsPerUserPerDay * 30;
  const currentUsd = monthlyCostUsd(model, inputs.callsPerAction, context.tokens, cache.hitRate, actionsPerMonth);
  const auditedUsd = monthlyCostUsd(model, Math.max(1, Math.ceil(inputs.callsPerAction / 2)), Math.min(context.tokens, 4000), Math.max(cache.hitRate, 0.4), actionsPerMonth);
  const wasteUsd = Math.max(0, currentUsd - auditedUsd);
  const apiConcurrentLimit = Math.floor(model.requestsPerMinute / (inputs.callsPerAction * ACTIONS_PER_MINUTE));
  const databaseConcurrentLimit = Math.floor(database.concurrentUsers / (1 + (inputs.callsPerAction - 1) * 0.15));
  const factors = [
    {
      title: "Modelo caro para a tarefa",
      explanation: "O modelo mais caro pode estar respondendo até o que um menor resolveria.",
      points: model.riskPoints
    },
    {
      title: "Chamadas encadeadas de IA",
      explanation: `${inputs.callsPerAction} chamadas por ação multiplicam custo e espera.`,
      points: Math.round((inputs.callsPerAction - 1) / 9 * 23)
    },
    {
      title: "Texto demais enviado à IA",
      explanation: `São ~${context.tokens.toLocaleString("pt-BR")} tokens pagos a cada chamada.`,
      points: context.riskPoints
    },
    {
      title: "Respostas repetidas pagas de novo",
      explanation: "Pergunta repetida deveria sair da resposta guardada, quase de graça.",
      points: cache.riskPoints
    },
    {
      title: "Banco de dados sob pressão",
      explanation: "Do jeito que a tela busca os dados, todo mundo espera junto no pico.",
      points: database.riskPoints
    }
  ];
  return {
    modelLabel: model.label,
    score: Math.min(100, factors.reduce((sum, f) => sum + f.points, 0)),
    wasteBrlPerMonth: wasteUsd * USD_BRL,
    wasteUsdPerMonth: wasteUsd,
    currentBrlPerMonth: currentUsd * USD_BRL,
    auditedBrlPerMonth: auditedUsd * USD_BRL,
    survivalConcurrentUsers: Math.max(1, Math.min(apiConcurrentLimit, databaseConcurrentLimit)),
    apiConcurrentLimit,
    databaseConcurrentLimit,
    expectedPeakConcurrentUsers: Math.max(1, Math.round(inputs.usersPerDay * PEAK_RATIO)),
    bottlenecks: [...factors].sort((a, b) => b.points - a.points).slice(0, 3)
  };
}
function formatBrl(value) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0
  });
}
function buildWhatsAppLink(diagnosis, inputs) {
  const message = `Olá! Fiz o diagnóstico no Simulador de Escala. Meu app usa ${diagnosis.modelLabel}, ` + `tem risco ${diagnosis.score}/100 e estimativa de desperdício de ` + `${formatBrl(diagnosis.wasteBrlPerMonth)}/mês com ` + `${inputs.usersPerDay.toLocaleString("pt-BR")} usuários/dia. ` + `Gargalo principal: ${diagnosis.bottlenecks[0]?.title ?? "a confirmar"}. ` + (inputs.callsUnknown ? "Não sei quantas vezes meu app chama a IA por ação. " : "") + `Gostaria de saber como funciona a auditoria técnica.`;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

// src/main.ts
var UNKNOWN_CALLS_ESTIMATE = 4;
var app = document.querySelector("#app");
if (!app)
  throw new Error("Elemento #app não encontrado");
var inputs = {
  model: "gpt4o",
  callsPerAction: 3,
  callsUnknown: false,
  context: "history",
  cache: "none",
  database: "nplus1",
  usersPerDay: 100,
  actionsPerUserPerDay: 5
};
var step = 0;
var TOTAL_QUESTIONS = 6;
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className)
    node.className = className;
  if (text)
    node.textContent = text;
  return node;
}
function brand() {
  const header = el("header", "brand");
  header.append(el("span", "brand-mark", "W"), el("span", "brand-name", "Will Fix"), el("span", "brand-tag", "Simulador de Escala"));
  return header;
}
function shell(screen) {
  app.replaceChildren(brand(), screen);
}
function progressBar() {
  const wrap = el("div", "progress-wrap");
  const label = el("p", "progress-label", `Pergunta ${step} de ${TOTAL_QUESTIONS}`);
  const bar = el("div", "progress");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(TOTAL_QUESTIONS));
  bar.setAttribute("aria-valuenow", String(step));
  const fill = el("i");
  fill.style.width = `${step / TOTAL_QUESTIONS * 100}%`;
  bar.append(fill);
  wrap.append(label, bar);
  return wrap;
}
function backButton() {
  const button = el("button", "back", "← Voltar");
  button.type = "button";
  button.addEventListener("click", () => {
    step = Math.max(0, step - 1);
    render();
  });
  return button;
}
function nextButton(label = "Continuar →") {
  const button = el("button", "primary", label);
  button.type = "button";
  button.addEventListener("click", () => {
    step += 1;
    render();
  });
  return button;
}
function questionScreen(title, hint, body, showNext = false) {
  const screen = el("section", "screen card");
  const heading = el("h2", "question", title);
  heading.tabIndex = -1;
  screen.append(progressBar(), heading, el("p", "hint", hint), body);
  const nav = el("div", "nav");
  nav.append(backButton());
  if (showNext)
    nav.append(nextButton());
  screen.append(nav);
  shell(screen);
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
function optionList(options, descriptions, current, onPick) {
  const list = el("div", "options");
  for (const [value, option] of Object.entries(options)) {
    const button = el("button", "option");
    button.type = "button";
    button.setAttribute("aria-pressed", String(value === current));
    const texts = el("span", "option-texts");
    texts.append(el("span", "option-label", option.label));
    const description = descriptions[value];
    if (description)
      texts.append(el("span", "option-desc", description));
    button.append(texts, el("span", "option-check", "✓"));
    button.addEventListener("click", () => {
      onPick(value);
      for (const child of list.children)
        child.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      window.setTimeout(() => {
        step += 1;
        render();
      }, 220);
    });
    list.append(button);
  }
  return list;
}
function slider(min, max, stepSize, value, format, onChange, scaleLabels) {
  const wrap = el("div", "slider-wrap");
  const display = el("p", "slider-value", format(value));
  const input = el("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(stepSize);
  input.value = String(value);
  input.setAttribute("aria-label", format(value));
  input.addEventListener("input", () => {
    const v = Number(input.value);
    display.textContent = format(v);
    input.setAttribute("aria-label", format(v));
    onChange(v);
  });
  wrap.append(display, input);
  if (scaleLabels) {
    const scale = el("div", "slider-scale");
    scale.append(el("span", undefined, scaleLabels[0]), el("span", undefined, scaleLabels[1]));
    wrap.append(scale);
  }
  return wrap;
}
function unknownButton(label, explanation, onPick) {
  const wrap = el("div", "unknown-wrap");
  const divider = el("p", "divider", "ou");
  const button = el("button", "unknown");
  button.type = "button";
  button.append(el("span", "option-label", label), el("span", "option-desc", explanation));
  button.addEventListener("click", () => {
    onPick();
    step += 1;
    render();
  });
  wrap.append(divider, button);
  return wrap;
}
function renderIntro() {
  const screen = el("section", "screen card intro");
  const badge = el("p", "badge", "\uD83D\uDD12 100% Privado: Seus dados não saem do seu navegador. Nenhuma informação é armazenada.");
  const title = el("h1", "title");
  title.append(document.createTextNode("Você que fez seu app com IA: "), el("span", undefined, "quanto ele custa quando gente de verdade entrar?"));
  const sub = el("p", "sub", "Descubra em 1 minuto quanto seu app pode desperdiçar por mês — e com quantas pessoas ao mesmo tempo ele trava.");
  const pills = el("div", "pills");
  for (const text of ["6 perguntas simples", "Sem login nem e-mail", "Não sabe? Tem botão pra isso"]) {
    pills.append(el("span", "pill", text));
  }
  const start = nextButton("Começar →");
  start.classList.add("start");
  const note = el("p", "intro-note", "Nada é enviado para servidor. O resultado só sai daqui se você apertar o botão do WhatsApp no fim.");
  screen.append(badge, title, sub, pills, start, note);
  shell(screen);
}
function comparisonBar(label, valueBrl, maxBrl, kind) {
  const row = el("div", "bar-row");
  const head = el("div", "bar-head");
  head.append(el("span", undefined, label), el("strong", undefined, `${formatBrl(valueBrl)}/mês`));
  const bar = el("div", `bar ${kind}`);
  const fill = el("i");
  fill.style.width = `${maxBrl > 0 ? Math.max(3, valueBrl / maxBrl * 100) : 0}%`;
  bar.append(fill);
  row.append(head, bar);
  return row;
}
function renderResult() {
  const d = diagnose(inputs);
  const screen = el("section", "screen card result");
  const heading = el("h2", "question", "Seu diagnóstico de risco");
  heading.tabIndex = -1;
  const scoreWrap = el("div", "score-wrap");
  const ring = el("div", "score-ring");
  ring.style.setProperty("--score", String(d.score));
  const ringInner = el("div", "score-inner");
  ringInner.append(el("span", "score-number", String(d.score)), el("span", "score-max", "/100"));
  ring.append(ringInner);
  const scoreTexts = el("div", "score-texts");
  scoreTexts.append(el("p", "score-label", d.score >= 70 ? "Risco alto" : d.score >= 45 ? "Risco médio" : d.score >= 25 ? "Risco baixo" : "Bem encaminhado"), el("p", "hint", d.score >= 45 ? "Seu app provavelmente funciona na demonstração — e cobra a conta na escala." : "Boa base. Vale confirmar os poucos pontos que ainda podem virar custo ou falha."));
  scoreWrap.append(ring, scoreTexts);
  const waste = el("div", "result-block");
  waste.append(el("p", "result-label", "Desperdício estimado"), el("p", "result-big", `${formatBrl(d.wasteBrlPerMonth)}/mês`), comparisonBar("Hoje, do jeito que está", d.currentBrlPerMonth, d.currentBrlPerMonth, "raw"), comparisonBar("Depois da auditoria", d.auditedBrlPerMonth, d.currentBrlPerMonth, "audited"));
  const survival = el("div", "result-block");
  const overLimit = d.expectedPeakConcurrentUsers > d.survivalConcurrentUsers;
  survival.append(el("p", "result-label", "Limite de sobrevivência"), el("p", "result-big", `~${d.survivalConcurrentUsers.toLocaleString("pt-BR")} pessoas ao mesmo tempo`), el("p", overLimit ? "alert" : "hint", overLimit ? `⚠️ Seu pico estimado é ~${d.expectedPeakConcurrentUsers} ao mesmo tempo — acima do limite. É aí que aparecem o erro 429 e a tela que não carrega, justo no lançamento.` : `Seu pico estimado (~${d.expectedPeakConcurrentUsers} ao mesmo tempo) ainda cabe. O problema aqui é custo, não travamento.`));
  const bottlenecks = el("div", "result-block");
  bottlenecks.append(el("p", "result-label", "Os 3 gargalos mais prováveis"));
  const list = el("ol", "bottlenecks");
  for (const b of d.bottlenecks) {
    const item = el("li");
    item.append(el("strong", undefined, `${b.title}. `), document.createTextNode(b.explanation));
    list.append(item);
  }
  bottlenecks.append(list);
  const cta = el("a", "cta", "Quero a Auditoria Técnica de 48h →");
  cta.href = buildWhatsAppLink(d, inputs);
  cta.target = "_blank";
  cta.rel = "noopener noreferrer";
  const ctaNote = el("p", "hint cta-note", "O botão abre seu WhatsApp com o resumo preenchido. Você revisa antes de enviar — nada sai daqui sem você apertar “enviar” lá.");
  const assumptions = el("details", "assumptions");
  assumptions.append(el("summary", undefined, "Como essa estimativa é calculada"), el("p", "hint", "Estimativa, não fatura: preços de referência dos modelos, câmbio de R$ 5,40/US$, " + "400 tokens de resposta por chamada e pico simultâneo de 8% dos usuários do dia. " + (inputs.callsUnknown ? `Como você não sabia quantas vezes seu app chama a IA, assumimos ${UNKNOWN_CALLS_ESTIMATE} chamadas por ação, típico de agente encadeado — a auditoria confirma o número real. ` : "") + "O cenário auditado mantém o mesmo modelo de IA e só corrige a arquitetura. " + "Limites de provedores variam por conta e plano. Suas respostas não são enviadas; " + "a hospedagem pode registrar apenas o acesso técnico à página, como qualquer site."));
  const restart = el("button", "back", "↺ Refazer o diagnóstico");
  restart.type = "button";
  restart.addEventListener("click", () => {
    step = 0;
    render();
  });
  screen.append(heading, scoreWrap, waste, survival, bottlenecks, cta, ctaNote, assumptions, restart);
  shell(screen);
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
function render() {
  switch (step) {
    case 0:
      renderIntro();
      break;
    case 1:
      questionScreen("Qual IA seu app usa para responder?", "É o modelo que você paga por uso. Geralmente está no código ou na tela da plataforma onde você montou o app.", optionList(MODELS, {
        gpt4o: "OpenAI, o mais comum em apps do Lovable/Bolt",
        claude: "Anthropic, comum em agentes e código",
        gemini: "Google, rápido e barato",
        mini: "Versões econômicas, tipo GPT-4o mini",
        unknown: "Sem problema, a gente estima pelo cenário comum"
      }, inputs.model, (v) => inputs.model = v));
      break;
    case 2: {
      const body = el("div");
      body.append(slider(1, 10, 1, inputs.callsPerAction, (v) => `${v} ${v === 1 ? "chamada" : "chamadas"}`, (v) => {
        inputs.callsPerAction = v;
        inputs.callsUnknown = false;
      }, ["1 = direta", "10 = agente em corrente"]), unknownButton("Não sei, nunca contei isso", `Tudo bem: assumimos ${UNKNOWN_CALLS_ESTIMATE} chamadas, típico de app com agente. A auditoria confirma o número real.`, () => {
        inputs.callsPerAction = UNKNOWN_CALLS_ESTIMATE;
        inputs.callsUnknown = true;
      }));
      questionScreen("Para uma ação do usuário, quantas vezes seu app chama a IA?", "Ele clica uma vez, mas por trás um agente pode chamar a IA várias vezes em sequência — e você paga todas.", body, true);
      break;
    }
    case 3:
      questionScreen("O que seu app manda para a IA a cada mensagem?", "Quanto mais texto vai junto, mais você paga — mesmo que a pergunta do usuário seja curta.", optionList(CONTEXTS, {
        lean: "Só a pergunta e o essencial",
        history: "A conversa toda, do começo, em toda mensagem",
        rag: "Trechos de documentos sem limite de tamanho",
        unknown: "Assumimos o histórico inteiro, o mais comum"
      }, inputs.context, (v) => inputs.context = v));
      break;
    case 4:
      questionScreen("Se duas pessoas fazem a mesma pergunta, seu app reaproveita a resposta?", "Isso se chama cache: guardar a resposta pronta em vez de pagar a IA de novo pela mesma coisa.", optionList(CACHES, {
        none: "Cada pergunta é paga como se fosse nova",
        basic: "Só reaproveita se a pergunta for idêntica",
        semantic: "Reaproveita mesmo com palavras diferentes",
        unknown: "Assumimos que não reaproveita"
      }, inputs.cache, (v) => inputs.cache = v));
      break;
    case 5:
      questionScreen("Como seu app busca os dados para montar a tela principal?", "Pensa na tela inicial: ele busca uma lista e depois faz uma consulta separada para cada item dela?", optionList(DATABASES, {
        ok: "Uma busca só traz tudo que a tela precisa",
        nplus1: "A lista vem, depois uma consulta por item",
        noindex: "A busca varre a tabela inteira, demora",
        direct: "Sem servidor no meio, direto do navegador",
        unknown: "Assumimos o padrão mais comum em app de IA"
      }, inputs.database, (v) => inputs.database = v));
      break;
    case 6: {
      const body = el("div");
      const presets = el("div", "presets");
      for (const preset of [10, 50, 100, 500, 1000, 5000]) {
        const chip = el("button", "chip", preset.toLocaleString("pt-BR"));
        chip.type = "button";
        chip.setAttribute("aria-pressed", String(inputs.usersPerDay === preset));
        chip.addEventListener("click", () => {
          inputs.usersPerDay = preset;
          render();
        });
        presets.append(chip);
      }
      body.append(slider(10, 5000, 10, inputs.usersPerDay, (v) => `${v.toLocaleString("pt-BR")} usuários/dia`, (v) => inputs.usersPerDay = v, ["10", "5.000"]), presets, el("p", "hint actions-hint", "E quantas ações cada usuário faz por dia, mais ou menos?"), slider(1, 30, 1, inputs.actionsPerUserPerDay, (v) => `${v} ações/usuário/dia`, (v) => inputs.actionsPerUserPerDay = v, ["1", "30"]));
      questionScreen("Quantos usuários por dia você espera no lançamento?", "Seja honesto com a meta, não com o sonho. Dá para arrastar e ver o tamanho do problema mudar no resultado.", body, true);
      break;
    }
    default:
      renderResult();
  }
}
render();
