// 달력 머리 제목 줄바꿈(groo-design #334 · date-picker.md "글자 크기 설정")을 크로미움에서 잰다 — vitest(jsdom)는 배치를 하지 않아 여기서 본다.
// /dev/ds?spec=date-picker 의 320 폰 견본(달력 폭 272 · 2026년 12월)을 ko · en × 100% · 200%(root 글자 크기)에서 재고, 기대와 다르면 1 로 끝난다.
//   100% — 제목 한 줄, 머리 48(지금 모양 그대로)
//   200% — ko "2026년" / "12월 ⌄" 두 줄(en "December 2026" 도 두 줄). 말줄임 없음 · 낱말 가운데서 끊지 않음, 셰브론은 마지막 낱말과
//          같은 줄 · 글자 뒤 4, 머리 = 제목 높이(줄 수만큼), 이전 · 다음은 40 그대로 첫 줄 띠(위 48) 가운데, 누르는 자리 = 제목 전체
// 사용: node scripts/check-date-picker-header-wrap.mjs
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const server = await createServer({
  root: ROOT,
  logLevel: "silent",
  server: { port: 5293, strictPort: false, hmr: false },
});
await server.listen();
const base = new URL("dev/ds?spec=date-picker", server.resolvedUrls.local[0])
  .href;
const browser = await chromium.launch();
// 줄마다 들어갈 낱말 — 100% 는 한 줄
const expectLines = {
  ko: { 100: [["2026년", "12월"]], 200: [["2026년"], ["12월"]] },
  en: { 100: [["December", "2026"]], 200: [["December"], ["2026"]] },
};
let failed = 0;
try {
  for (const lng of ["ko", "en"]) {
    for (const scale of ["100", "200"]) {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      await context.addInitScript((g) => {
        localStorage.setItem("i18nextLng", g);
      }, lng);
      const page = await context.newPage();
      await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
      await page.waitForSelector(
        "[data-header-wrap-demo] [data-slot=date-picker-title]",
        { timeout: 60000 },
      );
      await page.evaluate((s) => {
        document.documentElement.style.fontSize = s + "%";
      }, scale);
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => {
        const demo = document.querySelector("[data-header-wrap-demo]");
        const header = demo.querySelector("[data-slot=date-picker-header]");
        const title = header.querySelector("[data-slot=date-picker-title]");
        const icon = title.querySelector("[data-slot=date-picker-title-icon]");
        const nav = [...header.querySelectorAll("button")].filter(
          (b) => b !== title,
        );
        const box = (e) => e.getBoundingClientRect();
        // 낱말마다 글자 상자 — 같은 top 이면 같은 줄
        const words = [];
        const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent;
          for (const m of text.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(n, m.index);
            range.setEnd(n, m.index + m[0].length);
            const rects = [...range.getClientRects()];
            words.push({
              word: m[0],
              // 낱말 가운데서 줄이 바뀌면 상자가 둘 이상
              pieces: new Set(rects.map((x) => Math.round(x.top))).size,
              top: Math.round(rects[0].top),
              right: rects[rects.length - 1].right,
            });
          }
        }
        const lines = [];
        for (const w of words) {
          const line = lines.find((l) => Math.abs(l.top - w.top) <= 2);
          if (line) line.words.push(w.word);
          else lines.push({ top: w.top, words: [w.word] });
        }
        const last = words[words.length - 1];
        const h = box(header);
        const t = box(title);
        const i = box(icon);
        const clipped = [title, ...title.querySelectorAll("*")].some(
          (e) =>
            getComputedStyle(e).textOverflow === "ellipsis" ||
            e.scrollWidth > e.clientWidth + 1,
        );
        return {
          lines: lines.map((l) => l.words),
          split: words.filter((w) => w.pieces > 1).map((w) => w.word),
          clipped,
          header: { top: h.top, height: h.height },
          title: { top: t.top, height: t.height, right: t.right },
          iconTop: i.top,
          iconSize: [i.width, i.height],
          iconGap: i.left - last.right,
          iconLineTop: last.top,
          lineHeight: parseFloat(getComputedStyle(title).lineHeight),
          nav: nav.map((b) => {
            const x = box(b);
            return { top: x.top - h.top, width: x.width, height: x.height };
          }),
        };
      });
      const bad = [];
      const want = expectLines[lng][scale];
      if (JSON.stringify(r.lines) !== JSON.stringify(want))
        bad.push(`줄 ${JSON.stringify(r.lines)} ≠ ${JSON.stringify(want)}`);
      if (r.split.length) bad.push(`낱말 가운데서 끊김 ${r.split.join(",")}`);
      if (r.clipped) bad.push("말줄임 · 잘림");
      // 셰브론 — 마지막 낱말과 같은 줄, 글자 뒤 4, 20 × 20
      if (Math.abs(r.iconGap - 4) > 1) bad.push(`셰브론 간격 ${r.iconGap}`);
      if (r.iconSize.some((v) => Math.abs(v - 20) > 0.5))
        bad.push(`셰브론 크기 ${r.iconSize}`);
      const lineTop = r.iconLineTop;
      if (r.iconTop < lineTop - 2 || r.iconTop > lineTop + r.lineHeight)
        bad.push("셰브론이 마지막 낱말과 다른 줄");
      // 머리 = max(48, 줄 수 × 줄 높이) — 누르는 자리(제목) = 머리 높이 전체
      const header = Math.max(48, want.length * r.lineHeight);
      if (Math.abs(r.header.height - header) > 1)
        bad.push(`머리 ${r.header.height} ≠ ${header}`);
      if (Math.abs(r.title.height - r.header.height) > 0.5)
        bad.push(`누르는 자리 ${r.title.height} ≠ 머리 ${r.header.height}`);
      // 이전 · 다음 — 40 × 40 그대로, 첫 줄 띠(위 48) 가운데
      for (const n of r.nav) {
        if (n.width !== 40 || n.height !== 40)
          bad.push(`이전 · 다음 ${n.width} × ${n.height}`);
        if (Math.abs(n.top - 4) > 0.5) bad.push(`이전 · 다음 위 ${n.top}`);
      }
      console.log(
        `${bad.length ? "✗" : "✓"} ${lng} ${scale}% ${JSON.stringify(r.lines)} · 머리 ${r.header.height}${bad.length ? " — " + bad.join(", ") : ""}`,
      );
      if (bad.length) failed++;
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
