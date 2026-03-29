import { sql } from './lib/db.mjs';
import { verifyToken } from './lib/auth.mjs';
import { corsHeaders, handleCors } from './lib/cors.mjs';

async function handler(event) {
  const corsResponse = handleCors(event);
  if (corsResponse) return corsResponse;

  try {
    const { httpMethod } = event;

    if (httpMethod === 'POST') {
      return await createWalkIn(event);
    }

    return {
      statusCode: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Invalid request' })
    };
  } catch (error) {
    console.error('Walk-in error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: error.message })
    };
  }
}

async function createWalkIn(event) {
  try {
    const authUser = verifyToken(event);

    // Only manager, admin, or inspector can create walk-ins
    if (!['manager', 'admin', 'inspector'].includes(authUser.role)) {
      return {
        statusCode: 403,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Unauthorized' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const { stall_id, market_day_id, vendor_name, vendor_phone } = data;

    if (!stall_id || !market_day_id) {
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({ error: 'Missing stall_id or market_day_id' })
      };
    }

    // Create temporary walk-in tenant if not provided
    let tenantId = null;
    if (vendor_name && vendor_phone) {
      const tenantResult = await sql(
        'INSERT INTO tenants (name, phone, is_walk_in) VALUES ($1, $2, TRUE) RETURNING id',
        [vendor_name, vendor_phone]
      );
      tenantId = tenantResult[0].id;
    }

    // Create booking
    const bookingResult = await sql(
      `INSERT INTO bookings (tenant_id, stall_id, market_day_id, status, booking_date, created_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())
       RETURNING id, tenant_id, stall_id, market_day_id`,
      [tenantId, stall_id, market_day_id, 'approved']
    );

    const booking = bookingResult[0];

    // Get stall number and market day date
    const stallResult = await sql(
      'SELECT s.number, md.date FROM stalls s, market_days md WHERE s.id = $1 AND md.id = $2',
      [stall_id, market_day_id]
    );

    const stall = stallResult[0];

    // Generate QR code: TKT-{date}-{stallNumber}-{seq}
    const dateStr = stall.date.toISOString().split('T')[0].replace(/-/g, '');
    const seq = await getNextTicketSequence(market_day_id);
    const qrCode = `TKT-${dateStr}-${stall.number}-${seq}`;

    // Create ticket
    const ticketResult = await sql(
      `INSERT INTO tickets (booking_id, qr_code, status, created_at)
       VALUES ($1, $2, $3, NOW())
       RETURNING id, qr_code`,
      [booking.id, qrCode, 'active']
    );

    // Create invoice with VAT 7% and +50 walk-in surcharge
    const baseAmount = 100; // Base amount
    const surcharge = 50; // Walk-in surcharge
    const subtotal = baseAmount + surcharge;
    const vat = subtotal * 0.07;
    const total = subtotal + vat;

    const invoiceResult = await sql(
      `INSERT INTO invoices (booking_id, base_amount, vat_rate, vat_amount, total_amount, payment_method, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, total_amount`,
      [booking.id, subtotal, 7, vat, total, 'cash', 'issued']
    );

    // Add audit log
    await sql(
      `INSERT INTO audit_logs (user_id, action, details, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [authUser.id, 'walk_in_created', JSON.stringify({
        booking_id: booking.id,
        stall_id,
        market_day_id,
        vendor_name,
        ticket_id: ticketResult[0].id,
        qr_code: qrCode,
        invoice_id: invoiceResult[0].id
      })]
    );

    return {
      statusCode: 201,
      headers: corsHeaders,
      body: JSON.stringify({
        success: true,
        message: 'Walk-in booking created',
        booking: {
          id: booking.id,
          stall_id: booking.stall_id,
          market_day_id: booking.market_day_id,
          status: 'approved'
        },
        ticket: ticketResult[0],
        invoice: invoiceResult[0]
      })
    };
  } catch (error) {
    console.error('Create walk-in error:', error);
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
