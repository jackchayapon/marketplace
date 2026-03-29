import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'GET') {
      return await listReferrals(event);
    }

    if (httpMethod === 'POST') {
      return await createReferral(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Referrals error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listReferrals(event) {
  try {
    const authUser = verifyToken(event);

    let query = `
      SELECT id, ref_name, ref_phone, note, status, submitted_by, created_at
      FROM referrals
    `;
    const params = [];

    if (authUser.role === 'p2p') {
      // P2P users can only see their own referrals
      query += ' WHERE submitted_by = $1';
      params.push(authUser.id);
    } else if (authUser.role !== 'admin' && authUser.role !== 'manager') {
      // Only P2P, admin, and manager can see referrals
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    query += ' ORDER BY created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List referrals error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function createReferral(event) {
  try {
    const authUser = verifyToken(event);

    // Only P2P users can create referrals
    if (authUser.role !== 'p2p') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { ref_name, ref_phone, note } = data;

    if (!ref_name || !ref_phone) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing ref_name or ref_phone' })
      };
    }

    const result = await sql(
      `INSERT INTO referrals (ref_name, ref_phone, note, status, submitted_by, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id, ref_name, ref_phone, note, status, submitted_by, created_at`,
      [ref_name, ref_phone, note || null, 'pending', authUser.id]
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'referral_created', JSON.stringify({ ref_name, ref_phone })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Create referral error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
