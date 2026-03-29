import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'GET') {
      return await listInvoices(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Invoices error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listInvoices(event) {
  try {
    const authUser = verifyToken(event);

    let query = `
      SELECT i.id, i.booking_id, i.base_amount, i.vat_rate, i.vat_amount,
             i.total_amount, i.payment_method, i.status, i.created_at,
             b.tenant_id, b.stall_id, b.market_day_id,
             s.number as stall_number, md.date as market_day_date, md.name as market_day_name,
             t.name as tenant_name, t.phone as tenant_phone
      FROM invoices i
      LEFT JOIN bookings b ON i.booking_id = b.id
      LEFT JOIN stalls s ON b.stall_id = s.id
      LEFT JOIN market_days md ON b.market_day_id = md.id
      LEFT JOIN tenants t ON b.tenant_id = t.id
    `;
    const params = [];

    if (authUser.role === 'tenant') {
      // Tenants can only see their own invoices
      query += ' WHERE b.tenant_id = (SELECT tenant_id FROM users WHERE id = $1)';
      params.push(authUser.id);
    } else if (authUser.role === 'accountor') {
      // Accountors see all invoices
      // No WHERE clause needed
    } else if (authUser.role !== 'admin' && authUser.role !== 'manager') {
      // Other roles cannot access invoices
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    query += ' ORDER BY i.created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List invoices error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
