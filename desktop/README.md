# Pizza Peddler POS: Windows app (.exe)

Client ke liye asli app: install karo, Desktop par "Pizza Peddler POS" icon, double-click, seedha billing.
Kaali window, `.bat` file ya browser ki zaroorat nahi.

## Installer (.exe) kaise banayein (aap, ek baar)

**Tareeka 1: apne Windows PC par**
1. Node.js 20 LTS install karein (nodejs.org).
2. Project ke root mein `BUILD-INSTALLER.bat` par double-click.
3. 5-10 minute baad `desktop\release\Pizza Peddler POS Setup 1.0.0.exe` ban jayegi.

**Tareeka 2: GitHub se (PC par kuch install kiye bina)**
1. Project ko ek (private) GitHub repo mein daalein.
2. Repo > Actions > "Build Windows installer" > Run workflow.
3. Khatam hone par "Pizza-Peddler-POS-Setup" artifact download karein, usme `.exe` hai.

## Client ke PC par
1. `.exe` double-click. Ek click mein install hota hai aur Desktop par icon aa jata hai.
   - Windows "Windows protected your PC" dikhaye to: **More info > Run anyway**.
     (Ye isliye aata hai kyunki installer par abhi company ka digital signature nahi hai. Baad mein code-signing certificate lekar hata sakte hain.)
2. Pehli baar: outlet chunein (Mango / Dhatkidih ...), address bharein, Save.
3. Bas. Aage roz sirf icon par double-click.

## Kahan kya rakha hai (client ke PC par)
`C:\Users\<naam>\AppData\Roaming\Pizza Peddler POS\`
- `data\pos.db`: saare bill, stock, menu (sabse zaroori)
- `backups\`: har baar app kholne par apne aap ek backup banta hai
- `.env`: cloud (Supabase) ki keys. App ke menu `POS > Settings file kholein` se khulta hai.
- `pos-error.log`: kuch bigde to yahan likha milta hai (mujhe bhej sakte hain)

App ke upar-left menu (Alt dabayein) mein: backup, folder kholna, fullscreen (F11), bill seedha printer par chhapna.

## Update dena
Naya `.exe` banayein aur client ke PC par chala dein. Purane ke upar install ho jata hai aur **data safe rehta hai**.

## Printer
Thermal printer ko Windows ka default printer rakhein. Bill "seedha chhapta" hai (print box nahi aata).
Agar printer nahi mila to normal print box khul jata hai, bill kho nahi jata.

## Dhyan rakhein
- Ye ek PC par chalne wala POS hai. Ek hi PC par POS 2 baar nahi khulega (doosri baar kholne par pehle wala saamne aa jata hai).
- Is folder ka code yahan (Linux par) test nahi hua; `.exe` pehli baar Windows par banegi. Koi error aaye to screenshot bhej dena.
