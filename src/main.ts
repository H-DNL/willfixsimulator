import { CACHES, CONTEXTS, DATABASES, MODELS } from "./config";
import {
  buildWhatsAppLink,
  diagnose,
  formatBrl,
  type Inputs,
} from "./engine";

/**
 * Interface step-by-step: uma pergunta por tela.
 * Nenhum fetch, storage, cookie ou analytics — tudo vive nesta aba.
 */

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Elemento #app não encontrado");

const inputs: Inputs = {
  model: "gpt4o",
  callsPerAction: 3,
  context: "history",
  cache: "none",
  database: "nplus1",
  usersPerDay: 100,
  actionsPerUserPerDay: 5,
};

/** 0 = abertura, 1–6 = perguntas, 7 = resultado. */
let step = 0;
const TOTAL_QUESTIONS = 6;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function progressBar(): HTMLElement {
  const wrap = el("div", "progress-wrap");
  const label = el("p", "progress-label", `Pergunta ${step} de ${TOTAL_QUESTIONS}`);
  const bar = el("div", "progress");
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", String(TOTAL_QUESTIONS));
  bar.setAttribute("aria-valuenow", String(step));
  const fill = el("i");
  fill.style.width = `${(step / TOTAL_QUESTIONS) * 100}%`;
  bar.append(fill);
  wrap.append(label, bar);
  return wrap;
}

function backButton(): HTMLElement {
  const button = el("button", "back", "← Voltar");
  button.type = "button";
  button.addEventListener("click", () => {
    step = Math.max(0, step - 1);
    render();
  });
  return button;
}

function nextButton(label = "Continuar"): HTMLElement {
  const button = el("button", "primary", label);
  button.type = "button";
  button.addEventListener("click", () => {
    step += 1;
    render();
  });
  return button;
}

function questionScreen(
  title: string,
  hint: string,
  body: HTMLElement,
  showNext = false,
): void {
  const screen = el("section", "screen");
  const heading = el("h2", "question", title);
  heading.tabIndex = -1;
  screen.append(progressBar(), heading, el("p", "hint", hint), body);
  const nav = el("div", "nav");
  nav.append(backButton());
  if (showNext) nav.append(nextButton());
  screen.append(nav);
  app.replaceChildren(screen);
  heading.focus({ preventScroll: true });
}

function optionList<T extends string>(
  options: Record<T, { label: string }>,
  current: T,
  onPick: (value: T) => void,
): HTMLElement {
  const list = el("div", "options");
  for (const [value, option] of Object.entries(options) as [T, { label: string }][]) {
    const button = el("button", "option", option.label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(value === current));
    button.addEventListener("click", () => {
      onPick(value);
      for (const child of list.children) child.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      window.setTimeout(() => {
        step += 1;
        render();
      }, 180);
    });
    list.append(button);
  }
  return list;
}

function slider(
  min: number,
  max: number,
  stepSize: number,
  value: number,
  format: (v: number) => string,
  onChange: (v: number) => void,
): HTMLElement {
  const wrap = el("div", "slider-wrap");
  const display = el("p", "slider-value", format(value));
  const input = el("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(stepSize);
  input.value = String(value);
  input.addEventListener("input", () => {
    const v = Number(input.value);
    display.textContent = format(v);
    onChange(v);
  });
  wrap.append(display, input);
  return wrap;
}

function renderIntro(): void {
  const screen = el("section", "screen intro");
  const badge = el(
    "p", "badge",
    "🔒 100% Privado: Seus dados não saem do seu navegador. Nenhuma informação é armazenada.",
  );
  const title = el("h1", "title");
  title.append(
    document.createTextNode("Você que fez seu app com IA: "),
    Object.assign(el("span", undefined, "quanto ele custa quando gente de verdade entrar?")),
  );
  const sub = el(
    "p", "sub",
    "6 perguntas simples, 1 minuto. Sem login, sem e-mail, sem colar a URL do seu app.",
  );
  const start = nextButton("Começar →");
  screen.append(badge, title, sub, start);
  app.replaceChildren(screen);
}

function renderResult(): void {
  const d = diagnose(inputs);
  const screen = el("section", "screen result");

  const heading = el("h2", "question", "Seu diagnóstico de risco");
  heading.tabIndex = -1;

  const score = el("p", "score");
  score.append(
    document.createTextNode(String(d.score)),
    el("span", "score-max", "/100"),
  );
  const scoreLabel = el(
    "p", "score-label",
    d.score >= 70 ? "Risco alto" : d.score >= 45 ? "Risco médio" : d.score >= 25 ? "Risco baixo" : "Bem encaminhado",
  );

  const waste = el("div", "result-block");
  waste.append(
    el("p", "result-label", "Desperdício estimado"),
    el("p", "result-big", `${formatBrl(d.wasteBrlPerMonth)}/mês`),
    el("p", "hint", `Hoje: ${formatBrl(d.currentBrlPerMonth)}/mês · Auditado: ${formatBrl(d.auditedBrlPerMonth)}/mês`),
  );

  const survival = el("div", "result-block");
  const overLimit = d.expectedPeakConcurrentUsers > d.survivalConcurrentUsers;
  survival.append(
    el("p", "result-label", "Limite de sobrevivência"),
    el("p", "result-big", `~${d.survivalConcurrentUsers.toLocaleString("pt-BR")} pessoas ao mesmo tempo`),
    el(
      "p", overLimit ? "alert" : "hint",
      overLimit
        ? `⚠️ Seu pico estimado é ~${d.expectedPeakConcurrentUsers} ao mesmo tempo — acima do limite. É aí que aparecem o erro 429 e a tela que não carrega, justo no lançamento.`
        : `Seu pico estimado (~${d.expectedPeakConcurrentUsers} ao mesmo tempo) ainda cabe. O problema aqui é custo, não travamento.`,
    ),
  );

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

  const ctaNote = el(
    "p", "hint",
    "O botão abre seu WhatsApp com o resumo preenchido. Você revisa antes de enviar.",
  );

  const assumptions = el("details", "assumptions");
  assumptions.append(
    el("summary", undefined, "Como essa estimativa é calculada"),
    el(
      "p", "hint",
      "Estimativa, não fatura: preços de referência dos modelos, câmbio de R$ 5,40/US$, " +
      "400 tokens de resposta por chamada e pico simultâneo de 8% dos usuários do dia. " +
      "O cenário auditado mantém o mesmo modelo de IA e só corrige a arquitetura. " +
      "Limites de provedores variam por conta e plano. Suas respostas não são enviadas; " +
      "a hospedagem pode registrar apenas o acesso técnico à página, como qualquer site.",
    ),
  );

  const restart = el("button", "back", "↺ Refazer");
  restart.type = "button";
  restart.addEventListener("click", () => {
    step = 0;
    render();
  });

  screen.append(heading, score, scoreLabel, waste, survival, bottlenecks, cta, ctaNote, assumptions, restart);
  app.replaceChildren(screen);
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function render(): void {
  switch (step) {
    case 0:
      renderIntro();
      break;
    case 1:
      questionScreen(
        "Qual IA seu app usa para responder?",
        "É o modelo que você paga por uso. Se não souber, tudo bem.",
        optionList(MODELS, inputs.model, (v) => (inputs.model = v)),
      );
      break;
    case 2:
      questionScreen(
        "Para uma ação do usuário, quantas vezes seu app chama a IA?",
        "Ele clica uma vez, mas por trás um agente pode chamar a IA várias vezes em sequência.",
        slider(1, 10, 1, inputs.callsPerAction,
          (v) => `${v} ${v === 1 ? "chamada" : "chamadas"}`,
          (v) => (inputs.callsPerAction = v)),
        true,
      );
      break;
    case 3:
      questionScreen(
        "O que seu app manda para a IA a cada mensagem?",
        "Quanto mais texto vai junto, mais você paga — mesmo que a pergunta seja curta.",
        optionList(CONTEXTS, inputs.context, (v) => (inputs.context = v)),
      );
      break;
    case 4:
      questionScreen(
        "Se duas pessoas fazem a mesma pergunta, seu app reaproveita a resposta?",
        "Isso se chama cache: guardar a resposta pronta em vez de pagar a IA de novo.",
        optionList(CACHES, inputs.cache, (v) => (inputs.cache = v)),
      );
      break;
    case 5:
      questionScreen(
        "Como seu app busca os dados para montar a tela principal?",
        "Para carregar a tela, ele busca uma lista e depois faz uma consulta separada para cada item?",
        optionList(DATABASES, inputs.database, (v) => (inputs.database = v)),
      );
      break;
    case 6: {
      const body = el("div");
      body.append(
        slider(10, 5_000, 10, inputs.usersPerDay,
          (v) => `${v.toLocaleString("pt-BR")} usuários/dia`,
          (v) => (inputs.usersPerDay = v)),
        el("p", "hint", "E quantas ações cada usuário faz por dia?"),
        slider(1, 30, 1, inputs.actionsPerUserPerDay,
          (v) => `${v} ações/usuário/dia`,
          (v) => (inputs.actionsPerUserPerDay = v)),
      );
      questionScreen(
        "Quantos usuários por dia você espera no lançamento?",
        "Seja honesto com a meta, não com o sonho.",
        body,
        true,
      );
      break;
    }
    default:
      renderResult();
  }
}

render();
