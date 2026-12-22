// @vitest-environment node
// `npm run design:sync`(scripts/sync-design.mjs)는 다 만들어진 뒤에만 사본을 바꾼다.
// 예전엔 spec 폴더를 먼저 지우고 만들러 가서, groo-design 에 node_modules 가 없어 build-spec-json.mjs 가
// `yaml` 을 못 찾고 죽으면 사본 75 개가 지워진 채 남았다(2026-12-22). 진짜 사본을 건드리지 않도록
// 임시 폴더에 가짜 웹 레포(스크립트 사본)와 가짜 groo-design 을 만들어 돌린다.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const REPO = path.join(__dirname, "..");
const OLD_CSS = ":root {\n  --old: 1;\n}\n";
const OLD_SPEC = '{ "old": true }\n';

let base: string;
let web: string;
let design: string;
let tmp: string;

const write = (file: string, text: string) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
};

// 노드가 TMPDIR 에 컴파일 캐시(node-compile-cache)를 두므로 이 스크립트의 임시 폴더만 본다
const leftovers = () =>
  readdirSync(tmp).filter((name) => name.startsWith("groo-design-sync-"));

const sync = () =>
  spawnSync(process.execPath, [path.join(web, "scripts/sync-design.mjs")], {
    cwd: web,
    encoding: "utf8",
    env: { ...process.env, GROODESIGN_DIR: design, TMPDIR: tmp },
  });

const copyUnchanged = () => {
  expect(
    readFileSync(path.join(web, "src/shared/styles/groo-tokens.css"), "utf8"),
  ).toBe(OLD_CSS);
  expect(readdirSync(path.join(web, "src/shared/ds/spec"))).toEqual([
    "button.json",
  ]);
  expect(
    readFileSync(path.join(web, "src/shared/ds/spec/button.json"), "utf8"),
  ).toBe(OLD_SPEC);
  expect(leftovers()).toEqual([]);
};

// 가짜 내보내기 — CSS 는 한 줄, spec 은 out 에 파일 하나를 쓰고 failSpec 이면 그 뒤에 죽는다
const fakeExporters = ({ failSpec }: { failSpec: boolean }) => {
  write(path.join(design, "DESIGN.desk.md"), "# desk\n");
  write(
    path.join(design, "package.json"),
    '{ "name": "groo-design", "private": true }\n',
  );
  write(
    path.join(design, "scripts/build-tailwind-v4.mjs"),
    'process.stdout.write(":root{--new:2}");\n',
  );
  write(
    path.join(design, "scripts/build-spec-json.mjs"),
    [
      'import { writeFileSync } from "node:fs";',
      'import { join } from "node:path";',
      'const out = process.argv[process.argv.indexOf("--out") + 1];',
      'writeFileSync(join(out, "input.json"), JSON.stringify({ new: true }));',
      failSpec
        ? "console.error(\"Cannot find package 'yaml'\"); process.exit(1);"
        : "",
    ].join("\n"),
  );
};

const installYaml = () => {
  write(
    path.join(design, "node_modules/yaml/package.json"),
    '{ "name": "yaml", "main": "index.js" }\n',
  );
  write(
    path.join(design, "node_modules/yaml/index.js"),
    "module.exports = {};\n",
  );
};

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), "sync-design-test-"));
  web = path.join(base, "web");
  design = path.join(base, "design");
  tmp = path.join(base, "tmp");
  mkdirSync(tmp);
  mkdirSync(path.join(web, "scripts"), { recursive: true });
  copyFileSync(
    path.join(REPO, "scripts/sync-design.mjs"),
    path.join(web, "scripts/sync-design.mjs"),
  );
  copyFileSync(
    path.join(REPO, "prettier.config.js"),
    path.join(web, "prettier.config.js"),
  );
  write(
    path.join(web, "package.json"),
    '{ "type": "module", "private": true }\n',
  );
  symlinkSync(path.join(REPO, "node_modules"), path.join(web, "node_modules"));
  write(path.join(web, "src/shared/styles/groo-tokens.css"), OLD_CSS);
  write(path.join(web, "src/shared/ds/spec/button.json"), OLD_SPEC);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe("scripts/sync-design.mjs", () => {
  it("groo-design 에 yaml 이 없으면 만들러 가기 전에 분명한 오류로 멈추고 사본을 그대로 둔다", () => {
    fakeExporters({ failSpec: false });

    const run = sync();

    expect(run.status).toBe(1);
    expect(run.stderr).toContain("필요한 패키지가 없다: yaml");
    expect(run.stderr).toContain("npm ci");
    copyUnchanged();
  });

  it("내보내기가 중간에 죽으면 사본을 그대로 두고 임시 폴더도 남기지 않는다", () => {
    fakeExporters({ failSpec: true });
    installYaml();

    const run = sync();

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(
      "사본(groo-tokens.css · src/shared/ds/spec)은 그대로 두었다",
    );
    copyUnchanged();
  });

  it("다 만들어지면 그때 사본을 통째로 바꾼다 — 원본에 없는 옛 파일은 빠진다", () => {
    fakeExporters({ failSpec: false });
    installYaml();

    const run = sync();

    expect(run.status, run.stderr).toBe(0);
    expect(
      readFileSync(path.join(web, "src/shared/styles/groo-tokens.css"), "utf8"),
    ).toBe(":root {\n  --new: 2;\n}\n");
    expect(readdirSync(path.join(web, "src/shared/ds/spec"))).toEqual([
      "input.json",
    ]);
    expect(leftovers()).toEqual([]);
  });
});
