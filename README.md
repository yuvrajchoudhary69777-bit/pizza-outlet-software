# Pizza Peddler POS

Offline-first single-counter POS billing and recipe-based inventory for Pizza Peddler.

## Windows par aasan tareeka (double-click)

1. `SETUP.bat` - sirf pehli baar
2. `START-POS.bat` - roz dukan kholte waqt (apne aap backup bhi leta hai)
3. `BACKUP-DATA.bat` - kabhi bhi extra backup
4. `PEHLE PADHEN.txt` - staff ke liye Hinglish guide

## Windows app (.exe)

Client ke liye installer: `BUILD-INSTALLER.bat` chalayein (ya GitHub Actions). Poori jaankari: `desktop/README.md`.

## Head office dashboard

Folder `hq/` mein owner ka online dashboard hai (saare outlets ek jagah). Steps: `hq/README.md`.

## Run (manual)

    npm run install:all
    copy .env.example server\.env
    npm run seed
    npm run dev

- Dashboard: http://localhost:4000
- API: http://localhost:4001/health

## Optional Supabase Sync

1. Run server/supabase/mirror.sql in the Supabase SQL editor.
2. Add SUPABASE_URL and SUPABASE_SERVICE_KEY to server/.env.
3. Restart npm run dev.

The app works fully offline when the Supabase values are blank.
