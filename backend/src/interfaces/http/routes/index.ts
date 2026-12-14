import type { FastifyInstance } from "fastify";
import { healthController } from "../controllers/health.controller.js";
import {
  createEmployeeController,
  deleteEmployeeController,
  getEmployeeController,
  listEmployeeMonthlyShiftPreferencesController,
  listEmployeesController,
  updateEmployeeController,
} from "../controllers/employee.controller.js";
import {
  createPreAllocationBatchController,
  createPreAllocationController,
  deletePreAllocationController,
  listPreAllocationsController,
} from "../controllers/pre-allocation.controller.js";
import {
  cmaHandlers,
  courseHandlers,
  otherOperationalHandlers,
  simulatorHandlers,
} from "../controllers/labeled-pre-allocation.controller.js";
import {
  createVacationBatchController,
  createVacationController,
  deleteVacationBatchController,
  deleteVacationController,
  listVacationsController,
  updateVacationController,
} from "../controllers/vacation.controller.js";
import {
  createRequestedDayOffBatchController,
  createRequestedDayOffController,
  deleteRequestedDayOffBatchController,
  deleteRequestedDayOffController,
  listRequestedDayOffsController,
  updateRequestedDayOffController,
} from "../controllers/requested-day-off.controller.js";
import {
  createFlightAssignmentBatchController,
  createFlightAssignmentController,
  deleteFlightAssignmentBatchController,
  deleteFlightAssignmentController,
  listFlightAssignmentsController,
  updateFlightAssignmentController,
} from "../controllers/flight-assignment.controller.js";
import {
  debugOperationalCadastrosController,
  listOperationalCadastrosController,
} from "../controllers/operational-cadastro.controller.js";
import {
  clearGeneratedScheduleController,
  generateApaoScheduleController,
  generateFlightsController,
  generateScheduleController,
  getPublishedScheduleController,
  getScheduleMonthController,
  publishScheduleController,
  unpublishScheduleController,
  validateScheduleController,
} from "../controllers/schedule.controller.js";
import {
  manualEditCellController,
  manualEditRangeController,
  manualEditMoveController,
} from "../controllers/manual-schedule-edit.controller.js";
import {
  executedManualEditMoveController,
  executedManualEditRangeController,
  getExecutedScheduleController,
} from "../controllers/executed-schedule.controller.js";
import {
  createShiftController,
  deleteShiftController,
  getShiftController,
  listShiftsController,
  updateShiftController,
} from "../controllers/shift.controller.js";
import {
  createRoleController,
  deleteRoleController,
  getRoleController,
  listRolesController,
  updateRoleController,
} from "../controllers/role.controller.js";
import { loginController, meController, changePasswordController, mfaLoginController, mfaStatusController, mfaSetupController, mfaEnableController, mfaDisableController } from "../controllers/auth.controller.js";
import {
  createPortalRequestController,
  cancelPortalRequestController,
  approvePortalRequestController,
  rejectPortalRequestController,
  listPendingPortalRequestsController,
  listRegisteredApaoPortalFolgasController,
  getPortalProfileController,
  getPortalScheduleController,
  getPortalShiftPreferencesController,
  setPortalShiftPreferenceController,
} from "../controllers/portal.controller.js";
import { getPortalExecutedScheduleController } from "../controllers/executed-schedule.controller.js";
import {
  acceptShiftSwapController,
  approveShiftSwapController,
  cancelShiftSwapController,
  listAdminApprovedShiftSwapsController,
  listAdminShiftSwapsController,
  listMyShiftSwapsController,
  offerSelfShiftSwapController,
  offerShiftSwapController,
  reapplyShiftSwapController,
  rejectShiftSwapByAdminController,
  rejectShiftSwapByTargetController,
} from "../controllers/shift-swap.controller.js";
import {
  getNextMotorConfigController,
  updateNextMotorConfigController,
} from "../controllers/next-motor-config.controller.js";

export async function registerRoutes(app: FastifyInstance) {
  app.get("/health", healthController);

  app.post("/auth/login", loginController);
  app.post("/auth/login/mfa", mfaLoginController);
  app.get("/auth/me", meController);
  app.post("/auth/change-password", changePasswordController);
  app.get("/auth/mfa/status", mfaStatusController);
  app.post("/auth/mfa/setup", mfaSetupController);
  app.post("/auth/mfa/enable", mfaEnableController);
  app.post("/auth/mfa/disable", mfaDisableController);

  app.get("/portal/profile", getPortalProfileController);
  app.get("/portal/shift-preferences/:year", getPortalShiftPreferencesController);
  app.put("/portal/shift-preferences", setPortalShiftPreferenceController);
  app.get("/portal/schedules/:year/:month", getPortalScheduleController);
  app.get("/portal/schedules/:year/:month/executed", getPortalExecutedScheduleController);
  app.get("/portal/requests/pending", listPendingPortalRequestsController);
  app.get("/portal/requests/registered-apao-folgas", listRegisteredApaoPortalFolgasController);
  app.post("/portal/requests", createPortalRequestController);
  app.post("/portal/requests/cancel", cancelPortalRequestController);
  app.post("/portal/requests/approve", approvePortalRequestController);
  app.post("/portal/requests/reject", rejectPortalRequestController);

  app.get("/portal/shift-swaps", listMyShiftSwapsController);
  app.post("/portal/shift-swaps/offer", offerShiftSwapController);
  app.post("/portal/shift-swaps/offer-self", offerSelfShiftSwapController);
  app.post("/portal/shift-swaps/accept", acceptShiftSwapController);
  app.post("/portal/shift-swaps/reject", rejectShiftSwapByTargetController);
  app.post("/portal/shift-swaps/cancel", cancelShiftSwapController);
  app.get("/admin/shift-swaps/pending", listAdminShiftSwapsController);
  app.get("/admin/shift-swaps/approved", listAdminApprovedShiftSwapsController);
  app.post("/admin/shift-swaps/approve", approveShiftSwapController);
  app.post("/admin/shift-swaps/reapply", reapplyShiftSwapController);
  app.post("/admin/shift-swaps/reject", rejectShiftSwapByAdminController);

  app.get("/employees", listEmployeesController);
  app.get("/employees/monthly-shift-preferences/:year/:month", listEmployeeMonthlyShiftPreferencesController);
  app.get("/employees/:id", getEmployeeController);
  app.post("/employees", createEmployeeController);
  app.put("/employees/:id", updateEmployeeController);
  app.delete("/employees/:id", deleteEmployeeController);

  app.get("/shifts", listShiftsController);
  app.get("/shifts/:id", getShiftController);
  app.post("/shifts", createShiftController);
  app.put("/shifts/:id", updateShiftController);
  app.delete("/shifts/:id", deleteShiftController);

  app.get("/roles", listRolesController);
  app.get("/roles/:id", getRoleController);
  app.post("/roles", createRoleController);
  app.put("/roles/:id", updateRoleController);
  app.delete("/roles/:id", deleteRoleController);

  app.get("/vacations", listVacationsController);
  app.post("/vacations/batch", createVacationBatchController);
  app.post("/vacations", createVacationController);
  app.put("/vacations/:id", updateVacationController);
  app.delete("/vacations/batch", deleteVacationBatchController);
  app.delete("/vacations/:id", deleteVacationController);

  app.get("/requested-day-offs", listRequestedDayOffsController);
  app.post("/requested-day-offs/batch", createRequestedDayOffBatchController);
  app.post("/requested-day-offs", createRequestedDayOffController);
  app.put("/requested-day-offs/:id", updateRequestedDayOffController);
  app.delete("/requested-day-offs/batch", deleteRequestedDayOffBatchController);
  app.delete("/requested-day-offs/:id", deleteRequestedDayOffController);

  app.get("/flight-assignments", listFlightAssignmentsController);
  app.post("/flight-assignments/batch", createFlightAssignmentBatchController);
  app.post("/flight-assignments", createFlightAssignmentController);
  app.put("/flight-assignments/:id", updateFlightAssignmentController);
  app.delete("/flight-assignments/batch", deleteFlightAssignmentBatchController);
  app.delete("/flight-assignments/:id", deleteFlightAssignmentController);

  app.get("/preallocations", listPreAllocationsController);
  app.post("/preallocations/batch", createPreAllocationBatchController);
  app.post("/preallocations", createPreAllocationController);
  app.delete("/preallocations/:id", deletePreAllocationController);

  app.get("/simulators", simulatorHandlers.list);
  app.post("/simulators/batch", simulatorHandlers.createBatch);
  app.put("/simulators/:id", simulatorHandlers.update);
  app.delete("/simulators/batch", simulatorHandlers.removeBatch);
  app.delete("/simulators/:id", simulatorHandlers.remove);

  app.get("/courses", courseHandlers.list);
  app.post("/courses/batch", courseHandlers.createBatch);
  app.put("/courses/:id", courseHandlers.update);
  app.delete("/courses/batch", courseHandlers.removeBatch);
  app.delete("/courses/:id", courseHandlers.remove);

  app.get("/cmas", cmaHandlers.list);
  app.post("/cmas/batch", cmaHandlers.createBatch);
  app.put("/cmas/:id", cmaHandlers.update);
  app.delete("/cmas/batch", cmaHandlers.removeBatch);
  app.delete("/cmas/:id", cmaHandlers.remove);

  app.get("/other-operational-allocations", otherOperationalHandlers.list);
  app.post("/other-operational-allocations/batch", otherOperationalHandlers.createBatch);
  app.put("/other-operational-allocations/:id", otherOperationalHandlers.update);
  app.delete("/other-operational-allocations/batch", otherOperationalHandlers.removeBatch);
  app.delete("/other-operational-allocations/:id", otherOperationalHandlers.remove);

  app.get("/config/next-motor", getNextMotorConfigController);
  app.put("/config/next-motor", updateNextMotorConfigController);

  app.patch("/schedules/:id/manual-cell", manualEditCellController);
  app.patch("/schedules/:id/manual-range", manualEditRangeController);
  app.patch("/schedules/:id/manual-move", manualEditMoveController);
  app.patch("/schedules/:id/executed/manual-range", executedManualEditRangeController);
  app.patch("/schedules/:id/executed/manual-move", executedManualEditMoveController);

  app.post("/schedules/validate", validateScheduleController);
  app.post("/schedules/generate", generateScheduleController);
  app.post("/schedules/:id/generate-flights", generateFlightsController);
  app.post("/schedules/:id/generate-apao", generateApaoScheduleController);
  app.get("/schedules/published/:year/:month", getPublishedScheduleController);
  app.post("/schedules/:id/publish", publishScheduleController);
  app.post("/schedules/:id/unpublish", unpublishScheduleController);
  app.delete("/schedules/:id/generated-data", clearGeneratedScheduleController);
  app.get("/schedules/:year/:month", getScheduleMonthController);
  app.get("/schedules/:year/:month/executed", getExecutedScheduleController);
  app.get("/operational-cadastros", listOperationalCadastrosController);
  app.get("/operational-cadastros/debug", debugOperationalCadastrosController);
}
