(function () {
  'use strict';

  const projectSource = {
    id: 'aiva-report',
    name: 'AIVA Phase I project report',
    type: 'Project reference',
    text: 'AIVA is a proposed local-first household assistant. It combines a Raspberry Pi 5, ESP32 sensor and actuator nodes, speech and camera input, and a four-legged bionic chassis. Its scheduling module parses task requests into structured data, validates priorities, deadlines and prerequisites, and delegates scheduling to a deterministic solver. Cross-device actions require endpoint permissions. Phase I defines scope and design; deployment performance remains to be evaluated.',
  };
  const reportSlides = [
    ['Project overview', ['A local-first assistant for household and office workflows', 'Voice, sensing and connected devices coordinated through one interface']],
    ['The problem', ['Household tasks are split across voice controls, device apps and reminders', 'Users need to see what an assistant plans to do and approve important actions']],
    ['System architecture', ['Raspberry Pi 5 coordinates interaction and decision-making', 'ESP32 nodes link sensors and actuators', 'Approved complex requests may use an optional cloud route']],
    ['AIVA’s bionic interface', ['The four-legged chassis makes the assistant physically expressive', 'A camera, microphone array and speaker support multimodal interaction']],
    ['Workflow and scheduling', ['Interpret requests as structured tasks', 'Validate deadlines, priorities, prerequisites and available time', 'Use deterministic scheduling and separate reminder times']],
    ['Connected devices', ['Pair authorized phones, computers and compatible appliances', 'Separate permission checks, action execution and outcome verification']],
    ['Validation roadmap', ['Define module behavior and interfaces', 'Build and integrate the prototype', 'Evaluate performance on the target hardware']],
    ['Conclusion and next steps', ['Phase I establishes the system design', 'Validate local performance, device permissions and reliability', 'Review prototype results before wider deployment']],
  ];

  const types = {
    presentation: { label: 'Presentation', formats: ['pptx'], mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
    document: { label: 'Document', formats: ['html', 'txt'], mime: 'text/plain' },
    report: { label: 'Report', formats: ['html', 'txt'], mime: 'text/plain' },
    spreadsheet: { label: 'Spreadsheet', formats: ['csv'], mime: 'text/csv' },
    email: { label: 'Email draft', formats: ['txt'], mime: 'text/plain' },
  };

  const styles = {
    editorial: { label: 'AIVA editorial', paper: 'F4F8F6', ink: '172A29', accent: '15554B', tint: 'DEEEE8' },
    technical: { label: 'Technical brief', paper: 'F2F6FA', ink: '1B3244', accent: '25577A', tint: 'E1EDF4' },
    dark: { label: 'Professional dark', paper: '152B2A', ink: 'E8F7F2', accent: '99DFCE', tint: '233F3B' },
  };

  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const short = (value, limit = 128) => value.length > limit ? `${value.slice(0, limit - 1).trimEnd()}…` : value;

  function kindFor(text) {
    if (/\b(?:presentation|slides?|slide deck|pptx|powerpoint)\b/i.test(text)) return 'presentation';
    if (/\b(?:spreadsheet|csv|excel|data table)\b/i.test(text)) return 'spreadsheet';
    if (/\b(?:e-?mail|message draft)\b/i.test(text)) return 'email';
    if (/\b(?:report|weekly update|status update)\b/i.test(text)) return 'report';
    return 'document';
  }

  function suggestsAiva(text) {
    return /\b(?:create|generate|draft|summari[sz]e|analy[sz]e|prepare|write|compile)\b.*\b(?:presentation|slides?|deck|report|documents?|spreadsheet|data|e-?mail|summary|brief|memo|minutes)\b/i.test(text);
  }

  function usedSources(brief) {
    return brief.sources.filter((source) => typeof source.text === 'string' && source.text.trim());
  }

  function sourceSummary(brief) {
    return usedSources(brief).flatMap((source) => source.text.split(/(?<=[.!?])\s+|\n+/))
      .map((sentence) => sentence.trim()).filter((sentence) => sentence.length > 9);
  }

  function buildOutline(brief) {
    if (brief.kind !== 'presentation') return [brief.title, 'Key points', 'Next actions'];
    if (usedSources(brief).some((source) => source.id === projectSource.id)) {
      return Array.from({ length: brief.slides }, (_, index) => {
        if (index === 0) return brief.title;
        if (index === brief.slides - 1) return reportSlides.at(-1)[0];
        return reportSlides[index]?.[0] === reportSlides.at(-1)[0] || !reportSlides[index]
          ? `Project context · ${index + 1}` : reportSlides[index][0];
      });
    }
    const headings = ['Purpose', 'Context', 'Key findings', 'Supporting details', 'Approach', 'Next steps'];
    return Array.from({ length: brief.slides }, (_, index) => (
      index === 0 ? brief.title : index === brief.slides - 1 ? 'Conclusion' : headings[index - 1] ?? `Source highlights · ${index + 1}`
    ));
  }

  function buildSlides(brief, outline) {
    const sourcePoints = sourceSummary(brief);
    const report = usedSources(brief).some((source) => source.id === projectSource.id);
    const extraPoints = report ? sourceSummary({ ...brief, sources: brief.sources.filter((source) => source.id !== projectSource.id) }) : [];
    return outline.map((title, index) => {
      if (index === 0) {
        return { title, points: [brief.topic, `Prepared for ${brief.audience}`], layout: 'cover', style: brief.style };
      }
      const last = index === outline.length - 1;
      const curated = report ? (last ? reportSlides.at(-1)[1] : reportSlides[index]?.[0] === title ? reportSlides[index][1] : []) : [];
      const stride = Math.max(1, outline.length - 1);
      const extracted = sourcePoints.filter((_, point) => point % stride === index - 1).slice(0, 3);
      const points = curated?.length ? [...curated] : extracted;
      if (last && brief.instructions) points.push(`Brief note: ${brief.instructions}`);
      if (report && extraPoints[index - 1] && points.length < 4) points.push(extraPoints[index - 1]);
      return {
        title, style: brief.style,
        points: (points.length ? points : ['Additional source detail would strengthen this section.']).slice(0, 4).map((point) => short(point)),
        layout: /roadmap|architecture|workflow/.test(title.toLowerCase()) ? 'timeline' : 'points',
      };
    });
  }

  function parseCsv(text) {
    const rows = [];
    let fields = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (char === '"' && (quoted || !value)) {
        if (quoted && text[index + 1] === '"') { value += '"'; index += 1; }
        else quoted = !quoted;
      } else if (!quoted && (char === ',' || char === '\n')) {
        fields.push(value.replace(/\r$/, ''));
        value = '';
        if (char === '\n') { rows.push(fields); fields = []; }
      } else value += char;
    }
    if (value || fields.length) rows.push([...fields, value.replace(/\r$/, '')]);
    return rows.filter((row) => row.some((cell) => cell.trim()));
  }

  function buildContent(brief, outline) {
    if (brief.kind === 'presentation') {
      return { kind: 'presentation', slides: buildSlides(brief, outline) };
    }
    const points = sourceSummary(brief).slice(0, 8).map((point) => short(point, 240));
    if (brief.kind === 'spreadsheet') {
      const csv = usedSources(brief).find((source) => source.type === 'CSV');
      const rows = csv ? parseCsv(csv.text) : [];
      if (rows.length < 2) throw new Error('Attach a CSV with a header and at least one data row, then retry.');
      const columns = Math.max(...rows.map((row) => row.length));
      const dataRows = rows.slice(1);
      const analysis = Array.from({ length: columns }, (_, column) => {
        const values = dataRows.map((row) => row[column]?.trim() ?? '');
        const present = values.filter(Boolean);
        const numeric = present.length && present.every((value) => /^-?\d+(?:\.\d+)?$/.test(value));
        const average = numeric ? present.reduce((sum, value) => sum + Number(value), 0) / present.length : null;
        return [rows[0][column] || `Column ${column + 1}`, String(present.length), String(values.length - present.length),
          average !== null ? average.toLocaleString('en', { maximumFractionDigits: 2, useGrouping: false }) : '—'];
      });
      return { kind: 'spreadsheet', rows: [['Field', 'Filled rows', 'Missing rows', 'Numeric average'], ...analysis], summary: `${dataRows.length} data rows · ${columns} columns` };
    }
    const subject = brief.title.replace(/^draft\s+(?:an?\s+)?e-?mail\s*(?:about)?\s*/i, '') || brief.topic;
    if (brief.kind === 'email') {
      return { kind: 'email', sections: [
        { heading: 'Subject', text: subject },
        { heading: 'Message', text: [`Hello ${brief.audience || 'there'},`, brief.topic, ...points.slice(0, 3), brief.instructions, 'Best,'].filter(Boolean).join('\n\n') },
      ] };
    }
    return { kind: brief.kind, sections: [
      { heading: 'Overview', text: brief.topic },
      { heading: 'Key points', text: points.length ? points.map((point) => `• ${point}`).join('\n') : brief.objective },
      { heading: 'Next actions', text: brief.instructions || 'Review the draft against the task brief and confirm the next action.' },
    ] };
  }

  function revise(content, instruction, target) {
    const result = structuredClone(content);
    const note = short(instruction.trim(), 130);
    if (result.kind === 'presentation') {
      const selection = Number.isInteger(target) ? [result.slides[target]].filter(Boolean) : result.slides;
      for (const slide of selection) {
        let handled = false;
        if (/dark theme|dark style/i.test(note)) { slide.style = 'dark'; handled = true; }
        if (/more visual|timeline|diagram/i.test(note)) { slide.layout = 'timeline'; handled = true; }
        if (/less text|reduce|shorten|concise/i.test(note)) {
          slide.points = slide.points.slice(0, 2).map((point) => short(point, 82));
          handled = true;
        }
        if (/conclusion/i.test(note) && /conclusion|next steps/i.test(slide.title)) {
          slide.points = ['Confirm the project scope and the next milestone', 'Validate decisions and findings before rollout'];
          handled = true;
        }
        if (!handled) slide.note = `Revision note: ${note}`;
      }
    } else if (result.kind === 'spreadsheet') {
      result.summary += ` · Revision note: ${note}`;
    } else {
      if (/less text|reduce|shorten|concise/i.test(note)) {
        for (const section of result.sections) section.text = short(section.text, 180);
      } else result.sections.push({ heading: 'Revision note', text: note });
    }
    return result;
  }

  async function buildFile(version, format = version.format) {
    const content = version.content;
    if (format === 'pptx' && content.kind === 'presentation') {
      if (typeof window.PptxGenJS !== 'function') throw new Error('PowerPoint export is unavailable. Reload the app and retry.');
      const deck = new window.PptxGenJS();
      deck.layout = 'LAYOUT_WIDE';
      deck.title = version.title;
      deck.author = 'AIVA';
      deck.subject = version.outline.join(' · ');
      content.slides.forEach((item, index) => {
        const style = styles[item.style] ?? styles.editorial;
        const slide = deck.addSlide();
        slide.background = { color: style.paper };
        slide.addText('AIVA  /  PROJECT WORKFLOW', { x: .65, y: .42, w: 11.8, h: .32, fontFace: 'Aptos', fontSize: 13, bold: true, color: style.accent, margin: 0 });
        slide.addText(item.title, { x: .65, y: 1.05, w: 12, h: 1.25, fontFace: 'Aptos Display', fontSize: item.layout === 'cover' ? 38 : 32, bold: true, color: style.ink, fit: 'shrink', margin: 0 });
        item.points.forEach((point, i) => {
          if (item.layout === 'timeline') {
            slide.addText(String(i + 1).padStart(2, '0'), { x: .65, y: 2.6 + i * .72, w: .55, h: .55, margin: 0, fontSize: 16, bold: true, color: style.accent });
          }
          slide.addText(point, { x: item.layout === 'timeline' ? 1.35 : .65, y: 2.6 + i * .72, w: item.layout === 'timeline' ? 11.2 : 11.9,
            h: .6, margin: 0, bullet: item.layout === 'points' ? { indent: 18 } : undefined, fontFace: 'Aptos', fontSize: 19, color: style.ink, fit: 'shrink' });
        });
        if (item.note) slide.addText(item.note, { x: .65, y: 6.2, w: 11.8, h: .41, margin: 0, fontSize: 12, italic: true, color: style.accent, fit: 'shrink' });
        slide.addText(`${index + 1} / ${content.slides.length}`, { x: .65, y: 7, w: 12, h: .25, align: 'right', margin: 0, fontSize: 12, color: style.accent });
      });
      return deck.write({ outputType: 'blob', compression: false });
    }
    if (content.kind === 'spreadsheet') {
      const csv = content.rows.map((row) => row.map((value) => {
        const cell = /^\s*[=+\-@\t\r]/.test(value) && !/^-?\d+(?:\.\d+)?$/.test(value) ? `'${value}` : value;
        return `"${cell.replaceAll('"', '""')}"`;
      }).join(',')).join('\r\n');
      return new Blob([csv], { type: 'text/csv;charset=utf-8' });
    }
    if (format === 'html') {
      const sections = content.sections.map((section) => `<section><h2>${escape(section.heading)}</h2><p style="white-space:pre-wrap">${escape(section.text)}</p></section>`).join('');
      return new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(version.title)}</title><main><h1>${escape(version.title)}</h1>${sections}</main></html>`], { type: 'text/html;charset=utf-8' });
    }
    return new Blob([content.sections.map((section) => `${section.heading}\n${section.text}`).join('\n\n')], { type: 'text/plain;charset=utf-8' });
  }

  window.aivaWorkflowFiles = { types, styles, kindFor, suggestsAiva, projectSource, usedSources, buildOutline, buildContent, revise, buildFile };
}());
