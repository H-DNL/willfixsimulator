import { describe, expect, test } from "bun:test";
import { buildWhatsAppLink, diagnose, type Inputs } from "../src/engine";

const typical: Inputs = {
  model: "gpt4o",
  callsPerAction: 3,
  context: "history",
  cache: "none",
  database: "nplus1",
  usersPerDay: 100,
  actionsPerUserPerDay: 5,
};

describe("diagnose", () => {
  test("cenário típico de vibe coder tem risco médio-alto e desperdício relevante", () => {
    const d = diagnose(typical);
    expect(d.score).toBe(65);
    expect(Math.round(d.wasteBrlPerMonth)).toBe(4082);
    expect(d.survivalConcurrentUsers).toBe(61);
    expect(d.bottlenecks).toHaveLength(3);
  });

  test("app já otimizado não inventa problema", () => {
    const d = diagnose({
      model: "mini",
      callsPerAction: 1,
      context: "lean",
      cache: "semantic",
      database: "ok",
      usersPerDay: 100,
      actionsPerUserPerDay: 5,
    });
    expect(d.score).toBeLessThan(25);
    expect(d.wasteBrlPerMonth).toBe(0);
  });

  test("score nunca passa de 100", () => {
    const d = diagnose({
      ...typical,
      model: "claude",
      callsPerAction: 10,
      context: "rag",
      database: "direct",
      usersPerDay: 5000,
    });
    expect(d.score).toBeLessThanOrEqual(100);
    expect(d.expectedPeakConcurrentUsers).toBeGreaterThan(d.survivalConcurrentUsers);
  });
});

describe("buildWhatsAppLink", () => {
  test("monta wa.me com resumo codificado", () => {
    const link = buildWhatsAppLink(diagnose(typical), typical);
    expect(link.startsWith("https://wa.me/5551993997303?text=")).toBe(true);
    expect(decodeURIComponent(link)).toContain("risco 65/100");
    expect(decodeURIComponent(link)).toContain("Gargalo principal:");
  });

  test("quem não sabe as chamadas é identificado na mensagem", () => {
    const inputs = { ...typical, callsPerAction: 4, callsUnknown: true };
    const link = buildWhatsAppLink(diagnose(inputs), inputs);
    expect(decodeURIComponent(link)).toContain("Não sei quantas vezes meu app chama a IA");
  });
});
