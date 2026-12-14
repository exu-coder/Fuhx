# ARAFAT SHOP — ব্যক্তিগত ব্যাকআপ

বটের `/backup` বা **DB Backup (JSON)** বাটন থেকে JSON, `restore_db.py` এবং এই নির্দেশনা পাবেন। ফাইলগুলোতে ব্যক্তিগত ইউজার তথ্য, ব্যালেন্স, কনফিগারেশনে থাকা provider তথ্য এবং Firebase user secret থাকতে পারে; কাউকে পাঠাবেন না। Telegram bot chat end-to-end encrypted নয়। Environment secret/API key ফাইল থেকে আসবে না; আলাদাভাবে সুরক্ষিত রাখতে হবে।

## কী থাকে
- বর্তমান ও ভবিষ্যতের সব `public` application table, খালি টেবিলসহ; একটি database snapshot থেকে ডাটা ও column/dependency metadata।
- Firebase configured থাকলে সম্পূর্ণ RTDB root: Telegram wallet, deposit ledger, charge/refund receiptসহ। Firebase read ব্যর্থ হলে ব্যাকআপ পাঠানো হবে না।
- Auth account ID, email, phone, provider ও confirmation সময়; **password hash, login session/token নয়**।
- প্রকল্পের SQL migration ফাইলগুলো; এগুলো live schema dump নয়। বাইরের পরিবর্তন থাকলে native schema export আলাদাভাবে লাগবে।
- ছবির URL/data URL আসে; storage/external image-এর আসল binary file আসে না।

**এটি পূর্ণ application-data backup, native database/Auth backup নয়।** দুই database-এর snapshot একই মুহূর্তে atomic হয় না। চূড়ান্ত migration-এর আগে orders/payments, bot wallet writes ও scheduled jobs বন্ধ রেখে শেষ backup নিন।

## Python ব্যবহার
```sh
python -m pip install 'psycopg[binary]'
python restore_db.py arafat_backup_....json
python restore_db.py arafat_backup_....json --extract-schema ./schema
```
প্রথম কমান্ডের পর validate শুধু ডাটা পরীক্ষা করে—কোনো database write হয় না। SQL migration review করে নতুন database-এ matching schema তৈরি করতে হবে; কিছু migration-এ seed, backfill বা পুরনো schedule থাকতে পারে।

### Auth আগে
নতুন Auth-এ আগের UUID-গুলো **একই রেখে** account migration আলাদাভাবে করতে হবে। পুরনো password hash এখানে নেই। নতুন signup বা password reset নিজে থেকে পুরনো UUID/balance ফিরিয়ে দেয় না—আগের ব্যাখ্যার এই অংশটি ভুল ছিল। Provider-সমর্থিত Auth migration ছাড়া Python importer missing UUID পেলে বন্ধ হয়ে যাবে; এটি managed Auth table তৈরি/পরিবর্তন করে না।

### Application data restore
শুধু **নতুন target database**-এর direct/session connection string `TARGET_DATABASE_URL` environment variable-এ রাখুন। Lovable Cloud-এর database password/service secret পাওয়া যায় না; এখানে source credential লাগবে না।
```sh
python restore_db.py arafat_backup_....json --apply --confirm RESTORE_NEW_DATABASE
```
Matching schema, existing Auth UUID এবং খালি target tables দরকার। Target-এ seed/data থাকলে importer থামে। নতুন target-এর সেই ডাটা মুছতে স্পষ্টভাবে সম্মত হলে (আগে target backup নিন):
```sh
python restore_db.py arafat_backup_....json --apply --replace-public --confirm RESTORE_NEW_DATABASE
```
এটি **target public tables-এর সব ডাটা replace করে**; live/source database-এর connection কখনো দেবেন না। Foreign key ক্রমে insert, USER trigger সাময়িক বন্ধ (যাতে পুরনো deposit থেকে নতুন commission না হয়), count read-back ও sequence reset হয়। Import ব্যর্থ হলে rows rollback হয়; PostgreSQL sequence changes transactional নয়—ব্যর্থ import-এর পর retry করুন।

### Firebase
আগের Firebase ব্যবহার করতে চাইলে একই server-only Firebase configuration রাখুন; SQL-এ Telegram wallet balance কপি করবেন না। নতুন Firebase হলে:
```sh
python restore_db.py arafat_backup_....json --firebase-output ./firebase.json
```
নতুন RTDB-তে এই JSON root import করুন। এই Python script Firebase-এ নিজে write করে না; live Firebase overwrite করবেন না।

### চালু করার আগে
Backup-এ pending payments, in-flight queue, locks এবং nonce-ও থাকে। Restore শেষে provider dispatch/cron চালানোর আগে এগুলো reconcile করুন; পুরনো ambiguous delivery replay করবেন না। Domain, payment webhook, Google OAuth, email, Inngest ও environment credentials আলাদাভাবে configure করুন। আগে login, main/bonus/Firebase balance এবং order history read-back যাচাই করুন।

## সীমা
শুধু owner-এর private chat-এ export হয়। একসঙ্গে/দ্রুত পুনরায় export ঠেকাতে server lock থাকে। On-demand—নতুন daily cron নয়। ফাইল বড় হলে বা কোনো অংশ ব্যর্থ হলে স্পষ্ট failure আসে; অসম্পূর্ণ ফাইলকে full backup বলা হয় না।