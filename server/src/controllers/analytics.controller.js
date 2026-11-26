import * as analyticsService from '../services/analytics.service.js';
import { ok } from '../utils/respond.js';

export async function overview(req, res) {
  ok(res, await analyticsService.getOverview(req.valid.query));
}
