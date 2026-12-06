# Kharcha Beta Feedback Endpoint

Standalone Vercel serverless endpoint that appends Kharcha beta feedback submissions to a private Google Sheet. Zero credentials are shipped in the Android APK.

## Required Vercel environment variables

- `GOOGLE_SERVICE_ACCOUNT_EMAIL`: Google Cloud service account email with Editor access to the feedback Sheet.
- `GOOGLE_PRIVATE_KEY`: Service account PEM private key.
- `FEEDBACK_SHEET_ID`: Spreadsheet ID from the private Google Sheet URL.
- `FEEDBACK_SHEET_RANGE` (optional, defaults to `Sheet1!A:L`): Target sheet/columns.

## Sheet columns (`A:L`)

`timestamp`, `installId`, `category`, `subject`, `message`, `steps`, `contact`, `appVersion`, `buildNumber`, `androidVersion`, `deviceModel`, `status`

## Mobile configuration

Set `EXPO_PUBLIC_FEEDBACK_URL=https://<your-vercel-domain>/api/feedback` when building the beta APK.
