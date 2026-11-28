import { describe, expect, it } from "vitest";
import { buildCounselingMessages } from "./contextBuilder.js";
import { createCounselingPromptSnapshot } from "./promptSnapshot.js";
import { classifySafetyLane } from "../guards/safetyRouter.js";
import { buildSessionLetterMessages } from "../post-session/sessionLetter.js";

// Review B1: the live ethics and realtime-safety policies must reach the model in every compiler mode,
// and user-facing letters must carry ethics plus a letter safety clause. Synthetic text only.
const SAFETY = "# 实时咨询安全原则";
const ETHICS = "# 咨询伦理";
const msg = (content: string) =>
  ({ id: "u1", sessionId: "s1", role: "user", content, createdAt: new Date(0).toISOString(), status: "sent" }) as any;
const api = (modelName: string, reasoningEffort?: string) =>
  ({ apiBaseUrl: "https://api.deepseek.com/v1", modelName, ...(reasoningEffort ? { reasoningEffort } : {}) }) as any;
const joined = (messages: { content: string }[]) => messages.map((m) => m.content).join("\n");

describe("ethics and realtime safety reach the model in every compiler mode (review B1)", () => {
  const base = createCounselingPromptSnapshot({ counselorId: "chengling", modelName: "deepseek-chat", api: api("deepseek-chat") }) as any;
  for (const compilerId of ["chat-system", "chat-split-system", "reasoner-user-prefix"]) {
    for (const lane of ["none", "unclear", "imminent"] as const) {
      for (const withSnapshot of [true, false]) {
        it(`${compilerId} / ${lane} / snapshot=${withSnapshot}`, () => {
          const promptSnapshot = withSnapshot ? { ...base, runtimeContract: { ...base.runtimeContract, compilerId } } : undefined;
          const all = joined(buildCounselingMessages({
            counselorId: "chengling", teamId: "one-way-mirror", promptSnapshot, safetyLane: lane, messages: [msg("合成测试文本。")]
          } as any));
          expect(all).toContain(SAFETY);
          expect(all).toContain(ETHICS);
        });
      }
    }
  }
  for (const [label, modelName, effort] of [
    ["deepseek-reasoner (default)", "deepseek-reasoner", undefined],
    ["deepseek-v4-pro (default)", "deepseek-v4-pro", undefined],
    ["deepseek-reasoner (effort=none)", "deepseek-reasoner", "none"]
  ] as const) {
    it(`real model route: ${label}`, () => {
      const promptSnapshot = createCounselingPromptSnapshot({ counselorId: "chengling", modelName, api: api(modelName, effort) });
      for (const text of ["最近工作压力很大，回家就想一个人待着。", "我真的撑不下去了。"]) {
        const all = joined(buildCounselingMessages({
          counselorId: "chengling", teamId: "one-way-mirror", promptSnapshot, safetyLane: classifySafetyLane(text), messages: [msg(text)]
        } as any));
        expect(all).toContain(SAFETY);
        expect(all).toContain(ETHICS);
      }
    });
  }
  it("session letter carries ethics and the letter safety clause", () => {
    const all = joined(buildSessionLetterMessages({
      counselorId: "chengling", counselorName: "程灵", locale: "zh-CN", sessionConceptualization: null, sessionMessages: [msg("合成测试文本。")]
    } as any));
    expect(all).toContain(ETHICS);
    expect(all).toContain("来信安全条款");
  });
});
