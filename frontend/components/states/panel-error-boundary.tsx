"use client"

/**
 * panel-error-boundary.tsx: catches client runtime errors inside heavy widgets
 * (such as Leaflet maps) so one crashing widget never white-screens the whole page.
 */

import { CircleAlert, RotateCw } from "lucide-react"
import { Component, type ReactNode } from "react"

interface Props {
  title?: string
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class PanelErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch() {
    // Kept quiet in production consoles; the fallback UI lets the visitor retry.
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div role="alert" className="flex h-full min-h-48 flex-col items-start justify-center gap-3 rounded-[12px] bg-muted p-6">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <CircleAlert className="size-4 text-destructive" strokeWidth={1.75} aria-hidden />
          <span>{this.props.title ?? "This view could not load"}</span>
        </div>
        <p className="max-w-sm text-sm leading-6 text-soft">
          Something unexpected happened in your browser. The rest of the page still works, or you can try loading this view again.
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => this.setState({ hasError: false })}>
          <RotateCw className="size-4" strokeWidth={1.75} aria-hidden />
          Try again
        </button>
      </div>
    )
  }
}
