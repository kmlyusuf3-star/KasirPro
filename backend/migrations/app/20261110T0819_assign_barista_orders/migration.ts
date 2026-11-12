#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/05a7bca2357e49738834cbaabc26fdbe30b7237dce86ccc52146a4a4e6dd13e2/contract';
import startContract from '../../snapshots/05a7bca2357e49738834cbaabc26fdbe30b7237dce86ccc52146a4a4e6dd13e2/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/5bdcad2f1acf3822889bb4f1ba0e729259b55f362192d63bbda10cef185da929/contract';
import endContract from '../../snapshots/5bdcad2f1acf3822889bb4f1ba0e729259b55f362192d63bbda10cef185da929/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'orders',
        column: col('assignedBaristaId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'orders',
        column: col('assignedBaristaName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
