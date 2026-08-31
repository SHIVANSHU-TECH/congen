import { BadRequestException } from '@nestjs/common';
import type { ZodType, ZodTypeDef } from 'zod';

/**
 * Validate `data` against a Zod schema, throwing a 400 in the contract's error
 * shape (`message: string[]`) on failure. Used for the Zod-typed request bodies
 * (e.g. Brief) that class-validator does not cover.
 *
 * The schema's Input type is `any` so schemas built from ZodEffects/defaults
 * (whose input type differs from their output type) infer `T` as the OUTPUT
 * type — the fully-parsed shape callers expect back.
 */
export function parseWithZod<T>(
  schema: ZodType<T, ZodTypeDef, any>,
  data: unknown,
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const messages = result.error.issues.map(
      (i) => `${i.path.join('.') || '(body)'}: ${i.message}`,
    );
    throw new BadRequestException(messages);
  }
  return result.data;
}
