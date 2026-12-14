function compareEmployeesBySeniority(a, b) {
    const typeOrder = (type) => {
        const upper = String(type || "PAO").toUpperCase();
        if (upper === "PAO")
            return 0;
        if (upper === "APAO")
            return 1;
        return 2;
    };
    const byType = typeOrder(a.type) - typeOrder(b.type);
    if (byType !== 0)
        return byType;
    const sa = a.seniorityNumber ?? Number.MAX_SAFE_INTEGER;
    const sb = b.seniorityNumber ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb)
        return sa - sb;
    return a.name.localeCompare(b.name, "pt-BR");
}
function formatBrDate(iso) {
    const [year, month, day] = iso.slice(0, 10).split("-");
    if (!year || !month || !day)
        return iso;
    return `${day}/${month}/${year}`;
}
/** Ordem cronológica das linhas de UM colaborador. Não mistura pessoas. */
export function sortFlightPlanningLines(lines) {
    return [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
}
/**
 * Texto único para colar no e-mail ao setor de planejamento.
 * Um bloco por colaborador, na ordem de senioridade (1 primeiro).
 * Dentro do bloco, as datas daquela pessoa ficam em ordem cronológica.
 */
export function formatFlightPlanningEmail(requests) {
    const order = [];
    const names = new Map();
    const types = new Map();
    const seniority = new Map();
    const linesByEmployee = new Map();
    for (const request of requests) {
        const id = request.employeeId;
        if (!linesByEmployee.has(id)) {
            linesByEmployee.set(id, []);
            names.set(id, request.employeeName.trim() || "Colaborador");
            types.set(id, request.employeeType || "PAO");
            seniority.set(id, request.seniorityNumber ?? null);
            order.push(id);
        }
        linesByEmployee.get(id).push(...request.lines);
    }
    order.sort((a, b) => compareEmployeesBySeniority({
        type: types.get(a) ?? "PAO",
        seniorityNumber: seniority.get(a),
        name: names.get(a) ?? "",
    }, {
        type: types.get(b) ?? "PAO",
        seniorityNumber: seniority.get(b),
        name: names.get(b) ?? "",
    }));
    return order
        .map((id) => {
        const body = sortFlightPlanningLines(linesByEmployee.get(id) ?? [])
            .map((line) => `Data: ${formatBrDate(line.date)}\nSolicitação do voo: ${line.description.trim()}`)
            .join("\n\n");
        return `${names.get(id)} solicita:\n${body}`;
    })
        .join("\n\n");
}
