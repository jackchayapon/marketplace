import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod, queryStringParameters = {} } = event;
    const pathSegments = event.path.split('/').filter(Boolean);
    const functionIndex = pathSegments.indexOf('users');
    const userId = pathSegments[functionIndex + 1];
    const action = pathSegments[functionIndex + 2];

    // GET /users or /users?status=pending
    if (httpMethod === 'GET' && !userId) {
      return await listUsers(event, queryStringParameters);
    }

    // PUT /users/:id/approve
    if (httpMethod === 'PUT' && userId && action === 'approve') {
      return await approveUser(event, userId);
    }

    // PUT /users/:id/reject
    if (httpMethod === 'PUT' && userId && action === 'reject') {
      return await rejectUser(event, userId);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Users error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listUsers(event, queryStringParameters) {
  try {
    const user = verifyToken(event);

    // Check authorization - only manager and admin
    if (user.role !== 'manager' && user.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const { status } = queryStringParameters;

    let query = 'SELECT id, name, email, phone, role, status, tenant_id, created_at FROM users';
    const params = [];

    if (status) {
      query += ' WHERE status = $1';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List users error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function approveUser(event, userId) {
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

    // Update user status
    await sql(
      'UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2',
      ['approved', userId]
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'user_approved', JSON.stringify({ approved_user_id: userId })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ success: true, message: 'User approved' })
    };
  } catch (error) {
    console.error('Approve user error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function rejectUser(event, userId) {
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

    // Update user status
    await sql(
      'UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2',
      ['rejected', userId]
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'user_rejected', JSON.stringify({ rejected_user_id: userId })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ success: true, message: 'User rejected' })
    };
  } catch (error) {
    console.error('Reject user error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
