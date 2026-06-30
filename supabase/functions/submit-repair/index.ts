import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

async function hashNationalId(nationalId: string): Promise<string> {
  const encoder = new TextEncoder()
  // Use a fixed app-level salt — the goal is one-way storage, not password security
  const data = encoder.encode('carma-salt:' + nationalId.trim())
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('')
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

  const form = await req.formData()
  const report_id    = parseInt(form.get('report_id') as string)
  const license_plate = (form.get('license_plate') as string)?.trim().toUpperCase()
  const national_id  = (form.get('national_id') as string)?.trim()
  const description  = form.get('description') as string | null
  const file         = form.get('file') as File | null

  if (isNaN(report_id) || !license_plate || !national_id || !file) {
    return json({ error: 'Missing required fields' }, 400)
  }

  const admin = createClient(SUPABASE_URL, SERVICE_KEY)

  const { data: report, error: rErr } = await admin
    .from('inspection_reports')
    .select('id, status, vehicles(license_plate)')
    .eq('id', report_id)
    .single()

  if (rErr || !report) return json({ error: 'Report not found' }, 404)
  if (report.status !== 'active') return json({ error: 'Report not active' }, 400)

  const vehicle = report.vehicles as { license_plate: string }
  if (vehicle.license_plate !== license_plate) {
    return json({ error: 'License plate does not match this report' }, 400)
  }

  const file_key = `${crypto.randomUUID()}.pdf`
  const bytes = await file.arrayBuffer()
  const { error: uploadErr } = await admin.storage
    .from('repair-proofs')
    .upload(file_key, bytes, { contentType: 'application/pdf' })

  if (uploadErr) return json({ error: uploadErr.message }, 500)

  const owner_id_hash = await hashNationalId(national_id)

  const { data: proof, error: pErr } = await admin
    .from('repair_proofs')
    .insert({
      report_id,
      submitter_id: user.id,
      owner_id_hash,
      license_plate,
      file_key,
      description: description || null,
      status: 'pending',
    })
    .select()
    .single()

  if (pErr) return json({ error: pErr.message }, 500)

  return json(proof, 201)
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
