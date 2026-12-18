(function (root) {
  'use strict';

  function computeReqStats(items) {
    const list = Array.isArray(items) ? items : [];
    const byStatus = { todo: 0, in_progress: 0, done: 0, other: 0 };
    const byPriority = { high: 0, medium: 0, low: 0, other: 0 };
    const byType = { functional: 0, non_functional: 0, other: 0 };

    list.forEach((item) => {
      const r = item || {};
      const status = r.status;
      if (status === 'todo' || status === 'in_progress' || status === 'done') {
        byStatus[status] += 1;
      } else {
        byStatus.other += 1;
      }

      const priority = r.priority;
      if (priority === 'high' || priority === 'medium' || priority === 'low') {
        byPriority[priority] += 1;
      } else {
        byPriority.other += 1;
      }

      const reqType = r.req_type === undefined || r.req_type === null || r.req_type === ''
        ? 'functional'
        : r.req_type;
      if (reqType === 'functional' || reqType === 'non_functional') {
        byType[reqType] += 1;
      } else {
        byType.other += 1;
      }
    });

    const total = list.length;
    const completionPct = total === 0 ? 0 : Math.round((byStatus.done / total) * 100);

    return {
      total,
      byStatus,
      byPriority,
      byType,
      completionPct,
    };
  }

  const api = { computeReqStats };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReqStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
