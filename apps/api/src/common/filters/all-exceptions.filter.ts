import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Global exception filter that normalizes every error to the contract shape:
 *   `{ statusCode: number, message: string | string[], error: string }`
 *
 * - HttpExceptions pass through with their status + payload preserved
 *   (validation errors keep `message: string[]`).
 * - Anything else becomes a 500 with a generic message; the real error is
 *   logged server-side and never leaked to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        message = payload;
        error = exception.name.replace(/Exception$/, '');
      } else if (payload && typeof payload === 'object') {
        const p = payload as Record<string, unknown>;
        message = (p['message'] as string | string[]) ?? exception.message;
        error =
          (p['error'] as string) ??
          exception.name.replace(/Exception$/, '');
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled error on ${req.method} ${req.url}: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(
        `Unknown exception on ${req.method} ${req.url}`,
        String(exception),
      );
    }

    res.status(statusCode).json({ statusCode, message, error });
  }
}
