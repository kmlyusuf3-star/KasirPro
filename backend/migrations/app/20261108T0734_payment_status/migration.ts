#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/7fdc3150726e2d6ef8143f693dcf8928f446be23ba250560302919bb4d89002f/contract';
import startContract from '../../snapshots/7fdc3150726e2d6ef8143f693dcf8928f446be23ba250560302919bb4d89002f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f4ec133bb0d209401c44a996044ff5eced09fd4557dc728abc03441c285f4ebc/contract';
import endContract from '../../snapshots/f4ec133bb0d209401c44a996044ff5eced09fd4557dc728abc03441c285f4ebc/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'orders',
        column: col('paymentStatus', 'text', {
          notNull: true,
          default: lit('UNPAID'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'orders',
        constraint: 'orders_paymentStatus_check_33b5d950',
        expression: sql`"paymentStatus" IN ('UNPAID', 'PARTIAL', 'PAID')`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
