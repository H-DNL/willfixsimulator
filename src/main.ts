import { CACHES, CONTEXTS, DATABASES, MODELS } from "./config";
import {
  buildWhatsAppLink,
  diagnose,
  formatBrl,
  type Inputs,
} from "./engine";

/**
 * Interface step-by-step: uma pergunta por tela.
 * Toda pergunta tem saída para quem não sabe a resposta.
 * Nenhum fetch, storage, cookie ou analytics — tudo vive nesta aba.
 */

/** Estimativa usada quando o usuário não sabe quantas chamadas o app faz. */
const UNKNOWN_CALLS_ESTIMATE = 4;

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Elemento #app não encontrado");

const inputs: Inputs = {
  model: "gpt4o",
  callsPerAction: 3,
  callsUnknown: false,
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

function brand(): HTMLElement {
  const header = el("header", "brand");
  header.append(
    el("span", "brand-mark", "W"),
    el("span", "brand-name", "Will Fix"),
    el("span", "brand-tag", "Simulador de Escala"),
  );
  return header;
}

function shell(screen: HTMLElement): void {
  app.replaceChildren(brand(), screen);
}

function progressBar(): HTMLElement {
  return el("p", "step-label", `${step} de ${TOTAL_QUESTIONS}`);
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

function nextButton(label = "Continuar →"): HTMLElement {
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
  const screen = el("section", "screen card");
  const heading = el("h2", "question", title);
  heading.tabIndex = -1;
  screen.append(progressBar(), heading, el("p", "hint", hint), body);
  const nav = el("div", "nav");
  nav.append(backButton());
  if (showNext) nav.append(nextButton());
  screen.append(nav);
  shell(screen);
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function optionList<T extends string>(
  options: Record<T, { label: string }>,
  descriptions: Partial<Record<T, string>>,
  current: T,
  onPick: (value: T) => void,
): HTMLElement {
  const list = el("div", "options");
  for (const [value, option] of Object.entries(options) as [T, { label: string }][]) {
    const button = el("button", "option");
    button.type = "button";
    button.setAttribute("aria-pressed", String(value === current));
    const texts = el("span", "option-texts");
    texts.append(el("span", "option-label", option.label));
    const description = descriptions[value];
    if (description) texts.append(el("span", "option-desc", description));
    button.append(texts, el("span", "option-check", "✓"));
    button.addEventListener("click", () => {
      onPick(value);
      for (const child of list.children) child.setAttribute("aria-pressed", "false");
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

function slider(
  min: number,
  max: number,
  stepSize: number,
  value: number,
  format: (v: number) => string,
  onChange: (v: number) => void,
  scaleLabels?: [string, string],
): HTMLElement {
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

/** Botão de escape para quem não sabe responder — nenhuma pergunta é beco sem saída. */
function unknownButton(label: string, explanation: string, onPick: () => void): HTMLElement {
  const wrap = el("div", "unknown-wrap");
  const divider = el("p", "divider", "ou");
  const button = el("button", "unknown");
  button.type = "button";
  button.append(
    el("span", "option-label", label),
    el("span", "option-desc", explanation),
  );
  button.addEventListener("click", () => {
    onPick();
    step += 1;
    render();
  });
  wrap.append(divider, button);
  return wrap;
}

function renderIntro(): void {
  const screen = el("section", "screen card intro");
  const badge = el("p", "kicker", "Diagnóstico gratuito");
  const title = el("h1", "title");
  title.textContent = "Teu app aguenta crescer?";
  const sub = el(
    "p", "sub",
    "6 perguntas. 1 minuto. No fim, quanto ele desperdiça por mês.",
  );
  const pills = el("p", "privacy", "Nada sai do teu navegador.");
  const start = nextButton("Começar →");
  start.classList.add("start");
  screen.append(badge, title, sub, start, pills);
  shell(screen);
}

function comparisonBar(label: string, valueBrl: number, maxBrl: number, kind: string): HTMLElement {
  const row = el("div", "bar-row");
  const head = el("div", "bar-head");
  head.append(
    el("span", undefined, label),
    el("strong", undefined, `${formatBrl(valueBrl)}/mês`),
  );
  const bar = el("div", `bar ${kind}`);
  const fill = el("i");
  fill.style.width = `${maxBrl > 0 ? Math.max(3, (valueBrl / maxBrl) * 100) : 0}%`;
  bar.append(fill);
  row.append(head, bar);
  return row;
}

function renderResult(): void {
  const d = diagnose(inputs);
  const screen = el("section", "screen card result");

  const heading = el("h2", "question", "Seu diagnóstico");
  heading.tabIndex = -1;

  const scoreWrap = el("div", "score-wrap");
  const ring = el("div", "score-ring");
  ring.style.setProperty("--score", String(d.score));
  const ringInner = el("div", "score-inner");
  ringInner.append(
    el("span", "score-number", String(d.score)),
    el("span", "score-max", "/100"),
  );
  ring.append(ringInner);
  const scoreTexts = el("div", "score-texts");
  scoreTexts.append(
    el(
      "p", "score-label",
      d.score >= 70 ? "Risco alto" : d.score >= 45 ? "Risco médio" : d.score >= 25 ? "Risco baixo" : "Bem encaminhado",
    ),
    el(
      "p", "hint",
      d.score >= 45
        ? "Seu app provavelmente funciona na demonstração — e cobra a conta na escala."
        : "Boa base. Vale confirmar os poucos pontos que ainda podem virar custo ou falha.",
    ),
  );
  scoreWrap.append(ring, scoreTexts);

  const waste = el("div", "result-block");
  waste.append(
    el("p", "result-label", "Desperdício estimado"),
    el("p", "result-big", `${formatBrl(d.wasteBrlPerMonth)}/mês`),
    comparisonBar("Hoje, do jeito que está", d.currentBrlPerMonth, d.currentBrlPerMonth, "raw"),
    comparisonBar("Depois da auditoria", d.auditedBrlPerMonth, d.currentBrlPerMonth, "audited"),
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
    "p", "hint cta-note",
    "O botão abre seu WhatsApp com o resumo preenchido. Você revisa antes de enviar — nada sai daqui sem você apertar “enviar” lá.",
  );

  const assumptions = el("details", "assumptions");
  assumptions.append(
    el("summary", undefined, "Como essa estimativa é calculada"),
    el(
      "p", "hint",
      "Estimativa, não fatura: preços de referência dos modelos, câmbio de R$ 5,40/US$, " +
      "400 tokens de resposta por chamada e pico simultâneo de 8% dos usuários do dia. " +
      (inputs.callsUnknown
        ? `Como você não sabia quantas vezes seu app chama a IA, assumimos ${UNKNOWN_CALLS_ESTIMATE} chamadas por ação, típico de agente encadeado — a auditoria confirma o número real. `
        : "") +
      "O cenário auditado mantém o mesmo modelo de IA e só corrige a arquitetura. " +
      "Limites de provedores variam por conta e plano. Suas respostas não são enviadas; " +
      "a hospedagem pode registrar apenas o acesso técnico à página, como qualquer site.",
    ),
  );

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

function render(): void {
  switch (step) {
    case 0:
      renderIntro();
      break;
    case 1:
      questionScreen(
        "Qual IA teu app usa?",
        "O modelo que você paga por uso.",
        optionList(
          MODELS,
          {},
          inputs.model,
          (v) => (inputs.model = v),
        ),
      );
      break;
    case 2: {
      const body = el("div");
      body.append(
        slider(1, 10, 1, inputs.callsPerAction,
          (v) => `${v} ${v === 1 ? "chamada" : "chamadas"}`,
          (v) => {
            inputs.callsPerAction = v;
            inputs.callsUnknown = false;
          },
          ["1 = direta", "10 = agente em corrente"]),
        unknownButton(
          "Não sei, nunca contei isso",
          `Assumimos ${UNKNOWN_CALLS_ESTIMATE} chamadas. A auditoria confirma.`,
          () => {
            inputs.callsPerAction = UNKNOWN_CALLS_ESTIMATE;
            inputs.callsUnknown = true;
          },
        ),
      );
      questionScreen(
        "Quantas vezes ele chama a IA por ação?",
        "Ele clica uma vez. Por trás, pode chamar várias — e você paga todas.",
        body,
        true,
      );
      break;
    }
    case 3:
      questionScreen(
        "O que ele manda pra IA a cada mensagem?",
        "Quanto mais texto vai junto, mais você paga.",
        optionList(
          CONTEXTS,
          {},
          inputs.context,
          (v) => (inputs.context = v),
        ),
      );
      break;
    case 4:
      questionScreen(
        "Pergunta repetida: ele reaproveita a resposta?",
        "Guardar a resposta pronta em vez de pagar de novo.",
        optionList(
          CACHES,
          {},
          inputs.cache,
          (v) => (inputs.cache = v),
        ),
      );
      break;
    case 5:
      questionScreen(
        "Como ele busca os dados da tela inicial?",
        "Na tela inicial, como os dados chegam?",
        optionList(
          DATABASES,
          {},
          inputs.database,
          (v) => (inputs.database = v),
        ),
      );
      break;
    case 6: {
      const body = el("div");
      const presets = el("div", "presets");
      for (const preset of [10, 50, 100, 500, 1_000, 5_000]) {
        const chip = el("button", "chip", preset.toLocaleString("pt-BR"));
        chip.type = "button";
        chip.setAttribute("aria-pressed", String(inputs.usersPerDay === preset));
        chip.addEventListener("click", () => {
          inputs.usersPerDay = preset;
          render();
        });
        presets.append(chip);
      }
      body.append(
        slider(10, 5_000, 10, inputs.usersPerDay,
          (v) => `${v.toLocaleString("pt-BR")} usuários/dia`,
          (v) => (inputs.usersPerDay = v),
          ["10", "5.000"]),
        presets,
        el("p", "hint actions-hint", "Ações por usuário/dia?"),
        slider(1, 30, 1, inputs.actionsPerUserPerDay,
          (v) => `${v} ações/usuário/dia`,
          (v) => (inputs.actionsPerUserPerDay = v),
          ["1", "30"]),
      );
      questionScreen(
        "Quantos usuários por dia no lançamento?",
        "Meta honesta, não o sonho.",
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
