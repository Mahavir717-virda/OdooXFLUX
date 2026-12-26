import * as r from '../services/report.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

export async function dashboard(req, res, next) {
  try {
    const q = req.query;
    if ((q.from_date && !q.to_date) || (!q.from_date && q.to_date))
      return sendError(res, 'Provide both from_date and to_date when filtering a season.', 400);
    return sendSuccess(
      res,
      'Owner dashboard report fetched successfully',
      await r.dashboard(q)
    );
  } catch (e) {
    next(e);
  }
}
