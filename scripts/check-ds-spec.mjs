#!/usr/bin/env node
/**
 * 새 컴포넌트(src/shared/ds)가 스펙 값(src/shared/ds/spec/*.json)대로 그려지는지 크로미움에서 잰다.
 *
 * 개발 서버로 카탈로그를 데모 하나씩 따로 띄우고(/dev/ds?spec=<이름>, 여러 쪽을 함께), 데모가 [data-spec] 으로 표시한 견본마다
 *   1. 조합(data-combo)과 상태(data-state)로 스펙 규칙을 푼다 — when 이 맞는 규칙의 enabled 를 차례로
 *      겹치고, 그 위에 그 상태의 값을 겹친다(사이트 · 앱 테스트와 같은 방식).
 *   2. 견본이 놓인 판(라이트 · 다크)의 값을 고른다.
 *   3. 계산된 스타일을 읽어 맞춘다. hovered · pressed · focused 는 실제로 올리고 · 누르고 · 탭해서 잰다.
 * 무엇을 어느 CSS 로 재는지는 컴포넌트 폴더의 <이름>.measure.mjs 에 적는다 — 적지 않은 값(커서 · 모션 ·
 * 문장으로 된 값)은 재지 않는다. 컴포넌트를 더할 때 이 파일은 고치지 않는다.
 *
 * 사용: npm run ds:check            (모든 컴포넌트)
 *       npm run ds:check -- button  (이름을 주면 그것만 — 그 이름을 그리는 데모만 띄운다)
 * 선택 —
 *   --workers=<수>   (DS_CHECK_WORKERS) 함께 띄울 쪽 수. 기본은 CPU 수의 절반(1 ~ 6)
 *   --timeout=<초>   (DS_CHECK_TIMEOUT) 데모 한 쪽이 다 그려지기를 기다리는 한도. 기본 120 — 개발 서버가 처음 컴파일하는
 *                    첫 쪽도 이 안에 든다. 넘기면 그 데모만 실패로 적고 나머지는 잰다
 * Playwright 의 Chromium 이 필요하다 — 처음 한 번 `npx playwright install chromium`.
 *
 * 데모를 따로 띄우는 까닭 — 카탈로그 전체(견본 3,714 개)를 한 쪽에 그리면 Radix Presence 의 애니메이션 이름 읽기 · 차트
 * 글자 폭 재기처럼 계산된 스타일을 읽는 코드마다 문서 전체의 스타일 · 배치를 다시 계산한다. 이 맥(10코어)에서 첫 견본이
 * 나오기까지 4분 반, 그 뒤 13분 동안 850 개만 쟀다(2026-12-02). 데모 한 판은 문서가 작아 몇 초 안에 그려지고, 데모 × 판을
 * 여러 쪽에 나눠 함께 재면 전체가 2분 안팎이다.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, env, fallback) => {
  const flag = args.find((a) => a.startsWith(`--${name}=`));
  const raw = flag ? flag.slice(name.length + 3) : process.env[env];
  const n = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(n) && n > 0
    ? n
    : fallback;
};
const only = args.filter((a) => !a.startsWith("--"));
const WORKERS = Math.floor(
  option(
    "workers",
    "DS_CHECK_WORKERS",
    Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2))),
  ),
);
const TIMEOUT = option("timeout", "DS_CHECK_TIMEOUT", 120) * 1000;

// ── 스펙 풀기 ──────────────────────────────────────────────

const loadSpec = (name) =>
  JSON.parse(
    readFileSync(resolve(ROOT, `src/shared/ds/spec/${name}.json`), "utf8"),
  );

/** 조합 · 상태의 값 — { "root.height": 40, … }. enabled 를 먼저 다 겹치고 그 상태를 겹친다. */
function resolveState(spec, combo, state) {
  const full = { ...spec.defaults, ...combo };
  const base = spec.states[0];
  const rules = spec.rules.filter((r) =>
    Object.entries(r.when).every(([k, v]) => full[k] === v),
  );
  const out = {};
  for (const s of state === base ? [base] : [base, state]) {
    for (const r of rules) {
      for (const [slot, props] of Object.entries(r[s] ?? {})) {
        for (const [p, v] of Object.entries(props)) out[`${slot}.${p}`] = v;
      }
    }
  }
  return out;
}

/** 모드 값 — { light, dark } 면 그 모드, 아니면 그대로 */
const pick = (v, mode) =>
  v && typeof v === "object" && "light" in v && "dark" in v ? v[mode] : v;

// ── 값 맞추기 ──────────────────────────────────────────────

/** "#RRGGBB(AA)" · "transparent" · "rgb(…)" · "color(srgb …)" → [r, g, b, a] */
function parseColor(s) {
  if (s === "transparent") return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) {
    const n = parseInt(m[1], 16);
    return [
      n >> 16,
      (n >> 8) & 255,
      n & 255,
      m[2] ? parseInt(m[2], 16) / 255 : 1,
    ];
  }
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  m = /^color\(srgb ([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1]
      .split(/[\s/]+/)
      .filter(Boolean)
      .map(Number);
    return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1];
  }
  return null;
}

function sameColor(expected, actual) {
  const e = parseColor(expected);
  const a = parseColor(actual);
  if (!e || !a) return false;
  // 완전히 투명하면 색은 상관없다
  if (e[3] === 0 && a[3] === 0) return true;
  return (
    e.slice(0, 3).every((x, i) => Math.abs(x - a[i]) <= 1.5) &&
    Math.abs(e[3] - a[3]) <= 0.01
  );
}

const samePx = (expected, actual) =>
  Math.abs(Number(expected) - parseFloat(actual)) <= 0.5;

// ── 컴포넌트마다 무엇을 어디서 재나 ──────────────────────────
//
// src/shared/ds/<이름>/<이름>.measure.mjs 의 default — 키는 "슬롯.속성"(스펙 JSON 의 이름),
// 값은 [요소, 재는 법, CSS 속성, { skipIf }].
//   요소     "root"(견본 자체) 또는 견본 안의 CSS 선택자. 그 견본에 없으면 재지 않는다.
//   재는 법  px(숫자 값을 그 속성의 px 로) · color · exact(글 그대로) · typography(글자 크기 · 줄 높이)
//   skipIf   그 조합 · 상태의 스펙에 이 키가 있으면 재지 않는다(다른 키가 같은 CSS 를 덮을 때)
//   한 키를 CSS 여러 곳에서 재려면 이 배열을 배열로 묶는다 — [[요소, 재는 법, CSS 속성], [요소, 재는 법, CSS 속성 …]]
//   (본문 위 안쪽 body.paddingTop 은 padding-top 과 scroll-padding-top 이 같은 값이다)
//   lookup   스펙 값이 다른 스펙을 가리키는 글일 때("Chip medium" — chip-tabs 의 chipSize) 그 글을 값으로 풀어 주는 함수.
//            풀린 값을 재는 법(보통 px)대로 잰다. 못 풀면(null) 문장으로 보고 재지 않는다
const measures = {};
// 잴 자리 파일 — 보통 그 스펙 이름의 폴더에 있다. 한 폴더가 스펙 둘을 그리면(avatar 의 Avatar Stack) 그 폴더에
// <스펙>.measure.mjs 를 함께 둔다
async function measureFor(spec) {
  if (!(spec in measures)) {
    const own = resolve(ROOT, `src/shared/ds/${spec}/${spec}.measure.mjs`);
    const file = existsSync(own)
      ? own
      : readdirSync(resolve(ROOT, "src/shared/ds"))
          .map((dir) =>
            resolve(ROOT, `src/shared/ds/${dir}/${spec}.measure.mjs`),
          )
          .find((f) => existsSync(f));
    measures[spec] = file
      ? (await import(pathToFileURL(file).href)).default
      : null;
  }
  return measures[spec];
}

/** 스펙 값 하나를 재는 법 — [읽을 CSS 속성들, 비교]. 잴 수 없는 값(문장)이면 null */
function howToCompare(kind, prop, want) {
  switch (kind) {
    case "px":
      return typeof want === "number"
        ? [[prop], (v) => samePx(want, v[prop])]
        : null;
    case "color":
      return typeof want === "string" && parseColor(want)
        ? [[prop], (v) => sameColor(want, v[prop])]
        : null;
    case "exact":
      return [[prop], (v) => String(want) === v[prop]];
    case "typography":
      return want && typeof want === "object"
        ? [
            ["font-size", "line-height"],
            (v) =>
              samePx(want.fontSize, v["font-size"]) &&
              samePx(want.lineHeight, v["line-height"]),
          ]
        : null;
    default:
      throw new Error(`재는 법을 모른다: ${kind}`);
  }
}

// ── 띄울 데모 ──────────────────────────────────────────────
//
// 데모는 src/shared/ds/<이름>/<이름>.demo.tsx 다. 이름을 주면 그 스펙을 그리는 데모만 — 그 이름의 measure 파일이 있는 폴더와
// 데모 글에 그 이름("<이름>")이 나오는 데모(다른 폴더가 그 스펙의 견본을 그리기도 한다)

const DS = resolve(ROOT, "src/shared/ds");
const demos = readdirSync(DS).filter((dir) =>
  existsSync(resolve(DS, dir, `${dir}.demo.tsx`)),
);
const pages = only.length
  ? demos.filter((dir) => {
      const text = readFileSync(resolve(DS, dir, `${dir}.demo.tsx`), "utf8");
      return only.some(
        (spec) =>
          existsSync(resolve(DS, dir, `${spec}.measure.mjs`)) ||
          text.includes(`"${spec}"`),
      );
    })
  : demos;
if (pages.length === 0) {
  console.log(`그리는 데모가 없다 — ${only.join(" · ")}`);
  process.exit(1);
}

// ── 재기 ───────────────────────────────────────────────────

const server = await createServer({
  root: ROOT,
  logLevel: "silent",
  // 재는 동안 다른 파일이 바뀌어도 페이지를 다시 불러오지 않는다(재던 견본이 사라진다)
  server: { port: 5290, strictPort: false, hmr: false },
});
await server.listen();
const base = new URL("dev/ds", server.resolvedUrls.local[0]).href;

const browser = await chromium.launch();

let failed = 0;
let checked = 0;
const broken = []; // 그리지 · 재지 못한 데모
const specs = {};

/** 데모 한 쪽을 띄워 다 그려지기를 기다린다 — 데모 모듈이 오고(data-ds-demo-ready), 견본 수가 더 늘지 않을 때까지 */
async function openDemo(page, job) {
  await page.goto(`${base}?spec=${job}`, {
    waitUntil: "networkidle",
    timeout: TIMEOUT,
  });
  const expect = Number(
    await page.getAttribute("[data-ds-expect]", "data-ds-expect", {
      timeout: TIMEOUT,
    }),
  );
  if (!expect) throw new Error("카탈로그 등록부(registry.ts)에 없다");
  await page.waitForFunction(
    (n) => document.querySelectorAll("[data-ds-demo-ready]").length >= n,
    expect,
    { timeout: TIMEOUT },
  );
  // 데모가 와도 견본은 한 박자 늦게 생기기도 한다(무대가 자리를 잡은 뒤 표면을 그린다) — 수가 두 번 잇달아(1초) 같을 때까지,
  // 한도 안에서. 견본이 없는 데모(month-picker — 휠 견본은 wheel-picker 데모가 그린다)는 0 으로 멎는다
  const deadline = Date.now() + TIMEOUT;
  for (let last = -1, same = 0; ;) {
    const count = await page.locator("[data-spec]").count();
    same = count === last ? same + 1 : 0;
    if (same >= 2) return count;
    if (Date.now() > deadline) {
      throw new Error(`견본이 ${TIMEOUT / 1000}초 안에 다 그려지지 않았다`);
    }
    last = count;
    await page.waitForTimeout(500);
  }
}

/**
 * 상태를 만든 뒤 전환이 끝나기를 기다린다 — 두 프레임(스타일이 바뀌어 전환이 시작되게) 뒤 문서에서 돌고 있는 끝이 있는
 * 전환 · 애니메이션이 다 끝날 때까지, 길어도 1초. 늘 400ms 를 쉬던 것보다 빠르고(전환은 대개 100 ~ 150ms) 느린 전환도 놓치지
 * 않는다. 끝없이 도는 것(로딩 원 · 반짝임)은 기다리지 않는다
 */
const settle = (page) =>
  page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    await frame();
    await frame();
    const running = document
      .getAnimations()
      .filter(
        (a) =>
          a.playState === "running" &&
          Number.isFinite(a.effect?.getComputedTiming().endTime),
      );
    await Promise.race([
      Promise.all(running.map((a) => a.finished.catch(() => {}))),
      new Promise((r) => setTimeout(r, 1000)),
    ]);
    await frame();
  });

/** 견본 하나 — 상태를 만들고 잴 값을 한 번에 읽어 맞춘다. 다른 값 줄을 돌려준다 */
async function checkSpecimen(page, handle) {
  const info = await handle.evaluate((el) => ({
    spec: el.dataset.spec,
    combo: JSON.parse(el.dataset.combo ?? "{}"),
    state: el.dataset.state ?? "enabled",
    mode: el.closest("[data-theme=dark]") ? "dark" : "light",
  }));
  if (only.length && !only.includes(info.spec)) return [];
  const measure = await measureFor(info.spec);
  if (!measure) return [];
  specs[info.spec] ??= loadSpec(info.spec);
  const expected = resolveState(specs[info.spec], info.combo, info.state);

  // 잴 값 — [키, 스펙 값, 요소, 읽을 CSS 속성들, 비교]
  const plan = [];
  for (const [key, raw] of Object.entries(expected)) {
    const how = measure[key];
    if (!how) continue;
    const want = pick(raw, info.mode);
    for (const entry of Array.isArray(how[0]) ? how : [how]) {
      const [target, kind, cssProp, { skipIf, lookup } = {}] = entry;
      if (skipIf && skipIf in expected) continue;
      const resolved = lookup ? lookup(want, info.mode) : want;
      if (resolved === null || resolved === undefined) continue;
      const compare = howToCompare(kind, cssProp, resolved);
      if (!compare) continue; // 문장으로 된 값(부품이 정함 …)
      plan.push([key, want, target, ...compare]);
    }
  }
  if (plan.length === 0) return [];

  // 견본의 첫 요소가 컴포넌트다(견본 틀은 display: contents)
  const root = await handle.evaluateHandle((el) => el.firstElementChild);
  // 상태 만들기 — 올리기 · 누르기 · 키보드 포커스
  if (info.state === "hovered") await root.hover();
  if (info.state === "pressed") {
    await root.hover();
    await page.mouse.down();
  }
  if (info.state === "focused") {
    await page.keyboard.press("Shift");
    await root.evaluate((el) => el.focus());
  }
  if (info.state !== "enabled") await settle(page); // 색 · 축소 전환이 끝나게

  const actuals = await root.evaluate(
    (el, reads) =>
      reads.map(({ target, props }) => {
        const node = target === "root" ? el : el.querySelector(target);
        if (!node) return null;
        const cs = getComputedStyle(node);
        return Object.fromEntries(
          props.map((p) => [p, cs.getPropertyValue(p)]),
        );
      }),
    plan.map(([, , target, props]) => ({ target, props })),
  );

  if (info.state === "pressed") await page.mouse.up();
  if (info.state === "focused") await root.evaluate((el) => el.blur());
  if (info.state === "hovered" || info.state === "pressed") {
    await page.mouse.move(0, 0);
  }

  const label = `${info.spec} ${JSON.stringify(info.combo)} ${info.state} ${info.mode}`;
  const lines = [];
  plan.forEach(([key, want, , , cmp], i) => {
    // 그 견본에 없는 부분(로딩이 아닐 때의 로딩 원, 아이콘 없는 버튼의 아이콘)은 재지 않는다
    if (actuals[i] === null) return;
    checked++;
    if (!cmp(actuals[i])) {
      failed++;
      lines.push(
        `✗ ${label} — ${key}: 스펙 ${JSON.stringify(want)} · 실제 ${JSON.stringify(actuals[i])}`,
      );
    }
  });
  return lines;
}

// 띄울 쪽 — 데모 × 판(라이트 · 다크). 판을 나눠 띄우면 한 데모의 견본이 두 쪽에 나뉘어 함께 잰다(checkbox 견본 486 개가
// 가장 길다). 데모 파일이 큰 것부터 — 오래 걸리는 쪽을 먼저 시작해 끝이 고르게 한다
const size = (dir) => readFileSync(resolve(DS, dir, `${dir}.demo.tsx`)).length;
const queue = [...pages]
  .sort((a, b) => size(b) - size(a))
  .flatMap((dir) => [`${dir}&mode=light`, `${dir}&mode=dark`]);
const started = Date.now();
// 쪽마다 따로 문맥(마우스 · 초점이 섞이지 않게)을 두고, 남은 쪽을 하나씩 가져간다
async function worker() {
  // 로케일을 정해 둔다 — LANG 이 없는 셸에서는 "en-US@posix" 가 되어 개발 도구가 Intl.Locale 에서 멈추고
  // 앱이 그려지지 않는다
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "ko-KR",
  });
  const page = await context.newPage();
  for (let job = queue.shift(); job; job = queue.shift()) {
    const name = job.replace("&mode=", " ");
    const t = Date.now();
    const lines = [];
    let count = 0;
    try {
      count = await openDemo(page, job);
      for (const handle of await page.$$("[data-spec]")) {
        lines.push(...(await checkSpecimen(page, handle)));
      }
    } catch (error) {
      await page.mouse.up().catch(() => {}); // 누른 채 멈췄으면 다음 쪽으로 끌고 가지 않게
      broken.push(name);
      lines.push(`✗ ${name} — 재지 못했다: ${error.message.split("\n")[0]}`);
    }
    const secs = ((Date.now() - t) / 1000).toFixed(1);
    console.log(
      `${lines.length ? "✗" : "·"} ${name} — 견본 ${count} · ${secs}초`,
    );
    for (const line of lines) console.log(`  ${line}`);
  }
  await context.close();
}
await Promise.all(
  Array.from({ length: Math.min(WORKERS, queue.length) }, worker),
);

await browser.close();
await server.close();

const elapsed = ((Date.now() - started) / 1000).toFixed(0);
const where = `데모 ${pages.length} · ${WORKERS}쪽씩 · ${elapsed}초`;
if (broken.length) {
  console.log(`\n재지 못한 데모 ${broken.length} — ${broken.join(" · ")}`);
}
if (checked === 0) {
  console.log("잰 값이 없다 — 카탈로그 데모에 [data-spec] 견본이 있는지 본다");
  process.exit(1);
}
console.log(
  failed
    ? `\n${failed}/${checked} 값이 스펙과 다르다 (${where})`
    : `\n${checked} 값이 스펙과 같다 (${where} — ${Object.keys(specs).sort().join(" · ")})`,
);
process.exit(failed || broken.length ? 1 : 0);
