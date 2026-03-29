import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'GET') {
      return await getCompanyProfile();
    }

    if (httpMethod === 'PUT') {
      return await updateCompanyProfile(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Company error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function getCompanyProfile() {
  try {
    const result = await sql(
      `SELECT id, name, email, phone, address, city, country, logo_url, created_at, updated_at
       FROM company
       LIMIT 1`
    );

    if (!result || result.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Company profile not found' })
      };
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Get company profile error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function updateCompanyProfile(event) {
  try {
    const authUser = verifyToken(event);

    // Only admins can update company profile
    if (authUser.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { name, email, phone, address, city, country, logo_url } = data;

    // Get current company ID (there should be only one)
    const currentResult = await sql(
      'SELECT id FROM company LIMIT 1'
    );

    if (!currentResult || currentResult.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Company profile not found' })
      };
    }

    const companyId = currentResult[0].id;

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (email !== undefined) {
      updates.push(`email = $${paramIndex++}`);
      values.push(email);
    }
    if (phone !== undefined) {
      updates.push(`phone = $${paramIndex++}`);
      values.push(phone);
    }
    if (address !== undefined) {
      updates.push(`address = $${paramIndex++}`);
      values.push(address);
    }
    if (city !== undefined) {
      updates.push(`city = $${paramIndex++}`);
      values.push(city);
    }
    if (country !== undefined) {
      updates.push(`country = $${paramIndex++}`);
      values.push(country);
    }
    if (logo_url !== undefined) {
      updates.push(`logo_url = $${paramIndex++}`);
      values.push(logo_url);
    }

    if (updates.length === 0) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'No fields to update' })
      };
    }

    updates.push(`updated_at = NOW()`);
    values.push(companyId);

    const query = `UPDATE company SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING id, name, email, phone, address, city, country, logo_url, created_at, updated_at`;

    const result = await sql(query, values);

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'company_profile_updated', JSON.stringify(data)]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Update company profile error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

export default handler;
