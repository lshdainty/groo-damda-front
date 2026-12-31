/**
 * 시험용 가짜 훅의 `mutateAsync` — 결과를 콜백으로 내는 가짜(`(값, { onSuccess, onError })`)를 약속으로 바꾼다.
 * 콜백을 부르지 않으면 답이 오지 않은 요청이다. 진짜 훅처럼 부른 컴포넌트가 사라져도 약속은 끝난다.
 */
export const mutateAsyncOf =
  // 가짜마다 값 · 결과의 모양이 다르다
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (run: (vars: any, callbacks: any) => unknown) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (vars: unknown): Promise<any> =>
      new Promise((onSuccess, onError) => {
        run(vars, { onSuccess, onError });
      });
