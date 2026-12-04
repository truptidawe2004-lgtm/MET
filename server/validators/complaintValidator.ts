import { AppError } from '../lib/errors.ts';
import { sanitizeText } from '../lib/security.ts';

export type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

export function validateBoardQuery(query: Record<string, unknown>): {
  category: string;
  search: string;
  dateRange: DateRangeFilter;
  page: number;
  limit: number;
} {
  const category = sanitizeText(query.category).slice(0, 80);
  const search = sanitizeText(query.search).toLowerCase().slice(0, 100);
  const rawRange = sanitizeText(query.dateRange);
  const dateRange: DateRangeFilter =
    rawRange === 'today' || rawRange === '7d' || rawRange === '30d' ? rawRange : 'all';

  const parsedPage = Number.parseInt(String(query.page || '1'), 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedLimit = Number.parseInt(String(query.limit || '20'), 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, parsedLimit)) : 20;

  return { category, search, dateRange, page, limit };
}

export function validateSubmissionToken(body: unknown): string {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const submissionToken = sanitizeText(payload.submissionToken);
  if (!submissionToken || submissionToken.length < 8 || submissionToken.length > 120) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid submission token. Please reload the form and try again.'
    );
  }
  return submissionToken;
}

export function validateComplaintFields(
  body: unknown,
  validCategoryName: string | undefined
): {
  category: string;
  location: string;
  summary: string;
  details: string;
} {
  const payload = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const location = sanitizeText(payload.location);
  const summary = sanitizeText(payload.summary);
  const details = sanitizeText(payload.details);

  const fieldErrors: Record<string, string> = {};
  if (!validCategoryName) {
    fieldErrors.category = 'Select a complaint category.';
  }
  if (location.length < 2 || location.length > 80) {
    fieldErrors.location = 'Specify the campus building or zone (2–80 characters).';
  }
  if (summary.length < 8 || summary.length > 120) {
    fieldErrors.summary = 'Enter a short summary (8–120 characters).';
  }
  if (details.length < 10 || details.length > 600) {
    fieldErrors.details = 'Provide a brief description of the concern (10–600 characters).';
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please correct the highlighted fields.', {
      fieldErrors,
    });
  }

  return {
    category: validCategoryName!,
    location,
    summary,
    details,
  };
}
