# GEO Human Bingo

Firebase Hosting + Auth + Firestore. No server code. Works offline after the first login (PWA).

## Test locally
```
npm install
node test.mjs                                   # game logic
npx firebase emulators:start --project demo-geo
# second terminal (bash):
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 GCLOUD_PROJECT=demo-geo \
  ADMIN_PASSWORD=testadmin node scripts/seed.mjs "docs/ฟอร์มร่วมกิจกรรมสานสัมพันธ์ พี่-น้อง (การตอบกลับ).csv"
# open http://127.0.0.1:5000  (admin: /admin.html, password testadmin)
```

## Deploy (once)
1. console.firebase.google.com → create project (or add Firebase to an existing GCP project)
2. Build → Authentication → Get started → enable **Email/Password**
3. Build → Firestore → Create database → region **asia-southeast1**, production mode
4. Project settings → Service accounts → Generate new private key → save as `service-account.json` here (never commit it)
5. Run:
```
npx firebase login
npx firebase use --add                          # pick the project
npx firebase deploy --only hosting,firestore
GOOGLE_APPLICATION_CREDENTIALS=service-account.json ADMIN_PASSWORD=<secret> node scripts/seed.mjs "docs/ฟอร์มร่วมกิจกรรมสานสัมพันธ์ พี่-น้อง (การตอบกลับ).csv"
```

## Re-seed (e.g. the 37th player joins)
Run the seed command again. **It wipes every board and account**, so do it only before the game starts.
Broken student IDs from Excel (`1.25E+12`) go in `docs/id-fix.json` as `{"nickname": "full student ID"}` (gitignored).

## Starting hints
`docs/start-hints.csv` (gitignored) says which hint (1-3) every board opens first for each person, so trading at the start reveals nothing.
Edit column 2, then `ADMIN_PASSWORD=<secret> node scripts/start-hints.mjs` and press **⭐ เปิดคำใบ้เริ่มต้น** in the admin page.
