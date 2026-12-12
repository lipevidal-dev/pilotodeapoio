import { z } from "zod";
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const employeeIdSchema = z.string().uuid();
export const manualAllocationTypeSchema = z.enum([
    "ADM",
    "FCF",
    "T1",
    "T2",
    "T3",
    "T4",
    "T6",
    "T7",
    "T8",
    "T9",
    "T8_BLOCK",
    "ND",
    "FOLGA",
    "FS",
    "FA",
    "FP",
    "FANI",
    "VOO",
    "CURSO",
    "CURSO_ONLINE",
    "SIMULADOR",
    "CMA",
    "OUTRO",
    "REUNIAO_ASSUNTOS",
    "CLEAR",
]);
export const manualCellBodySchema = z.object({
    employeeId: employeeIdSchema,
    date: dateSchema,
    type: manualAllocationTypeSchema,
    mode: z.enum(["set", "clear"]),
    force: z.boolean().optional(),
    notes: z.string().max(500).optional(),
    countsAsShift: z.boolean().optional(),
});
