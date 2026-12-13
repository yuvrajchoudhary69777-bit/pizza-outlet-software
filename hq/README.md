# Pizza Peddler HQ Dashboard (head office)

Owner ke liye online dashboard: saare outlets ki sale, outlet-wise comparison, payment split, top items,
kam stock aur cancel hue bills. Phone aur laptop dono par chalta hai.

Bina keys ke chalane par **DEMO DATA** dikhta hai, isliye pehle try kar sakte ho:

    cd hq
    npm install
    npm run dev          # http://localhost:4100

## Asli data se jodne ke steps (ek baar)

### 1. Supabase mein SQL chalayein (SQL Editor)
1. `server/supabase/mirror.sql` poora paste karke Run.
2. `server/supabase/hq.sql` kholein. **Line `owner@example.com` ko owner ke asli email se badlein**, phir Run.

### 2. Owner ka login banayein
Supabase > Authentication > Users > **Add user** > wahi email + ek strong password.
"Auto Confirm User" ON rakhein. (Sirf wahi email dashboard dekh payega jo `hq_admins` mein hai.)

### 3. Har outlet ke POS ko cloud se jodein
Us outlet ke PC par `server\.env` kholein aur bharein:

    SUPABASE_URL=https://xxxx.supabase.co
    SUPABASE_SERVICE_KEY=<Supabase > Project Settings > API > service_role>

POS restart karein (START-POS.bat). Pehle POS mein outlet chunna hoga (Mango / Dhatkidih ...).
**service_role key sirf outlet ke PC par jaayegi. Dashboard mein ya kisi ko bhejna nahi.**

### 4. Dashboard ko keys dein
`hq/.env.example` ko `hq/.env` naam se copy karein:

    VITE_SUPABASE_URL=https://xxxx.supabase.co
    VITE_SUPABASE_ANON_KEY=<Supabase > Project Settings > API > anon (public)>

anon key public hoti hai aur surakshit hai kyunki `hq.sql` ki policies sirf owner ko padhne deti hain.
Supabase mein "Row Level Security" kabhi band mat karna.

### 5. Online daalein (Vercel ya Netlify, free)
- Project import karein, **Root Directory = `hq`**
- Build command: `npm run build`, Output: `dist`
- Environment variables mein upar wali dono `VITE_...` daalein
- Jo link mile, owner ke phone par bookmark kar dein.

## Website se jude outlet orders
Website ke checkout ko `website_orders.outlet_code` mein outlet ka code (MNG / DHK ...) likhna hoga,
tabhi wo order us outlet ke POS par aayega.

## Dashboard mein kya count hota hai
- **Sale** = cancel aur pending (accept nahi hue) online orders ko chhodkar.
- Data tab aata hai jab outlet ka POS internet se juda ho. Internet band ho to POS chalta rahega
  aur jaise hi net aayega, baaki data apne aap chala jayega.
