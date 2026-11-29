# Authentication & Google Identity Services (`AUTH.md`)

## Overview
Player registration supports **Continue with Google** (primary, zero email OTP quota cost) and **Email OTP** (fallback). All accounts remain `PENDING` until approved by an administrator.

## Endpoints
- `POST /api/auth/google/verify` (public, rate-limited via `authRateLimiter`, Cloudflare Turnstile verified via `requireTurnstile`)
  - Accepts `{ credential, purpose: 'register' | 'login' | 'reset_password', nonce? }`.
  - Verifies the Google ID token (`credential`) via `google-auth-library` (`OAuth2Client.verifyIdToken`), checking:
    - `aud` matches `GOOGLE_CLIENT_ID` (required in production)
    - `iss` is `https://accounts.google.com` or `accounts.google.com`
    - `exp` is in the future
    - `email_verified === true`
    - `nonce` matches if provided
  - Never trusts a client-supplied email; extracts `sub`, `email`, and optionally `name` from the verified token payload.
  - **Never imports** Google profile photos and **never stores** Google access or ID tokens.
- `POST /api/auth/forgot-password/google-reset` (public, rate-limited, Turnstile verified)
  - Allows Google-linked accounts (`google_sub`) to reset their password after fresh Google re-authentication, hashing the new password with `bcrypt` cost `12` and incrementing `token_version`.

## Pre-Hijacking & Account Linking Protection
1. Never creates or activates an account for an unverified email (`email_verified !== true`).
2. `Sign in with Google` (`purpose: 'login'`) matches strictly by `google_sub` — never by email alone — so an existing unverified password account is never silently linked.
3. If an unverified password account (`email_verified === false` without `google_sub`) exists during registration, linking occurs only after Google verifies the email AND the user sets a new password (invalidating the prior `password_hash` and bumping `token_version`).
4. One account per `google_sub` (unique sparse index on `User.google_sub`).
5. Generic error messages prevent account enumeration.

## Privacy & Guardian Consent
- **Data collected from Google**: Verified email address (and optional display name only if the registration name field is empty). Profile photos and Google OAuth tokens are never stored.
- **Consent**: Displayed on the registration form before verification/submission (`consent_at` timestamp stored on the user record).
- **Minors (DOB under 18)**: Requires explicit Parent / Guardian consent (`guardianConsent: true`, stored as `guardian_consent_at`) before player registration can be submitted.

## In-App Browsers & Native Apps
- On web, embedded in-app browsers (`WhatsApp`, `Instagram`, `Facebook`, `LINE`, `Snapchat`, `Telegram`, and generic Android/iOS WebViews) display instructions to open in Chrome/Safari instead of the Google button, while keeping the Email OTP fallback visible.
- On Expo native (`iOS` / `Android`), the Google option remains hidden until platform client IDs (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`) are configured for system browser OAuth.

