import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

const REPAIR_STATUS_LABELS = { pending: 'ממתין', approved: 'מאושר', rejected: 'נדחה' }

export default function AdminPage() {
  const [reports, setReports] = useState([])
  const [users, setUsers] = useState([])
  const [repairs, setRepairs] = useState([])
  const [error, setError] = useState('')

  async function loadReports() {
    try {
      setReports(await api.adminReports())
    } catch (e) {
      setError(e.message)
    }
  }

  async function loadUsers() {
    try {
      setUsers(await api.adminUsers())
    } catch (e) {
      setError(e.message)
    }
  }

  async function loadRepairs() {
    try {
      setRepairs(await api.adminRepairs())
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    loadReports()
    loadUsers()
    loadRepairs()
  }, [])

  async function changeStatus(id, status) {
    setError('')
    try {
      await api.adminUpdateReport(id, status)
      await loadReports()
    } catch (e) {
      setError(e.message)
    }
  }

  async function removeReport(id) {
    if (!window.confirm(`למחוק את דוח #${id}? הוא יוסר מהשוק (מחיקה רכה).`)) return
    setError('')
    try {
      await api.deleteReport(id)
      await loadReports()
    } catch (e) {
      setError(e.message)
    }
  }

  async function reviewRepair(id, status) {
    setError('')
    try {
      await api.adminReviewRepair(id, status)
      await loadRepairs()
      await loadReports()
    } catch (e) {
      setError(e.message)
    }
  }

  async function viewRepairFile(id) {
    setError('')
    try {
      const pdf = await api.getRepairFile(id)
      const url = URL.createObjectURL(pdf)
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div>
      <h1>ניהול</h1>
      {error && <p className="error">{error}</p>}

      <h2>דוחות ({reports.length})</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>רכב</th>
            <th>תאריך</th>
            <th>ציון</th>
            <th>סטטוס</th>
            <th>פעולות</th>
          </tr>
        </thead>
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
                  <Link to={`/reports/${r.id}/edit`} className="btn-sm">
                    ערוך
                  </Link>
                  <button type="button" className="btn-link" onClick={() => removeReport(r.id)}>
                    מחק
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>הוכחות תיקון ({repairs.length})</h2>
      {repairs.length === 0 ? (
        <p className="muted">אין הגשות תיקון.</p>
      ) : (
        <table className="report-table">
          <thead>
            <tr>
              <th>#</th>
              <th>דוח</th>
              <th>רישוי</th>
              <th>תיאור</th>
              <th>סטטוס</th>
              <th>פעולות</th>
            </tr>
          </thead>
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
                    <button type="button" className="btn-sm" onClick={() => viewRepairFile(p.id)}>
                      קובץ
                    </button>
                    {p.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => reviewRepair(p.id, 'approved')}>
                          אשר
                        </button>
                        <button type="button" className="btn-link" onClick={() => reviewRepair(p.id, 'rejected')}>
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

      <h2>משתמשים ({users.length})</h2>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th>שם</th>
            <th>אימייל</th>
            <th>תפקיד</th>
            <th>יתרה</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.id}</td>
              <td>{u.full_name}</td>
              <td>{u.email}</td>
              <td>{u.role}</td>
              <td>₪{Number(u.credit_balance).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
