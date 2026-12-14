import { compareEmployeesBySeniority } from "../employee/seniority.js";

export type FlightPlanningEmailLine = {
  date: string;
  description: string;
};

export type FlightPlanningEmailRequest = {
  id?: string;
  employeeId: string;
  employeeName: string;
  createdAt: string;
  updatedAt?: string;
  seniorityNumber?: number | null;
  employeeType?: string;
  lines: FlightPlanningEmailLine[];
};

function formatBrDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (!year || !month || !day) return iso;
  return `${day}/${month}/${year}`;
}

/** Ordem cronológica das linhas de UM colaborador. Não mistura pessoas. */
export function sortFlightPlanningLines(lines: FlightPlanningEmailLine[]): FlightPlanningEmailLine[] {
  return [...lines].sort(
    (a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description),
  );
}

/**
 * Texto único para colar no e-mail ao setor de planejamento.
 * Um bloco por colaborador, na ordem de senioridade (1 primeiro).
 * Dentro do bloco, as datas daquela pessoa ficam em ordem cronológica.
 */
export function formatFlightPlanningEmail(requests: FlightPlanningEmailRequest[]): string {
  const order: string[] = [];
  const names = new Map<string, string>();
  const types = new Map<string, string>();
  const seniority = new Map<string, number | null>();
  const linesByEmployee = new Map<string, FlightPlanningEmailLine[]>();

  for (const request of requests) {
    const id = request.employeeId;
    if (!linesByEmployee.has(id)) {
      linesByEmployee.set(id, []);
      names.set(id, request.employeeName.trim() || "Colaborador");
      types.set(id, request.employeeType || "PAO");
      seniority.set(id, request.seniorityNumber ?? null);
      order.push(id);
    }
    linesByEmployee.get(id)!.push(...request.lines);
  }

  order.sort((a, b) =>
    compareEmployeesBySeniority(
      {
        type: types.get(a) ?? "PAO",
        seniorityNumber: seniority.get(a),
        name: names.get(a) ?? "",
      },
      {
        type: types.get(b) ?? "PAO",
        seniorityNumber: seniority.get(b),
        name: names.get(b) ?? "",
      },
    ),
  );

  return order
    .map((id) => {
      const body = sortFlightPlanningLines(linesByEmployee.get(id) ?? [])
        .map(
          (line) =>
            `Data: ${formatBrDate(line.date)}\nSolicitação do voo: ${line.description.trim()}`,
        )
        .join("\n\n");
      return `${names.get(id)} solicita:\n${body}`;
    })
    .join("\n\n");
}
