const LABELS = {
  verified: '🟢 מאומת',
  pending: '🟡 ממתין',
  issues: '🔴 ליקויים',
  clean: '—',
}

const ICONS = {
  verified: 'verified',
  pending: 'schedule',
  issues: 'error',
}

export default function RepairBadge({ status }) {
  if (!status || status === 'clean') return <span className="muted">—</span>
  const icon = ICONS[status]
  return (
    <span className={`repair-badge ${status}`}>
      {icon && (
        <span
          className="material-symbols-outlined"
          style={{ fontSize: 16, fontVariationSettings: "'FILL' 1" }}
        >
          {icon}
        </span>
      )}
      {LABELS[status] || status}
    </span>
  )
}
