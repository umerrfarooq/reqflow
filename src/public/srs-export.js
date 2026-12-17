(function (root) {
  'use strict';

  const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };
  const PRIORITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };
  const STATUS_LABELS = { todo: 'To do', in_progress: 'In progress', done: 'Done' };
  const TYPE_LABELS = { functional: 'Functional (FR)', non_functional: 'Non-Functional (NFR)' };

  function slugify(text) {
    return (text || 'srs-document')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'srs-document';
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso) : d.toISOString().slice(0, 10);
  }

  function prepareRequirements(items, opts) {
    const o = opts || {};
    const prios = o.priorities || ['high', 'medium', 'low'];
    const statuses = o.statuses || ['todo', 'in_progress', 'done'];
    const types = o.types || ['functional', 'non_functional'];
    const groupBy = o.groupBy || 'priority';

    const filtered = (items || []).filter((r) => {
      const p = r.priority || 'medium';
      const s = r.status || 'todo';
      const t = r.req_type || 'functional';
      return prios.includes(p) && statuses.includes(s) && types.includes(t);
    });

    const sorted = filtered.slice().sort((a, b) => {
      if (groupBy === 'priority') {
        const pa = PRIORITY_ORDER[a.priority] ?? 9;
        const pb = PRIORITY_ORDER[b.priority] ?? 9;
        if (pa !== pb) return pa - pb;
      } else if (groupBy === 'type') {
        const ta = a.req_type === 'non_functional' ? 1 : 0;
        const tb = b.req_type === 'non_functional' ? 1 : 0;
        if (ta !== tb) return ta - tb;
      } else if (groupBy === 'status') {
        const order = { todo: 0, in_progress: 1, done: 2 };
        const sa = order[a.status] ?? 9;
        const sb = order[b.status] ?? 9;
        if (sa !== sb) return sa - sb;
      } else if (groupBy === 'oldest') {
        return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      }
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    let frCount = 0;
    let nfrCount = 0;
    return sorted.map((r) => {
      const reqType = r.req_type === 'non_functional' ? 'non_functional' : 'functional';
      const reqId = reqType === 'non_functional'
        ? 'NFR-' + String(++nfrCount).padStart(3, '0')
        : 'FR-' + String(++frCount).padStart(3, '0');
      return {
        reqId,
        reqType,
        reqTypeLabel: TYPE_LABELS[reqType],
        reqTypeShort: reqType === 'non_functional' ? 'NFR' : 'FR',
        title: r.title || 'Untitled Requirement',
        description: r.description || '',
        priority: r.priority || 'medium',
        priorityLabel: PRIORITY_LABELS[r.priority] || r.priority || 'Medium',
        status: r.status || 'todo',
        statusLabel: STATUS_LABELS[r.status] || r.status || 'To do',
        createdAt: formatDate(r.created_at),
      };
    });
  }

  function summarizeRequirements(reqs) {
    const summary = {
      total: reqs.length,
      high: 0, medium: 0, low: 0,
      todo: 0, in_progress: 0, done: 0,
      functional: 0, non_functional: 0,
    };
    reqs.forEach((r) => {
      if (summary[r.priority] !== undefined) summary[r.priority] += 1;
      if (summary[r.status] !== undefined) summary[r.status] += 1;
      if (summary[r.reqType] !== undefined) summary[r.reqType] += 1;
    });
    return summary;
  }

  function buildSections(doc) {
    const d = doc || {};
    return [
      {
        title: '1. Introduction',
        items: [
          ['1.1 Purpose', d.purpose],
          ['1.2 Scope', d.scope],
          ['1.3 Definitions, Acronyms & Abbreviations', d.definitions],
          ['1.4 References', d.references],
        ],
      },
      {
        title: '2. Overall Description',
        items: [
          ['2.1 Product Perspective', d.perspective],
          ['2.2 Product Functions', d.functions],
          ['2.3 User Classes & Characteristics', d.userClasses],
          ['2.4 Operating Environment', d.environment],
          ['2.5 Design & Implementation Constraints', d.constraints],
          ['2.6 Assumptions & Dependencies', d.assumptions],
        ],
      },
    ];
  }

  function buildPostSections(doc) {
    const d = doc || {};
    return [
      {
        title: '4. External Interface Requirements',
        items: [
          ['4.1 User Interfaces', d.uiInterfaces],
          ['4.2 Software & API Interfaces', d.apiInterfaces],
          ['4.3 Hardware & Communication Interfaces', d.commInterfaces],
        ],
      },
      {
        title: '5. Non-Functional Requirements',
        items: [
          ['5.1 General Non-Functional Overview', d.nfrNotes],
          ['5.2 Performance Requirements', d.performance],
          ['5.3 Security & Privacy Requirements', d.security],
          ['5.4 Reliability, Maintainability & Quality Attributes', d.quality],
        ],
      },
      {
        title: '6. Use Cases & Verification Criteria',
        items: [
          ['6.1 Use Cases', d.useCases],
          ['6.2 Acceptance Criteria & Verification Notes', d.acceptance],
        ],
      },
    ];
  }

  // ---------- Markdown Export ----------
  function buildSrsMarkdown(doc, items, opts) {
    const d = doc || {};
    const reqs = prepareRequirements(items, opts);
    const sum = summarizeRequirements(reqs);
    const lines = [];

    lines.push('# Software Requirements Specification (SRS)');
    lines.push(`## ${d.projectTitle || 'Untitled Software Project'}`);
    lines.push('');
    lines.push('| Field | Value |');
    lines.push('| --- | --- |');
    lines.push(`| **Version** | ${d.version || '1.0'} |`);
    lines.push(`| **Document Status** | ${d.docStatus || 'Draft'} |`);
    lines.push(`| **Prepared By** | ${d.author || '—'} |`);
    lines.push(`| **Organization** | ${d.organization || '—'} |`);
    lines.push(`| **Date** | ${d.date || formatDate(new Date().toISOString())} |`);
    lines.push('');

    function pushSections(groups) {
      groups.forEach((sec) => {
        lines.push(`## ${sec.title}`);
        lines.push('');
        sec.items.forEach(([heading, body]) => {
          lines.push(`### ${heading}`);
          lines.push((body && body.trim()) || '_Not specified._');
          lines.push('');
        });
      });
    }

    pushSections(buildSections(d));

    lines.push('## 3. System Features & Requirements');
    lines.push('');
    lines.push(
      `**Summary:** ${sum.total} total (${sum.functional} FR, ${sum.non_functional} NFR) — **High:** ${sum.high} | **Medium:** ${sum.medium} | **Low:** ${sum.low} (To do: ${sum.todo}, In progress: ${sum.in_progress}, Done: ${sum.done})`
    );
    lines.push('');

    if (!reqs.length) {
      lines.push('_No requirements match the selected filters._');
      lines.push('');
    } else {
      lines.push('| ID | Type | Requirement | Priority | Status | Created |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      reqs.forEach((r) => {
        const safeTitle = r.title.replace(/\|/g, '\\|');
        lines.push(`| ${r.reqId} | ${r.reqTypeShort} | ${safeTitle} | ${r.priorityLabel} | ${r.statusLabel} | ${r.createdAt || '—'} |`);
      });
      lines.push('');
      reqs.forEach((r) => {
        lines.push(`### ${r.reqId}: ${r.title}`);
        lines.push(`- **Type:** ${r.reqTypeLabel}`);
        lines.push(`- **Priority:** ${r.priorityLabel}`);
        lines.push(`- **Status:** ${r.statusLabel}`);
        if (r.createdAt) lines.push(`- **Created:** ${r.createdAt}`);
        lines.push('');
        lines.push(r.description ? r.description : '_No detailed description provided._');
        lines.push('');
      });
    }

    pushSections(buildPostSections(d));
    return lines.join('\n');
  }

  // ---------- Minimal Pure-JS OOXML (.docx) Generator ----------
  function xmlEscape(str) {
    return String(str || '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function createZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = enc.encode(entry.name);
      const dataBytes = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      parts.push(local, dataBytes);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);

      central.push(cd);
      offset += local.length + dataBytes.length;
    });

    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + cdSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    parts.forEach((p) => { out.set(p, pos); pos += p.length; });
    central.forEach((c) => { out.set(c, pos); pos += c.length; });
    out.set(eocd, pos);
    return out;
  }

  function wParagraph(text, opts) {
    const o = opts || {};
    const pPr = [];
    if (o.style) pPr.push(`<w:pStyle w:val="${o.style}"/>`);
    if (o.spacingBefore || o.spacingAfter) {
      pPr.push(`<w:spacing w:before="${o.spacingBefore || 0}" w:after="${o.spacingAfter || 100}"/>`);
    }
    const rPr = [];
    if (o.bold) rPr.push('<w:b/>');
    if (o.italic) rPr.push('<w:i/>');
    if (o.color) rPr.push(`<w:color w:val="${o.color}"/>`);
    if (o.size) rPr.push(`<w:sz w:val="${o.size}"/><w:szCs w:val="${o.size}"/>`);

    const lines = String(text || '').split(/\r?\n/);
    return lines
      .map((line, i) => {
        const pPrXml = pPr.length ? `<w:pPr>${pPr.join('')}</w:pPr>` : '';
        const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
        const tXml = line ? `<w:t xml:space="preserve">${xmlEscape(line)}</w:t>` : '<w:t/>';
        return `<w:p>${i === 0 ? pPrXml : '<w:pPr><w:spacing w:after="80"/></w:pPr>'}<w:r>${rPrXml}${tXml}</w:r></w:p>`;
      })
      .join('');
  }

  function wTable(headers, rows, widths) {
    const colWidths = widths || headers.map(() => Math.floor(9000 / headers.length));
    const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

    function cell(text, w, opts) {
      const o = opts || {};
      const shd = o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : '';
      return (
        `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shd}` +
        `<w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>` +
        `</w:tcPr>${wParagraph(text, { bold: o.bold, color: o.color, size: o.size || 20, spacingAfter: 0 })}</w:tc>`
      );
    }

    const headRow = `<w:tr>${headers.map((h, i) => cell(h, colWidths[i], { bold: true, fill: '14213D', color: 'FFFFFF' })).join('')}</w:tr>`;
    const bodyRows = rows
      .map((row, rIdx) => {
        const fill = rIdx % 2 === 1 ? 'F7F8FA' : null;
        return `<w:tr>${row.map((val, i) => {
          const isObj = val && typeof val === 'object';
          return cell(isObj ? val.text : val, colWidths[i], {
            fill: (isObj && val.fill) || fill,
            color: isObj ? val.color : undefined,
            bold: isObj ? val.bold : false,
          });
        }).join('')}</w:tr>`;
      })
      .join('');

    return (
      `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>` +
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `<w:left w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `<w:right w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="D9DEE7"/>` +
      `</w:tblBorders></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${headRow}${bodyRows}</w:tbl>`
    );
  }

  function prioHex(prio) {
    if (prio === 'high') return 'B42318';
    if (prio === 'medium') return 'B45309';
    return '475467';
  }

  function buildSrsDocxBytes(doc, items, opts) {
    const d = doc || {};
    const reqs = prepareRequirements(items, opts);
    const sum = summarizeRequirements(reqs);

    const body = [];
    body.push(wParagraph('SOFTWARE REQUIREMENTS SPECIFICATION (SRS)', { size: 22, bold: true, color: '0F766E', spacingAfter: 60 }));
    body.push(wParagraph(d.projectTitle || 'Untitled Software Project', { style: 'Title', spacingAfter: 120 }));
    body.push(
      wTable(
        ['Document Property', 'Value'],
        [
          ['Version', d.version || '1.0'],
          ['Status', d.docStatus || 'Draft'],
          ['Prepared By', d.author || '—'],
          ['Organization', d.organization || '—'],
          ['Date', d.date || formatDate(new Date().toISOString())],
          ['Standard', 'IEEE Std 830 / ISO/IEC/IEEE 29148'],
        ],
        [3000, 6000]
      )
    );
    body.push(wParagraph('', { spacingAfter: 120 }));

    function appendSections(groups) {
      groups.forEach((sec) => {
        body.push(wParagraph(sec.title, { style: 'Heading1', spacingBefore: 220, spacingAfter: 100 }));
        sec.items.forEach(([sub, txt]) => {
          body.push(wParagraph(sub, { style: 'Heading2', spacingBefore: 140, spacingAfter: 60 }));
          body.push(wParagraph((txt && txt.trim()) || 'Not specified.', { size: 21, spacingAfter: 100 }));
        });
      });
    }

    appendSections(buildSections(d));

    body.push(wParagraph('3. System Features & Requirements', { style: 'Heading1', spacingBefore: 220, spacingAfter: 100 }));
    body.push(
      wParagraph(
        `Included Requirements: ${sum.total} (${sum.functional} FR, ${sum.non_functional} NFR) | High: ${sum.high}, Medium: ${sum.medium}, Low: ${sum.low} | To do: ${sum.todo}, In progress: ${sum.in_progress}, Done: ${sum.done}`,
        { bold: true, size: 20, color: '14213D', spacingAfter: 120 }
      )
    );

    if (!reqs.length) {
      body.push(wParagraph('No requirements match the selected priority/status filters.', { italic: true, color: '475467', spacingAfter: 120 }));
    } else {
      body.push(
        wTable(
          ['ID', 'Type', 'Title', 'Priority', 'Status', 'Created'],
          reqs.map((r) => [
            { text: r.reqId, bold: true },
            r.reqTypeShort,
            r.title,
            { text: r.priorityLabel.toUpperCase(), bold: true, color: prioHex(r.priority) },
            r.statusLabel,
            r.createdAt || '—',
          ]),
          [1050, 750, 3500, 1250, 1300, 1150]
        )
      );
      body.push(wParagraph('', { spacingAfter: 120 }));
      reqs.forEach((r) => {
        body.push(wParagraph(`${r.reqId}: ${r.title}`, { style: 'Heading2', spacingBefore: 140, spacingAfter: 40 }));
        body.push(
          wParagraph(`Type: ${r.reqTypeLabel}   |   Priority: ${r.priorityLabel.toUpperCase()}   |   Status: ${r.statusLabel}${r.createdAt ? '   |   Created: ' + r.createdAt : ''}`, {
            bold: true,
            size: 19,
            color: prioHex(r.priority),
            spacingAfter: 60,
          })
        );
        body.push(wParagraph(r.description || 'No detailed description provided.', { size: 21, spacingAfter: 100 }));
      });
    }

    appendSections(buildPostSections(d));

    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';

    const rels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    const docRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="14213D"/><w:sz w:val="22"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:color w:val="14213D"/><w:sz w:val="44"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:color w:val="0F766E"/><w:sz w:val="30"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:color w:val="14213D"/><w:sz w:val="24"/></w:rPr></w:style>' +
      '</w:styles>';

    const documentXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:body>' +
      body.join('') +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>' +
      '</w:body></w:document>';

    return createZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rels },
      { name: 'word/_rels/document.xml.rels', data: docRels },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml },
    ]);
  }

  // ---------- PDF Export (jsPDF with clean print fallback) ----------
  function prioRgb(prio) {
    if (prio === 'high') return [180, 35, 24];
    if (prio === 'medium') return [180, 83, 9];
    return [71, 84, 103];
  }

  function exportSrsPdf(doc, items, opts) {
    if (!root.jspdf || !root.jspdf.jsPDF) {
      if (typeof root.print === 'function') {
        root.print();
        return { usedPrintFallback: true };
      }
      throw new Error('PDF library failed to load.');
    }

    const d = doc || {};
    const reqs = prepareRequirements(items, opts);
    const sum = summarizeRequirements(reqs);

    const pdf = new root.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 48;
    const maxW = pageW - margin * 2;
    let y = 52;

    function ensureSpace(need) {
      if (y + need > pageH - 52) {
        pdf.addPage();
        y = 54;
      }
    }

    function writeWrapped(text, fontSize, color, bold, lineGap) {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal');
      pdf.setFontSize(fontSize);
      pdf.setTextColor(color[0], color[1], color[2]);
      const lines = pdf.splitTextToSize(String(text || ''), maxW);
      const step = lineGap || fontSize * 1.4;
      lines.forEach((line) => {
        ensureSpace(step);
        pdf.text(line, margin, y);
        y += step;
      });
    }

    pdf.setFillColor(15, 118, 110);
    pdf.rect(margin, y, maxW, 4, 'F');
    y += 22;
    writeWrapped('SOFTWARE REQUIREMENTS SPECIFICATION (SRS)', 10, [15, 118, 110], true, 14);
    writeWrapped(d.projectTitle || 'Untitled Software Project', 22, [20, 33, 61], true, 28);
    y += 4;

    const metaRows = [
      ['Version', d.version || '1.0', 'Status', d.docStatus || 'Draft'],
      ['Prepared By', d.author || '—', 'Date', d.date || formatDate(new Date().toISOString())],
      ['Organization', d.organization || '—', 'Standard', 'IEEE 830 / ISO 29148'],
    ];
    pdf.setDrawColor(217, 222, 231);
    pdf.setFillColor(247, 248, 250);
    pdf.roundedRect(margin, y, maxW, metaRows.length * 22 + 12, 4, 4, 'FD');
    let my = y + 18;
    metaRows.forEach(([k1, v1, k2, v2]) => {
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(71, 84, 103);
      pdf.text(k1 + ':', margin + 12, my);
      pdf.setFont('helvetica', 'normal'); pdf.setTextColor(20, 33, 61);
      pdf.text(String(v1).slice(0, 32), margin + 84, my);
      pdf.setFont('helvetica', 'bold'); pdf.setTextColor(71, 84, 103);
      pdf.text(k2 + ':', margin + maxW / 2 + 8, my);
      pdf.setFont('helvetica', 'normal'); pdf.setTextColor(20, 33, 61);
      pdf.text(String(v2).slice(0, 32), margin + maxW / 2 + 68, my);
      my += 22;
    });
    y += metaRows.length * 22 + 28;

    function renderGroups(groups) {
      groups.forEach((sec) => {
        ensureSpace(44);
        writeWrapped(sec.title, 14, [15, 118, 110], true, 20);
        pdf.setDrawColor(217, 222, 231);
        pdf.line(margin, y - 4, margin + maxW, y - 4);
        y += 8;
        sec.items.forEach(([sub, body]) => {
          ensureSpace(34);
          writeWrapped(sub, 11, [20, 33, 61], true, 16);
          writeWrapped((body && body.trim()) || 'Not specified.', 10, [55, 65, 81], false, 14.5);
          y += 8;
        });
      });
    }

    renderGroups(buildSections(d));

    ensureSpace(50);
    writeWrapped('3. System Features & Requirements', 14, [15, 118, 110], true, 20);
    pdf.setDrawColor(217, 222, 231);
    pdf.line(margin, y - 4, margin + maxW, y - 4);
    y += 10;
    writeWrapped(
      `Included: ${sum.total} (${sum.functional} FR, ${sum.non_functional} NFR)  |  High: ${sum.high}  |  Medium: ${sum.medium}  |  Low: ${sum.low}  (To do: ${sum.todo}, In progress: ${sum.in_progress}, Done: ${sum.done})`,
      9.5,
      [20, 33, 61],
      true,
      16
    );
    y += 6;

    if (!reqs.length) {
      writeWrapped('No requirements match the selected filters.', 10, [71, 84, 103], false, 15);
      y += 10;
    } else {
      reqs.forEach((r) => {
        const descLines = pdf.splitTextToSize(r.description || 'No detailed description provided.', maxW - 22);
        const titleLines = pdf.splitTextToSize(`${r.reqId}: ${r.title}`, maxW - 115);
        const boxH = 26 + titleLines.length * 14 + descLines.length * 13.5 + 10;
        ensureSpace(Math.min(boxH + 8, pageH - 110));

        const rgb = prioRgb(r.priority);
        pdf.setDrawColor(217, 222, 231);
        pdf.setFillColor(255, 255, 255);
        pdf.roundedRect(margin, y, maxW, boxH, 4, 4, 'FD');
        pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
        pdf.rect(margin, y, 4, boxH, 'F');

        pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
        pdf.roundedRect(margin + maxW - 74, y + 10, 62, 16, 3, 3, 'F');
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(255, 255, 255);
        pdf.text(r.priorityLabel.toUpperCase(), margin + maxW - 43, y + 21, { align: 'center' });

        let ry = y + 21;
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(20, 33, 61);
        titleLines.forEach((tl) => {
          pdf.text(tl, margin + 14, ry);
          ry += 14;
        });

        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(71, 84, 103);
        pdf.text(`${r.reqTypeShort}   •   Status: ${r.statusLabel}${r.createdAt ? '   •   Created: ' + r.createdAt : ''}`, margin + 14, ry + 2);
        ry += 16;

        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9.5); pdf.setTextColor(55, 65, 81);
        descLines.forEach((dl) => {
          pdf.text(dl, margin + 14, ry);
          ry += 13.5;
        });

        y += boxH + 10;
      });
    }

    renderGroups(buildPostSections(d));

    const totalPages = pdf.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      pdf.setPage(p);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`${d.projectTitle || 'SRS'} — v${d.version || '1.0'}`, margin, pageH - 24);
      pdf.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 24, { align: 'right' });
    }

    const filename = `${slugify(d.projectTitle)}-SRS-v${slugify(d.version || '1.0')}.pdf`;
    pdf.save(filename);
    return { usedPrintFallback: false, filename };
  }

  const api = {
    slugify,
    formatDate,
    prepareRequirements,
    summarizeRequirements,
    buildSections,
    buildPostSections,
    buildSrsMarkdown,
    buildSrsDocxBytes,
    exportSrsPdf,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SRSExport = api;
})(typeof window !== 'undefined' ? window : globalThis);
