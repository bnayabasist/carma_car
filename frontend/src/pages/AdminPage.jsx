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
    <div>
      <h1>ניהול</h1>
      {error && <p className="error">{error}</p>}

      <h2>דוחות ({reports.length})</h2>
      <table className="report-table">
        <thead><tr><th>#</th><th>רכב (vehicle_id)</th><th>תאריך</th><th>ציון</th><th>סטטוס</th><th>פעולות</th></tr></thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.vehicle_id}</td>
              <td>{r.inspection_date}</td>
              <td>{r.score != null ? `${Number(r.score).toFixed(0)}%` : '—'}</td>
              <td>
                <select value={r.status} onChange={(e) => changeStatus(r.id, e.target.value)}>
                  <option value="active">active</option>
                  <option value="disabled">disabled</option>
                  <option value="pending">pending</option>
                </select>
              </td>
              <td>
                <div className="repair-actions">
                  <Link to={`/reports/${r.id}/edit`} className="btn-sm">ערוך</Link>
                  <button type="button" className="btn-link" onClick={() => removeReport(r.id)}>מחק</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>הוכחות תיקון ({repairs.length})</h2>
      {repairs.length === 0 ? <p className="muted">אין הגשות תיקון.</p> : (
        <table className="report-table">
          <thead><tr><th>#</th><th>דוח</th><th>רישוי</th><th>תיאור</th><th>סטטוס</th><th>פעולות</th></tr></thead>
          <tbody>
            {repairs.map((p) => (
              <tr key={p.id}>
                <td>{p.id}</td>
                <td>#{p.report_id}</td>
                <td>{p.license_plate}</td>
                <td>{p.description || '—'}</td>
                <td>{REPAIR_STATUS_LABELS[p.status] || p.status}</td>
                <td>
                  <div className="repair-actions">
                    <button type="button" className="btn-sm" onClick={() => viewRepairFile(p.file_key)}>קובץ</button>
                    {p.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => reviewRepair(p.id, 'approved')}>אשר</button>
                        <button type="button" className="btn-link" onClick={() => reviewRepair(p.id, 'rejected')}>דחה</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>משתמשים ({users.length})</h2>
      <table className="report-table">
        <thead><tr><th>ID</th><th>שם</th><th>תפקיד</th><th>יתרה</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td style={{ fontSize: '0.75em' }}>{u.id.slice(0, 8)}…</td>
              <td>{u.full_name}</td>
              <td>{u.role}</td>
              <td>₪{Number(u.credit_balance).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
