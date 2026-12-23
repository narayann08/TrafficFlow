"use client"

/**
 * jump-to-part.tsx: makes links such as /model#sources land in the right place, although
 * the figures, the model table and the nightly check above it appear later
 * (use-jump-to-part.ts).
 */

import { ACCURACY_DAYS } from "@/components/model/accuracy-panel"
import { useAccuracy, useLive, useModel } from "@/hooks/use-api"
import { useJumpToPart } from "@/hooks/use-jump-to-part"

export function JumpToPart() {
  const live = useLive()
  const model = useModel()
  const accuracy = useAccuracy(ACCURACY_DAYS)
  useJumpToPart(!live.isLoading && !model.isLoading && !accuracy.isLoading)
  return null
}
