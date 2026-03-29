import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod, queryStringParameters = {} } = event;
    const pathSegments = event.path.split('/').filter(Boolean);
    const functionIndex = pathSegments.indexOf('entitlements');
    const entitlementId = pathSegments[functionIndex + 1];

    if (httpMethod === 'GET') {
      return await listEntitlements(queryStringParameters);
    }

    if (httpMethod === 'POST') {
      return await createEntitlement(event);
    }

    if (httpMethod === 'DELETE' && entitlementId) {
      return await deleteEntitlement(event, entitlementId);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Entitlements error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listEntitlements(queryStringParameters) {
  try {
    const { user_id } = queryStringParameters;

    let query = 'SELECT id, user_id, stall_id, created_at FROM entitlements';
    const params = [];

    if (user_id) {
      query += ' WHERE user_id = $1';
      params.push(user_id);
    }

    query += ' ORDER BY created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List entitlements error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function createEntitlement(event) {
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
    const { user_id, stall_id } = data;

    if (!user_id || !stall_id) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing user_id or stall_id' })
      };
    }

    // Check if entitlement already exists
    const existing = await sql(
      'SELECT id FROM entitlements WHERE user_id = $1 AND stall_id = $2',
      [user_id, stall_id]
    );

    if (existing && existing.length > 0) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Entitlement already exists' })
      };
    }

    const result = await sql(
      'INSERT INTO entitlements (user_id, stall_id, created_at) VALUES ($1, $2, NOW()) RETURNING id, user_id, stall_id, created_at',
      [user_id, stall_id]
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'entitlement_granted', JSON.stringify({ user_id, stall_id })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Create entitlement error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function deleteEntitlement(event, entitlementId) {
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

    // Get entitlement details before deletion
    const entitlementResult = await sql(
      'SELECT user_id, stall_id FROM entitlements WHERE id = $1',
      [entitlementId]
    );

    if (!entitlementResult || entitlementResult.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Entitlement not found' })
      };
    }

    await sql('DELETE FROM entitlements WHERE id = $1', [entitlementId]);

    // Add audit log
    const { user_id, stall_id } = entitlementResult[0];
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'entitlement_revoked', JSON.stringify({ user_id, stall_id })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ success: true, message: 'Entitlement deleted' })
    };
  } catch (error) {
    console.error('Delete entitlement error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
