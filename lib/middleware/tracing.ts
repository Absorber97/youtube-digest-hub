import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';

type TracedRequest = NextRequest & {
  traceId?: string;
  requestId?: string;
};

/**
 * Distributed tracing middleware
 * Adds trace ID and request ID to all API requests for tracking
 */
export function tracingMiddleware(request: NextRequest): NextResponse {
  const response = NextResponse.next();

  // Get or generate trace ID (propagated from upstream)
  const traceId =
    request.headers.get('x-trace-id') ||
    request.headers.get('traceparent')?.split('-')[1] ||
    randomUUID();

  // Generate unique request ID
  const requestId = request.headers.get('x-request-id') || randomUUID();

  // Add headers to response for downstream services
  response.headers.set('x-trace-id', traceId);
  response.headers.set('x-request-id', requestId);

  // Make IDs available to request context (can be accessed in API routes)
  const tracedRequest = request as TracedRequest;
  tracedRequest.traceId = traceId;
  tracedRequest.requestId = requestId;

  return response;
}

/**
 * Get trace context from request
 */
export function getTraceContext(request: NextRequest) {
  const tracedRequest = request as TracedRequest;
  return {
    traceId: tracedRequest.traceId || request.headers.get('x-trace-id'),
    requestId: tracedRequest.requestId || request.headers.get('x-request-id'),
  };
}
