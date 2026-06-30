import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

// Edge function base URL (same project, different path)
export const fnUrl = (name) =>
  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`

// Call an edge function with the current session token
export async function callFn(name, { method = 'POST', body, formData } = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  const headers = {}
  if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`

  const opts = { method, headers }
  if (formData) {
    opts.body = formData
  } else if (body !== undefined) {
    opts.body = JSON.stringify(body)
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(fnUrl(name), opts)
  const data = await res.json().catch(() => null)

  if (!res.ok) {
    const err = new Error(data?.error || `Error ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

// Dynamic pricing formula (matches edge function + original Python logic)
export function calculateDynamicPrice(basePrice, inspectionDate) {
  const today = new Date()
  const inspection = new Date(inspectionDate)
  const daysSince = Math.max(0, Math.floor((today - inspection) / 86400000))
  const multiplier = Math.max(0.3, 1 - daysSince / 365)
  return Math.round(parseFloat(basePrice) * multiplier * 100) / 100
}

// Derive a traffic-light repair status from repair_proofs array
export function computeRepairStatus(proofs, score) {
  if (!proofs || proofs.length === 0) {
    return score != null && Number(score) < 80 ? 'issues' : 'clean'
  }
  if (proofs.some((p) => p.status === 'approved')) return 'verified'
  if (proofs.some((p) => p.status === 'pending'))  return 'pending'
  return score != null && Number(score) < 80 ? 'issues' : 'clean'
}
