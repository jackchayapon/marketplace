import { sql } from './lib/db.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod, queryStringParameters = {} } = event;

    if (httpMethod === 'GET') {
      return await listStalls(queryStringParameters);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Stalls error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listStalls(queryStringParameters) {
  try {
    const { zone_id } = queryStringParameters;

    let query = `
      SELECT s.id, s.number, s.zone_id, s.status, s.created_at,
             z.name as zone_name, z.sort_order
      FROM stalls s
      LEFT JOIN zones z ON s.zone_id = z.id
    `;
    const params = [];

    if (zone_id) {
      query += ' WHERE s.zone_id = $1';
      params.push(zone_id);
    }

    query += ' ORDER BY z.sort_order ASC, s.number ASC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List stalls error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
