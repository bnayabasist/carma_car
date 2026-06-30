import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const MAJOR_ISSUES = [
  'engine failure','transmission failure','brake failure','frame damage',
  'flood damage','fire damage','airbag deployed','structural damage',
  'major accident','total loss',
]
const MINOR_ISSUES = [
  'rust','corrosion','oil leak','coolant leak','crack','worn','damage',
  'scratch','dent','misfire','vibration','noise','leak','broken','faulty',
  'failed','warning light','check engine',
]

function calculateScore(findings: string): number {
  const text = findings.toLowerCase()
  let score = 100
  for (const issue of MAJOR_ISSUES) if (text.includes(issue)) score -= 20
  for (const issue of MINOR_ISSUES) if (text.includes(issue)) score -= 7
  return Math.max(0, Math.min(100, score))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders() })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Unauthorized' }, 401)

  // Verify the JWT
  const userClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user }, error: authErr } = await userClient.auth.getUser()
  if (authErr || !user) return json({ error: 'Unauthorized' }, 401)

  const form = await req.formData()
  const license_plate  = (form.get('license_plate') as string)?.trim().toUpperCase()
  const inspection_date = form.get('inspection_date') as string
  const findings        = form.get('findings') as string
  const base_price      = parseFloat(form.get('base_price') as string)
  const make            = form.get('make') as string | null
  const model           = form.get('model') as string | null
  const year            = form.get('year') ? parseInt(form.get('year') as string) : null
  const file            = form.get('file') as File | null

  if (!license_plate || !inspection_date || !findings || isNaN(base_price)) {
    return json({ error: 'Missing required fields' }, 400)
  }

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)

  // Upsert vehicle
  const { data: vehicle, error: vErr } = await admin
    .from('vehicles')
    .upsert({ license_plate, make: make || null, model: model || null, year: year || null },
             { onConflict: 'license_plate', ignoreDuplicates: false })
    .select('id')
    .single()

  if (vErr) return json({ error: vErr.message }, 500)

  // Upload PDF if provided
  let file_key: string | null = null
  if (file) {
    const ext = 'pdf'
    file_key = `${crypto.randomUUID()}.${ext}`
    const bytes = await file.arrayBuffer()
    const { error: uploadErr } = await admin.storage
      .from('reports')
      .upload(file_key, bytes, { contentType: 'application/pdf' })
    if (uploadErr) return json({ error: uploadErr.message }, 500)
  }

  const score = calculateScore(findings)

  const { data: report, error: rErr } = await admin
    .from('inspection_reports')
    .insert({
      vehicle_id: vehicle.id,
      uploader_id: user.id,
      inspection_date,
      findings,
      score,
      base_price,
      file_key,
      status: 'active',
    })
    .select('*, vehicles(license_plate, make, model, year)')
    .single()

  if (rErr) return json({ error: rErr.message }, 500)

  return json({ ...report, has_file: !!file_key }, 201)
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
