import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 402 Payment Required — raised by the CreditService when a user does not have
 * enough available credits (balance - reserved) for the requested operation.
 */
export class InsufficientCreditsException extends HttpException {
  constructor(required: number, available: number) {
    super(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        message: `Insufficient credits: need ${required}, have ${available} available.`,
        error: 'Payment Required',
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
