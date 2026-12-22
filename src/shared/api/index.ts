export {
  apiClient,
  isHttpStatus,
  isDeviceOffline,
  networkFailure,
  isWriteUnconfirmed,
  AUTH_STEP,
  NOT_A_SAVE,
  SAFE_TO_RETRY,
  WriteUnconfirmedError,
  setToken,
  getToken,
  removeToken,
  hasToken,
  setAuthenticated,
  clearAuthenticated,
  isAuthenticated,
} from "./base";
export type { NetworkFailure, QuietRequestConfig, WriteKind } from "./base";
export { silentConfig, type SilentOpts } from "./silent-config";
export {
  loadFailed,
  loadFailure,
  retryingFailure,
  type LoadState,
  type RetryableQuery,
} from "./query-state";
export { isOfflineFailure, useOfflineFailureShown } from "./offline-failure";
export {
  useInfiniteListEnd,
  type InfiniteListEndState,
} from "./infinite-list-end";
export {
  LIST_END_META,
  POLL_META,
  clearRefreshFailure,
  isPollQuery,
  notifyRefreshFailure,
  onRefreshFailure,
  refreshByUser,
  shouldNotifyRefreshFailure,
} from "./refresh-failure";

export { hideCardsApi } from "./hideCardsApi";
export {
  REFERENCE_META,
  isReferenceNoticeHeld,
  onReferenceNoticeRelease,
  isReferenceQuery,
  refetchMissingRefs,
  type RefQueryLike,
  useHoldReferenceNotice,
  referenceMeta,
  referenceSilent,
  type ReferenceOpts,
} from "./reference";
