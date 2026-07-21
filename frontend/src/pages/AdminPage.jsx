import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const REPAIR_STATUS_LABELS = { pending: 'ממתין', approved: 'מאושר', rejected: 'נדחה' }

export default function AdminPage() {
  const [reports, setReports] = useState([])
  const [users, setUsers]     = useState([])
  const [repairs, setRepairs] = useState([])
  const [error, setError]     = useState('')

  async function loadReports() {
    const { data, error: e } = await supabase
      .from('inspection_reports')
      .select('id, vehicle_id, inspection_date, score, status')
      .order('created_at', { ascending: false })
    if (e) setError(e.message); else setReports(data ?? [])
  }

  async function loadUsers() {
    const { data, error: e } = await supabase
      .from('profiles')
      .select('id, full_name, role, credit_balance, email:id')
      .order('id')
    // profiles doesn't store email; join auth is not exposed — show id as reference
    if (e) setError(e.message); else setUsers(data ?? [])
  }

  async function loadRepairs() {
    const { data, error: e } = await supabase
      .from('repair_proofs')
      .select('id, report_id, license_plate, description, status, file_key')
      .order('created_at', { ascending: false })
    if (e) setError(e.message); else setRepairs(data ?? [])
  }

  useEffect(() => { loadReports(); loadUsers(); loadRepairs() }, [])

  async function changeStatus(id, status) {
    setError('')
    const { error: e } = await supabase.from('inspection_reports').update({ status }).eq('id', id)
    if (e) setError(e.message); else loadReports()
  }

  async function removeReport(id) {
    if (!window.confirm(`למחוק את דוח #${id}?`)) return
    setError('')
    const { error: e } = await supabase.from('inspection_reports').update({ status: 'disabled' }).eq('id', id)
    if (e) setError(e.message); else loadReports()
  }

  async function reviewRepair(id, status) {
    setError('')
    const { error: e } = await supabase
      .from('repair_proofs')
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq('id', id)
    if (e) setError(e.message); else { loadRepairs(); loadReports() }
  }

  async function viewRepairFile(fileKey) {
    setError('')
    const { data, error: e } = await supabase.storage.from('repair-proofs').createSignedUrl(fileKey, 300)
    if (e || !data?.signedUrl) { setError('לא ניתן לפתוח את הקובץ.'); return }
    window.open(data.signedUrl, '_blank')
  }

  return (
    <div className="fade-in">
      <h1>
        <span className="material-symbols-outlined" style={{ fontSize: 28, marginLeft: 8, verticalAlign: 'middle', color: 'var(--primary)' }}>admin_panel_settings</span>
        לוח בקרה — ניהול
      </h1>
      {error && <p className="error"><span className="material-symbols-outlined" style={{ fontSize: 18 }}>error</span>{error}</p>}

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 32 }}>
        <StatCard icon="description" label="דוחות" value={reports.length} color="var(--primary)" />
        <StatCard icon="build" label="הוכחות תיקון" value={repairs.length} color="var(--secondary)" />
        <StatCard icon="group" label="משתמשים" value={users.length} color="var(--info)" />
      </div>

      <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--primary)' }}>description</span>
        דוחות ({reports.length})
      </h2>
      <table className="report-table">
        <thead><tr><th>#</th><th>רכב (vehicle_id)</th><th>תאריך</th><th>ציון</th><th>סטטוס</th><th>פעולות</th></tr></thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td style={{ fontWeight: 600 }}>{r.id}</td>
              <td>{r.vehicle_id}</td>
              <td>{r.inspection_date}</td>
              <td>{r.score != null ? `${Number(r.score).toFixed(0)}%` : '—'}</td>
              <td>
                <select value={r.status} onChange={(e) => changeStatus(r.id, e.target.value)} style={{ width: 'auto', padding: '6px 10px', fontSize: 13 }}>
                  <option value="active">active</option>
                  <option value="disabled">disabled</option>
                  <option value="pending">pending</option>
                </select>
              </td>
              <td>
                <div className="repair-actions">
                  <Link to={`/reports/${r.id}/edit`} className="btn-sm" style={{ fontSize: 12 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>edit</span>
                    ערוך
                  </Link>
                  <button type="button" className="btn-link" onClick={() => removeReport(r.id)} style={{ fontSize: 12 }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 14 }}>delete</span>
                    מחק
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--primary)' }}>build</span>
        הוכחות תיקון ({repairs.length})
      </h2>
      {repairs.length === 0 ? <p className="muted">אין הגשות תיקון.</p> : (
        <table className="report-table">
          <thead><tr><th>#</th><th>דוח</th><th>רישוי</th><th>תיאור</th><th>סטטוס</th><th>פעולות</th></tr></thead>
          <tbody>
            {repairs.map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>{p.id}</td>
                <td>#{p.report_id}</td>
                <td>{p.license_plate}</td>
                <td>{p.description || '—'}</td>
                <td>
                  <span className={`status-badge ${p.status === 'approved' ? 'active' : p.status === 'rejected' ? 'disabled' : 'pending'}`}>
                    {REPAIR_STATUS_LABELS[p.status] || p.status}
                  </span>
                </td>
                <td>
                  <div className="repair-actions">
                    <button type="button" className="btn-sm" onClick={() => viewRepairFile(p.file_key)} style={{ fontSize: 12 }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }}>attach_file</span>
                      קובץ
                    </button>
                    {p.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => reviewRepair(p.id, 'approved')} style={{ fontSize: 12, padding: '6px 14px', background: 'var(--success)' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>check</span>
                          אשר
                        </button>
                        <button type="button" className="btn-link" onClick={() => reviewRepair(p.id, 'rejected')} style={{ fontSize: 12, color: 'var(--error)' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>close</span>
                          דחה
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 22, color: 'var(--primary)' }}>group</span>
        משתמשים ({users.length})
      </h2>
      <table className="report-table">
        <thead><tr><th>ID</th><th>שם</th><th>תפקיד</th><th>יתרה</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td style={{ fontSize: '0.75em', color: 'var(--neutral-400)' }}>{u.id.slice(0, 8)}…</td>
              <td style={{ fontWeight: 600 }}>{u.full_name}</td>
              <td>
                <span className={`status-badge ${u.role === 'admin' ? 'active' : ''}`} style={{ background: u.role === 'admin' ? '#E8F5E9' : 'var(--neutral-100)' }}>
                  {u.role}
                </span>
              </td>
              <td style={{ fontWeight: 700, color: 'var(--secondary-dark)' }}>₪{Number(u.credit_balance).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function StatCard({ icon, label, value, color }) {
  return (
    <div style={{
      background: 'var(--white)',
      borderRadius: 'var(--radius-xl)',
      padding: '20px 24px',
      boxShadow: 'var(--shadow-soft)',
      border: '1px solid var(--neutral-100)',
      display: 'flex',
      alignItems: 'center',
      gap: 16,
    }}>
      <div style={{
        width: 48, height: 48, borderRadius: 'var(--radius-lg)',
        background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}>
        <span className="material-symbols-outlined" style={{ color, fontSize: 24 }}>{icon}</span>
      </div>
      <div>
        <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--neutral-900)', fontFamily: "'Plus Jakarta Sans'" }}>{value}</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>{label}</div>
      </div>
    </div>
  )
}
