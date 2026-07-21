import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import { useAuth } from './auth.jsx'
import SearchPage from './pages/SearchPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ReportPage from './pages/ReportPage.jsx'
import UploadPage from './pages/UploadPage.jsx'
import EditReportPage from './pages/EditReportPage.jsx'
import MyReportsPage from './pages/MyReportsPage.jsx'
import OwnerRepairPage from './pages/OwnerRepairPage.jsx'
import PurchasesPage from './pages/PurchasesPage.jsx'
import AdminPage from './pages/AdminPage.jsx'

function Protected({ children, admin = false }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <p className="muted" style={{ textAlign: 'center', padding: 48 }}>
      <span className="material-symbols-outlined" style={{ fontSize: 32, display: 'block', marginBottom: 8 }}>progress_activity</span>
      טוען…
    </p>
  )
  if (!user) return <Navigate to="/login" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

// Auth pages (Login/Register) use full-screen split layout — no Navbar
const AUTH_PATHS = ['/login', '/register']

export default function App() {
  const location = useLocation()
  const isAuthPage = AUTH_PATHS.includes(location.pathname)

  if (isAuthPage) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Routes>
    )
  }

  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/reports/:id" element={<Protected><ReportPage /></Protected>} />
          <Route path="/reports/:id/edit" element={<Protected><EditReportPage /></Protected>} />
          <Route path="/upload" element={<Protected><UploadPage /></Protected>} />
          <Route path="/my-reports" element={<Protected><MyReportsPage /></Protected>} />
          <Route path="/owner" element={<Protected><OwnerRepairPage /></Protected>} />
          <Route path="/purchases" element={<Protected><PurchasesPage /></Protected>} />
          <Route path="/admin" element={<Protected admin><AdminPage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
