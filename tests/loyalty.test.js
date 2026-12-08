import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createApp } from '../app.js';

let server;
let baseUrl;

function extractCookies(setCookieHeaders) {
  if (!setCookieHeaders) return '';
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  return list.map((c) => c.split(';')[0]).join('; ');
}

async function api(path, { method = 'GET', body, cookie = '' } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'X-Requested-With': 'YOS-Loyalty-Client',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return {
    status: res.status,
    data,
    cookies: extractCookies(res.headers.getSetCookie ? res.headers.getSetCookie() : res.headers.get('set-cookie')),
  };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.OWNER_SETUP_TOKEN = 'YOS_TEST_SETUP_TOKEN';
  await connectDatabase();
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDatabase();
});

describe('YOS MENS WEAR Loyalty System Security & Functional Tests (No OTP)', () => {
  let customerCookie = '';
  let customerId = '';
  let ownerCookie = '';
  let ownerRecoveryCode = '';

  it('registers a customer directly with 0 stamps, blocks duplicates, and allows normalized name+mobile login', async () => {
    const reg = await api('/api/customers/register', {
      method: 'POST',
      body: {
        fullName: '  Aarav   Mehta ',
        phoneNumber: '9876543210',
        stamps: 5, // malicious attempt to pre-fill stamps must be ignored
      },
    });

    assert.equal(reg.status, 201);
    assert.ok(reg.data.customer.customerId.startsWith('YOS-'));
    assert.equal(reg.data.customer.stamps, 0);
    assert.equal(reg.data.customer.fullName, 'Aarav Mehta');
    customerId = reg.data.customer.customerId;
    customerCookie = reg.cookies;
    assert.ok(customerCookie.includes('yos_customer_token='));

    // Duplicate registration must fail with 409
    const dup = await api('/api/customers/register', {
      method: 'POST',
      body: {
        fullName: 'Aarav Duplicate',
        phoneNumber: '9876543210',
      },
    });
    assert.equal(dup.status, 409);

    // Login with mismatched name must fail
    const badLogin = await api('/api/customers/login', {
      method: 'POST',
      body: {
        fullName: 'Wrong Name',
        phoneNumber: '9876543210',
      },
    });
    assert.equal(badLogin.status, 401);

    // Login with case-insensitive & extra-spaced name must succeed immediately
    const goodLogin = await api('/api/customers/login', {
      method: 'POST',
      body: {
        fullName: '  aarav    MEHTA  ',
        phoneNumber: '9876543210',
      },
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.data.customer.customerId, customerId);
    customerCookie = goodLogin.cookies;

    const me = await api('/api/customers/me', {
      method: 'GET',
      cookie: customerCookie,
    });
    assert.equal(me.status, 200);
    assert.equal(me.data.shop.tagline, 'STYLE THAT DEFINES YOU');
    assert.equal(me.data.shop.secondaryTagline, 'PREMIUM STYLE. EVERYDAY CONFIDENCE.');
    assert.equal(me.data.shop.phoneNumber, '+91 8880813223');
    assert.ok(me.data.shop.address.includes('Shahapur, Karnataka - 585223'));
  });

  it('rejects unauthorized stamp modifications by customers or unauthenticated callers', async () => {
    const unauth = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      body: { securityPin: '1234' },
    });
    assert.equal(unauth.status, 401);

    const custAttempt = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      cookie: customerCookie,
      body: { securityPin: '0000' },
    });
    assert.equal(custAttempt.status, 403);
  });

  it('enforces owner setup token, issues recovery code, and disables public owner registration after first owner', async () => {
    const badToken = await api('/api/owner/register', {
      method: 'POST',
      body: {
        fullName: 'Intruder Owner',
        shopName: 'YOS MENS WEAR',
        phoneNumber: '9123456789',
        email: 'bad@example.com',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
        setupToken: 'WRONG_TOKEN',
      },
    });
    assert.equal(badToken.status, 403);

    const validOwner = await api('/api/owner/register', {
      method: 'POST',
      body: {
        fullName: 'Vikram Oberoi',
        shopName: 'YOS MENS WEAR',
        phoneNumber: '9123456789',
        email: 'owner@yosmenswear.com',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
        setupToken: 'YOS_TEST_SETUP_TOKEN',
      },
    });
    assert.equal(validOwner.status, 201);
    assert.equal(validOwner.data.owner.mustChangePin, true);
    assert.ok(validOwner.data.recoveryCode.startsWith('YOS-'));
    ownerCookie = validOwner.cookies;
    ownerRecoveryCode = validOwner.data.recoveryCode;

    // Second owner registration must be blocked
    const secondOwner = await api('/api/owner/register', {
      method: 'POST',
      body: {
        fullName: 'Second Owner',
        shopName: 'YOS MENS WEAR',
        phoneNumber: '9222222222',
        email: 'second@yosmenswear.com',
        password: 'StrongPassword123',
        confirmPassword: 'StrongPassword123',
        setupToken: 'YOS_TEST_SETUP_TOKEN',
      },
    });
    assert.equal(secondOwner.status, 403);
  });

  it('blocks stamp operations until default PIN 0000 is changed, locks after 5 failures, and resets PIN with password + recovery code', async () => {
    const blockedDefault = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '0000' },
    });
    assert.equal(blockedDefault.status, 403);
    assert.equal(blockedDefault.data.code, 'MUST_CHANGE_PIN');

    // Change temporary PIN 0000 -> 4829
    const changePin = await api('/api/owner/change-pin', {
      method: 'POST',
      cookie: ownerCookie,
      body: { currentPin: '0000', newPin: '4829', confirmNewPin: '4829' },
    });
    assert.equal(changePin.status, 200);

    // Wrong PIN attempts (1 to 4 return 401, 5th locks with 423)
    for (let i = 1; i <= 4; i += 1) {
      const wrong = await api(`/api/admin/customers/${customerId}/add-stamp`, {
        method: 'POST',
        cookie: ownerCookie,
        body: { securityPin: '9999' },
      });
      assert.equal(wrong.status, 401);
    }

    const locked = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '9999' },
    });
    assert.equal(locked.status, 423);
    assert.equal(locked.data.code, 'PIN_LOCKED');

    // Wrong recovery code must fail
    const badReset = await api('/api/owner/reset-pin', {
      method: 'POST',
      cookie: ownerCookie,
      body: {
        password: 'StrongPassword123',
        recoveryCode: 'YOS-0000-0000',
        newPin: '7351',
        confirmNewPin: '7351',
      },
    });
    assert.equal(badReset.status, 401);

    // Reset PIN using owner password + valid recovery code
    const confirmReset = await api('/api/owner/reset-pin', {
      method: 'POST',
      cookie: ownerCookie,
      body: {
        password: 'StrongPassword123',
        recoveryCode: ownerRecoveryCode,
        newPin: '7351',
        confirmNewPin: '7351',
      },
    });
    assert.equal(confirmReset.status, 200);
    assert.ok(confirmReset.data.recoveryCode.startsWith('YOS-'));
    ownerRecoveryCode = confirmReset.data.recoveryCode;
  });

  it('enforces maximum 6 stamps, unlocks reward at 6/6, and resets card on redemption while preserving history', async () => {
    for (let s = 1; s <= 6; s += 1) {
      const addRes = await api(`/api/admin/customers/${customerId}/add-stamp`, {
        method: 'POST',
        cookie: ownerCookie,
        body: { securityPin: '7351' },
      });
      assert.equal(addRes.status, 200);
      assert.equal(addRes.data.customer.stamps, s);
    }

    // 7th stamp must be rejected
    const seventh = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '7351' },
    });
    assert.equal(seventh.status, 400);

    // Redeem reward
    const redeem = await api(`/api/admin/customers/${customerId}/redeem-reward`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '7351' },
    });
    assert.equal(redeem.status, 200);
    assert.equal(redeem.data.customer.stamps, 0);
    assert.equal(redeem.data.customer.rewardStatus, 'none');
    assert.equal(redeem.data.customer.totalRewardsEarned, 1);
    assert.equal(redeem.data.customer.totalRewardsRedeemed, 1);

    // Transaction and reward history preserved
    const txRes = await api('/api/admin/transactions', { cookie: ownerCookie });
    assert.equal(txRes.status, 200);
    assert.equal(txRes.data.transactions.length, 7);

    const rewardsRes = await api('/api/admin/rewards', { cookie: ownerCookie });
    assert.equal(rewardsRes.status, 200);
    assert.equal(rewardsRes.data.rewards.length, 1);
    assert.equal(rewardsRes.data.rewards[0].status, 'redeemed');
  });

  it('cancels unlocked reward and restores totalRewardsEarned on removeStamp (6->5) and resetStamps', async () => {
    for (let s = 1; s <= 6; s += 1) {
      const addRes = await api(`/api/admin/customers/${customerId}/add-stamp`, {
        method: 'POST',
        cookie: ownerCookie,
        body: { securityPin: '7351' },
      });
      assert.equal(addRes.status, 200);
    }

    // Remove 6th stamp -> should revert to 5/6, rewardStatus: 'none', totalRewardsEarned: 1 (not 2)
    const removed = await api(`/api/admin/customers/${customerId}/remove-stamp`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '7351' },
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.customer.stamps, 5);
    assert.equal(removed.data.customer.rewardStatus, 'none');
    assert.equal(removed.data.customer.totalRewardsEarned, 1);

    // Re-add 6th stamp -> unlocks reward again (totalRewardsEarned: 2)
    const reAdded = await api(`/api/admin/customers/${customerId}/add-stamp`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '7351' },
    });
    assert.equal(reAdded.status, 200);
    assert.equal(reAdded.data.customer.stamps, 6);
    assert.equal(reAdded.data.customer.rewardStatus, 'unlocked');
    assert.equal(reAdded.data.customer.totalRewardsEarned, 2);

    // Reset card -> resets to 0/6, cancels unlocked reward, restores totalRewardsEarned to 1
    const resetRes = await api(`/api/admin/customers/${customerId}/reset-stamps`, {
      method: 'POST',
      cookie: ownerCookie,
      body: { securityPin: '7351' },
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.customer.stamps, 0);
    assert.equal(resetRes.data.customer.rewardStatus, 'none');
    assert.equal(resetRes.data.customer.totalRewardsEarned, 1);
  });

  it('aligns dashboard 7-day UTC charts, date filters, and /api/auth/session status cleanly', async () => {
    const todayUtc = new Date().toISOString().slice(0, 10);

    const dash = await api('/api/admin/dashboard', { cookie: ownerCookie });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.stats.totalCustomers, 1);
    assert.ok(dash.data.stats.todaysStampsIssued >= 12);
    assert.equal(dash.data.charts.days.length, 7);
    const todayBucket = dash.data.charts.days.find((d) => d.date === todayUtc);
    assert.ok(todayBucket);
    assert.equal(todayBucket.newCustomers, 1);
    assert.equal(todayBucket.stampsIssued, dash.data.stats.todaysStampsIssued);

    const filteredCust = await api(
      `/api/admin/customers?dateFrom=${todayUtc}&dateTo=${todayUtc}`,
      { cookie: ownerCookie }
    );
    assert.equal(filteredCust.status, 200);
    assert.equal(filteredCust.data.customers.length, 1);

    const filteredTx = await api(
      `/api/admin/transactions?dateFrom=${todayUtc}&dateTo=${todayUtc}`,
      { cookie: ownerCookie }
    );
    assert.equal(filteredTx.status, 200);
    assert.ok(filteredTx.data.transactions.length >= 10);

    // Silent session endpoint returns 200 for both guests and authenticated callers
    const guestSession = await api('/api/auth/session');
    assert.equal(guestSession.status, 200);
    assert.equal(guestSession.data.customerAuthenticated, false);
    assert.equal(guestSession.data.ownerAuthenticated, false);

    const authSession = await api('/api/auth/session', {
      cookie: `${customerCookie}; ${ownerCookie}`,
    });
    assert.equal(authSession.status, 200);
    assert.equal(authSession.data.customerAuthenticated, true);
    assert.equal(authSession.data.ownerAuthenticated, true);
  });

  it('invalidates prior owner JWTs after password recovery and serves all pages & original media with HTTP 200', async () => {
    const forgotRes = await api('/api/owner/forgot-password', {
      method: 'POST',
      body: {
        identifier: 'owner@yosmenswear.com',
        recoveryCode: ownerRecoveryCode,
        newPassword: 'UpdatedStrongPassword456',
        confirmPassword: 'UpdatedStrongPassword456',
      },
    });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.data.recoveryCode.startsWith('YOS-'));

    // Stale owner JWT issued before password reset must be rejected
    const staleCheck = await api('/api/owner/me', { cookie: ownerCookie });
    assert.equal(staleCheck.status, 401);

    // Re-login with updated password succeeds
    const reLogin = await api('/api/owner/login', {
      method: 'POST',
      body: {
        identifier: 'owner@yosmenswear.com',
        password: 'UpdatedStrongPassword456',
      },
    });
    assert.equal(reLogin.status, 200);
    ownerCookie = reLogin.cookies;

    // Verify all HTML routes & original static media return HTTP 200
    const publicAndMediaPaths = [
      '/',
      '/register',
      '/login',
      '/dashboard',
      '/owner/register',
      '/owner/login',
      '/owner/dashboard',
      '/owner/customers',
      '/owner/rewards',
      '/owner/transactions',
      '/owner/security',
      '/owner/settings',
      '/api/health',
      '/images/yos-crest.svg',
      '/images/store.jpeg',
      '/src/assets/images/regenerated_image_1796704579556.jpg',
      '/videos/video1.mp4',
      '/videos/video2.mp4',
      '/videos/video3.mp4',
    ];

    for (const p of publicAndMediaPaths) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 200, `Expected 200 OK for ${p}, got ${res.status}`);
      await res.body?.cancel();
    }
  });
});
