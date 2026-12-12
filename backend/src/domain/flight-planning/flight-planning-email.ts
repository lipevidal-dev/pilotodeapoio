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
 * Um bloco por colaborador (na ordem em que cada um entrou), com as datas dele em ordem.
 */
export function formatFlightPlanningEmail(requests: FlightPlanningEmailRequest[]): string {
  const order: string[] = [];
  const names = new Map<string, string>();
  const linesByEmployee = new Map<string, FlightPlanningEmailLine[]>();

  const sorted = [...requests].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const request of sorted) {
    const id = request.employeeId;
    if (!linesByEmployee.has(id)) {
      linesByEmployee.set(id, []);
      names.set(id, request.employeeName.trim() || "Colaborador");
      order.push(id);
    }
    linesByEmployee.get(id)!.push(...request.lines);
  }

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
