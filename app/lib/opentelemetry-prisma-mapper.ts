import { SpanStatusCode, type Span } from '@opentelemetry/api';
import { Prisma } from '@prisma/client';
import { getTracer } from './telemetry';

/**
 * Creates a Prisma extension that maps Prisma queries to OpenTelemetry database spans.
 * This can be used to trace database operations without requiring the `@prisma/instrumentation` package.
 */
export function getOpenTelemetryPrismaExtension() {
  const tracer = getTracer('prisma-client');

  return Prisma.defineExtension({
    name: 'opentelemetry-prisma-mapper',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          return tracer.startActiveSpan(
            `prisma:query:${model}:${operation}`,
            {
              attributes: {
                'db.system': 'postgresql',
                'db.operation': operation,
                'db.sql.table': model,
              },
            },
            async (span: Span) => {
              try {
                const result = await query(args);
                span.setStatus({ code: SpanStatusCode.OK });
                return result;
              } catch (error: unknown) {
                const err = error instanceof Error ? error : new Error(String(error));
                span.setStatus({
                  code: SpanStatusCode.ERROR,
                  message: err.message,
                });
                span.recordException(err);
                throw error;
              } finally {
                span.end();
              }
            }
          );
        },
      },
    },
  });
}
