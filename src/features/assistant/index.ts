export { assistantApi } from "./api/assistantApi";
export type {
  AssistantSettingsBody,
  AssistantStatus,
} from "./api/assistantApi";
export {
  useAssistantStatus,
  useDeleteAssistantKey,
  useRegisterAssistantKey,
  useUpdateAssistantSettings,
} from "./model/useAssistant";
export {
  COST_DEFAULT,
  COST_MIN,
  checkCost,
  dollars,
  fromCents,
  toCents,
} from "./lib/cost-limit";
export { keyShapeProblem } from "./lib/key-shape";
export { assistErrorCode } from "./lib/error-code";
export {
  assistErrorText,
  assistRetryText,
  type AssistAction,
} from "./lib/error-text";
export { formatAssistantStamp } from "./lib/stamp";
export { AssistantConsentDialog } from "./ui/AssistantConsentDialog";
export { AssistantKeyDialog } from "./ui/AssistantKeyDialog";
export {
  assistantChatApi,
  chatStreamUrl,
  type AssistantConversation,
  type AssistantConversationPage,
  type AssistantConversationSummary,
  type AssistantTurn,
} from "./api/assistantChatApi";
export {
  parseAnswerBlocks,
  parseAnswerSpans,
  type AnswerBlock,
  type AnswerSpan,
} from "./lib/answer-blocks";
export { MAX_SOURCES, parseSources, type AssistantSource } from "./lib/sources";
export {
  ASSISTANT_STEPS,
  AssistantAskCancelled,
  AssistantAskError,
  CUT_CODE,
  NETWORK_CODE,
  STALL_MS,
  createSseReader,
  streamAsk,
  toChatEvent,
  type AssistantAnswer,
  type AssistantStep,
  type ChatStreamEvent,
} from "./lib/chat-stream";
export {
  CLOSED_CODES,
  REQUEUE_CODES,
  closedKey,
  failureView,
  resetTimeText,
  type FailureAction,
  type FailureTone,
  type FailureView,
} from "./lib/chat-failure";
export {
  EMPTY_CHAT,
  answerLanguage,
  useAssistantChat,
  type AssistantChatState,
  type AssistantFailure,
  type AssistantPending,
} from "./model/useAssistantChat";
export { chatMark } from "./lib/chat-marks";
export {
  HISTORY_PAGE_SIZE,
  useAssistantHistory,
  useDeleteShownAssistantConversations,
  useDeleteAllAssistantConversations,
  useDeleteAssistantConversation,
} from "./model/useAssistantHistory";
