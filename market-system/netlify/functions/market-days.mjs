import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;
    const pathSegments = event.path.split('/').filter(Boolean);
    const functionIndex = pathSegments.indexOf('market-days');
    const marketDayId = pathSegments[functionIndex + 1];

    if (httpMethod === 'GET') {
      return await listMarketDays();
    }

    if (httpMethod === 'POST') {
      return await createMarketDay(event);
    }

    if (httpMethod === 'PUT' && marketDayId) {
      return await updateMarketDay(event, marketDayId);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Market days error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listMarketDays() {
  try {
    const result = await sql(
      'SELECT id, date, name, status, created_at FROM market_days ORDER BY date DESC'
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List market days error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function createMarketDay(event) {
  try {
    const authUser = verifyToken(event);

    // Check authorization - only manager and admin
    if (authUser.role !== 'manager' && authUser.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { date, name } = data;

    if (!date || !name) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing date or name' })
      };
    }

    const result = await sql(
      `INSERT INTO market_days (date, name, status, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING id, date, name, status, created_at`,
      [date, name, 'open']
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'market_day_created', JSON.stringify({ date, name })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Create market day error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function updateMarketDay(event, marketDayId) {
  try {
    const authUser = verifyToken(event);

    // Check authorization
    if (authUser.role !== 'manager' && authUser.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { status } = data;

    if (!status || !['open', 'closed'].includes(status)) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid status' })
      };
    }

    const result = await sql(
      'UPDATE market_days SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, date, name, status, created_at',
      [status, marketDayId]
    );

    if (!result || result.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Market day not found' })
      };
    }

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'market_day_updated', JSON.stringify({ market_day_id: marketDayId, status })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Update market day error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
