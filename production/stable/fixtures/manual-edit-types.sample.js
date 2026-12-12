export const PREALLOC_ALLOCATION_TYPES = new Set([
    "ND",
    "FOLGA",
    "FS",
    "FA",
    "FP",
    "FANI",
    "CURSO",
    "CURSO_ONLINE",
    "SIMULADOR",
    "CMA",
    "OUTRO",
    "REUNIAO_ASSUNTOS",
]);
export function manualTypeToPreallocLabel(type) {
    switch (type) {
        case "ND":
            return "ND";
        case "FOLGA":
            return "FOLGA";
        case "FS":
            return "FOLGA SOCIAL";
        case "FA":
            return "FOLGA AGRUPADA";
        default:
            return null;
    }
}
