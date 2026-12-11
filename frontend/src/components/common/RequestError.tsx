import "./RequestError.css";

interface RequestErrorProps {
  message: string;
  onRetry: () => void;
  buttonLabel?: string;
}

export function RequestError({
  message,
  onRetry,
  buttonLabel = "Retry",
}: RequestErrorProps) {
  return (
    <div className="request-error">
      <p role="alert">{message}</p>

      <button type="button" className="request-retry-button" onClick={onRetry}>
        {buttonLabel}
      </button>
    </div>
  );
}
