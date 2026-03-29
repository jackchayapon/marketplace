import { sql } from './lib/db.mjs';
import {
  verifyToken,
  hashPassword,
  comparePassword,
  generateToken
} from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod, path, body } = event;

    if (httpMethod === 'POST' && path === '/.netlify/functions/auth') {
      const data = JSON.parse(body || '{}');

      // POST /login
      if (data.action === 'login' || path.includes('login')) {
        return await handleLogin(data);
      }

      // POST /signup
      if (data.action === 'signup' || path.includes('signup')) {
        return await handleSignup(data);
      }

      // POST /me
      if (data.action === 'me' || path.includes('me')) {
        return await handleMe(event);
      }
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Auth error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function handleLogin({ email, password }) {
  try {
    const result = await sql(
      'SELECT id, name, email, role, password_hash, status, tenant_id FROM users WHERE email = $1',
      [email]
    );

    if (!result || result.length === 0) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid email or password' })
      };
    }

    const user = result[0];

    if (user.status !== 'approved') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: `Account status: ${user.status}` })
      };
    }

    const passwordMatch = await comparePassword(password, user.password_hash);

    if (!passwordMatch) {
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Invalid email or password' })
      };
    }

    const token = generateToken(user);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          tenant_id: user.tenant_id
        }
      })
    };
  } catch (error) {
    console.error('Login error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function handleSignup({ name, email, phone, password, shop_name }) {
  try {
    // Check if email exists
    const existing = await sql(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existing && existing.length > 0) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Email already exists' })
      };
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create tenant first
    const tenantResult = await sql(
      'INSERT INTO tenants (name, phone) VALUES ($1, $2) RETURNING id',
      [shop_name, phone]
    );

    const tenantId = tenantResult[0].id;

    // Create user with pending status
    const userResult = await sql(
      `INSERT INTO users (name, email, phone, password_hash, role, status, tenant_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, name, email, role, tenant_id`,
      [name, email, phone, passwordHash, 'tenant', 'pending', tenantId]
    );

    const user = userResult[0];

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES (NULL, $1, $2, NOW())`,
      ['user_signup', JSON.stringify({ user_id: user.id, email, status: 'pending' })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        message: 'Signup successful. Please wait for approval.',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          tenant_id: user.tenant_id
        }
      })
    };
  } catch (error) {
    console.error('Signup error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function handleMe(event) {
  try {
    const user = verifyToken(event);

    const result = await sql(
      'SELECT id, name, email, role, status, tenant_id FROM users WHERE id = $1',
      [user.id]
    );

    if (!result || result.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'User not found' })
      };
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Me error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
