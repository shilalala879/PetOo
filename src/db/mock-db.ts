import crypto from 'crypto';
import { getTableColumns, getTableName, SQL, type Table } from 'drizzle-orm';

type Row = Record<string, any>;

interface TableMeta {
  name: string;
  columnsByProp: Record<string, any>;
  sqlToProp: Record<string, string>;
  serialCounters: Record<string, number>;
}

const tableMetaCache = new Map<string, TableMeta>();
const memoryStore = new Map<string, Row[]>();

function getTableMeta(table: Table): TableMeta {
  const name = getTableName(table);
  let meta = tableMetaCache.get(name);
  if (!meta) {
    const columnsByProp = getTableColumns(table) as Record<string, any>;
    const sqlToProp: Record<string, string> = {};
    for (const [prop, col] of Object.entries(columnsByProp)) {
      sqlToProp[col.name] = prop;
    }
    meta = {
      name,
      columnsByProp,
      sqlToProp,
      serialCounters: {},
    };
    tableMetaCache.set(name, meta);
  }
  if (!memoryStore.has(name)) {
    memoryStore.set(name, []);
  }
  return meta;
}

function getRows(tableName: string): Row[] {
  let rows = memoryStore.get(tableName);
  if (!rows) {
    rows = [];
    memoryStore.set(tableName, rows);
  }
  return rows;
}

function cloneValue<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return new Date(val.getTime()) as unknown as T;
  if (Array.isArray(val)) return val.map(cloneValue) as unknown as T;
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = cloneValue(v);
    }
    return out as T;
  }
  return val;
}

function resolveColValue(bundle: Record<string, Row | null>, col: any): any {
  const tableName = col?.table ? getTableName(col.table) : undefined;
  if (!tableName) return undefined;
  const row = bundle[tableName];
  if (!row) return null;
  const meta = getTableMeta(col.table);
  const prop = meta.sqlToProp[col.name] ?? col.name;
  return row[prop];
}

function isColumnObj(c: any): boolean {
  return Boolean(c && typeof c === 'object' && typeof c.name === 'string' && c.table);
}

function isParamObj(c: any): boolean {
  return Boolean(c && typeof c === 'object' && c.constructor?.name === 'Param');
}

function getStringChunkText(c: any): string | null {
  if (c && typeof c === 'object' && c.constructor?.name === 'StringChunk' && Array.isArray(c.value)) {
    return c.value.join('');
  }
  return null;
}

function normalizeComparable(val: any): any {
  if (val instanceof Date) return val.getTime();
  return val;
}

function evaluateSqlPredicate(expr: SQL | undefined, bundle: Record<string, Row | null>): boolean {
  if (!expr) return true;
  const chunks = (expr as any).queryChunks as any[];
  if (!Array.isArray(chunks) || chunks.length === 0) return true;

  // Unwrap parenthesized SQL expression: ['(', SQL, ')']
  if (
    chunks.length === 3 &&
    getStringChunkText(chunks[0]) === '(' &&
    chunks[1] instanceof SQL &&
    getStringChunkText(chunks[2]) === ')'
  ) {
    return evaluateSqlPredicate(chunks[1], bundle);
  }

  // Check for ' and ' / ' or ' combinators at this level
  const hasAnd = chunks.some((c) => getStringChunkText(c)?.trim().toLowerCase() === 'and');
  const hasOr = chunks.some((c) => getStringChunkText(c)?.trim().toLowerCase() === 'or');

  if (hasAnd) {
    for (const chunk of chunks) {
      if (chunk instanceof SQL && !evaluateSqlPredicate(chunk, bundle)) {
        return false;
      }
    }
    return true;
  }

  if (hasOr) {
    let anySql = false;
    for (const chunk of chunks) {
      if (chunk instanceof SQL) {
        anySql = true;
        if (evaluateSqlPredicate(chunk, bundle)) {
          return true;
        }
      }
    }
    return !anySql;
  }

  // Leaf binary comparison: [StringChunk(''), Col, StringChunk(' op '), Param|string|Col, StringChunk('')]
  let colChunk: any = null;
  let op = '';
  let rhsSet = false;
  let rhsValue: any = undefined;
  let rhsCol: any = null;

  for (const chunk of chunks) {
    const strText = getStringChunkText(chunk);
    if (strText !== null) {
      const trimmed = strText.trim().toLowerCase();
      if (trimmed) op = trimmed;
      continue;
    }
    if (isColumnObj(chunk)) {
      if (!colChunk) {
        colChunk = chunk;
      } else {
        rhsCol = chunk;
        rhsSet = true;
      }
      continue;
    }
    if (isParamObj(chunk)) {
      rhsValue = chunk.value;
      rhsSet = true;
      continue;
    }
    if (chunk !== undefined) {
      rhsValue = chunk;
      rhsSet = true;
    }
  }

  if (!colChunk) return true;
  const lhs = resolveColValue(bundle, colChunk);

  if (op === 'is null') return lhs === null || lhs === undefined;
  if (op === 'is not null') return lhs !== null && lhs !== undefined;

  const rhs = rhsCol ? resolveColValue(bundle, rhsCol) : rhsValue;

  if (!rhsSet) return true;

  if (op === '=') {
    if (rhsCol && (lhs === null || lhs === undefined || rhs === null || rhs === undefined)) {
      return false;
    }
    return normalizeComparable(lhs) === normalizeComparable(rhs);
  }
  if (op === '<>' || op === '!=') {
    return normalizeComparable(lhs) !== normalizeComparable(rhs);
  }
  if (op === '>=') {
    if (lhs === null || lhs === undefined) return false;
    return normalizeComparable(lhs) >= normalizeComparable(rhs);
  }
  if (op === '<=') {
    if (lhs === null || lhs === undefined) return false;
    return normalizeComparable(lhs) <= normalizeComparable(rhs);
  }
  if (op === '>') {
    if (lhs === null || lhs === undefined) return false;
    return normalizeComparable(lhs) > normalizeComparable(rhs);
  }
  if (op === '<') {
    if (lhs === null || lhs === undefined) return false;
    return normalizeComparable(lhs) < normalizeComparable(rhs);
  }
  if (op === 'ilike' || op === 'like') {
    if (typeof lhs !== 'string') return false;
    const pattern = String(rhs ?? '');
    if (!pattern.includes('%') && !pattern.includes('_')) {
      return op === 'ilike'
        ? lhs.toLowerCase() === pattern.toLowerCase()
        : lhs === pattern;
    }
    const escaped = pattern
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/%/g, '.*')
      .replace(/_/g, '.');
    const regex = new RegExp(`^${escaped}$`, op === 'ilike' ? 'i' : '');
    return regex.test(lhs);
  }

  return true;
}

function compareValues(a: any, b: any): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  const na = normalizeComparable(a);
  const nb = normalizeComparable(b);
  if (typeof na === 'number' && typeof nb === 'number') return na - nb;
  if (typeof na === 'boolean' && typeof nb === 'boolean') return Number(na) - Number(nb);
  return String(na).localeCompare(String(nb));
}

function parseOrderItem(item: any): { col: any; desc: boolean } | null {
  if (isColumnObj(item)) {
    return { col: item, desc: false };
  }
  if (item instanceof SQL) {
    const chunks = (item as any).queryChunks as any[];
    let col: any = null;
    let isDesc = false;
    for (const chunk of chunks) {
      if (isColumnObj(chunk)) col = chunk;
      const text = getStringChunkText(chunk)?.toLowerCase() ?? '';
      if (text.includes('desc')) isDesc = true;
    }
    if (col) return { col, desc: isDesc };
  }
  return null;
}

function buildRowWithDefaults(table: Table, input: Record<string, any>): Row {
  const meta = getTableMeta(table);
  const row: Row = {};
  for (const [prop, col] of Object.entries(meta.columnsByProp)) {
    if (input[prop] !== undefined) {
      row[prop] = cloneValue(input[prop]);
      continue;
    }
    if (col.columnType === 'PgSerial') {
      const next = (meta.serialCounters[prop] ?? 0) + 1;
      meta.serialCounters[prop] = next;
      row[prop] = next;
    } else if (col.columnType === 'PgUUID' && col.hasDefault) {
      row[prop] = crypto.randomUUID();
    } else if (col.columnType === 'PgTimestamp' && col.hasDefault) {
      row[prop] = new Date();
    } else if (col.hasDefault && col.default !== undefined && !(col.default instanceof SQL)) {
      row[prop] = cloneValue(col.default);
    } else {
      row[prop] = null;
    }
  }
  return row;
}

function isCountProjection(fields: Record<string, any> | undefined): string | null {
  if (!fields) return null;
  const entries = Object.entries(fields);
  if (entries.length !== 1) return null;
  const [key, val] = entries[0];
  if (val instanceof SQL) {
    const text = ((val as any).queryChunks ?? [])
      .map((c: any) => getStringChunkText(c) ?? '')
      .join('')
      .toLowerCase();
    if (text.includes('count(')) {
      return key;
    }
  }
  return null;
}

function applyCascadeOnDelete(tableName: string, deletedRows: Row[]) {
  if (deletedRows.length === 0) return;
  const deletedIds = new Set(deletedRows.map((r) => r['id']).filter(Boolean));
  if (deletedIds.size === 0) return;

  if (tableName === 'pets') {
    for (const childTable of [
      'pet_photos',
      'pet_documents',
      'care_schedules',
      'care_tasks',
      'care_task_completions',
      'pet_health_records',
      'vaccinations',
      'veterinarian_patient_access',
      'appointments',
      'consultations',
      'consultation_notes',
      'prescriptions',
      'pet_weight_history',
    ]) {
      const rows = getRows(childTable);
      memoryStore.set(
        childTable,
        rows.filter((r) => !deletedIds.has(r['petId'])),
      );
    }
    for (const setNullTable of [
      'ai_conversations',
      'ai_pet_context_logs',
      'veterinarian_reviews',
      'chat_conversations',
      'medical_record_audit_logs',
    ]) {
      for (const row of getRows(setNullTable)) {
        if (deletedIds.has(row['petId'])) {
          row['petId'] = null;
        }
      }
    }
  } else if (tableName === 'care_tasks') {
    for (const childTable of ['care_reminders', 'care_task_completions']) {
      const rows = getRows(childTable);
      memoryStore.set(
        childTable,
        rows.filter((r) => !deletedIds.has(r['taskId'])),
      );
    }
  } else if (tableName === 'care_schedules') {
    const taskRows = getRows('care_tasks');
    for (const t of taskRows) {
      if (deletedIds.has(t['scheduleId'])) {
        t['scheduleId'] = null;
      }
    }
  } else if (tableName === 'ai_conversations') {
    const msgRows = getRows('ai_messages');
    memoryStore.set(
      'ai_messages',
      msgRows.filter((r) => !deletedIds.has(r['conversationId'])),
    );
    for (const setNullTable of ['ai_usage_logs', 'ai_pet_context_logs']) {
      for (const row of getRows(setNullTable)) {
        if (deletedIds.has(row['conversationId'])) {
          row['conversationId'] = null;
        }
      }
    }
  } else if (tableName === 'veterinarian_profiles') {
    for (const childTable of [
      'veterinarian_documents',
      'veterinarian_availability',
      'veterinarian_patient_access',
      'appointments',
      'consultations',
      'consultation_notes',
      'prescriptions',
      'veterinarian_reviews',
      'chat_conversations',
    ]) {
      const rows = getRows(childTable);
      memoryStore.set(
        childTable,
        rows.filter((r) => !deletedIds.has(r['veterinarianProfileId'])),
      );
    }
  } else if (tableName === 'consultations') {
    const noteRows = getRows('consultation_notes');
    memoryStore.set(
      'consultation_notes',
      noteRows.filter((r) => !deletedIds.has(r['consultationId'])),
    );
    for (const row of getRows('prescriptions')) {
      if (deletedIds.has(row['consultationId'])) {
        row['consultationId'] = null;
      }
    }
  } else if (tableName === 'chat_conversations') {
    const msgRows = getRows('chat_messages');
    memoryStore.set(
      'chat_messages',
      msgRows.filter((r) => !deletedIds.has(r['conversationId'])),
    );
  } else if (tableName === 'businesses') {
    for (const childTable of [
      'services',
      'business_verification_documents',
      'business_staff',
      'business_availability',
      'bookings',
      'reviews',
      'business_customers',
      'business_chat_conversations',
    ]) {
      const rows = getRows(childTable);
      memoryStore.set(
        childTable,
        rows.filter((r) => !deletedIds.has(r['businessId'])),
      );
    }
  } else if (tableName === 'services') {
    for (const childTable of ['business_availability', 'bookings']) {
      const rows = getRows(childTable);
      memoryStore.set(
        childTable,
        rows.filter((r) => !deletedIds.has(r['serviceId'])),
      );
    }
  } else if (tableName === 'business_staff') {
    for (const row of getRows('bookings')) {
      if (deletedIds.has(row['staffId'])) {
        row['staffId'] = null;
      }
    }
    const avRows = getRows('business_availability');
    memoryStore.set(
      'business_availability',
      avRows.filter((r) => !deletedIds.has(r['staffId'])),
    );
  } else if (tableName === 'bookings') {
    const revRows = getRows('reviews');
    memoryStore.set(
      'reviews',
      revRows.filter((r) => !deletedIds.has(r['bookingId'])),
    );
  } else if (tableName === 'business_chat_conversations') {
    const msgRows = getRows('business_chat_messages');
    memoryStore.set(
      'business_chat_messages',
      msgRows.filter((r) => !deletedIds.has(r['conversationId'])),
    );
  } else if (tableName === 'users') {
    const histRows = getRows('user_account_history');
    memoryStore.set(
      'user_account_history',
      histRows.filter((r) => !deletedIds.has(r['targetUserId'])),
    );
  }
}

export function resetMockDbStore(): void {
  if (
    process.env['NODE_ENV'] !== 'test' ||
    process.env['PETOO_TEST_USE_MOCK_DB'] !== 'true'
  ) {
    throw new Error('resetMockDbStore is only permitted inside isolated test runs.');
  }
  memoryStore.clear();
}

export function createMockDb() {
  if (
    process.env['NODE_ENV'] !== 'test' ||
    process.env['PETOO_TEST_USE_MOCK_DB'] !== 'true'
  ) {
    throw new Error(
      'In-memory mock database is strictly disabled outside isolated test runs (requires NODE_ENV=test and PETOO_TEST_USE_MOCK_DB=true).',
    );
  }
  return {
    select(fields?: Record<string, any>) {
      let baseTable: Table | null = null;
      const joins: Array<{ type: 'left' | 'inner'; table: Table; on: SQL }> = [];
      let whereExpr: SQL | undefined;
      let orderItems: Array<{ col: any; desc: boolean }> = [];
      let limitVal: number | undefined;

      const execute = () => {
        if (!baseTable) return [];
        const baseName = getTableName(baseTable);
        getTableMeta(baseTable);
        let bundles: Array<Record<string, Row | null>> = getRows(baseName).map((r) => ({
          [baseName]: r,
        }));

        for (const join of joins) {
          const joinName = getTableName(join.table);
          getTableMeta(join.table);
          const joinRows = getRows(joinName);
          const nextBundles: Array<Record<string, Row | null>> = [];

          for (const bundle of bundles) {
            let matchedAny = false;
            for (const jr of joinRows) {
              const candidate = { ...bundle, [joinName]: jr };
              if (evaluateSqlPredicate(join.on, candidate)) {
                matchedAny = true;
                nextBundles.push(candidate);
              }
            }
            if (!matchedAny && join.type === 'left') {
              nextBundles.push({ ...bundle, [joinName]: null });
            }
          }
          bundles = nextBundles;
        }

        if (whereExpr) {
          bundles = bundles.filter((b) => evaluateSqlPredicate(whereExpr, b));
        }

        const countKey = isCountProjection(fields);
        if (countKey) {
          return [{ [countKey]: bundles.length }];
        }

        if (orderItems.length > 0) {
          bundles.sort((a, b) => {
            for (const ord of orderItems) {
              const va = resolveColValue(a, ord.col);
              const vb = resolveColValue(b, ord.col);
              const cmp = compareValues(va, vb);
              if (cmp !== 0) return ord.desc ? -cmp : cmp;
            }
            return 0;
          });
        }

        if (limitVal !== undefined) {
          bundles = bundles.slice(0, limitVal);
        }

        if (!fields) {
          if (joins.length === 0) {
            return bundles.map((b) => cloneValue(b[baseName]!));
          }
          return bundles.map((b) => cloneValue(b));
        }

        return bundles.map((b) => {
          const projected: Row = {};
          for (const [outKey, col] of Object.entries(fields)) {
            if (isColumnObj(col)) {
              projected[outKey] = cloneValue(resolveColValue(b, col) ?? null);
            } else {
              projected[outKey] = null;
            }
          }
          return projected;
        });
      };

      const builder: any = {
        from(table: Table) {
          baseTable = table;
          return builder;
        },
        leftJoin(table: Table, on: SQL) {
          joins.push({ type: 'left', table, on });
          return builder;
        },
        innerJoin(table: Table, on: SQL) {
          joins.push({ type: 'inner', table, on });
          return builder;
        },
        where(expr: SQL) {
          whereExpr = expr;
          return builder;
        },
        orderBy(...cols: any[]) {
          orderItems = cols.map(parseOrderItem).filter(Boolean) as Array<{
            col: any;
            desc: boolean;
          }>;
          return builder;
        },
        limit(n: number) {
          limitVal = n;
          return builder;
        },
        then(onFulfilled?: any, onRejected?: any) {
          return Promise.resolve().then(execute).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },

    insert(table: Table) {
      const meta = getTableMeta(table);
      let inputList: Row[] = [];
      let conflictMode: 'none' | 'nothing' | 'update' = 'none';
      let conflictTargets: any[] = [];
      let conflictSet: Row = {};

      const execute = () => {
        const tableRows = getRows(meta.name);
        const affected: Row[] = [];

        const targetProps = conflictTargets.map((col) => meta.sqlToProp[col.name] ?? col.name);

        for (const item of inputList) {
          const candidate = buildRowWithDefaults(table, item);

          if (conflictMode !== 'none' && targetProps.length > 0) {
            const existingIdx = tableRows.findIndex((r) =>
              targetProps.every((prop) => normalizeComparable(r[prop]) === normalizeComparable(candidate[prop])),
            );

            if (existingIdx !== -1) {
              if (conflictMode === 'nothing') {
                continue;
              }
              if (conflictMode === 'update') {
                const current = tableRows[existingIdx];
                for (const [k, v] of Object.entries(conflictSet)) {
                  if (v !== undefined) {
                    current[k] = cloneValue(v);
                  }
                }
                affected.push(cloneValue(current));
                continue;
              }
            }
          }

          tableRows.push(candidate);
          affected.push(cloneValue(candidate));
        }

        return affected;
      };

      const builder: any = {
        values(vals: Row | Row[]) {
          inputList = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        onConflictDoNothing(opts?: { target?: any }) {
          conflictMode = 'nothing';
          if (opts?.target) {
            conflictTargets = Array.isArray(opts.target) ? opts.target : [opts.target];
          }
          return builder;
        },
        onConflictDoUpdate(opts: { target: any; set: Row }) {
          conflictMode = 'update';
          conflictTargets = Array.isArray(opts.target) ? opts.target : [opts.target];
          conflictSet = opts.set ?? {};
          return builder;
        },
        returning() {
          return Promise.resolve().then(execute);
        },
        then(onFulfilled?: any, onRejected?: any) {
          return Promise.resolve().then(execute).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },

    update(table: Table) {
      const meta = getTableMeta(table);
      let updates: Row = {};
      let whereExpr: SQL | undefined;

      const execute = () => {
        const tableRows = getRows(meta.name);
        const updatedRows: Row[] = [];

        for (const row of tableRows) {
          if (evaluateSqlPredicate(whereExpr, { [meta.name]: row })) {
            for (const [k, v] of Object.entries(updates)) {
              if (v !== undefined) {
                row[k] = cloneValue(v);
              }
            }
            updatedRows.push(cloneValue(row));
          }
        }

        return updatedRows;
      };

      const builder: any = {
        set(vals: Row) {
          updates = vals;
          return builder;
        },
        where(expr: SQL) {
          whereExpr = expr;
          return builder;
        },
        returning() {
          return Promise.resolve().then(execute);
        },
        then(onFulfilled?: any, onRejected?: any) {
          return Promise.resolve().then(execute).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },

    delete(table: Table) {
      const meta = getTableMeta(table);
      let whereExpr: SQL | undefined;
      let returningFields: Record<string, any> | undefined;

      const execute = () => {
        const tableRows = getRows(meta.name);
        const kept: Row[] = [];
        const deleted: Row[] = [];

        for (const row of tableRows) {
          if (evaluateSqlPredicate(whereExpr, { [meta.name]: row })) {
            deleted.push(row);
          } else {
            kept.push(row);
          }
        }

        memoryStore.set(meta.name, kept);
        applyCascadeOnDelete(meta.name, deleted);

        if (!returningFields) {
          return deleted.map((r) => cloneValue(r));
        }
        return deleted.map((r) => {
          const out: Row = {};
          for (const [k, col] of Object.entries(returningFields!)) {
            if (isColumnObj(col)) {
              const prop = meta.sqlToProp[col.name] ?? col.name;
              out[k] = cloneValue(r[prop] ?? null);
            }
          }
          return out;
        });
      };

      const builder: any = {
        where(expr: SQL) {
          whereExpr = expr;
          return builder;
        },
        returning(fields?: Record<string, any>) {
          returningFields = fields;
          return Promise.resolve().then(execute);
        },
        then(onFulfilled?: any, onRejected?: any) {
          return Promise.resolve().then(execute).then(onFulfilled, onRejected);
        },
      };

      return builder;
    },

    async execute(_query: any) {
      return { rows: [] };
    },

    async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(this);
    },
  };
}
