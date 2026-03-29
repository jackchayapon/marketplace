// API Client with Netlify Functions support
const BASE_URL = '/.netlify/functions';

// Generic HTTP methods
async function apiCall(method, path, body = null) {
  const url = `${BASE_URL}${path}`;
  const token = localStorage.getItem('token');

  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (token) {
    options.headers.Authorization = `Bearer ${token}`;
  }

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: response.statusText }));
    throw new Error(error.message || `API Error: ${response.status}`);
  }

  return response.json();
}

// Generic API functions
export async function apiGet(path) {
  return apiCall('GET', path);
}

export async function apiPost(path, body) {
  return apiCall('POST', path, body);
}

export async function apiPut(path, body) {
  return apiCall('PUT', path, body);
}

export async function apiDelete(path) {
  return apiCall('DELETE', path);
}

// Auth API calls
export async function login(email, password) {
  const data = await apiPost('/auth-login', { email, password });
  if (data.token) {
    localStorage.setItem('token', data.token);
  }
  return data;
}

export async function signup(signupData) {
  const data = await apiPost('/auth-signup', signupData);
  if (data.token) {
    localStorage.setItem('token', data.token);
  }
  return data;
}

export async function getMe() {
  return apiGet('/auth-me');
}

export function logout() {
  localStorage.removeItem('token');
}

// User Management API calls
export async function getUsers(params = {}) {
  const queryString = new URLSearchParams(params).toString();
  const path = queryString ? `/users?${queryString}` : '/users';
  return apiGet(path);
}

export async function approveUser(id) {
  return apiPut(`/users/${id}/approve`, {});
}

export async function rejectUser(id) {
  return apiPut(`/users/${id}/reject`, {});
}

// Zones & Stalls API calls
export async function getZones() {
  return apiGet('/zones');
}

export async function getStalls(params = {}) {
  const queryString = new URLSearchParams(params).toString();
  const path = queryString ? `/stalls?${queryString}` : '/stalls';
  return apiGet(path);
}

// Entitlements API calls
export async function getEntitlements(userId) {
  return apiGet(`/entitlements?userId=${userId}`);
}

export async function grantEntitlement(data) {
  return apiPost('/entitlements', data);
}

export async function removeEntitlement(id) {
  return apiDelete(`/entitlements/${id}`);
}

// Market Days API calls
export async function getMarketDays() {
  return apiGet('/market-days');
}

export async function createMarketDay(data) {
  return apiPost('/market-days', data);
}

export async function updateMarketDayStatus(id, status) {
  return apiPut(`/market-days/${id}/status`, { status });
}

// Bookings API calls
export async function getBookings(params = {}) {
  const queryString = new URLSearchParams(params).toString();
  const path = queryString ? `/bookings?${queryString}` : '/bookings';
  return apiGet(path);
}

export async function createBooking(data) {
  return apiPost('/bookings', data);
}

export async function uploadSlip(id, slipUrl) {
  return apiPut(`/bookings/${id}/slip`, { slipUrl });
}

export async function verifyBooking(id, approved) {
  return apiPut(`/bookings/${id}/verify`, { approved });
}

// Walk-ins API calls
export async function createWalkIn(data) {
  return apiPost('/walk-ins', data);
}

// Tickets API calls
export async function getTickets(params = {}) {
  const queryString = new URLSearchParams(params).toString();
  const path = queryString ? `/tickets?${queryString}` : '/tickets';
  return apiGet(path);
}

export async function scanTicket(qrCode) {
  return apiPost('/tickets/scan', { qrCode });
}

// Invoices API calls
export async function getInvoices(params = {}) {
  const queryString = new URLSearchParams(params).toString();
  const path = queryString ? `/invoices?${queryString}` : '/invoices';
  return apiGet(path);
}

// Referrals API calls
export async function getReferrals() {
  return apiGet('/referrals');
}

export async function createReferral(data) {
  return apiPost('/referrals', data);
}

// Audit Log API calls
export async function getAuditLog() {
  return apiGet('/audit-log');
}

// Company API calls
export async function getCompany() {
  return apiGet('/company');
}

export async function updateCompany(data) {
  return apiPut('/company', data);
}
