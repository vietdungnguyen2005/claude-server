import { GITHUB_API_BASE_URL, githubHeaders } from "~/lib/api-config"
import { HTTPError } from "~/lib/error"
import { state } from "~/lib/state"

export const getCopilotUsage = async (): Promise<CopilotUsageResponse> => {
  const response = await fetch(`${GITHUB_API_BASE_URL}/copilot_internal/user`, {
    headers: githubHeaders(state),
  })

  if (!response.ok) {
    throw new HTTPError("Failed to get Copilot usage", response)
  }

  return (await response.json()) as CopilotUsageResponse
}

export interface QuotaDetail {
  entitlement: number
  overage_count: number
  overage_permitted: boolean
  percent_remaining: number
  quota_id: string
  quota_remaining: number
  remaining: number
  unlimited: boolean
}

interface QuotaSnapshots {
  chat: QuotaDetail
  completions: QuotaDetail
  premium_interactions: QuotaDetail
}

interface CopilotUsageResponse {
  login: string
  access_type_sku: string
  analytics_tracking_id: string
  assigned_date: string | null
  can_signup_for_limited: boolean
  chat_enabled: boolean
  copilotignore_enabled: boolean
  copilot_plan: string
  is_mcp_enabled: boolean
  organization_login_list: Array<unknown>
  organization_list: Array<unknown>
  restricted_telemetry: boolean
  endpoints: {
    api: string
    "origin-tracker": string
    proxy: string
    telemetry: string
  }
  quota_reset_date: string
  quota_snapshots: QuotaSnapshots
  quota_reset_date_utc: string
}
