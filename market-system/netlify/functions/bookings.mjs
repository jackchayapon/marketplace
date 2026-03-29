import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;
    const pathSegments = event.path.split('/').filter(Boolean);
    const functionIndex = pathSegments.indexOf('bookings');
    const bookingId = pathSegments[functionIndex + 1];
    const action = pathSegments[functionIndex + 2];

    if (httpMethod === 'GET') {
      return await listBookings(event);
    }

    if (httpMethod === 'POST') {
      return await createBooking(event);
    }

    if (httpMethod === 'PUT' && bookingId && action === 'upload-slip') {
      return await uploadSlip(event, bookingId);
    }

    if (httpMethod === 'PUT' && bookingId && action === 'verify') {
      return await verifyBooking(event, bookingId);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Bookings error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function listBookings(event) {
  try {
    const authUser = verifyToken(event);

    let query = `
      SELECT b.id, b.tenant_id, b.stall_id, b.market_day_id, b.status,
             b.slip_url, b.booking_date, b.created_at,
             s.number as stall_number, md.date as market_day_date, md.name as market_day_name
      FROM bookings b
      LEFT JOIN stalls s ON b.stall_id = s.id
      LEFT JOIN market_days md ON b.market_day_id = md.id
    `;
    const params = [];

    // Tenants can only see their own bookings
    if (authUser.role === 'tenant') {
      query += ' WHERE b.tenant_id = $1';
      params.push(authUser.tenant_id);
    }

    query += ' ORDER BY b.created_at DESC';

    const result = await sql(query, params);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result || [])
    };
  } catch (error) {
    console.error('List bookings error:', error);
    return {
      statusCode: 401,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function createBooking(event) {
  try {
    const authUser = verifyToken(event);

    // Only tenants can create bookings
    if (authUser.role !== 'tenant') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { stall_id, market_day_id } = data;

    if (!stall_id || !market_day_id) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing stall_id or market_day_id' })
      };
    }

    // Check if user has entitlement for this stall
    const entitlement = await sql(
      'SELECT id FROM entitlements WHERE user_id = $1 AND stall_id = $2',
      [authUser.id, stall_id]
    );

    if (!entitlement || entitlement.length === 0) {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'No entitlement for this stall' })
      };
    }

    // Check if booking already exists for this day and stall
    const existing = await sql(
      'SELECT id FROM bookings WHERE tenant_id = $1 AND stall_id = $2 AND market_day_id = $3',
      [authUser.tenant_id, stall_id, market_day_id]
    );

    if (existing && existing.length > 0) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Booking already exists for this date' })
      };
    }

    const result = await sql(
      `INSERT INTO bookings (tenant_id, stall_id, market_day_id, status, booking_date, created_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       RETURNING id, tenant_id, stall_id, market_day_id, status, booking_date, created_at`,
      [authUser.tenant_id, stall_id, market_day_id, 'pending']
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'booking_created', JSON.stringify({ stall_id, market_day_id })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Create booking error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function uploadSlip(event, bookingId) {
  try {
    const authUser = verifyToken(event);

    // Only tenants can upload slips
    if (authUser.role !== 'tenant') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { slip_url } = data;

    if (!slip_url) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing slip_url' })
      };
    }

    const result = await sql(
      'UPDATE bookings SET slip_url = $1, status = $2, updated_at = NOW() WHERE id = $3 RETURNING id, status, slip_url',
      [slip_url, 'slip_uploaded', bookingId]
    );

    if (!result || result.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Booking not found' })
      };
    }

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'slip_uploaded', JSON.stringify({ booking_id: bookingId })]
    );

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(result[0])
    };
  } catch (error) {
    console.error('Upload slip error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function verifyBooking(event, bookingId) {
  try {
    const authUser = verifyToken(event);

    // Only manager and admin can verify
    if (authUser.role !== 'manager' && authUser.role !== 'admin') {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { approved } = data;

    if (typeof approved !== 'boolean') {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing approved boolean' })
      };
    }

    // Get booking details
    const bookingResult = await sql(
      `SELECT b.id, b.tenant_id, b.stall_id, b.market_day_id, s.number as stall_number, md.date as market_day_date
       FROM bookings b
       LEFT JOIN stalls s ON b.stall_id = s.id
       LEFT JOIN market_days md ON b.market_day_id = md.id
       WHERE b.id = $1`,
      [bookingId]
    );

    if (!bookingResult || bookingResult.length === 0) {
      return {
        statusCode: 404,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Booking not found' })
      };
    }

    const booking = bookingResult[0];
    const status = approved ? 'approved' : 'rejected';

    // Update booking status
    await sql(
      'UPDATE bookings SET status = $1, updated_at = NOW() WHERE id = $2',
      [status, bookingId]
    );

    if (approved) {
      // Generate QR code string: TKT-{date}-{stallNumber}-{seq}
      const dateStr = booking.market_day_date.toISOString().split('T')[0].replace(/-/g, '');
      const seq = await getNextTicketSequence(booking.market_day_id);
      const qrCode = `TKT-${dateStr}-${booking.stall_number}-${seq}`;

      // Create ticket
      const ticketResult = await sql(
        `INSERT INTO tickets (booking_id, qr_code, status, created_at)
         VALUES ($1, $2, $3, NOW())
         RETURNING id, qr_code`,
        [bookingId, qrCode, 'active']
      );

      // Create invoice with VAT 7%
      const baseAmount = 100; // Base amount (adjust as needed)
      const vat = baseAmount * 0.07;
      const total = baseAmount + vat;

      const invoiceResult = await sql(
        `INSERT INTO invoices (booking_id, base_amount, vat_rate, vat_amount, total_amount, payment_method, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
         RETURNING id, total_amount`,
        [bookingId, baseAmount, 7, vat, total, 'pending', 'issued']
      );

      // Add audit log
      await sql(
        `INSERT INTO audit_logs (user_id, action, details, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [authUser.id, 'booking_approved', JSON.stringify({
          booking_id: bookingId,
          ticket_id: ticketResult[0].id,
          qr_code: qrCode,
          invoice_id: invoiceResult[0].id
        })]
      );

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          success: true,
          message: 'Booking approved',
          ticket: ticketResult[0],
          invoice: invoiceResult[0]
        })
      };
    } else {
      // Add audit log for rejection
      await sql(
        `INSERT INTO audit_logs (user_id, action, details, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [authUser.id, 'booking_rejected', JSON.stringify({ booking_id: bookingId })]
      );

      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, message: 'Booking rejected' })
      };
    }
  } catch (error) {
    console.error('Verify booking error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function getNextTicketSequence(marketDayId) {
  const result = await sql(
    'SELECT COUNT(*) as count FROM tickets t JOIN bookings b ON t.booking_id = b.id WHERE b.market_day_id = $1',
    [marketDayId]
  );
  return result[0].count + 1;
}

export default handler;
