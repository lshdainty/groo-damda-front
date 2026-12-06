import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";
import { fsdConfig } from "./eslint.fsd.js";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // `_` 로 시작하는 인자는 "안 쓰지만 자리는 필요하다" 는 뜻이다 —
      // 콜백 시그니처를 맞추거나(handleDragEnd(_event)), 하위 호환으로 인자를
      // 받아만 두는(setToken(_token)) 자리다. 지울 수 없는 인자라 규칙에 알려 준다.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  // 지연 청크는 lazyChunk 하나로 받는다 — 오프라인이면 import() 를 보내지 않고 곧장 실패해야 화면 경계가
  // 바로 "다시 시도" 를 보인다(shared/lib/lazy-chunk.ts). react 의 lazy 를 직접 쓰면 그 길을 비켜 간다.
  {
    files: ["src/**/*.{ts,tsx}"],
    // 시험은 조각 받기 실패를 흉내 내려고 react 의 lazy 를 그대로 쓴다
    ignores: ["src/shared/lib/lazy-chunk.ts", "src/**/*.test.{ts,tsx}"],
    rules: {
      // no-restricted-imports 의 importNames 는 `import * as React` 까지 막아 이름 붙은 lazy 만 고른다
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ImportDeclaration[source.value='react'] > ImportSpecifier[imported.name='lazy']",
          message: "lazyChunk(@/shared/lib/lazy-chunk) 를 쓴다.",
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "React",
          property: "lazy",
          message: "lazyChunk(@/shared/lib/lazy-chunk) 를 쓴다.",
        },
      ],
    },
  },
  // 계층 규칙은 eslint.fsd.js 하나가 정의한다 (CI 게이트와 같은 정의).
  ...fsdConfig,
]);
