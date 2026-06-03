// Colored "traffic-light" badge for a report's repair status.
// "clean" (or unknown) renders nothing.
const REPAIR_META = {
  verified: { cls: 'verified', label: '✓ תוקן ואומת' },
  pending: { cls: 'pending', label: '⏳ תיקון ממתין לאישור' },
  issues: { cls: 'issues', label: '⚠ נמצאו תקלות' },
}

export default function RepairBadge({ status }) {
  const meta = REPAIR_META[status]
  if (!meta) return null
  return <span className={`repair-badge ${meta.cls}`}>{meta.label}</span>
}
