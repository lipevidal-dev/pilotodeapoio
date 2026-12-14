import { randomUUID } from "node:crypto";
import { prisma } from "../../infrastructure/database/prisma-client.js";
import {
  formatFlightPlanningEmail,
  sortFlightPlanningLines,
  type FlightPlanningEmailRequest,
} from "../../domain/flight-planning/flight-planning-email.js";
import {
  buildFlightPlanningRoster,
  type FlightPlanningRosterEmployee,
  type FlightPlanningRosterEntry,
} from "../../domain/flight-planning/flight-planning-roster.js";
import {
  flightPlanningMonthLabel,
  isIsoDate,
  monthsTouched,
  monthOfIsoDate,
  periodWindowStatus,
  saoPauloDateKey,
  selectFlightPlanningScope,
  MAX_FLIGHT_PLANNING_MONTHS,
} from "../../domain/flight-planning/flight-planning-period.js";

export const FLIGHT_PLANNING_CONFIG_KEY = "flight_planning_enabled";
const MAX_LINES = 40;
const MAX_DESCRIPTION = 400;

export class FlightPlanningClosedError extends Error {
  readonly code = "FLIGHT_PLANNING_CLOSED";

  constructor() {
    super("Voos Planejamento não está habilitado.");
    this.name = "FlightPlanningClosedError";
  }
}

export class FlightPlanningNotLinkedError extends Error {
  readonly code = "EMPLOYEE_NOT_LINKED";

  constructor() {
    super("Seu usuário não está vinculado a um colaborador.");
    this.name = "FlightPlanningNotLinkedError";
  }
}

export class FlightPlanningInvalidError extends Error {
  readonly code = "FLIGHT_PLANNING_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "FlightPlanningInvalidError";
  }
}

type LineInput = { date: string; description: string };

type PeriodRow = {
  id: string;
  startsOn: string;
  endsOn: string;
  closedAt: Date | null;
};

type PackageRow = {
  id: string;
  periodId: string;
  year: number;
  month: number;
  startsOn: string;
  endsOn: string;
  closedAt: Date | null;
};

export type FlightPlanningPeriodView = {
  id: string;
  startsOn: string;
  endsOn: string;
  status: "open" | "scheduled" | "closed";
};

export type FlightPlanningPackageView = {
  id: string;
  year: number;
  month: number;
  label: string;
  requestCount: number;
};

export type FlightPlanningRecordView = {
  id: string;
  requestId: string;
  employeeId: string;
  employeeName: string;
  createdAt: string;
  emailText: string;
  lines: Array<{ date: string; description: string }>;
};

type RequestHeadRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  createdAt: Date;
  updatedAt: Date | null;
  packageId: string | null;
  seniorityNumber: number | null;
  employeeType: string | null;
};

type RequestLineRow = {
  requestId: string;
  date: string;
  description: string;
};

function asIso(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function mapRequestRow(
  row: RequestHeadRow,
  lines: Array<{ date: string; description: string }>,
): FlightPlanningEmailRequest {
  const updatedAt = row.updatedAt ?? row.createdAt;
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeName: row.employeeName,
    createdAt: asIso(row.createdAt),
    updatedAt: asIso(updatedAt),
    seniorityNumber: row.seniorityNumber == null ? null : Number(row.seniorityNumber),
    employeeType: row.employeeType ?? undefined,
    lines,
  };
}

function periodView(row: PeriodRow, today: string): FlightPlanningPeriodView {
  return {
    id: row.id,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    status: periodWindowStatus(today, row.startsOn, row.endsOn, row.closedAt != null),
  };
}

export class FlightPlanningUseCase {
  async isEnabled(): Promise<boolean> {
    const period = await this.currentPeriod();
    return period?.status === "open";
  }

  async portalStatus(userId: string): Promise<{
    enabled: boolean;
    request: FlightPlanningEmailRequest | null;
  }> {
    const enabled = await this.isEnabled();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { employeeId: true },
    });
    if (!user?.employeeId) {
      return { enabled, request: null };
    }
    return { enabled, request: enabled ? await this.findCurrentRequest(user.employeeId) : null };
  }

  async setEnabled(
    enabled: boolean,
    range?: { startsOn?: string; endsOn?: string },
  ): Promise<{ enabled: boolean; period: FlightPlanningPeriodView | null }> {
    if (!enabled) {
      await prisma.$executeRaw`UPDATE flight_planning_periods SET closed_at = NOW() WHERE closed_at IS NULL`;
      await this.syncFlag(false);
      return { enabled: false, period: null };
    }

    const startsOn = (range?.startsOn ?? "").trim();
    const endsOn = (range?.endsOn ?? "").trim();
    if (!isIsoDate(startsOn) || !isIsoDate(endsOn)) {
      throw new FlightPlanningInvalidError("Informe o início e o fim do período.");
    }
    if (endsOn < startsOn) {
      throw new FlightPlanningInvalidError("A data final precisa ser igual ou posterior à data inicial.");
    }
    const months = monthsTouched(startsOn, endsOn);
    if (months.length > MAX_FLIGHT_PLANNING_MONTHS) {
      throw new FlightPlanningInvalidError(`O período pode ter no máximo ${MAX_FLIGHT_PLANNING_MONTHS} meses.`);
    }

    const existing = await this.unclosedPeriodRow();
    if (existing) {
      await this.updatePeriodRange(existing.id, startsOn, endsOn, months);
    } else {
      const periodId = randomUUID();
      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO flight_planning_periods (id, starts_on, ends_on)
          VALUES (${periodId}, CAST(${startsOn} AS date), CAST(${endsOn} AS date))
        `;
        for (const month of months) {
          await tx.$executeRaw`
            INSERT INTO flight_planning_packages (id, period_id, year, month)
            VALUES (${randomUUID()}, ${periodId}, ${month.year}, ${month.month})
          `;
        }
      });
    }

    const period = await this.currentPeriod();
    const open = period?.status === "open";
    await this.syncFlag(open);
    return { enabled: open, period };
  }

  async listForAdmin(packageId?: string): Promise<{
    enabled: boolean;
    period: FlightPlanningPeriodView | null;
    packages: FlightPlanningPackageView[];
    selectedPackageId: string | null;
    periodRequestCount: number;
    requests: FlightPlanningEmailRequest[];
    emailText: string;
    roster: FlightPlanningRosterEntry[];
    requestedCount: number;
    pendingCount: number;
    records: FlightPlanningRecordView[];
  }> {
    const today = saoPauloDateKey(new Date());
    const [periods, packages, rows, lineRows, employees, recordRows] = await Promise.all([
      prisma.$queryRaw<PeriodRow[]>`
        SELECT id,
               to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
               to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
               closed_at AS "closedAt"
        FROM flight_planning_periods
        ORDER BY created_at DESC
      `,
      prisma.$queryRaw<PackageRow[]>`
        SELECT pkg.id,
               pkg.period_id AS "periodId",
               pkg.year,
               pkg.month,
               to_char(period.starts_on, 'YYYY-MM-DD') AS "startsOn",
               to_char(period.ends_on, 'YYYY-MM-DD') AS "endsOn",
               period.closed_at AS "closedAt"
        FROM flight_planning_packages pkg
        JOIN flight_planning_periods period ON period.id = pkg.period_id
        ORDER BY pkg.year DESC, pkg.month DESC, period.created_at DESC
      `,
      prisma.$queryRaw<RequestHeadRow[]>`
        SELECT req.id,
               req.employee_id AS "employeeId",
               emp.name AS "employeeName",
               req.created_at AS "createdAt",
               COALESCE(req.updated_at, req.created_at) AS "updatedAt",
               req.package_id AS "packageId",
               emp.seniority_number AS "seniorityNumber",
               emp.type::text AS "employeeType"
        FROM flight_planning_requests req
        JOIN "Employee" emp ON emp.id = req.employee_id
        ORDER BY req.created_at ASC
      `,
      prisma.$queryRaw<RequestLineRow[]>`
        SELECT request_id AS "requestId",
               to_char(date, 'YYYY-MM-DD') AS date,
               description
        FROM flight_planning_request_lines
        ORDER BY request_id ASC, sort_order ASC
      `,
      prisma.$queryRaw<FlightPlanningRosterEmployee[]>`
        SELECT id, name, active, type::text AS type, is_fcf AS "isFcf", is_cmte AS "isCmte"
        FROM "Employee"
      `,
      prisma.$queryRaw<
        Array<{
          id: string;
          requestId: string;
          employeeId: string;
          employeeName: string;
          createdAt: Date;
          emailText: string;
          linesJson: string;
          packageId: string | null;
        }>
      >`
        SELECT rec.id,
               rec.request_id AS "requestId",
               rec.employee_id AS "employeeId",
               emp.name AS "employeeName",
               rec.created_at AS "createdAt",
               rec.email_text AS "emailText",
               rec.lines_json AS "linesJson",
               rec.package_id AS "packageId"
        FROM flight_planning_records rec
        JOIN "Employee" emp ON emp.id = rec.employee_id
        ORDER BY rec.created_at DESC
      `,
    ]);

    const linesByRequest = new Map<string, Array<{ date: string; description: string }>>();
    for (const line of lineRows) {
      const list = linesByRequest.get(line.requestId) ?? [];
      list.push({ date: line.date, description: line.description });
      linesByRequest.set(line.requestId, list);
    }

    const counts = new Map<string, number>();
    for (const row of rows) {
      if (!row.packageId) continue;
      counts.set(row.packageId, (counts.get(row.packageId) ?? 0) + 1);
    }
    const packageViews = packages.map((row) => ({
      id: row.id,
      year: row.year,
      month: row.month,
      label: flightPlanningMonthLabel(row.year, row.month),
      requestCount: counts.get(row.id) ?? 0,
    }));
    const active = periods.find((row) => row.closedAt == null) ?? null;
    const scope = selectFlightPlanningScope(packageId, packages, active?.id ?? null);
    if (packageId && !scope.selectedId) {
      throw new FlightPlanningInvalidError("Pacote não encontrado.");
    }
    const scoped = new Set(scope.packageIds);
    const requests = rows
      .filter((row) => scoped.has(row.packageId ?? ""))
      .map((row) => mapRequestRow(row, linesByRequest.get(row.id) ?? []));
    const roster = buildFlightPlanningRoster(
      employees,
      requests.map((request) => request.employeeId),
    );
    const requestedCount = roster.filter((row) => row.requested).length;
    const period = active ? periodView(active, today) : null;
    const periodPackageIds = new Set(
      packages.filter((row) => row.periodId === active?.id).map((row) => row.id),
    );
    const records = recordRows
      .filter((row) => scoped.has(row.packageId ?? ""))
      .map((row) => ({
        id: row.id,
        requestId: row.requestId,
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        createdAt: asIso(row.createdAt),
        emailText: row.emailText,
        lines: parseRecordLines(row.linesJson),
      }));
    return {
      enabled: period?.status === "open",
      period,
      packages: packageViews,
      selectedPackageId: scope.selectedId,
      periodRequestCount: rows.filter((row) => periodPackageIds.has(row.packageId ?? "")).length,
      requests,
      emailText: formatFlightPlanningEmail(requests),
      roster,
      requestedCount,
      pendingCount: roster.length - requestedCount,
      records,
    };
  }

  async submit(userId: string, lines: LineInput[]): Promise<FlightPlanningEmailRequest> {
    if (!(await this.isEnabled())) {
      throw new FlightPlanningClosedError();
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { employeeId: true },
    });
    if (!user?.employeeId) {
      throw new FlightPlanningNotLinkedError();
    }

    const normalized = normalizeLines(lines);
    const now = new Date();
    const empRows = await prisma.$queryRaw<Array<{ id: string; name: string }>>`
      SELECT id, name FROM "Employee" WHERE id = ${user.employeeId} LIMIT 1
    `;
    const employee = empRows[0];
    if (!employee) {
      throw new FlightPlanningNotLinkedError();
    }

    const existing = await this.findCurrentRequestHeads(employee.id);
    const keep = existing[0];
    const extras = existing.slice(1).map((row) => row.id);

    if (keep) {
      await prisma.$transaction(async (tx) => {
        for (const extraId of extras) {
          await tx.$executeRaw`DELETE FROM flight_planning_requests WHERE id = ${extraId}`;
        }
        await tx.$executeRaw`DELETE FROM flight_planning_request_lines WHERE request_id = ${keep.id}`;
        for (let index = 0; index < normalized.length; index++) {
          const line = normalized[index];
          await tx.$executeRaw`
            INSERT INTO flight_planning_request_lines (id, request_id, date, description, sort_order)
            VALUES (${randomUUID()}, ${keep.id}, CAST(${line.date} AS date), ${line.description}, ${index})
          `;
        }
        await tx.$executeRaw`
          UPDATE flight_planning_requests
          SET updated_at = ${now}
          WHERE id = ${keep.id}
        `;
      });
      const updated = {
        id: keep.id,
        employeeId: employee.id,
        employeeName: employee.name,
        createdAt: asIso(keep.createdAt),
        updatedAt: now.toISOString(),
        lines: normalized,
      };
      await this.insertCompletionRecord(updated, keep.packageId);
      return updated;
    }

    const requestId = randomUUID();
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO flight_planning_requests (id, employee_id, created_at, updated_at)
        VALUES (${requestId}, ${employee.id}, ${now}, ${now})
      `;
      for (let index = 0; index < normalized.length; index++) {
        const line = normalized[index];
        await tx.$executeRaw`
          INSERT INTO flight_planning_request_lines (id, request_id, date, description, sort_order)
          VALUES (${randomUUID()}, ${requestId}, CAST(${line.date} AS date), ${line.description}, ${index})
        `;
      }
    });
    try {
      await this.attachToMonthPackage(requestId, now);
    } catch (err) {
      await prisma.$executeRaw`DELETE FROM flight_planning_requests WHERE id = ${requestId}`;
      throw err;
    }
    const created = {
      id: requestId,
      employeeId: employee.id,
      employeeName: employee.name,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      lines: normalized,
    };
    const attached = await this.findCurrentRequestHeads(employee.id);
    await this.insertCompletionRecord(created, attached[0]?.packageId ?? null);
    return created;
  }

  private async findCurrentRequest(employeeId: string): Promise<FlightPlanningEmailRequest | null> {
    const heads = await this.findCurrentRequestHeads(employeeId);
    const keep = heads[0];
    if (!keep) return null;
    const lineRows = await prisma.$queryRaw<RequestLineRow[]>`
      SELECT request_id AS "requestId",
             to_char(date, 'YYYY-MM-DD') AS date,
             description
      FROM flight_planning_request_lines
      WHERE request_id = ${keep.id}
      ORDER BY sort_order ASC
    `;
    return mapRequestRow(
      keep,
      lineRows.map((line) => ({ date: line.date, description: line.description })),
    );
  }

  private async findCurrentRequestHeads(employeeId: string): Promise<RequestHeadRow[]> {
    const today = saoPauloDateKey(new Date());
    const month = monthOfIsoDate(today);
    return prisma.$queryRaw<RequestHeadRow[]>`
      SELECT req.id,
             req.employee_id AS "employeeId",
             emp.name AS "employeeName",
             req.created_at AS "createdAt",
             COALESCE(req.updated_at, req.created_at) AS "updatedAt",
             req.package_id AS "packageId",
             emp.seniority_number AS "seniorityNumber",
             emp.type::text AS "employeeType"
      FROM flight_planning_requests req
      JOIN "Employee" emp ON emp.id = req.employee_id
      JOIN flight_planning_packages pkg ON pkg.id = req.package_id
      JOIN flight_planning_periods period ON period.id = pkg.period_id
      WHERE req.employee_id = ${employeeId}
        AND period.closed_at IS NULL
        AND pkg.year = ${month.year}
        AND pkg.month = ${month.month}
        AND CAST(${today} AS date) BETWEEN period.starts_on AND period.ends_on
      ORDER BY COALESCE(req.updated_at, req.created_at) DESC, req.created_at DESC
    `;
  }

  private async unclosedPeriodRow(): Promise<PeriodRow | null> {
    const rows = await prisma.$queryRaw<PeriodRow[]>`
      SELECT id,
             to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
             to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
             closed_at AS "closedAt"
      FROM flight_planning_periods
      WHERE closed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `;
    return rows[0] ?? null;
  }

  private async updatePeriodRange(
    periodId: string,
    startsOn: string,
    endsOn: string,
    months: Array<{ year: number; month: number }>,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE flight_planning_periods
        SET starts_on = CAST(${startsOn} AS date),
            ends_on = CAST(${endsOn} AS date)
        WHERE id = ${periodId} AND closed_at IS NULL
      `;
      for (const month of months) {
        await tx.$executeRaw`
          INSERT INTO flight_planning_packages (id, period_id, year, month)
          VALUES (${randomUUID()}, ${periodId}, ${month.year}, ${month.month})
          ON CONFLICT (period_id, year, month) DO NOTHING
        `;
      }
    });
  }

  private async insertCompletionRecord(
    request: FlightPlanningEmailRequest & { id?: string },
    packageId: string | null,
  ): Promise<void> {
    if (!request.id) return;
    const emailText = formatFlightPlanningEmail([request]);
    await prisma.$executeRaw`
      INSERT INTO flight_planning_records
        (id, request_id, employee_id, package_id, email_text, lines_json, created_at)
      VALUES (
        ${randomUUID()},
        ${request.id},
        ${request.employeeId},
        ${packageId},
        ${emailText},
        ${JSON.stringify(request.lines)},
        NOW()
      )
    `;
  }

  private async currentPeriod(): Promise<FlightPlanningPeriodView | null> {
    const row = await this.unclosedPeriodRow();
    if (!row) return null;
    return periodView(row, saoPauloDateKey(new Date()));
  }

  private async syncFlag(enabled: boolean): Promise<void> {
    await prisma.systemConfig.upsert({
      where: { key: FLIGHT_PLANNING_CONFIG_KEY },
      create: { key: FLIGHT_PLANNING_CONFIG_KEY, value: enabled },
      update: { value: enabled },
    });
  }

  private pickPackage(packageId: string | undefined, packages: PackageRow[], today: string): PackageRow | null {
    if (packageId) return packages.find((row) => row.id === packageId) ?? null;
    const todayMonth = monthOfIsoDate(today);
    const current = packages.find(
      (row) =>
        row.closedAt == null &&
        row.year === todayMonth.year &&
        row.month === todayMonth.month &&
        today >= row.startsOn &&
        today <= row.endsOn,
    );
    return current ?? packages[0] ?? null;
  }

  private async attachToMonthPackage(requestId: string, createdAt: Date): Promise<void> {
    const today = saoPauloDateKey(createdAt);
    const month = monthOfIsoDate(today);
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT pkg.id
      FROM flight_planning_packages pkg
      JOIN flight_planning_periods period ON period.id = pkg.period_id
      WHERE period.closed_at IS NULL
        AND pkg.year = ${month.year}
        AND pkg.month = ${month.month}
        AND CAST(${today} AS date) BETWEEN period.starts_on AND period.ends_on
      ORDER BY period.created_at DESC
      LIMIT 1
    `;
    const packageId = rows[0]?.id;
    if (!packageId) {
      throw new FlightPlanningClosedError();
    }
    await prisma.$executeRaw`
      UPDATE flight_planning_requests
      SET package_id = ${packageId},
          period_id = (SELECT period_id FROM flight_planning_packages WHERE id = ${packageId})
      WHERE id = ${requestId}
    `;
  }
}

function parseRecordLines(raw: string): Array<{ date: string; description: string }> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((line) => ({
        date: String((line as { date?: string }).date ?? ""),
        description: String((line as { description?: string }).description ?? ""),
      }))
      .filter((line) => line.date || line.description);
  } catch {
    return [];
  }
}

function normalizeLines(lines: LineInput[]): LineInput[] {
  if (!Array.isArray(lines) || lines.length < 1) {
    throw new FlightPlanningInvalidError("Inclua ao menos uma linha de solicitação.");
  }
  if (lines.length > MAX_LINES) {
    throw new FlightPlanningInvalidError(`Envie no máximo ${MAX_LINES} linhas por solicitação.`);
  }

  const normalized = lines.map((line, index) => {
    const date = (line?.date ?? "").trim();
    const description = (line?.description ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new FlightPlanningInvalidError(`Informe a data da linha ${index + 1}.`);
    }
    if (!description) {
      throw new FlightPlanningInvalidError(`Informe a solicitação do voo da linha ${index + 1}.`);
    }
    if (description.length > MAX_DESCRIPTION) {
      throw new FlightPlanningInvalidError(
        `A solicitação da linha ${index + 1} passa de ${MAX_DESCRIPTION} caracteres.`,
      );
    }
    return { date, description };
  });
  return sortFlightPlanningLines(normalized);
}

export const flightPlanningUseCase = new FlightPlanningUseCase();
