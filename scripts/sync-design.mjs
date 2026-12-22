#!/usr/bin/env node
/**
 * groo-design 이 내보내는 파일을 이 레포로 가져온다 — 손으로 고치지 않는다.
 *
 *   src/shared/styles/groo-tokens.css ← scripts/build-tailwind-v4.mjs (DESIGN.desk.md, 다크 블록 포함)
 *   src/shared/ds/spec/*.json            ← scripts/build-spec-json.mjs  (컴포넌트 스펙 값, 라이트 · 다크)
 *
 * groo-design 은 옆 폴더(../groo-design)라고 본다. 다르면 GROODESIGN_DIR 로 알려 준다.
 * 가져온 뒤 prettier 로 서식만 맞춘다 — CI 의 format:check 가 이 파일들도 본다.
 *
 * 사본은 다 만들어진 뒤에만 바꾼다. 임시 폴더에 토큰 CSS · 스펙 JSON 을 만들고 prettier 까지 돌린 다음,
 * 모두 성공했을 때 한 번에 옮긴다. 예전엔 spec 폴더를 먼저 지우고 만들러 가서, groo-design 에 node_modules 가
 * 없어 build-spec-json.mjs 가 `yaml` 을 못 찾고 죽으면 사본 75 개가 지워진 채 남았다(2026-12-22).
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN = resolve(ROOT, process.env.GROODESIGN_DIR ?? "../groo-design");
const SOURCE = "DESIGN.desk.md";
// groo-design 의 내보내기 스크립트가 불러오는 패키지 — 깨끗한 체크아웃엔 node_modules 가 없다
const DESIGN_PACKAGES = ["yaml"];

const CSS_OUT = resolve(ROOT, "src/shared/styles/groo-tokens.css");
const SPEC_OUT = resolve(ROOT, "src/shared/ds/spec");

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (!existsSync(resolve(DESIGN, SOURCE))) {
  fail(`groo-design 을 찾지 못했다: ${DESIGN}`);
}

const requireFromDesign = createRequire(resolve(DESIGN, "package.json"));
const missing = DESIGN_PACKAGES.filter((name) => {
  try {
    requireFromDesign.resolve(name);
    return false;
  } catch {
    return true;
  }
});
if (missing.length > 0) {
  fail(
    `groo-design 에 필요한 패키지가 없다: ${missing.join(", ")}\n` +
      `  먼저 groo-design 에서 \`npm ci\` 를 돌린다: ${DESIGN}\n` +
      `  사본(groo-tokens.css · src/shared/ds/spec)은 건드리지 않았다.`,
  );
}

const work = mkdtempSync(join(tmpdir(), "groo-design-sync-"));
try {
  const css = resolve(work, "groo-tokens.css");
  const spec = resolve(work, "spec");
  mkdirSync(spec);

  // 원본 경로가 머리 주석에 그대로 찍히므로 groo-design 안에서 상대 경로로 돌린다
  writeFileSync(
    css,
    execFileSync(
      "node",
      ["scripts/build-tailwind-v4.mjs", "--source", SOURCE],
      {
        cwd: DESIGN,
        encoding: "utf8",
      },
    ),
  );
  execFileSync(
    "node",
    ["scripts/build-spec-json.mjs", "--source", SOURCE, "--out", spec],
    { cwd: DESIGN, stdio: "inherit" },
  );
  if (!readdirSync(spec).some((name) => name.endsWith(".json"))) {
    throw new Error("스펙 JSON 이 하나도 만들어지지 않았다");
  }

  // 임시 폴더는 레포 밖이라 설정을 찾아 올라가지 못한다 — 레포의 설정을 직접 준다
  execFileSync(
    "npx",
    [
      "prettier",
      "--config",
      resolve(ROOT, "prettier.config.js"),
      "--write",
      "--log-level",
      "warn",
      css,
      spec,
    ],
    { cwd: ROOT, stdio: "inherit" },
  );

  // 여기까지 오면 다 만들어졌다 — 이제야 사본을 바꾼다
  cpSync(css, CSS_OUT);
  rmSync(SPEC_OUT, { recursive: true, force: true });
  cpSync(spec, SPEC_OUT, { recursive: true });
} catch (error) {
  // process.exit 는 finally 를 건너뛴다 — 임시 폴더를 지운 뒤 끝나도록 종료 코드만 남긴다
  console.error(
    `groo-design 내보내기에 실패했다 — 사본(groo-tokens.css · src/shared/ds/spec)은 그대로 두었다.\n  ${
      error instanceof Error ? error.message.split("\n")[0] : error
    }`,
  );
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (process.exitCode !== 1) {
  console.log(`groo-design(${SOURCE}) → groo-tokens.css · src/shared/ds/spec`);
}
