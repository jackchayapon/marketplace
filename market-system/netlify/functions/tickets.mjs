import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod, queryStringParameters = {} } = event;
    const pathSegments = event.path.split('/').filter(Boolean);
    const functionIndex = pathSegments.indexOf('tickets');
    const action = pathSegments[functionIndex + 1];

    if (httpMethod === 'GET' && !action) {
      return await listTickets(event, queryStringParameters);
    }

    if (httpMethod === 'POST' && action === 'scan') {
      return await scanTicket(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Tickets error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listTickets(event, queryStringParameters) {
  try {
    const authUser = verifyToken(event);
    const { market_day_id } = queryStringParameters;

    let query = `
      SELECT t.id, t.booking_id, t.qr_code, t.status, t.scanned_at, t.created_at,
             b.stall_id, b.tenant_id, b.market_day_id,
             s.number as stall_number, md.date as market_day_date, md.name as market_day_name
      FROM tickets t
      LEFT JOIN bookings b ON t.booking_id = b.id
      LEFT JOIN stalls s ON b.stall_id = s.id
      LEFT JOIN market_days md ON b.market_day_id = md.id
    `;
    const params = [];

    if (authUser.role === 'tenant') {
      // Tenants can only see their own tickets
      query += ' WHERE b.tenant_id = $1';
      params.push(authUser.tenant_id);
    } else if (authUser.role === 'inspector') {
      // Inspectors can see tickets for today
      if (market_day_id) {
        query += ' WHERE b.market_day_id = $1';
        params.push(market_day_id);
      } else {
        // Get today's market day
        query += ' WHERE DATE(md.date) = CURRENT_DATE';
      }
    }

    query += ' ORDER BY t.created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List tickets error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function scanTicket(event) {
  try {
    const authUser = verifyToken(event);

    // Only inspectors can scan tickets
    if (authUser.role !== 'inspector') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { qr_code } = data;

    if (!qr_code) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing qr_code' })
      };
    }

    // Find ticket by QR code
    const ticketResult = await sql(
      `SELECT t.id, t.status, t.booking_id, b.stall_id, b.market_day_id
       FROM tickets t
       LEFT JOIN bookings b ON t.booking_id = b.id
       WHERE t.qr_code = $1`,
      [qr_code]
    );

    if (!ticketResult || ticketResult.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Ticket not found' })
      };
    }

    const ticket = ticketResult[0];

    if (ticket.status === 'scanned') {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Ticket already scanned' })
      };
    }

    if (ticket.status === 'invalidated') {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Ticket has been invalidated' })
      };
    }

    // Update ticket status
    const result = await sql(
      'UPDATE tickets SET status = $1, scanned_at = NOW(), updated_at = NOW() WHERE id = $2 RETURNING id, qr_code, status, scanned_at',
      ['scanned', ticket.id]
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'ticket_scanned', JSON.stringify({ ticket_id: ticket.id, qr_code })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        message: 'Ticket scanned successfully',
        ticket: result[0]
      })
    };
  } catch (error) {
    console.error('Scan ticket error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
