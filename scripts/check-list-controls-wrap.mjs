// 줄 단추 내리기(groo-design #329)를 크로미움에서 잰다 — vitest(jsdom)는 배치를 하지 않아 여기서 본다.
// /dev/ds?spec=list 의 WrapDemo(폭 480 · Google 줄은 375) 줄을 100% · 200%(root 글자 크기)에서 재고, 기대와 다르면 1 로 끝난다.
//   100% — 어느 줄도 내려가지 않는다(지금 모양 그대로). 줄 안 폭보다 긴 라벨 줄만 내려간다
//   200% — 결제일 · Google · Alexandra · Ben(짧은 제목 + 긴 설명 — 설명의 가장 긴 낱말 "₩12,000" 이 본문 최소 폭) 모두 내려가고
//          본문 폭 = 줄 안 폭, 넘침 0, 조작 요소의 오른쪽 끝 = 줄 안 오른쪽 끝. 줄 안 폭보다 긴 라벨은 줄 밖으로 나가지 않고 "…"
// 사용: node scripts/check-list-controls-wrap.mjs
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const server = await createServer({
  root: ROOT,
  logLevel: "silent",
  server: { port: 5291, strictPort: false, hmr: false },
});
await server.listen();
const base = new URL("dev/ds?spec=list", server.resolvedUrls.local[0]).href;
const browser = await chromium.launch();
let failed = 0;
const expectBelow = {
  100: {
    "payment-day": false,
    google: false,
    Alexandra: false,
    Ben: false,
    // 100% 에서도 라벨(약 300)이 "Payment" 옆에 들지 않는다 — 내려가되 말줄임 없이 한 줄
    "long-label": true,
  },
  200: {
    "payment-day": true,
    google: true,
    Alexandra: true,
    Ben: true,
    "long-label": true,
  },
};
// 라벨이 "…" 로 줄어야 하는 줄(200%)
const expectEllipsis = { 200: { "long-label": true } };
try {
  for (const scale of ["100", "200"]) {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    });
    await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForSelector("[data-wrap-demo] [data-wrap-case]", {
      timeout: 60000,
    });
    await page.evaluate((s) => {
      document.documentElement.style.fontSize = s + "%";
    }, scale);
    await page.waitForTimeout(300);
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("[data-wrap-demo] [data-wrap-case]")].map(
        (li) => {
          const c = li.querySelector("[data-slot=list-content]");
          const b = c
            .querySelector(":scope>[data-slot=list-body]")
            .getBoundingClientRect();
          const s = c
            .querySelector(":scope>[data-slot=list-suffix]")
            .getBoundingClientRect();
          const cs = getComputedStyle(c);
          const innerRight =
            c.getBoundingClientRect().right - parseFloat(cs.paddingRight);
          const inner =
            c.clientWidth -
            parseFloat(cs.paddingLeft) -
            parseFloat(cs.paddingRight);
          return {
            name: li.dataset.wrapCase,
            body: Math.round(b.width),
            inner: Math.round(inner),
            below: s.top >= b.bottom - 1,
            overflow: Math.round(c.scrollWidth - c.clientWidth),
            rightGap: Math.round(innerRight - s.right),
            suffixOver: Math.round(s.right - innerRight),
            ellipsis: [...c.querySelectorAll("[data-slot=button-label]")].some(
              (l) => l.scrollWidth > l.clientWidth,
            ),
            suffixOver: Math.round(s.right - innerRight),
            ellipsis: [...c.querySelectorAll("[data-slot=button-label]")].some(
              (l) => l.scrollWidth > l.clientWidth,
            ),
          };
        },
      ),
    );
    // 카탈로그가 같은 데모를 두 번(밝게 · 어둡게) 그린다 — 이름마다 처음 것만
    const seen = new Set();
    for (const r of rows.filter((x) => !seen.has(x.name) && seen.add(x.name))) {
      const want = expectBelow[scale][r.name];
      const bad = [];
      if (r.below !== want) bad.push(`내려감 ${r.below} ≠ ${want}`);
      if (r.overflow > 0) bad.push(`넘침 ${r.overflow}`);
      if (r.below && Math.abs(r.rightGap) > 1)
        bad.push(`오른쪽 끝 어긋남 ${r.rightGap}`);
      if (r.suffixOver > 1) bad.push(`조작 요소가 줄 밖으로 ${r.suffixOver}`);
      const wantEllipsis = expectEllipsis[scale]?.[r.name] ?? false;
      if (r.ellipsis !== wantEllipsis)
        bad.push(`말줄임 ${r.ellipsis} ≠ ${wantEllipsis}`);
      console.log(
        `${bad.length ? "✗" : "✓"} ${scale}% ${r.name} 본문 ${r.body} · 줄 안 ${r.inner} · 내려감 ${r.below}${bad.length ? " — " + bad.join(", ") : ""}`,
      );
      if (bad.length) failed++;
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
