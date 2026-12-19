import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 확인창의 "닫힌 뒤 초점" 은 한 곳에서만 정한다(alert-dialog.md 닫힌 뒤) — ds AlertDialogContent 가 열 때 둘레를 잡고
 * (`captureAnchor`) 닫힐 때 연 자리 → 그 줄 → 목록 머리 → main 으로 돌린다(`focusOpener`). 창 · 시트가 닫히며 연 확인창
 * (예산 · 저축 목표 · 카테고리 · 캘린더 라벨의 수정 창 [삭제]), 밀기 트레이에서 연 확인창(계좌 · 예산 · 목표 · 프리셋 · 반복 ·
 * 가계부 줄), 상세 위에 뜬 확인창(거래 · 이체 · 메모 · 할 일 · 반복 · 프리셋 · 자산 상세)이 모두 그 길을 탄다.
 *
 * 그래서 사용처가 그 길을 건너뛰면 여기서 빨개진다 — 확인창을 ds 밖 부품(Radix AlertDialog 직접 · 손으로 단 role="alertdialog")으로
 * 그리거나, 확인창의 닫힌 뒤 초점(onCloseAutoFocus)을 사용처에서 덮으면. 동작 자체는 alert-dialog.test.tsx 의 "닫힌 뒤 초점" 이 본다.
 */
const SRC = join(__dirname, "../../..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "locales" ? [] : sources(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

const rel = (p: string) => relative(SRC, p).split("\\").join("/");
const OWN = "shared/ds/alert-dialog/";

describe("확인창 닫힌 뒤 초점 — 한 길", () => {
  const files = sources(SRC);

  it("Radix AlertDialog 를 직접 쓰는 곳이 없다 — 확인창은 ds AlertDialog 하나", () => {
    const hits = files
      .filter((p) => readFileSync(p, "utf8").includes("react-alert-dialog"))
      .map(rel);
    expect(hits).toEqual([]);
  });

  it('ds 밖에서 role="alertdialog" 를 손으로 달지 않는다', () => {
    const hits = files
      .filter((p) => !rel(p).startsWith("shared/ds/"))
      .filter((p) =>
        /(?<![[\w])role=(?:"alertdialog"|\{\s*["']alertdialog["']\s*\})/.test(
          readFileSync(p, "utf8"),
        ),
      )
      .map(rel);
    expect(hits).toEqual([]);
  });

  it("확인창의 닫힌 뒤 초점을 사용처에서 덮지 않는다(AlertDialogContent 에 onCloseAutoFocus 없음)", () => {
    const hits = files
      .filter((p) => !rel(p).startsWith(OWN))
      .filter((p) =>
        /<AlertDialogContent\b[^>]*onCloseAutoFocus/s.test(
          readFileSync(p, "utf8"),
        ),
      )
      .map(rel);
    expect(hits).toEqual([]);
  });

  it("묻는 부품(AlertConfirm · ConfirmDialog)은 ds AlertDialogContent 위에 있다", () => {
    for (const p of [
      "shared/ui/groo/alert-confirm.tsx",
      "shared/ui/groo/dialogs.tsx",
    ]) {
      const src = readFileSync(join(SRC, p), "utf8");
      expect(src, p).toMatch(/from "@\/shared\/ds\/alert-dialog"/);
      expect(src, p).toContain("<AlertDialogContent");
    }
  });
});
