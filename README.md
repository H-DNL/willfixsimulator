# Simulador de Escala — Will Fix (v2)

Ferramenta gratuita de geração de leads para a Auditoria Técnica de 48h.
Step-by-step: uma pergunta por tela, resultado só no fim.
100% client-side: sem servidor, banco, cookies, analytics ou teste de rede.
A conversão é um link `wa.me` montado no navegador.

## Rodar no GitHub direto (GitHub Pages)

1. Crie um repositório no GitHub e suba estes arquivos na branch `main`.
2. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Pronto. A cada push na `main`, o workflow testa, compila o TypeScript
   e publica. A URL aparece em Settings → Pages.

Sem Actions também funciona: **Settings → Pages → Deploy from a branch → main / (root)**,
porque o `assets/app.js` compilado já vai no repositório.

## Estrutura

```
index.html                  casca mínima
assets/styles.css           visual (mobile-first)
assets/app.js               JavaScript compilado (o que o navegador roda)
src/config.ts               preços, limites e constantes editáveis
src/engine.ts               motor de cálculo puro (sem DOM)
src/main.ts                 interface step-by-step
tests/engine.test.ts        testes do motor
.github/workflows/pages.yml testes + build + deploy no GitHub Pages
```

## Desenvolver

Requer [Bun](https://bun.sh) (ou adapte os scripts para Node + esbuild/tsc).

```bash
bun test        # testes do motor
bun run build   # recompila assets/app.js a partir do TypeScript
```

Para testar local, sirva a pasta com qualquer servidor estático
(ex.: `bunx serve .`) — abrir o `index.html` direto do disco pode bloquear
o módulo JavaScript no navegador.

## Premissas do cálculo

Declaradas na própria página, em "Como essa estimativa é calculada":
preços de referência por modelo, câmbio R$ 5,40/US$, 400 tokens de saída
por chamada, pico simultâneo de 8% dos usuários do dia. O cenário auditado
mantém o mesmo modelo de IA e só corrige arquitetura. Confira preços e
limites dos provedores antes de divulgar — eles mudam.
