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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders() })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  const userClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user }, error: authErr } = await userClient.auth.getUser()
  if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

  const { report_id } = await req.json()
  if (!report_id) return json({ error: 'Missing report_id' }, 400)

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)

  const { data: report, error: rErr } = await admin
    .from('inspection_reports')
    .select('id, uploader_id, base_price, inspection_date, status')
    .eq('id', report_id)
    .single()

  if (rErr || !report) return json({ error: 'Report not found' }, 404)
  if (report.status !== 'active') return json({ error: 'Report not available' }, 400)
  if (report.uploader_id === user.id) return json({ error: 'Cannot purchase your own report' }, 400)

  const { data: existing } = await admin
    .from('purchases')
    .select('id')
    .eq('report_id', report_id)
    .eq('buyer_id', user.id)
    .maybeSingle()

  if (existing) return json({ error: 'Already purchased' }, 400)

  const amount_paid     = calculateDynamicPrice(Number(report.base_price), report.inspection_date)
  const uploader_credit = Math.round(amount_paid * 0.7 * 100) / 100

  const { data: purchase, error: pErr } = await admin
    .from('purchases')
    .insert({ report_id, buyer_id: user.id, amount_paid, uploader_credit })
    .select()
    .single()

  if (pErr) return json({ error: pErr.message }, 500)

  // Credit the uploader atomically
  const { error: creditErr } = await admin.rpc('increment_credit', {
    user_id: report.uploader_id,
    amount: uploader_credit,
  })
  if (creditErr) console.error('credit rpc error:', creditErr.message)

  return json(purchase, 201)
})

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  })
}
