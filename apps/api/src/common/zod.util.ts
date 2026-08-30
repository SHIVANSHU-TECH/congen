import { BadRequestException } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Validate `data` against a Zod schema, throwing a 400 in the contract's error
 * shape (`message: string[]`) on failure. Used for the Zod-typed request bodies
 * (e.g. Brief) that class-validator does not cover.
 */
export function parseWithZod<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const messages = result.error.issues.map(
      (i) => `${i.path.join('.') || '(body)'}: ${i.message}`,
    );
    throw new BadRequestException(messages);
  }
  return result.data;
}
