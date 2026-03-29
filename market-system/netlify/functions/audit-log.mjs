import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'GET') {
      return await listAuditLogs(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Audit log error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listAuditLogs(event) {
  try {
    const authUser = verifyToken(event);

    // Only admins can view audit logs
    if (authUser.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const result = await sql(
      `SELECT id, user_id, action, details, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT 1000`
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List audit logs error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
