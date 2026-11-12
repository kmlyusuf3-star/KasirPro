import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(
    statusCode: number,
    message: string,
    code?: string,
  ) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      message: 'Data yang dikirim belum sesuai.',
      errors: error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      message: error.message,
      ...(error.code ? { code: error.code } : {}),
    });
    return;
  }

  console.error('Kesalahan API:', error);
  response.status(500).json({
    message: 'Server mengalami kendala. Coba lagi sebentar.',
    code: 'INTERNAL_SERVER_ERROR',
  });
};
