/**
 * Takes a summary apart for display: the sentence that says it all, then the points. Works on
 * half a text too, because it is shown while it is being written. Summaries from before there
 * were points are simply all lead.
 */
export function summaryParts(text) {
  const lead = []
  const points = []
  for (const line of String(text || '').split('\n')) {
    const clean = line.replace(/\*\*/g, '').trim()
    const point = clean.match(/^[-*•]\s*(.*)$/)
    if (point) {
      if (point[1]) points.push(point[1])
    } else if (clean) lead.push(clean)
  }
  return { lead: lead.join(' '), points }
}
