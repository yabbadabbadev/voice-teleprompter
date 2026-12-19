import type {
  SpeechErrorEvent,
  SpeechProvider,
  SpeechStatus,
  TranscriptEvent,
} from '../../src/core/types'

export interface FakeSpeechProvider {
  provider: SpeechProvider
  emitTranscript: (event: TranscriptEvent) => void
  emitStatus: (status: SpeechStatus, error?: SpeechErrorEvent) => void
  getLang: () => string
  getStartCount: () => number
  getStopCount: () => number
}

/**
 * In-memory SpeechProvider double for outside-in browser tests.
 */
export function createFakeSpeechProvider(
  initialLang = 'es-ES',
): FakeSpeechProvider {
  let transcriptCb: ((event: TranscriptEvent) => void) | null = null
  let statusCb: ((status: SpeechStatus, error?: SpeechErrorEvent) => void) | null =
    null
  let lang = initialLang
  let startCount = 0
  let stopCount = 0

  const provider: SpeechProvider = {
    start: () => {
      startCount += 1
      statusCb?.('listening')
    },
    stop: () => {
      stopCount += 1
      statusCb?.('paused')
    },
    setLang: (nextLang: string) => {
      lang = nextLang
    },
    onTranscript: (cb) => {
      transcriptCb = cb
      return () => {
        transcriptCb = null
      }
    },
    onStatusChange: (cb) => {
      statusCb = cb
      return () => {
        statusCb = null
      }
    },
  }

  return {
    provider,
    emitTranscript: (event: TranscriptEvent) => {
      transcriptCb?.(event)
    },
    emitStatus: (status: SpeechStatus, error?: SpeechErrorEvent) => {
      statusCb?.(status, error)
    },
    getLang: () => lang,
    getStartCount: () => startCount,
    getStopCount: () => stopCount,
  }
}
