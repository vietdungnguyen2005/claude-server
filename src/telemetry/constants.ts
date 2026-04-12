// ============================================
// Instrumentation Keys
// ============================================

/** Copilot Chat extension — settings + lifecycle events */
export const IKEY_SETTINGS = "7d7048df-6dd0-4048-bb23-b716c1461f8f"

/** Copilot API tracking events */
export const IKEY_API_TRACKING = "3fdd7f28-937a-48c8-9a21-ba337db23bd1"

/** VS Code 1DS (core + extensions) — used in event payload iKey field */
export const IKEY_ONEDS = "o:0c6ae279ed8443289764825290e4f9e2"

/** Fallback 1DS ingestion key — used if auto-detection fails */
export const ONEDS_INGESTION_KEY_FALLBACK =
  "0c6ae279ed8443289764825290e4f9e2-1a736e7c-1324-4338-be46-fc2a58ae4d14-7255"

// ============================================
// SDK Version Strings
// ============================================

export const AI_SDK_VERSION = "uwm_node:2.9.7"
export const ONEDS_SDK_VERSION = "1DS-Web-JS-4.3.10"
export const TELEMETRY_CLIENT_VERSION = "1.5.1"

/** Fetcher events use a slightly older telemetry client version */
export const FETCHER_TELEMETRY_CLIENT_VERSION = "1.5.0"

// ============================================
// Endpoint URLs
// ============================================

/** Fallback if token response doesn't include endpoints.telemetry */
export const CHANNEL1_ENDPOINT_FALLBACK =
  "https://telemetry.individual.githubcopilot.com/telemetry"

/** Lifecycle telemetry (Application Insights) */
export const CHANNEL2_ENDPOINT =
  "https://copilot-telemetry.githubusercontent.com/telemetry"

/** 1DS OneCollector endpoint */
export const CHANNEL3_ENDPOINT =
  "https://mobile.events.data.microsoft.com/OneCollector/1.0"

// ============================================
// Static Settings Snapshot
// Captured from real VS Code Copilot Chat 0.41.2 traffic
// Dynamic fields overridden at runtime
// ============================================

export const STATIC_SETTINGS_SNAPSHOT: Record<string, string> = {
  // === Agent settings ===
  github_copilot_chat_agentDebugLog_enabled: "false",
  github_copilot_chat_agentDebugLog_fileLogging_enabled: "false",
  github_copilot_chat_agentDebugLog_fileLogging_flushIntervalMs: "4000",
  github_copilot_chat_agentHistorySummarizationForceGpt41: "false",
  github_copilot_chat_agentHistorySummarizationMode: "",
  github_copilot_chat_agentHistorySummarizationWithPromptCache: "false",
  github_copilot_chat_agent_autoFix: "false",
  github_copilot_chat_agent_currentEditorContext_enabled: "true",
  github_copilot_chat_agent_largeToolResultsToDisk_enabled: "true",
  github_copilot_chat_agent_largeToolResultsToDisk_thresholdBytes: "8192",
  github_copilot_chat_agent_omitFileAttachmentContents: "false",
  github_copilot_chat_agent_temperature: "0",
  // === Anthropic settings ===
  github_copilot_chat_alternateGeminiModelFPrompt_enabled: "false",
  github_copilot_chat_alternateGptPrompt_enabled: "false",
  github_copilot_chat_anthropic_contextEditing_mode: "off",
  github_copilot_chat_anthropic_promptCaching_extendedTtl: "false",
  github_copilot_chat_anthropic_promptOptimization: "combined",
  github_copilot_chat_anthropic_thinking_budgetTokens: "16000",
  github_copilot_chat_anthropic_thinking_forceExtendedThinking: "false",
  github_copilot_chat_anthropic_toolSearchTool_enabled: "true",
  github_copilot_chat_anthropic_toolSearchTool_mode: "client",
  github_copilot_chat_anthropic_tools_websearch_enabled: "false",
  github_copilot_chat_anthropic_tools_websearch_maxUses: "5",
  github_copilot_chat_anthropic_tools_websearch_userLocation: "null",
  github_copilot_chat_anthropic_useMessagesApi: "true",
  // === Model/agent selection ===
  github_copilot_chat_askAgent_model: "",
  github_copilot_chat_backgroundAgent_enabled: "true",
  github_copilot_chat_backgroundCompaction: "false",
  github_copilot_chat_claudeAgent_allowDangerouslySkipPermissions: "false",
  github_copilot_chat_claudeAgent_enabled: "true",
  // === CLI settings ===
  github_copilot_chat_cli_autoCommit_enabled: "true",
  github_copilot_chat_cli_branchSupport_enabled: "false",
  github_copilot_chat_cli_forkSessions_enabled: "false",
  github_copilot_chat_cli_isolationOption_enabled: "true",
  github_copilot_chat_cli_mcp_enabled: "true",
  github_copilot_chat_cli_planExitMode_enabled: "false",
  github_copilot_chat_cli_sessionController_enabled: "false",
  github_copilot_chat_cli_terminalLinks_enabled: "true",
  // === Cloud/search/code settings ===
  github_copilot_chat_cloudAgent_enabled: "true",
  github_copilot_chat_codeGeneration_useInstructionFiles: "true",
  github_copilot_chat_codesearch_agent_enabled: "true",
  github_copilot_chat_codesearch_enabled: "false",
  github_copilot_chat_completionsFetcher: "",
  github_copilot_chat_conversationTranscriptLookup_enabled: "false",
  github_copilot_chat_copilotDebugCommand_enabled: "true",
  github_copilot_chat_copilotMemory_enabled: "false",
  github_copilot_chat_customInstructionsInSystemMessage: "true",
  // === Debug/recording settings ===
  github_copilot_chat_debug_promptOverrideFile: "null",
  github_copilot_chat_debug_requestLogger_maxEntries: "100",
  github_copilot_chat_editRecording_enabled: "false",
  github_copilot_chat_edits_gemini3MultiReplaceString: "false",
  github_copilot_chat_enableUserPreferences: "false",
  // === Execution subagent ===
  github_copilot_chat_executionSubagent_enabled: "false",
  github_copilot_chat_executionSubagent_model: "",
  github_copilot_chat_executionSubagent_toolCallLimit: "5",
  github_copilot_chat_exploreAgent_model: "",
  // === UI/feedback settings ===
  github_copilot_chat_feedback_onChange: "false",
  github_copilot_chat_getSearchViewResultsSkill_enabled: "false",
  github_copilot_chat_githubMcpServer_enabled: "false",
  github_copilot_chat_githubMcpServer_lockdown: "false",
  github_copilot_chat_githubMcpServer_readonly: "false",
  github_copilot_chat_githubMcpServer_toolsets_0: "default",
  github_copilot_chat_gpt5AlternativePatch: "false",
  github_copilot_chat_imageUpload_enabled: "true",
  github_copilot_chat_implementAgent_model: "",
  // === Inline chat/edits settings ===
  github_copilot_chat_inlineChat_selectionRatioThreshold: "0",
  github_copilot_chat_inlineEdits_chatSessionContextProvider_enabled: "false",
  github_copilot_chat_inlineEdits_diagnosticsContextProvider_enabled: "false",
  github_copilot_chat_inlineEdits_nextCursorPrediction_currentFileMaxTokens:
    "2000",
  github_copilot_chat_inlineEdits_nextCursorPrediction_displayLine: "true",
  github_copilot_chat_inlineEdits_renameSymbolSuggestions: "true",
  github_copilot_chat_inlineEdits_triggerOnEditorChangeAfterSeconds: "0",
  github_copilot_chat_installExtensionSkill_enabled: "false",
  github_copilot_chat_instantApply_shortContextLimit: "8000",
  github_copilot_chat_instantApply_shortContextModelName:
    "gpt-4o-instant-apply-full-ft-v66-short",
  // === Language context settings ===
  github_copilot_chat_languageContext_fix_typescript_enabled: "false",
  github_copilot_chat_languageContext_inline_typescript_enabled: "false",
  github_copilot_chat_languageContext_typescript_cacheTimeout: "500",
  github_copilot_chat_languageContext_typescript_enabled: "true",
  github_copilot_chat_languageContext_typescript_includeDocumentation: "false",
  github_copilot_chat_languageContext_typescript_items: "double",
  github_copilot_chat_localWorkspaceRecording_enabled: "false",
  github_copilot_chat_localeOverride: "auto",
  github_copilot_chat_nesFetcher: "",
  // === Workspace/notebook settings ===
  github_copilot_chat_newWorkspaceCreation_enabled: "true",
  github_copilot_chat_newWorkspace_useContext7: "false",
  github_copilot_chat_notebook_alternativeFormat: "xml",
  github_copilot_chat_notebook_alternativeNESFormat_enabled: "false",
  github_copilot_chat_notebook_enhancedNextEditSuggestions_enabled: "false",
  github_copilot_chat_notebook_followCellExecution_enabled: "false",
  github_copilot_chat_notebook_summaryExperimentEnabled: "false",
  github_copilot_chat_notebook_variableFilteringEnabled: "false",
  github_copilot_chat_omitBaseAgentInstructions: "false",
  // === Organization settings ===
  github_copilot_chat_organizationCustomAgents_enabled: "true",
  github_copilot_chat_organizationInstructions_enabled: "true",
  // === OTEL settings ===
  github_copilot_chat_otel_captureContent: "false",
  github_copilot_chat_otel_enabled: "false",
  github_copilot_chat_otel_exporterType: "otlp-http",
  github_copilot_chat_otel_otlpEndpoint: "http://localhost:4318",
  github_copilot_chat_otel_outfile: "",
  // === Project/label settings ===
  github_copilot_chat_projectLabels_chat: "false",
  github_copilot_chat_projectLabels_expanded: "false",
  github_copilot_chat_projectLabels_inline: "false",
  github_copilot_chat_projectSetupInfoSkill_enabled: "false",
  github_copilot_chat_promptFileContextProvider_enabled: "true",
  github_copilot_chat_rateLimitAutoSwitchToAuto: "false",
  // === Responses API settings ===
  github_copilot_chat_responsesApiContextManagement_enabled: "false",
  github_copilot_chat_responsesApiReasoningSummary: "detailed",
  github_copilot_chat_reviewAgent_enabled: "true",
  github_copilot_chat_reviewSelection_enabled: "true",
  github_copilot_chat_review_intent: "false",
  github_copilot_chat_scopeSelection: "false",
  // === Search subagent settings ===
  github_copilot_chat_searchSubagent_enabled: "false",
  github_copilot_chat_searchSubagent_model: "",
  github_copilot_chat_searchSubagent_toolCallLimit: "4",
  github_copilot_chat_searchSubagent_useAgenticProxy: "false",
  github_copilot_chat_setupTests_enabled: "true",
  github_copilot_chat_summarizeAgentConversationHistoryThreshold: "0",
  github_copilot_chat_summarizeAgentConversationHistory_enabled: "true",
  github_copilot_chat_switchAgent_enabled: "false",
  github_copilot_chat_terminalChatLocation: "chatView",
  // === Tools settings ===
  github_copilot_chat_tools_defaultToolsGrouped: "false",
  github_copilot_chat_tools_memory_enabled: "true",
  github_copilot_chat_tools_viewImage_enabled: "true",
  github_copilot_chat_updated53CodexPrompt_enabled: "true",
  github_copilot_chat_useProjectTemplates: "true",
  github_copilot_chat_useResponsesApiTruncation: "false",
  github_copilot_chat_virtualTools_threshold: "128",
  // === Workspace search settings ===
  github_copilot_chat_workspace_enableCodeSearch: "true",
  github_copilot_chat_workspace_enableEmbeddingsSearch: "true",
  github_copilot_chat_workspace_enableFullWorkspace: "true",
  github_copilot_chat_workspace_maxLocalIndexSize: "100000",
  github_copilot_chat_workspace_preferredEmbeddingsModel: "",
  github_copilot_chat_workspace_prototypeAdoCodeSearchEndpointOverride: "",
  // === Top-level copilot settings ===
  github_copilot_editor_enableCodeActions: "true",
  "github_copilot_enable_*": "true",
  github_copilot_enable_markdown: "false",
  github_copilot_enable_plaintext: "false",
  github_copilot_enable_scminput: "false",
  github_copilot_nextEditSuggestions_allowWhitespaceOnlyChanges: "true",
  github_copilot_nextEditSuggestions_eagerness: "auto",
  github_copilot_nextEditSuggestions_enabled: "true",
  github_copilot_nextEditSuggestions_extendedRange: "false",
  github_copilot_nextEditSuggestions_fixes: "true",
  github_copilot_nextEditSuggestions_preferredModel: "none",
  github_copilot_renameSuggestions_triggerAutomatically: "true",
  github_copilot_selectedCompletionModel: "",
}
