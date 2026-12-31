import { isWriteUnconfirmed } from "@/shared/api";
import { runningById } from "@/shared/lib/running-by-id";

const registering = runningById<string>();
const registered = new Map<string, number>();

/** 증권사 키를 넣는 요청을 한다 — 들어갔으면 센다. 응답을 못 받아 들어갔는지 모르는 것도 들어간 것으로 센다 */
export function whileRegisteringBroker<T>(
  broker: string,
  request: () => Promise<T>,
): Promise<T> {
  const count = () =>
    void registered.set(broker, (registered.get(broker) ?? 0) + 1);
  return registering.run([broker], async () => {
    try {
      const result = await request();
      count();
      return result;
    } catch (error) {
      if (isWriteUnconfirmed(error)) count();
      throw error;
    }
  });
}

/**
 * 이 화면에서 그 증권사의 키를 넣은 횟수 — 도는 키 넣기가 끝난 뒤에 센다. 연결 해제의 [다시 시도] 가 그 사이 새로 넣은 연결을
 * 끊지 않게 견준다. 다른 기기에서 넣은 것은 모른다.
 */
export async function registeredTimes(broker: string): Promise<number> {
  await registering.settled(broker);
  return registered.get(broker) ?? 0;
}
