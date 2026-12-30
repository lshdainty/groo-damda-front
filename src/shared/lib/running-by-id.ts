/** 번호마다 지금 도는 일 — 다른 자리가 그 일이 끝나기를 기다린다 */
export function runningById() {
  const running = new Map<number, Set<Promise<void>>>();
  return {
    has: (id: number) => running.has(id),

    /** `work` 를 한다 — 끝날 때까지(성공이든 실패든) `settled` 가 기다린다 */
    async run<T>(ids: readonly number[], work: () => Promise<T>): Promise<T> {
      let done!: () => void;
      const ended = new Promise<void>((resolve) => (done = resolve));
      for (const id of ids)
        running.set(id, (running.get(id) ?? new Set()).add(ended));
      try {
        return await work();
      } finally {
        for (const id of ids) {
          const left = running.get(id);
          left?.delete(ended);
          if (left?.size === 0) running.delete(id);
        }
        done();
      }
    },

    /** 도는 일이 모두 끝날 때까지 기다린다 — 기다리는 사이 새로 시작한 일도 기다린다 */
    async settled(id: number): Promise<void> {
      for (let all = running.get(id); all; all = running.get(id))
        await Promise.all(all);
    },
  };
}
