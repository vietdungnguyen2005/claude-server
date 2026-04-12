import consola from "consola"

export interface QueueConfig {
  name: string
  flushIntervalMs: number
  jitterMs: number
  maxBatchSize: number
  sendFn: (events: Array<unknown>) => Promise<void>
}

export class TelemetryBatchQueue {
  private queue: Array<unknown> = []
  private timer: ReturnType<typeof setTimeout> | null = null
  private config: QueueConfig

  constructor(config: QueueConfig) {
    this.config = config
    this.scheduleFlush()
  }

  enqueue(event: unknown): void {
    this.queue.push(event)
    if (this.queue.length >= this.config.maxBatchSize) {
      this.flush()
    }
  }

  flush(): void {
    if (this.queue.length === 0) return
    const batch = this.queue.splice(0, this.config.maxBatchSize)
    consola.debug(`[${this.config.name}] Flushing ${batch.length} events`)
    // Fire and forget
    void this.config.sendFn(batch).catch((error: unknown) => {
      consola.debug(`[${this.config.name}] Flush error:`, error)
    })
  }

  private scheduleFlush(): void {
    if (this.timer) clearTimeout(this.timer)
    const jitter = Math.floor(Math.random() * this.config.jitterMs)
    this.timer = setTimeout(() => {
      this.flush()
      this.scheduleFlush()
    }, this.config.flushIntervalMs + jitter)
  }

  shutdown(): void {
    if (this.timer) clearTimeout(this.timer)
    this.flush()
  }
}
