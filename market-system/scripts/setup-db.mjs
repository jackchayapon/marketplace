import { neon } from '@neondatabase/serverless';
import bcryptjs from 'bcryptjs';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('Error: DATABASE_URL environment variable is not set');
  process.exit(1);
}

const sql = neon(databaseUrl);

async function setupDatabase() {
  try {
    console.log('Starting database setup...');

    // Create ENUM types
    console.log('Creating ENUM types...');

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
          CREATE TYPE user_role AS ENUM ('tenant', 'manager', 'admin', 'accountor', 'p2p', 'inspector');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
          CREATE TYPE user_status AS ENUM ('pending', 'approved', 'rejected');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stall_status') THEN
          CREATE TYPE stall_status AS ENUM ('available', 'inactive');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'market_day_status') THEN
          CREATE TYPE market_day_status AS ENUM ('upcoming', 'open', 'closed');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'booking_status') THEN
          CREATE TYPE booking_status AS ENUM ('pending_payment', 'slip_uploaded', 'paid', 'rejected');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method') THEN
          CREATE TYPE payment_method AS ENUM ('slip', 'cash');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'slip_status') THEN
          CREATE TYPE slip_status AS ENUM ('pending', 'approved', 'rejected');
        END IF;
      END $$;
    `;

    await sql`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'referral_status') THEN
          CREATE TYPE referral_status AS ENUM ('pending', 'approved', 'rejected');
        END IF;
      END $$;
    `;

    // Create tables
    console.log('Creating tables...');

    // Users table
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        phone VARCHAR(20),
        password_hash VARCHAR(255),
        role user_role NOT NULL DEFAULT 'tenant',
        status user_status NOT NULL DEFAULT 'pending',
        shop_name VARCHAR(255),
        mfa_enabled BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Zones table
    await sql`
      CREATE TABLE IF NOT EXISTS zones (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        floor VARCHAR(50),
        price_per_day NUMERIC(10, 2) NOT NULL,
        color VARCHAR(7),
        sort_order INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Stalls table
    await sql`
      CREATE TABLE IF NOT EXISTS stalls (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        zone_id UUID NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
        stall_number VARCHAR(50) UNIQUE NOT NULL,
        price_per_day NUMERIC(10, 2) NOT NULL,
        x NUMERIC(10, 2),
        y NUMERIC(10, 2),
        width NUMERIC(10, 2),
        height NUMERIC(10, 2),
        status stall_status DEFAULT 'available',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Entitlements table
    await sql`
      CREATE TABLE IF NOT EXISTS entitlements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stall_id UUID NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
        granted_by UUID REFERENCES users(id),
        granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, stall_id)
      );
    `;

    // Market Days table
    await sql`
      CREATE TABLE IF NOT EXISTS market_days (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        date DATE UNIQUE NOT NULL,
        name VARCHAR(255),
        status market_day_status DEFAULT 'upcoming',
        created_by UUID REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Bookings table
    await sql`
      CREATE TABLE IF NOT EXISTS bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID REFERENCES users(id),
        stall_id UUID NOT NULL REFERENCES stalls(id),
        market_day_id UUID NOT NULL REFERENCES market_days(id),
        status booking_status DEFAULT 'pending_payment',
        payment_method payment_method,
        slip_url TEXT,
        slip_status slip_status,
        amount NUMERIC(10, 2),
        surcharge NUMERIC(10, 2) DEFAULT 0,
        total NUMERIC(10, 2),
        tenant_name VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Tickets table
    await sql`
      CREATE TABLE IF NOT EXISTS tickets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        tenant_id UUID REFERENCES users(id),
        stall_id UUID NOT NULL REFERENCES stalls(id),
        market_day_id UUID NOT NULL REFERENCES market_days(id),
        qr_code VARCHAR(255) UNIQUE NOT NULL,
        scanned BOOLEAN DEFAULT false,
        scanned_at TIMESTAMP,
        issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Invoices table
    await sql`
      CREATE TABLE IF NOT EXISTS invoices (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID REFERENCES bookings(id),
        tenant_id UUID REFERENCES users(id),
        invoice_no VARCHAR(255) UNIQUE NOT NULL,
        amount NUMERIC(10, 2),
        vat NUMERIC(10, 2),
        total NUMERIC(10, 2),
        issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        items JSONB
      );
    `;

    // Referrals table
    await sql`
      CREATE TABLE IF NOT EXISTS referrals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        submitted_by UUID NOT NULL REFERENCES users(id),
        ref_name VARCHAR(255) NOT NULL,
        ref_phone VARCHAR(20),
        note TEXT,
        status referral_status DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Audit Log table
    await sql`
      CREATE TABLE IF NOT EXISTS audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        action VARCHAR(255) NOT NULL,
        target VARCHAR(255),
        performed_by UUID REFERENCES users(id),
        details JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Company Profile table
    await sql`
      CREATE TABLE IF NOT EXISTS company_profile (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255),
        full_name VARCHAR(255),
        branch VARCHAR(255),
        address TEXT,
        tax_id VARCHAR(50),
        phone VARCHAR(20),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // Create indexes
    console.log('Creating indexes...');
    await sql`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_stalls_zone_id ON stalls(zone_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_stalls_status ON stalls(status);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_entitlements_user_id ON entitlements(user_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_entitlements_stall_id ON entitlements(stall_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_market_days_date ON market_days(date);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_bookings_tenant_id ON bookings(tenant_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_bookings_stall_id ON bookings(stall_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_bookings_market_day_id ON bookings(market_day_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tickets_booking_id ON tickets(booking_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tickets_qr_code ON tickets(qr_code);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_invoices_booking_id ON invoices(booking_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_invoices_tenant_id ON invoices(tenant_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_performed_by ON audit_log(performed_by);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log(created_at);`;

    // Seed data
    console.log('Seeding initial data...');

    // Hash passwords
    const adminPasswordHash = await bcryptjs.hash('admin1234', 10);
    const managerPasswordHash = await bcryptjs.hash('manager1234', 10);

    // Create admin user
    const adminResult = await sql`
      INSERT INTO users (name, email, password_hash, role, status)
      VALUES ('Admin User', 'admin@bups.com', ${adminPasswordHash}, 'admin', 'approved')
      ON CONFLICT (email) DO NOTHING
      RETURNING id;
    `;

    // Create manager user
    const managerResult = await sql`
      INSERT INTO users (name, email, password_hash, role, status)
      VALUES ('Manager User', 'manager@bups.com', ${managerPasswordHash}, 'manager', 'approved')
      ON CONFLICT (email) DO NOTHING
      RETURNING id;
    `;

    // Create zones
    const zoneData = [
      { name: 'โซนอาหาร', floor: '1', price: 350, color: '#FF6B6B', sort_order: 1 },
      { name: 'โซนแฟชั่น', floor: '1', price: 400, color: '#4ECDC4', sort_order: 2 },
      { name: 'โซนของใช้', floor: '1', price: 300, color: '#95E1D3', sort_order: 3 },
      { name: 'โซนเครื่องดื่ม', floor: '1', price: 250, color: '#FFD93D', sort_order: 4 }
    ];

    const zoneIds = [];
    for (const zone of zoneData) {
      const zoneResult = await sql`
        INSERT INTO zones (name, floor, price_per_day, color, sort_order)
        VALUES (${zone.name}, ${zone.floor}, ${zone.price}, ${zone.color}, ${zone.sort_order})
        ON CONFLICT DO NOTHING
        RETURNING id;
      `;
      if (zoneResult.length > 0) {
        zoneIds.push(zoneResult[0].id);
      }
    }

    // If zones already exist, fetch them
    if (zoneIds.length === 0) {
      const existingZones = await sql`SELECT id FROM zones ORDER BY sort_order;`;
      zoneIds.push(...existingZones.map(z => z.id));
    }

    // Create stalls for each zone
    let stallCounter = 1;
    for (let zoneIndex = 0; zoneIndex < zoneIds.length; zoneIndex++) {
      const zoneId = zoneIds[zoneIndex];
      const zone = zoneData[zoneIndex];

      for (let i = 1; i <= 8; i++) {
        const stallNumber = `${zone.name.replace(/โซน/g, '').trim().substring(0, 2)}-${String(i).padStart(2, '0')}`;

        // Canvas layout: 4 columns x 2 rows
        const col = (i - 1) % 4;
        const row = Math.floor((i - 1) / 4);
        const x = col * 150;
        const y = row * 150;
        const width = 140;
        const height = 140;

        await sql`
          INSERT INTO stalls (zone_id, stall_number, price_per_day, x, y, width, height, status)
          VALUES (${zoneId}, ${stallNumber}, ${zone.price}, ${x}, ${y}, ${width}, ${height}, 'available')
          ON CONFLICT (stall_number) DO NOTHING;
        `;

        stallCounter++;
      }
    }

    // Create company profile
    await sql`
      INSERT INTO company_profile (name, full_name, branch, address, tax_id, phone)
      VALUES ('BUPS', 'BUPS Market Management', 'Main Branch', '123 Market Street', 'TAX-001', '+66-XX-XXXX-XXXX')
      ON CONFLICT DO NOTHING;
    `;

    console.log('Database setup completed successfully!');
    console.log('');
    console.log('Seeded data:');
    console.log('- Admin user: admin@bups.com / admin1234');
    console.log('- Manager user: manager@bups.com / manager1234');
    console.log('- 4 zones with 8 stalls each (32 stalls total)');
    console.log('- Company profile: BUPS');

  } catch (error) {
    console.error('Database setup failed:', error);
    process.exit(1);
  }
}

// Run setup
setupDatabase();
