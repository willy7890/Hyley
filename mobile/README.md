# Law Suit Mobile Apps (Flutter)

Two Android applications sharing one backend (`/api/v1`).

## Apps
- `legal_official_app/` — Institution staff (admin, managing partner, associate advocate, legal officer, receptionist, accountant).
- `client_app/` — Ordinary clients (CRN + OTP + optional PIN).

## Shared package
- `packages/court_api/` — shared Dart API client and Upwork-inspired theme.

## Prerequisites
- Flutter SDK (3.3+)
- Android SDK / emulator or device
- Backend running at `http://localhost:8000` (Android emulator uses `http://10.0.2.2:8000`)

## First-time setup (generates Android platform files)
Flutter SDK was not installed in the development environment used to scaffold this code, so platform folders may need to be generated once:

```bash
cd mobile/legal_official_app
flutter create . --project-name legal_official_app --org tz.co.sibary.lawsuit
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1

cd ../client_app
flutter create . --project-name client_app --org tz.co.sibary.lawsuit
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1
```

## Build release APKs
```bash
flutter build apk --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
```

## Notes
- Both apps use the same centralized FastAPI backend and PostgreSQL database.
- Identity is shared across platforms (same account can sign in on web and Android).
- Clients only see published/authorized information; internal notes and confidential documents are never exposed.
