import * as settingsService from '../services/settings.service.js';
import { listAuditLogs } from '../services/audit.service.js';
import { sendSuccess } from '../utils/response.js';

export async function get(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Business settings fetched successfully',
      await settingsService.getSettings()
    );
  } catch (e) {
    next(e);
  }
}

export async function update(req, res, next) {
  try {
    const updated = await settingsService.updateSettings(req.body, req.user);
    return sendSuccess(res, 'Business settings updated successfully', updated);
  } catch (e) {
    next(e);
  }
}

export async function listPricing(req, res, next) {
  try {
    return sendSuccess(res, 'Rental pricing rules fetched', await settingsService.listPricingRules());
  } catch (e) {
    next(e);
  }
}

export async function createPricing(req, res, next) {
  try {
    return sendSuccess(res, 'Pricing rule created', await settingsService.createPricingRule(req.body, req.user), 201);
  } catch (e) {
    next(e);
  }
}

export async function updatePricing(req, res, next) {
  try {
    return sendSuccess(res, 'Pricing rule updated', await settingsService.updatePricingRule(req.params.id, req.body, req.user));
  } catch (e) {
    next(e);
  }
}

export async function listWageRates(req, res, next) {
  try {
    return sendSuccess(res, 'Operator wage rates fetched', await settingsService.listOperatorWageRates());
  } catch (e) {
    next(e);
  }
}

export async function createWageRate(req, res, next) {
  try {
    return sendSuccess(res, 'Operator wage rate saved', await settingsService.createOperatorWageRate(req.body, req.user), 201);
  } catch (e) {
    next(e);
  }
}

export async function updateWageRate(req, res, next) {
  try {
    return sendSuccess(res, 'Operator wage rate updated', await settingsService.updateOperatorWageRate(req.params.id, req.body, req.user));
  } catch (e) {
    next(e);
  }
}

export async function depositSummary(req, res, next) {
  try {
    return sendSuccess(res, 'Deposit summary fetched', await settingsService.getDepositSummary());
  } catch (e) {
    next(e);
  }
}

export async function listUsers(req, res, next) {
  try {
    return sendSuccess(res, 'Users fetched', await settingsService.listUsers());
  } catch (e) {
    next(e);
  }
}

export async function createUser(req, res, next) {
  try {
    return sendSuccess(res, 'User created', await settingsService.createUser(req.body, req.user), 201);
  } catch (e) {
    next(e);
  }
}

export async function updateUser(req, res, next) {
  try {
    return sendSuccess(res, 'User updated', await settingsService.updateUser(req.params.id, req.body, req.user));
  } catch (e) {
    next(e);
  }
}

export async function resetPassword(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Password reset successfully',
      await settingsService.resetUserPassword(req.params.id, req.body?.new_password, req.user)
    );
  } catch (e) {
    next(e);
  }
}

export async function auditLogs(req, res, next) {
  try {
    return sendSuccess(res, 'Audit logs fetched', await listAuditLogs(req.query));
  } catch (e) {
    next(e);
  }
}
