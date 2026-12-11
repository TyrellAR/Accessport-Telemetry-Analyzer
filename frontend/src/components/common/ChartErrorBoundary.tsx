import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

import { RequestError } from "./RequestError";

interface ChartErrorBoundaryProps {
  children: ReactNode;
}

interface ChartErrorBoundaryState {
  hasError: boolean;
}

export class ChartErrorBoundary extends Component<
  ChartErrorBoundaryProps,
  ChartErrorBoundaryState
> {
  state: ChartErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ChartErrorBoundaryState {
    return {
      hasError: true,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Visualization error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <RequestError
          message={
            "The visualization could not be loaded. " +
            "Reload the application to try again."
          }
          onRetry={() => window.location.reload()}
          buttonLabel="Reload application"
        />
      );
    }

    return this.props.children;
  }
}
