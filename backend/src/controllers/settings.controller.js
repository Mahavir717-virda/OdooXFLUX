import * as settingsService from '../services/settings.service.js';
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
    const updated = await settingsService.updateSettings(req.body, req.user?.id);
    return sendSuccess(res, 'Business settings updated successfully', updated);
  } catch (e) {
    next(e);
  }
}
