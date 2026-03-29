import { sql } from './lib/db.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'GET') {
      return await listZones();
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Zones error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listZones() {
  try {
    const result = await sql(
      'SELECT id, name, description, sort_order FROM zones ORDER BY sort_order ASC'
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List zones error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
