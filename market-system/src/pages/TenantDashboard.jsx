import React, { useState, useEffect } from 'react';
import {
  Calendar,
  AlertCircle,
  Ticket,
  CreditCard,
  FileText,
  Loader,
} from 'lucide-react';
import { useAuth } from '../lib/auth-context';
import {
  getBookings,
  getEntitlements,
  getTickets,
  getInvoices,
} from '../lib/api';
import { Card, StatCard, Badge, StatusBadge, EmptyState } from '../components/ui';

export default function TenantDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    totalBookings: 0,
    totalTickets: 0,
    pendingPayments: 0,
    totalInvoices: 0,
  });
  const [entitlements, setEntitlements] = useState([]);
  const [recentBookings, setRecentBookings] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      if (!user?.id) return;

      try {
        setLoading(true);
        const [bookingsRes, entitlementsRes, ticketsRes, invoicesRes] =
          await Promise.all([
            getBookings({ userId: user.id }),
            getEntitlements(user.id),
            getTickets({ userId: user.id }),
            getInvoices({ userId: user.id }),
          ]);

        const pendingPayments = bookingsRes.filter(
          (b) => b.status === 'pending_payment' || b.slipStatus === 'rejected'
        ).length;

        setStats({
          totalBookings: bookingsRes.length,
          totalTickets: ticketsRes.length,
          pendingPayments,
          totalInvoices: invoicesRes.length,
        });

        setEntitlements(entitlementsRes);
        setRecentBookings(bookingsRes.slice(0, 5));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [user?.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader className="animate-spin text-blue-600" size={40} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          สวัสดี, {user?.name || 'ท่านผู้ค้า'}
        </h1>
        <p className="text-gray-600">
          {user?.shopName && `ร้าน: ${user.shopName}`}
        </p>
      </div>

      {/* Warning if pending approval */}
      {user?.status === 'pending' && (
        <Card className="bg-yellow-50 border-yellow-200 p-4 flex items-start gap-3">
          <AlertCircle className="text-yellow-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-yellow-900">รอการอนุมัติ</p>
            <p className="text-sm text-yellow-800">
              บัญชีของคุณกำลังรอการอนุมัติจากแอดมิน คุณสามารถดูข้อมูลได้ แต่ยังไม่สามารถจองสเตลล์ได้
            </p>
          </div>
        </Card>
      )}

      {error && (
        <Card className="bg-red-50 border-red-200 p-4 flex items-start gap-3">
          <AlertCircle className="text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-red-800">{error}</p>
        </Card>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Calendar}
          label="จองทั้งหมด"
          value={stats.totalBookings}
          color="blue"
        />
        <StatCard
          icon={Ticket}
          label="บัตรเข้าสัญญา"
          value={stats.totalTickets}
          color="green"
        />
        <StatCard
          icon={CreditCard}
          label="รอชำระเงิน"
          value={stats.pendingPayments}
          color="red"
        />
        <StatCard
          icon={FileText}
          label="ใบแจ้งหนี้"
          value={stats.totalInvoices}
          color="purple"
        />
      </div>

      {/* Entitlements */}
      {entitlements.length > 0 && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            สิทธิการใช้งาน
          </h2>
          <div className="flex flex-wrap gap-2">
            {entitlements.map((ent) => (
              <Badge key={ent.id} color="blue">
                {ent.stallType || ent.zone?.name}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Bookings */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          การจองล่าสุด
        </h2>
        {recentBookings.length === 0 ? (
          <EmptyState
            icon={Calendar}
            text="คุณยังไม่มีการจองใดๆ"
          />
        ) : (
          <div className="space-y-3">
            {recentBookings.map((booking) => (
              <div
                key={booking.id}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
              >
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    สเตลล์ #{booking.stallNumber}
                  </p>
                  <p className="text-sm text-gray-600">
                    {booking.marketDay?.date}
                  </p>
                </div>
                <StatusBadge status={booking.status} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
