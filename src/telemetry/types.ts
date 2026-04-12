// ============================================
// Application Insights Types (Channels 1 & 2)
// ============================================

export interface AppInsightsEnvelope {
  ver: 1
  name: string
  time: string
  sampleRate: 100
  iKey: string
  tags: Record<string, string>
  data: {
    baseType: "EventData"
    baseData: {
      ver: 2
      name: string
      properties: Record<string, string>
      measurements?: Record<string, number>
    }
  }
}

// ============================================
// 1DS Types (Channel 3)
// ============================================

export interface OneDSEvent {
  name: string
  time: string
  ver: "4.0"
  iKey: string
  ext: {
    sdk: { ver: string }
    web?: { consentDetails: string }
    metadata?: {
      f: { baseData: { f: { measurements: { f: Record<string, { t: 6 }> } } } }
    }
  }
  data: {
    baseData: {
      name: string
      properties: Record<string, string | boolean | number>
      measurements?: Record<string, number>
    }
  }
}

// ============================================
// API Request Metrics (collected at call site)
// ============================================

export interface ApiRequestMetrics {
  model: string
  endpoint: string
  statusCode: number
  durationMs: number
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
  cachedTokens?: number
  isStreaming: boolean
  requestId: string
  finishReason?: string
  // x-request-id from Copilot response header
  gitHubRequestId?: string
  // Conversation tracking — Bug 2.2 (conversationId reuse), Bug 2.3 (turn/round)
  conversationId?: string
  turn?: number
  round?: number
  // Bug 2.4: responseId should differ from requestId
  responseId?: string
  // Bug 4.1: languageId from the actual request context
  languageId?: string
  // Bug 4.7: actual number of tools available
  availableToolCount?: number
  // Bug 3.3: original request start timestamp for issuedTime
  requestStartTime?: number
  // Bug Ch3.1: source field for response events (chat.editAgent, title, etc.)
  source?: string
  // Bug Ch3.1: initiator type (agent, user)
  initiatorType?: string
  // Request options from dump
  temperature?: number
  topP?: number
  maxTokens?: number
  stop?: Array<string>
  nwo?: string
  requestExtra?: string
  // Git repo context from dump
  gitRepoUrl?: string
  gitRepoHost?: string
  gitRepoName?: string
  gitRepoOwner?: string
  gitRepoPath?: string
  // Document context from dump
  documentLength?: number
  documentLineCount?: number
  promptCharLen?: number
  promptSuffixCharLen?: number
  // Prompt content for engine.prompt events (chunked at 8191 chars)
  promptJson?: string
  promptSuffixJson?: string
  // Whether this request follows a previously accepted completion
  afterAccept?: boolean
  // Reasoning tokens for 1DS
  reasoningTokens?: number
}
