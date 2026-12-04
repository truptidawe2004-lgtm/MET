export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;
  readonly retryAfterSec?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { fieldErrors?: Record<string, string>; retryAfterSec?: number }
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
    this.retryAfterSec = options?.retryAfterSec;
  }
}

export function formatErrorResponse(
  message: string,
  code: string,
  fieldErrors?: Record<string, string>
) {
  const errors = fieldErrors
    ? Object.entries(fieldErrors).map(([field, msg]) => ({ field, message: msg }))
    : undefined;

  return {
    success: false,
    error: message,
    message,
    code,
    ...(fieldErrors ? { fieldErrors, errors } : {}),
  };
}
