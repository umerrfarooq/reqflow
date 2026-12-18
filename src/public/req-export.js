(function (root) {
  'use strict';

  function csvCell(value) {
    let str = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@]/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      str = '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function normalizeRow(item) {
    const r = item || {};
    return {
      title: r.title || '',
      description: r.description || '',
      req_type: r.req_type || 'functional',
      priority: r.priority || 'medium',
      status: r.status || 'todo',
      created_at: r.created_at || '',
    };
  }

  function toCsv(items) {
    const list = Array.isArray(items) ? items : [];
    const headers = ['Title', 'Description', 'Type', 'Priority', 'Status', 'Created At'];
    const lines = [headers.map(csvCell).join(',')];
    list.forEach((item) => {
      const r = normalizeRow(item);
      lines.push([
        r.title,
        r.description,
        r.req_type,
        r.priority,
        r.status,
        r.created_at,
      ].map(csvCell).join(','));
    });
    return lines.join('\n');
  }

  function toJson(items) {
    const list = Array.isArray(items) ? items : [];
    return JSON.stringify(list.map(normalizeRow), null, 2);
  }

  const api = { csvCell, toCsv, toJson };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ReqExport = api;
})(typeof window !== 'undefined' ? window : globalThis);
