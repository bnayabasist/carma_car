import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

function calculateDynamicPrice(basePrice: number, inspectionDate: string): number {
  const today = new Date()
  const inspection = new Date(inspectionDate)
  const daysSince = Math.max(0, Math.floor((today.getTime() - inspection.getTime()) / 86400000))
  const multiplier = Math.max(0.3, 1 - daysSince / 365)
  return Math.round(basePrice * multiplier * 100) / 100
}

function computeRepairStatus(proofs: { status: string }[]): string {
  if (proofs.some((p) => p.status === 'approved')) return 'verified'
  if (proofs.some((p) => p.status === 'pending'))  return 'pending'
  return 'clean'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders() })

  const url = new URL(req.url)
  const reportId = parseInt(url.searchParams.get('id') ?? '')
  if (isNaN(reportId)) return json({ error: 'Missing report id' }, 400)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ locked: true }, 200)

  const userClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user } } = await userClient.auth.getUser()

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)

  const { data: report, error } = await admin
    .from('inspection_reports')
    .select('*, vehicles(license_plate, make, model, year), repair_proofs(id, status, description, file_key, created_at, reviewed_at)')
    .eq('id', reportId)
    .single()

  if (error || !report) return json({ error: 'Report not found' }, 404)
  if (report.status === 'disabled') return json({ error: 'Report not found' }, 404)

  const isUploader = user && report.uploader_id === user.id
  const isAdmin    = user
    ? (await admin.from('profiles').select('role').eq('id', user.id).single()).data?.role === 'admin'
    : false

  const hasPurchased = user
    ? !!(await admin.from('purchases').select('id').eq('report_id', reportId).eq('buyer_id', user.id).single()).data
    : false

  const canAccess = isUploader || isAdmin || hasPurchased

  const currentPrice = calculateDynamicPrice(Number(report.base_price), report.inspection_date)
  const repairStatus = computeRepairStatus(report.repair_proofs ?? [])

  if (!canAccess) {
    return json({
      locked: true,
      id: report.id,
      score: report.score,
      current_price: currentPrice,
      repair_status: repairStatus,
    })
  }

  // Generate signed URL for PDF if the report has one
  let pdf_url: string | null = null
  if (report.file_key) {
    const { data: signed } = await admin.storage
      .from('reports')
      .createSignedUrl(report.file_key, 300)
    pdf_url = signed?.signedUrl ?? null
  }

  // Generate signed URLs for repair proof files
  const repairs = await Promise.all(
    (report.repair_proofs ?? [])
      .filter((p: { status: string }) => p.status !== 'rejected')
      .map(async (p: { id: number; status: string; description: string | null; file_key: string; created_at: string; reviewed_at: string | null }) => {
        const { data: s } = await admin.storage.from('repair-proofs').createSignedUrl(p.file_key, 300)
        return { ...p, proof_url: s?.signedUrl ?? null }
      })
  )

  return json({
    id: report.id,
    vehicle_id: report.vehicle_id,
    uploader_id: report.uploader_id,
    inspection_date: report.inspection_date,
    findings: report.findings,
    score: report.score,
    base_price: report.base_price,
    current_price: currentPrice,
    status: report.status,
    has_file: !!report.file_key,
    pdf_url,
    repair_status: repairStatus,
    repairs,
    created_at: report.created_at,
    locked: false,
  })
})

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  })
}
